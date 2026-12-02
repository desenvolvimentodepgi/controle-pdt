import { NextResponse } from "next/server";
import { z } from "zod";
import { roundCurrency } from "@/lib/format";
import { canPostLockCorrectOrReturn } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  parseAlteracoesSolicitadas,
  PostLockActionSchema,
  ResultadoRetornoSchema,
  UpdateItemRevisaoSchema,
  UpdateRevisaoSchema,
} from "@/types/domain";
import {
  computeDiferencaSolicitada,
  computeQuantidadeValorProposto,
  ITEM_REVISAO_INCLUDE,
  parseOptionalDateInput,
  readJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
  resolveAlteracaoSolicitadaInput,
  resolveImmutableLinhaAndVigente,
  resolveValorAprovado,
  serializeItemWithSinalizacoes,
} from "../../_helpers";

const PostLockCorrigirSchema = PostLockActionSchema.extend({
  cabecalho: UpdateRevisaoSchema.optional(),
  item: z
    .object({
      id: z.string().trim().min(1, "ID do item obrigatório."),
      data: UpdateItemRevisaoSchema,
    })
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  if (user.role !== "ANALISTA") {
    return NextResponse.json(
      {
        error:
          "Acesso restrito: apenas o Analista Administrativo pode realizar correções pós-finalização.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existingRevisao = await prisma.revisaoPdt.findFirst({
    where: { id, archivedAt: null },
  });

  if (!existingRevisao) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  if (existingRevisao.statusRevisao === "CONCLUIDA") {
    return NextResponse.json(
      { error: "Revisão já concluída não permite mais correções." },
      { status: 409 }
    );
  }

  if (!canPostLockCorrectOrReturn(user, existingRevisao.statusRevisao)) {
    return NextResponse.json(
      {
        error:
          "Esta revisão está aberta para edição comum. A correção pós-finalização se aplica apenas após o envio (Aguardando Resposta ou Em Comparação).",
      },
      { status: 409 }
    );
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = PostLockCorrigirSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados de correção inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { motivo, cabecalho, item } = parsed.data;

  const cabecalhoUpdateData: {
    tituloReferencia?: string;
    processoSei?: string;
    contratoGestao?: string;
    aditivoAlvo?: string;
    tipoCusteio?: string | null;
    observacaoGeral?: string | null;
    dataChegada?: Date | null;
    dataEnvio?: Date | null;
    dataRetorno?: Date | null;
  } = {};

  if (cabecalho) {
    const chegadaResult = parseOptionalDateInput(cabecalho.dataChegada, "Data de chegada");
    if (chegadaResult.error) {
      return NextResponse.json({ error: chegadaResult.error }, { status: 400 });
    }
    const envioResult = parseOptionalDateInput(cabecalho.dataEnvio, "Data de envio");
    if (envioResult.error) {
      return NextResponse.json({ error: envioResult.error }, { status: 400 });
    }
    const retornoResult = parseOptionalDateInput(cabecalho.dataRetorno, "Data de retorno");
    if (retornoResult.error) {
      return NextResponse.json({ error: retornoResult.error }, { status: 400 });
    }

    if (cabecalho.tituloReferencia !== undefined) {
      cabecalhoUpdateData.tituloReferencia = cabecalho.tituloReferencia;
    }
    if (cabecalho.processoSei !== undefined) {
      cabecalhoUpdateData.processoSei = cabecalho.processoSei;
    }
    if (cabecalho.contratoGestao !== undefined) {
      cabecalhoUpdateData.contratoGestao = cabecalho.contratoGestao;
    }
    if (cabecalho.aditivoAlvo !== undefined) {
      cabecalhoUpdateData.aditivoAlvo = cabecalho.aditivoAlvo;
    }
    if (cabecalho.tipoCusteio !== undefined) {
      cabecalhoUpdateData.tipoCusteio = cabecalho.tipoCusteio;
    }
    if (cabecalho.observacaoGeral !== undefined) {
      cabecalhoUpdateData.observacaoGeral = cabecalho.observacaoGeral;
    }
    if (chegadaResult.provided) {
      cabecalhoUpdateData.dataChegada = chegadaResult.date ?? null;
    }
    if (envioResult.provided) {
      cabecalhoUpdateData.dataEnvio = envioResult.date ?? null;
    }
    if (retornoResult.provided) {
      cabecalhoUpdateData.dataRetorno = retornoResult.date ?? null;
    }
  }

  let existingItem: Awaited<ReturnType<typeof prisma.itemRevisaoPdt.findFirst>> = null;
  let itemUpdateData: Record<string, unknown> | null = null;

  if (item) {
    existingItem = await prisma.itemRevisaoPdt.findFirst({
      where: { id: item.id, revisaoId: id, archivedAt: null },
    });

    if (!existingItem) {
      return NextResponse.json(
        { error: "Item da revisão não encontrado." },
        { status: 404 }
      );
    }

    const itemInput = item.data;
    const targetUnidadeId = itemInput.unidadeId ?? existingItem.unidadeId;

    if (itemInput.unidadeId !== undefined && itemInput.unidadeId !== existingItem.unidadeId) {
      const unidade = await prisma.unidade.findFirst({
        where: { id: itemInput.unidadeId, archivedAt: null, ativa: true },
        select: { id: true },
      });
      if (!unidade) {
        return NextResponse.json(
          { error: "Unidade informada não encontrada ou inativa." },
          { status: 404 }
        );
      }
    }

    const nextOrigemItem = itemInput.origemItem ?? existingItem.origemItem;
    const linhaResult = await resolveImmutableLinhaAndVigente({
      origemItem: nextOrigemItem,
      unidadeId: targetUnidadeId,
      requestedLinhaPdtId: itemInput.linhaPdtId,
      existing: existingItem,
    });
    if (linhaResult.errorResponse) return linhaResult.errorResponse;

    const { linhaPdtId: nextLinhaPdtId, valorVigente: nextValorVigente } = linhaResult;

    const hasAlteracaoInput =
      itemInput.alteracoesSolicitadas !== undefined ||
      itemInput.alteracaoSolicitada !== undefined;
    const nextAlteracaoSolicitada = hasAlteracaoInput
      ? resolveAlteracaoSolicitadaInput({
          alteracoesSolicitadas: itemInput.alteracoesSolicitadas,
          alteracaoSolicitada: itemInput.alteracaoSolicitada,
        })
      : existingItem.alteracaoSolicitada;

    if (parseAlteracoesSolicitadas(nextAlteracaoSolicitada).length === 0) {
      return NextResponse.json(
        { error: "Selecione ao menos uma alteração solicitada." },
        { status: 400 }
      );
    }

    const nextQuantidade =
      itemInput.quantidade !== undefined ? itemInput.quantidade : existingItem.quantidade;
    const nextValorUnitario =
      itemInput.valorUnitario !== undefined
        ? itemInput.valorUnitario === null
          ? null
          : roundCurrency(itemInput.valorUnitario)
        : existingItem.valorUnitario;

    const nextValorProposto = computeQuantidadeValorProposto({
      origemItem: nextOrigemItem,
      quantidade: nextQuantidade,
      valorUnitario: nextValorUnitario,
      valorProposto:
        itemInput.valorProposto !== undefined
          ? itemInput.valorProposto
          : existingItem.valorProposto,
    });

    const nextDiferenca = computeDiferencaSolicitada(nextValorVigente, nextValorProposto);

    const payload: Record<string, unknown> = {};
    if (itemInput.unidadeId !== undefined) payload.unidadeId = itemInput.unidadeId;
    if (nextLinhaPdtId !== existingItem.linhaPdtId) payload.linhaPdtId = nextLinhaPdtId;
    if (itemInput.origemItem !== undefined) payload.origemItem = itemInput.origemItem;
    if (itemInput.codigoItem !== undefined) payload.codigoItem = itemInput.codigoItem;
    if (itemInput.area !== undefined) payload.area = itemInput.area;
    if (itemInput.custeio !== undefined) payload.custeio = itemInput.custeio;
    if (itemInput.descricao !== undefined) payload.descricao = itemInput.descricao;
    if (itemInput.quantidade !== undefined) payload.quantidade = nextQuantidade;
    if (itemInput.valorUnitario !== undefined) payload.valorUnitario = nextValorUnitario;
    if (nextValorVigente !== existingItem.valorVigente) {
      payload.valorVigente = nextValorVigente;
    }
    if (
      itemInput.valorProposto !== undefined ||
      itemInput.quantidade !== undefined ||
      itemInput.valorUnitario !== undefined ||
      nextValorProposto !== existingItem.valorProposto
    ) {
      payload.valorProposto = nextValorProposto;
    }
    if (payload.valorVigente !== undefined || payload.valorProposto !== undefined) {
      payload.diferencaSolicitada = nextDiferenca;
    }
    if (hasAlteracaoInput) {
      payload.alteracaoSolicitada = nextAlteracaoSolicitada;
    }
    if (itemInput.justificativaTecnica !== undefined) {
      payload.justificativaTecnica = itemInput.justificativaTecnica;
    }
    if (itemInput.memoriaCalculo !== undefined) {
      payload.memoriaCalculo = itemInput.memoriaCalculo;
    }
    if (itemInput.sinalizacoes !== undefined) {
      payload.sinalizacoes = JSON.stringify(itemInput.sinalizacoes);
    }
    if (itemInput.notaQuestionamento !== undefined) {
      payload.notaQuestionamento = itemInput.notaQuestionamento;
    }

    const effectiveResultado =
      itemInput.resultadoRetorno ??
      (ResultadoRetornoSchema.safeParse(existingItem.resultadoRetorno).data ?? "AGUARDANDO");

    if (itemInput.resultadoRetorno !== undefined) {
      payload.resultadoRetorno = itemInput.resultadoRetorno;
    }

    if (
      itemInput.resultadoRetorno !== undefined ||
      itemInput.valorAprovado !== undefined ||
      (effectiveResultado === "NEGADO" &&
        (nextOrigemItem !== existingItem.origemItem ||
          nextValorVigente !== existingItem.valorVigente)) ||
      (effectiveResultado === "APROVADO_INTEGRAL" &&
        (nextAlteracaoSolicitada !== existingItem.alteracaoSolicitada ||
          nextValorProposto !== existingItem.valorProposto ||
          nextValorVigente !== existingItem.valorVigente))
    ) {
      payload.valorAprovado = resolveValorAprovado({
        resultadoRetorno: effectiveResultado,
        origemItem: nextOrigemItem,
        alteracaoSolicitada: nextAlteracaoSolicitada,
        valorAprovado: itemInput.valorAprovado,
        valorProposto: nextValorProposto,
        valorVigente: nextValorVigente,
        currentValorAprovado: existingItem.valorAprovado,
      });
    }

    if (Object.keys(payload).length > 0) {
      itemUpdateData = payload;
    }
  }

  const hasCabecalhoChanges = Object.keys(cabecalhoUpdateData).length > 0;
  const hasItemChanges = itemUpdateData !== null && existingItem !== null;

  if (!hasCabecalhoChanges && !hasItemChanges) {
    return NextResponse.json(
      { error: "Informe ao menos um campo de cabeçalho ou de item para corrigir." },
      { status: 400 }
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    let updatedRevisao = existingRevisao;
    if (hasCabecalhoChanges) {
      updatedRevisao = await tx.revisaoPdt.update({
        where: { id },
        data: cabecalhoUpdateData,
      });

      await recordAuditLog(tx, {
        entityType: "REVISAO_PDT",
        entityId: id,
        revisaoId: id,
        action: "POST_LOCK_CORRECTION",
        motivo,
        user,
        before: existingRevisao,
        after: updatedRevisao,
      });
    }

    let updatedItem = null;
    if (hasItemChanges && existingItem && itemUpdateData) {
      updatedItem = await tx.itemRevisaoPdt.update({
        where: { id: existingItem.id },
        data: itemUpdateData,
        include: ITEM_REVISAO_INCLUDE,
      });

      await recordAuditLog(tx, {
        entityType: "ITEM_REVISAO_PDT",
        entityId: existingItem.id,
        revisaoId: id,
        unidadeId: updatedItem.unidadeId,
        action: "POST_LOCK_CORRECTION",
        motivo,
        user,
        before: existingItem,
        after: updatedItem,
      });
    }

    return {
      revisao: updatedRevisao,
      item: updatedItem ? serializeItemWithSinalizacoes(updatedItem) : null,
    };
  });

  return NextResponse.json(result);
}
