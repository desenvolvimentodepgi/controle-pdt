import { NextResponse } from "next/server";
import { z } from "zod";
import { createDatabaseBackup } from "@/lib/backup";
import { CACHE_TAGS, invalidateCacheTags, revisaoTag } from "@/lib/cache-tags";
import { roundCurrency } from "@/lib/format";
import { canConcludeRevision } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { hasExclusaoAlteracao, parseAlteracoesSolicitadas } from "@/types/domain";
import {
  parseOptionalDateInput,
  readOptionalJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
} from "../../_helpers";

const ConcluirRevisaoSchema = z.object({
  atualizarAditivoUnidades: z.boolean().optional().default(false),
  novaVigencia: z.union([z.string(), z.date()]).nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { id } = await context.params;
  const revisao = await prisma.revisaoPdt.findFirst({
    where: { id, archivedAt: null },
    include: {
      itens: {
        where: { archivedAt: null },
        orderBy: [{ unidadeId: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  if (!revisao) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  if (revisao.statusRevisao === "CONCLUIDA") {
    return NextResponse.json(
      { error: "Esta revisão já foi concluída anteriormente." },
      { status: 409 }
    );
  }

  if (revisao.statusRevisao !== "EM_COMPARACAO") {
    return NextResponse.json(
      {
        error:
          "A revisão precisa estar Em Comparação com os retornos definidos antes de ser concluída.",
      },
      { status: 409 }
    );
  }

  if (!canConcludeRevision(user, revisao.statusRevisao)) {
    return NextResponse.json(
      { error: "Você não tem permissão para concluir esta revisão." },
      { status: 403 }
    );
  }

  if (revisao.itens.length === 0) {
    return NextResponse.json(
      { error: "A revisão não possui itens ativos para conciliação." },
      { status: 400 }
    );
  }

  const aguardandoCount = revisao.itens.filter(
    (item) => item.resultadoRetorno === "AGUARDANDO"
  ).length;

  if (aguardandoCount > 0) {
    return NextResponse.json(
      {
        error: `Ainda ${aguardandoCount === 1 ? "existe 1 item aguardando" : `existem ${aguardandoCount} itens aguardando`} definição de retorno antes da conclusão.`,
        aguardandoCount,
      },
      { status: 400 }
    );
  }

  const bodyResult = await readOptionalJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = ConcluirRevisaoSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parâmetros de conclusão inválidos.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { atualizarAditivoUnidades, novaVigencia } = parsed.data;
  const vigenciaResult = parseOptionalDateInput(novaVigencia, "Nova vigência");
  if (vigenciaResult.error) {
    return NextResponse.json({ error: vigenciaResult.error }, { status: 400 });
  }
  const novaVigenciaDate = vigenciaResult.date ?? null;

  // Pre-validate referenced PDT lines before creating a backup file.
  const referencedLinhaIds = revisao.itens
    .filter(
      (item) =>
        (item.resultadoRetorno === "APROVADO_INTEGRAL" ||
          item.resultadoRetorno === "APROVADO_PARCIAL") &&
        item.origemItem === "LINHA_ATUAL" &&
        Boolean(item.linhaPdtId)
    )
    .map((item) => item.linhaPdtId as string);

  if (referencedLinhaIds.length > 0) {
    const existingLinhas = await prisma.linhaPdt.findMany({
      where: { id: { in: referencedLinhaIds } },
      select: { id: true },
    });
    const foundIds = new Set(existingLinhas.map((l) => l.id));
    const missingId = referencedLinhaIds.find((linhaId) => !foundIds.has(linhaId));
    if (missingId) {
      return NextResponse.json(
        { error: `Linha do PDT vinculada (${missingId}) não encontrada para conciliação.` },
        { status: 400 }
      );
    }
  }

  // Mandatory safety backup BEFORE mutating the database.
  let backupFilename: string;
  try {
    const backup = await createDatabaseBackup("pre-conclusao", user.id);
    backupFilename = backup.filename;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro desconhecido ao gerar backup.";
    return NextResponse.json(
      {
        error: `Falha ao gerar backup pré-conclusão (${message}). Nenhuma alteração foi aplicada ao banco.`,
      },
      { status: 500 }
    );
  }

  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    let atualizadas = 0;
    let incluidas = 0;
    let excluidas = 0;
    let negadas = 0;

    const allRevisionUnitIds = Array.from(new Set(revisao.itens.map((i) => i.unidadeId)));

    const linhasMap = new Map<
      string,
      {
        id: string;
        unidadeId: string;
        descricao: string;
        custeio: string;
        valorAtual: number;
        quantidade: number | null;
        valorUnitario: number | null;
        codigoLinha: string | null;
        area: string | null;
        unidade: { aditivoAtual: string };
      }
    >();

    if (referencedLinhaIds.length > 0) {
      const linhasDb = await tx.linhaPdt.findMany({
        where: { id: { in: referencedLinhaIds } },
        select: {
          id: true,
          unidadeId: true,
          descricao: true,
          custeio: true,
          valorAtual: true,
          quantidade: true,
          valorUnitario: true,
          codigoLinha: true,
          area: true,
          unidade: { select: { aditivoAtual: true } },
        },
      });
      for (const l of linhasDb) {
        linhasMap.set(l.id, l);
      }
    }

    const historicosToCreate: Array<{
      linhaPdtId: string;
      unidadeId: string;
      revisaoId: string;
      aditivoReferencia: string;
      descricaoAnterior: string;
      custeioAnterior: string;
      valorAnterior: number;
    }> = [];
    const exclusionIds: string[] = [];
    const updateOps: Array<() => Promise<unknown>> = [];
    const createOps: Array<() => Promise<unknown>> = [];

    for (const item of revisao.itens) {
      if (item.resultadoRetorno === "NEGADO") {
        negadas += 1;
        continue;
      }

      if (
        item.resultadoRetorno !== "APROVADO_INTEGRAL" &&
        item.resultadoRetorno !== "APROVADO_PARCIAL"
      ) {
        continue;
      }

      const novoValor = roundCurrency(
        item.valorAprovado ?? item.valorProposto ?? item.valorVigente ?? 0
      );
      const isExclusao = hasExclusaoAlteracao(
        parseAlteracoesSolicitadas(item.alteracaoSolicitada)
      );

      if (item.origemItem === "LINHA_ATUAL" && item.linhaPdtId) {
        const linha = linhasMap.get(item.linhaPdtId);

        if (!linha) {
          throw new Error(
            `Linha do PDT ${item.linhaPdtId} vinculada ao item "${item.descricao}" não foi encontrada.`
          );
        }

        historicosToCreate.push({
          linhaPdtId: linha.id,
          unidadeId: linha.unidadeId,
          revisaoId: revisao.id,
          aditivoReferencia: linha.unidade.aditivoAtual,
          descricaoAnterior: linha.descricao,
          custeioAnterior: linha.custeio,
          valorAnterior: linha.valorAtual,
        });

        if (isExclusao) {
          exclusionIds.push(linha.id);
          excluidas += 1;
        } else {
          updateOps.push(() =>
            tx.linhaPdt.update({
              where: { id: linha.id },
              data: {
                valorAtual: novoValor,
                quantidade: item.quantidade ?? linha.quantidade,
                valorUnitario: item.valorUnitario ?? linha.valorUnitario,
                descricao: item.novaNomenclatura?.trim() || item.descricao,
                custeio: item.custeio,
                codigoLinha: item.codigoItem ?? linha.codigoLinha,
                area: item.area || linha.area,
              },
            })
          );
          atualizadas += 1;
        }
      } else if (!isExclusao) {
        createOps.push(async () => {
          const novaLinha = await tx.linhaPdt.create({
            data: {
              unidadeId: item.unidadeId,
              codigoLinha: item.codigoItem,
              area: item.area,
              descricao: item.descricao,
              custeio: item.custeio,
              quantidade: item.quantidade,
              valorUnitario: item.valorUnitario,
              valorAtual: novoValor,
              ativa: true,
            },
          });

          await tx.itemRevisaoPdt.update({
            where: { id: item.id },
            data: {
              linhaPdtId: novaLinha.id,
            },
          });
        });
        incluidas += 1;
      }
    }

    if (historicosToCreate.length > 0) {
      await tx.historicoLinhaPdt.createMany({ data: historicosToCreate });
    }

    if (exclusionIds.length > 0) {
      await tx.linhaPdt.updateMany({
        where: { id: { in: exclusionIds } },
        data: { ativa: false, archivedAt: now },
      });
    }

    const CHUNK_SIZE = 8;
    for (let i = 0; i < updateOps.length; i += CHUNK_SIZE) {
      await Promise.all(updateOps.slice(i, i + CHUNK_SIZE).map((op) => op()));
    }
    for (let i = 0; i < createOps.length; i += CHUNK_SIZE) {
      await Promise.all(createOps.slice(i, i + CHUNK_SIZE).map((op) => op()));
    }

    if ((atualizarAditivoUnidades || novaVigenciaDate) && allRevisionUnitIds.length > 0) {
      await tx.unidade.updateMany({
        where: { id: { in: allRevisionUnitIds } },
        data: {
          ...(atualizarAditivoUnidades ? { aditivoAtual: revisao.aditivoAlvo } : {}),
          ...(novaVigenciaDate ? { vigenciaContratoGestao: novaVigenciaDate } : {}),
        },
      });
    }

    const concludedRevisao = await tx.revisaoPdt.update({
      where: { id: revisao.id },
      data: {
        statusRevisao: "CONCLUIDA",
        dataRetorno: revisao.dataRetorno ?? now,
      },
      include: {
        criadoPor: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    const resumo = {
      atualizadas,
      incluidas,
      excluidas,
      negadas,
      atualizarAditivoUnidades,
      unidadesAditivoAtualizadas: atualizarAditivoUnidades ? allRevisionUnitIds.length : 0,
      novaVigencia: novaVigenciaDate ? novaVigenciaDate.toISOString() : null,
      unidadesVigenciaAtualizadas: novaVigenciaDate ? allRevisionUnitIds.length : 0,
      backupFile: backupFilename,
    };

    await recordAuditLog(tx, {
      entityType: "REVISAO_PDT",
      entityId: revisao.id,
      revisaoId: revisao.id,
      action: "CONCLUDE_REVISION",
      user,
      before: {
        statusRevisao: revisao.statusRevisao,
      },
      after: {
        statusRevisao: concludedRevisao.statusRevisao,
        ...resumo,
      },
    });

    return { revisao: concludedRevisao, resumo };
  }, { timeout: 20000 });

  invalidateCacheTags(
    CACHE_TAGS.REVISOES,
    revisaoTag(id),
    CACHE_TAGS.LINHAS,
    CACHE_TAGS.UNIDADES
  );

  return NextResponse.json(result);
}
