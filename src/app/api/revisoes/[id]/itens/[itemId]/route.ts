import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, revisaoTag } from "@/lib/cache-tags";
import { roundCurrency } from "@/lib/format";
import { canEditOpenRevision, canRegisterReturn } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  hasAlterarNomenclatura,
  parseAlteracoesSolicitadas,
  RegisterItemReturnSchema,
  ResultadoRetornoSchema,
  UpdateItemRevisaoSchema,
} from "@/types/domain";
import {
  computeDiferencaSolicitada,
  computeQuantidadeValorProposto,
  ITEM_REVISAO_INCLUDE,
  readJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
  resolveAlteracaoSolicitadaInput,
  resolveImmutableLinhaAndVigente,
  resolveValorAprovado,
  serializeItemWithSinalizacoes,
  validateConditionalItemRequirements,
} from "../../../_helpers";

const ALLOWED_RETURN_FIELDS = new Set([
  "resultadoRetorno",
  "valorAprovado",
  "notaQuestionamento",
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { id, itemId } = await context.params;

  const [revisao, existing] = await Promise.all([
    prisma.revisaoPdt.findFirst({ where: { id, archivedAt: null } }),
    prisma.itemRevisaoPdt.findFirst({
      where: { id: itemId, revisaoId: id, archivedAt: null },
    }),
  ]);

  if (!revisao) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }
  if (!existing) {
    return NextResponse.json({ error: "Item da revisão não encontrado." }, { status: 404 });
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;
  const rawBody = bodyResult.data;

  // Comparison phase: request fields are locked; only return fields may be edited.
  if (revisao.statusRevisao === "EM_COMPARACAO") {
    if (!canRegisterReturn(user, revisao.statusRevisao)) {
      return NextResponse.json(
        { error: "Você não tem permissão para registrar retorno nesta revisão." },
        { status: 403 }
      );
    }

    const forbiddenKeys = Object.keys(rawBody).filter(
      (key) => !ALLOWED_RETURN_FIELDS.has(key)
    );
    if (forbiddenKeys.length > 0) {
      return NextResponse.json(
        {
          error:
            "A solicitação está travada após o envio. Em comparação, somente resultado do retorno, valor aprovado e nota de questionamento podem ser alterados.",
          camposBloqueados: forbiddenKeys,
        },
        { status: 409 }
      );
    }

    const parsed = RegisterItemReturnSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message ?? "Dados de retorno inválidos.";
      return NextResponse.json(
        { error: firstError, issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const nextValorAprovado = resolveValorAprovado({
      resultadoRetorno: data.resultadoRetorno,
      origemItem: existing.origemItem,
      alteracaoSolicitada: existing.alteracaoSolicitada,
      valorAprovado: data.valorAprovado,
      valorProposto: existing.valorProposto,
      valorVigente: existing.valorVigente,
      currentValorAprovado: existing.valorAprovado,
    });

    const updated = await prisma.$transaction(async (tx) => {
      const item = await tx.itemRevisaoPdt.update({
        where: { id: existing.id },
        data: {
          resultadoRetorno: data.resultadoRetorno,
          valorAprovado: nextValorAprovado,
          ...(data.notaQuestionamento !== undefined
            ? { notaQuestionamento: data.notaQuestionamento }
            : {}),
        },
        include: ITEM_REVISAO_INCLUDE,
      });

      await recordAuditLog(tx, {
        entityType: "ITEM_REVISAO_PDT",
        entityId: item.id,
        revisaoId: revisao.id,
        unidadeId: item.unidadeId,
        action: "REGISTER_RETURN",
        user,
        before: existing,
        after: item,
      });

      return item;
    });

    invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

    return NextResponse.json({ item: serializeItemWithSinalizacoes(updated) });
  }

  // Open revision phase: all item fields can be edited.
  if (!canEditOpenRevision(user, revisao.statusRevisao)) {
    return NextResponse.json(
      {
        error:
          "Revisão travada. Somente o Analista pode corrigir ou devolver após o envio.",
      },
      { status: 409 }
    );
  }

  const parsed = UpdateItemRevisaoSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados do item inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const targetUnidadeId = data.unidadeId ?? existing.unidadeId;

  if (data.unidadeId !== undefined && data.unidadeId !== existing.unidadeId) {
    const unidade = await prisma.unidade.findFirst({
      where: { id: data.unidadeId, archivedAt: null, ativa: true },
      select: { id: true },
    });
    if (!unidade) {
      return NextResponse.json(
        { error: "Unidade não encontrada ou inativa." },
        { status: 404 }
      );
    }
  }

  const nextOrigemItem = data.origemItem ?? existing.origemItem;
  const linhaResult = await resolveImmutableLinhaAndVigente({
    origemItem: nextOrigemItem,
    unidadeId: targetUnidadeId,
    requestedLinhaPdtId: data.linhaPdtId,
    existing,
  });
  if (linhaResult.errorResponse) return linhaResult.errorResponse;

  const { linhaPdtId: nextLinhaPdtId, valorVigente: nextValorVigente } = linhaResult;

  const hasAlteracaoInput =
    data.alteracoesSolicitadas !== undefined || data.alteracaoSolicitada !== undefined;
  const nextAlteracaoSolicitada = hasAlteracaoInput
    ? resolveAlteracaoSolicitadaInput({
        alteracoesSolicitadas: data.alteracoesSolicitadas,
        alteracaoSolicitada: data.alteracaoSolicitada,
      })
    : existing.alteracaoSolicitada;

  const alteracoes = parseAlteracoesSolicitadas(nextAlteracaoSolicitada);
  if (alteracoes.length === 0) {
    return NextResponse.json(
      { error: "Selecione ao menos uma alteração solicitada." },
      { status: 400 }
    );
  }

  const nextQuantidade =
    data.quantidade !== undefined ? data.quantidade : existing.quantidade;
  const nextValorUnitario =
    data.valorUnitario !== undefined
      ? data.valorUnitario === null
        ? null
        : roundCurrency(data.valorUnitario)
      : existing.valorUnitario;

  const nextJustificativa =
    data.justificativaTecnica !== undefined
      ? data.justificativaTecnica
      : existing.justificativaTecnica;
  const nextMemoria =
    data.memoriaCalculo !== undefined ? data.memoriaCalculo : existing.memoriaCalculo;
  const rawNovaNomenclatura =
    data.novaNomenclatura !== undefined
      ? data.novaNomenclatura
      : existing.novaNomenclatura;
  const nextNovaNomenclatura = hasAlterarNomenclatura(alteracoes)
    ? rawNovaNomenclatura?.trim() || null
    : null;

  const validationError = validateConditionalItemRequirements({
    alteracoes,
    justificativaTecnica: nextJustificativa,
    memoriaCalculo: nextMemoria,
    novaNomenclatura: nextNovaNomenclatura,
    origemItem: nextOrigemItem,
    quantidade: nextQuantidade,
    valorUnitario: nextValorUnitario,
  });
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const nextValorProposto = computeQuantidadeValorProposto({
    origemItem: nextOrigemItem,
    quantidade: nextQuantidade,
    valorUnitario: nextValorUnitario,
    valorProposto:
      data.valorProposto !== undefined ? data.valorProposto : existing.valorProposto,
  });

  const nextDiferenca = computeDiferencaSolicitada(nextValorVigente, nextValorProposto);

  const updatePayload: {
    unidadeId?: string;
    linhaPdtId?: string | null;
    origemItem?: string;
    codigoItem?: string | null;
    area?: string;
    custeio?: string;
    descricao?: string;
    novaNomenclatura?: string | null;
    quantidade?: number | null;
    valorUnitario?: number | null;
    valorVigente?: number | null;
    valorProposto?: number | null;
    diferencaSolicitada?: number | null;
    alteracaoSolicitada?: string;
    justificativaTecnica?: string | null;
    memoriaCalculo?: string | null;
    sinalizacoes?: string;
    resultadoRetorno?: string;
    valorAprovado?: number | null;
    notaQuestionamento?: string | null;
  } = {
    linhaPdtId: nextLinhaPdtId,
    valorVigente: nextValorVigente,
    quantidade: nextQuantidade,
    valorUnitario: nextValorUnitario,
    valorProposto: nextValorProposto,
    diferencaSolicitada: nextDiferenca,
    novaNomenclatura: nextNovaNomenclatura,
  };

  if (data.unidadeId !== undefined) updatePayload.unidadeId = data.unidadeId;
  if (data.origemItem !== undefined) updatePayload.origemItem = data.origemItem;
  if (data.codigoItem !== undefined) updatePayload.codigoItem = data.codigoItem;
  if (data.area !== undefined) updatePayload.area = data.area;
  // Custeio e Descrição são imutáveis ao editar um item da revisão.
  updatePayload.custeio = existing.custeio;
  updatePayload.descricao = existing.descricao;
  if (hasAlteracaoInput) {
    updatePayload.alteracaoSolicitada = nextAlteracaoSolicitada;
  }
  if (data.justificativaTecnica !== undefined) {
    updatePayload.justificativaTecnica = data.justificativaTecnica;
  }
  if (data.memoriaCalculo !== undefined) updatePayload.memoriaCalculo = data.memoriaCalculo;
  if (data.sinalizacoes !== undefined) {
    updatePayload.sinalizacoes = JSON.stringify(data.sinalizacoes);
  }
  if (data.notaQuestionamento !== undefined) {
    updatePayload.notaQuestionamento = data.notaQuestionamento;
  }

  const effectiveResultado =
    data.resultadoRetorno ??
    (ResultadoRetornoSchema.safeParse(existing.resultadoRetorno).data ?? "AGUARDANDO");

  if (data.resultadoRetorno !== undefined) {
    updatePayload.resultadoRetorno = data.resultadoRetorno;
  }

  if (
    data.resultadoRetorno !== undefined ||
    data.valorAprovado !== undefined ||
    (effectiveResultado === "NEGADO" &&
      (nextOrigemItem !== existing.origemItem || nextValorVigente !== existing.valorVigente)) ||
    (effectiveResultado === "APROVADO_INTEGRAL" &&
      (nextAlteracaoSolicitada !== existing.alteracaoSolicitada ||
        nextValorProposto !== existing.valorProposto ||
        nextValorVigente !== existing.valorVigente))
  ) {
    updatePayload.valorAprovado = resolveValorAprovado({
      resultadoRetorno: effectiveResultado,
      origemItem: nextOrigemItem,
      alteracaoSolicitada: nextAlteracaoSolicitada,
      valorAprovado: data.valorAprovado,
      valorProposto: nextValorProposto,
      valorVigente: nextValorVigente,
      currentValorAprovado: existing.valorAprovado,
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const item = await tx.itemRevisaoPdt.update({
      where: { id: existing.id },
      data: updatePayload,
      include: ITEM_REVISAO_INCLUDE,
    });

    await recordAuditLog(tx, {
      entityType: "ITEM_REVISAO_PDT",
      entityId: item.id,
      revisaoId: revisao.id,
      unidadeId: item.unidadeId,
      action: "UPDATE",
      user,
      before: existing,
      after: item,
    });

    return item;
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json({ item: serializeItemWithSinalizacoes(updated) });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { id, itemId } = await context.params;

  const [revisao, existing] = await Promise.all([
    prisma.revisaoPdt.findFirst({ where: { id, archivedAt: null } }),
    prisma.itemRevisaoPdt.findFirst({
      where: { id: itemId, revisaoId: id, archivedAt: null },
    }),
  ]);

  if (!revisao) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }
  if (!existing) {
    return NextResponse.json({ error: "Item da revisão não encontrado." }, { status: 404 });
  }

  if (revisao.statusRevisao === "EM_COMPARACAO") {
    return NextResponse.json(
      { error: "Não é possível remover itens com a revisão em comparação." },
      { status: 409 }
    );
  }

  if (!canEditOpenRevision(user, revisao.statusRevisao)) {
    return NextResponse.json(
      {
        error:
          "Revisão travada. Somente o Analista pode corrigir ou devolver após o envio.",
      },
      { status: 409 }
    );
  }

  const archivedAt = new Date();
  await prisma.$transaction(async (tx) => {
    const archived = await tx.itemRevisaoPdt.update({
      where: { id: existing.id },
      data: { archivedAt },
    });

    await recordAuditLog(tx, {
      entityType: "ITEM_REVISAO_PDT",
      entityId: existing.id,
      revisaoId: revisao.id,
      unidadeId: existing.unidadeId,
      action: "ARCHIVE",
      user,
      before: existing,
      after: archived,
    });
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json({ ok: true, id: itemId, archivedAt });
}
