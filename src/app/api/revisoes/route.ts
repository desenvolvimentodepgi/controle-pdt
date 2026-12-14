import { NextResponse } from "next/server";
import { z } from "zod";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { getRevisoesListData } from "@/lib/data/revisoes";
import { roundCurrency } from "@/lib/format";
import { canStartRevision } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { CreateRevisaoSchema } from "@/types/domain";
import {
  parseRevisaoDateUpdates,
  readJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
} from "./_helpers";

const CreateRevisaoRequestSchema = CreateRevisaoSchema.extend({
  unidadeIds: z.array(z.string().trim().min(1)).optional(),
  prepopularLinhas: z.boolean().optional().default(false),
  custeioFiltro: z.enum(["TODOS", "REGULAR", "INVESTIMENTO"]).optional().default("TODOS"),
});

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const data = await getRevisoesListData(auth.user, {
    status: searchParams.get("status") ?? undefined,
    contratoGestao: searchParams.get("contratoGestao") ?? undefined,
    tipoCusteio: searchParams.get("tipoCusteio") ?? undefined,
    q: searchParams.get("q") ?? undefined,
  });

  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  if (!canStartRevision(user)) {
    return NextResponse.json(
      { error: "Apenas o Analista ou Diretor podem iniciar novas revisões." },
      { status: 403 }
    );
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = CreateRevisaoRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const dateParseResult = parseRevisaoDateUpdates({
    dataChegada: data.dataChegada,
    dataEnvio: data.dataEnvio,
    prazoRespostaSei: data.prazoRespostaSei,
    dataEnvioCorrecao: data.dataEnvioCorrecao,
    dataRetornoCorrecao: data.dataRetornoCorrecao,
    dataEnvioGcg: data.dataEnvioGcg,
  });
  if (dateParseResult.error || !dateParseResult.updates) {
    return NextResponse.json(
      { error: dateParseResult.error ?? "Datas inválidas." },
      { status: 400 }
    );
  }
  const dateUpdates = dateParseResult.updates;

  let linhasParaPrepopular: Array<{
    id: string;
    unidadeId: string;
    codigoLinha: string | null;
    area: string | null;
    descricao: string;
    custeio: string;
    quantidade: number | null;
    valorUnitario: number | null;
    valorAtual: number;
  }> = [];

  if (data.prepopularLinhas) {
    const hasExplicitUnidadeIds = data.unidadeIds !== undefined;
    const unidadeIds = data.unidadeIds ?? [];

    if (!hasExplicitUnidadeIds || unidadeIds.length > 0) {
      const unidadesAlvo = await prisma.unidade.findMany({
        where: hasExplicitUnidadeIds
          ? {
              id: { in: unidadeIds },
              archivedAt: null,
              ativa: true,
            }
          : {
              contratoGestao: data.contratoGestao,
              archivedAt: null,
              ativa: true,
            },
        select: { id: true, contratoGestao: true },
      });

      if (hasExplicitUnidadeIds && unidadesAlvo.length !== new Set(unidadeIds).size) {
        return NextResponse.json(
          { error: "Uma ou mais unidades selecionadas não existem ou estão inativas." },
          { status: 400 }
        );
      }

      const targetIds = unidadesAlvo.map((u) => u.id);
      if (targetIds.length > 0) {
        linhasParaPrepopular = await prisma.linhaPdt.findMany({
          where: {
            unidadeId: { in: targetIds },
            archivedAt: null,
            ativa: true,
            ...(data.custeioFiltro !== "TODOS" ? { custeio: data.custeioFiltro } : {}),
          },
          orderBy: [{ unidadeId: "asc" }, { codigoLinha: "asc" }, { descricao: "asc" }],
          select: {
            id: true,
            unidadeId: true,
            codigoLinha: true,
            area: true,
            descricao: true,
            custeio: true,
            quantidade: true,
            valorUnitario: true,
            valorAtual: true,
          },
        });
      }
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const revisao = await tx.revisaoPdt.create({
      data: {
        tituloReferencia: data.tituloReferencia,
        processoSei: data.processoSei,
        contratoGestao: data.contratoGestao,
        aditivoAlvo: data.aditivoAlvo,
        tipoCusteio: data.tipoCusteio ?? null,
        statusRevisao: "EM_ELABORACAO",
        dataChegada: dateUpdates.dataChegada ?? null,
        dataEnvio: dateUpdates.dataEnvio ?? null,
        prazoRespostaSei: dateUpdates.prazoRespostaSei ?? null,
        dataEnvioCorrecao: dateUpdates.dataEnvioCorrecao ?? null,
        dataRetornoCorrecao: dateUpdates.dataRetornoCorrecao ?? null,
        dataEnvioGcg: dateUpdates.dataEnvioGcg ?? null,
        observacaoGeral: data.observacaoGeral ?? null,
        criadoPorId: user.id,
      },
      include: {
        criadoPor: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    if (linhasParaPrepopular.length > 0) {
      await tx.itemRevisaoPdt.createMany({
        data: linhasParaPrepopular.map((linha) => {
          const valor = roundCurrency(linha.valorAtual);
          return {
            revisaoId: revisao.id,
            unidadeId: linha.unidadeId,
            linhaPdtId: linha.id,
            origemItem: "LINHA_ATUAL",
            codigoItem: linha.codigoLinha,
            area: linha.area?.trim() || "DEPGI",
            custeio: linha.custeio,
            descricao: linha.descricao,
            quantidade: linha.quantidade,
            valorUnitario: linha.valorUnitario,
            valorVigente: valor,
            valorProposto: valor,
            diferencaSolicitada: 0,
            alteracaoSolicitada: "Manter",
            sinalizacoes: "[]",
            resultadoRetorno: "AGUARDANDO",
          };
        }),
      });
    }

    await recordAuditLog(tx, {
      entityType: "REVISAO_PDT",
      entityId: revisao.id,
      revisaoId: revisao.id,
      action: "CREATE",
      user,
      after: {
        ...revisao,
        prepopularLinhas: data.prepopularLinhas,
        custeioFiltro: data.custeioFiltro,
        itensCriadosCount: linhasParaPrepopular.length,
      },
    });

    return revisao;
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES);

  return NextResponse.json(
    {
      revisao: created,
      itensCriadosCount: linhasParaPrepopular.length,
    },
    { status: 201 }
  );
}
