import { NextResponse } from "next/server";
import { z } from "zod";
import { roundCurrency } from "@/lib/format";
import { canEditOpenRevision } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { CreateRevisaoSchema } from "@/types/domain";
import {
  computeRevisaoTotais,
  normalizeSearchText,
  parseOptionalDateInput,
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
  const statusParam = searchParams.get("status")?.trim();
  const contratoParam = searchParams.get("contratoGestao")?.trim();
  const tipoCusteioParam = searchParams.get("tipoCusteio")?.trim();
  const qParam = searchParams.get("q")?.trim();

  const where: {
    archivedAt: null;
    statusRevisao?: string | { in: string[] };
    contratoGestao?: string;
    tipoCusteio?: string | null;
  } = {
    archivedAt: null,
  };

  if (statusParam && statusParam !== "TODOS") {
    if (statusParam === "ABERTAS") {
      where.statusRevisao = { in: ["EM_ELABORACAO", "DEVOLVIDA_SETOR"] };
    } else if (statusParam.includes(",")) {
      const statuses = statusParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (statuses.length > 0) {
        where.statusRevisao = { in: statuses };
      }
    } else {
      where.statusRevisao = statusParam;
    }
  }

  if (contratoParam && contratoParam !== "TODOS") {
    where.contratoGestao = contratoParam;
  }

  if (tipoCusteioParam && tipoCusteioParam !== "TODOS") {
    where.tipoCusteio = tipoCusteioParam;
  }

  const [revisoesDb, contratosUnidades] = await Promise.all([
    prisma.revisaoPdt.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        criadoPor: {
          select: { id: true, name: true, email: true, role: true },
        },
        itens: {
          where: { archivedAt: null },
          select: {
            id: true,
            unidadeId: true,
            origemItem: true,
            alteracaoSolicitada: true,
            valorVigente: true,
            valorProposto: true,
            diferencaSolicitada: true,
            resultadoRetorno: true,
            valorAprovado: true,
            unidade: {
              select: { id: true, nome: true },
            },
          },
        },
      },
    }),
    prisma.unidade.findMany({
      where: { archivedAt: null, ativa: true },
      select: { contratoGestao: true },
      distinct: ["contratoGestao"],
      orderBy: { contratoGestao: "asc" },
    }),
  ]);

  const normalizedQuery = normalizeSearchText(qParam);

  const revisoesMapped = revisoesDb
    .map((revisao) => {
      const unidadesMap = new Map<string, { id: string; nome: string }>();
      for (const item of revisao.itens) {
        if (!unidadesMap.has(item.unidade.id)) {
          unidadesMap.set(item.unidade.id, {
            id: item.unidade.id,
            nome: item.unidade.nome,
          });
        }
      }

      const unidades = Array.from(unidadesMap.values()).sort((a, b) =>
        a.nome.localeCompare(b.nome, "pt-BR")
      );

      const { totais, contagemRetorno } = computeRevisaoTotais(revisao.itens);

      const { itens: _itensOmitted, ...revisaoHeader } = revisao;
      void _itensOmitted;

      return {
        ...revisaoHeader,
        totalItens: totais.totalItens,
        unidadesCount: unidades.length,
        unidades,
        totais,
        contagemRetorno,
      };
    })
    .filter((revisao) => {
      if (!normalizedQuery) return true;
      const fieldsToSearch = [
        revisao.tituloReferencia,
        revisao.processoSei,
        revisao.contratoGestao,
        revisao.aditivoAlvo,
        ...revisao.unidades.map((u) => u.nome),
      ];
      return fieldsToSearch.some((field) =>
        normalizeSearchText(field).includes(normalizedQuery)
      );
    });

  const contratosDisponiveis = contratosUnidades
    .map((u) => u.contratoGestao)
    .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

  return NextResponse.json({
    revisoes: revisoesMapped,
    total: revisoesMapped.length,
    contratosDisponiveis,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  if (!canEditOpenRevision(user)) {
    return NextResponse.json(
      { error: "Você não tem permissão para criar revisões." },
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
  const chegadaResult = parseOptionalDateInput(data.dataChegada, "Data de chegada");
  if (chegadaResult.error) {
    return NextResponse.json({ error: chegadaResult.error }, { status: 400 });
  }

  const envioResult = parseOptionalDateInput(data.dataEnvio, "Data de envio");
  if (envioResult.error) {
    return NextResponse.json({ error: envioResult.error }, { status: 400 });
  }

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
        dataChegada: chegadaResult.date ?? null,
        dataEnvio: envioResult.date ?? null,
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

  return NextResponse.json(
    {
      revisao: created,
      itensCriadosCount: linhasParaPrepopular.length,
    },
    { status: 201 }
  );
}
