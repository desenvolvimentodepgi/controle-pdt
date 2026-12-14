import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, revisaoTag } from "@/lib/cache-tags";
import { roundCurrency } from "@/lib/format";
import { canEditOpenRevision } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  CreateItemRevisaoSchema,
  hasAlterarNomenclatura,
  parseAlteracoesSolicitadas,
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
  serializeItemWithSinalizacoes,
  validateConditionalItemRequirements,
} from "../../_helpers";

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
  });

  if (!revisao) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  if (!canEditOpenRevision(user, revisao.statusRevisao)) {
    return NextResponse.json(
      { error: "Revisão travada. Somente revisões abertas podem receber novos itens." },
      { status: 409 }
    );
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = CreateItemRevisaoSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados do item inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;

  const alteracaoSolicitada = resolveAlteracaoSolicitadaInput({
    alteracoesSolicitadas: data.alteracoesSolicitadas,
    alteracaoSolicitada: data.alteracaoSolicitada,
  });
  const alteracoes = parseAlteracoesSolicitadas(alteracaoSolicitada);
  if (alteracoes.length === 0) {
    return NextResponse.json(
      { error: "Selecione ao menos uma alteração solicitada." },
      { status: 400 }
    );
  }

  const unidade = await prisma.unidade.findFirst({
    where: { id: data.unidadeId, archivedAt: null, ativa: true },
    select: { id: true, nome: true, contratoGestao: true },
  });

  if (!unidade) {
    return NextResponse.json(
      { error: "Unidade não encontrada ou inativa." },
      { status: 404 }
    );
  }

  const linhaResult = await resolveImmutableLinhaAndVigente({
    origemItem: data.origemItem,
    unidadeId: unidade.id,
    requestedLinhaPdtId: data.linhaPdtId,
  });
  if (linhaResult.errorResponse) return linhaResult.errorResponse;

  const { linhaPdtId, valorVigente, codigoLinha } = linhaResult;
  const codigoItem: string | null =
    data.codigoItem !== undefined ? data.codigoItem : (codigoLinha ?? null);

  const quantidade = data.quantidade ?? null;
  const valorUnitario =
    data.valorUnitario !== undefined && data.valorUnitario !== null
      ? roundCurrency(data.valorUnitario)
      : null;

  const novaNomenclatura = hasAlterarNomenclatura(alteracoes)
    ? data.novaNomenclatura?.trim() || null
    : null;

  const validationError = validateConditionalItemRequirements({
    alteracoes,
    justificativaTecnica: data.justificativaTecnica,
    memoriaCalculo: data.memoriaCalculo,
    novaNomenclatura,
    origemItem: data.origemItem,
    quantidade,
    valorUnitario,
  });
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const valorProposto = computeQuantidadeValorProposto({
    origemItem: data.origemItem,
    quantidade,
    valorUnitario,
    valorProposto: data.valorProposto,
  });
  const diferencaSolicitada = computeDiferencaSolicitada(valorVigente, valorProposto);

  const created = await prisma.$transaction(async (tx) => {
    const item = await tx.itemRevisaoPdt.create({
      data: {
        revisaoId: revisao.id,
        unidadeId: unidade.id,
        linhaPdtId,
        origemItem: data.origemItem,
        codigoItem,
        area: data.area,
        custeio: data.custeio,
        descricao: data.descricao,
        novaNomenclatura,
        quantidade,
        valorUnitario,
        valorVigente,
        valorProposto,
        diferencaSolicitada,
        alteracaoSolicitada,
        justificativaTecnica: data.justificativaTecnica ?? null,
        memoriaCalculo: data.memoriaCalculo ?? null,
        sinalizacoes: JSON.stringify(data.sinalizacoes),
        resultadoRetorno: "AGUARDANDO",
      },
      include: ITEM_REVISAO_INCLUDE,
    });

    await recordAuditLog(tx, {
      entityType: "ITEM_REVISAO_PDT",
      entityId: item.id,
      revisaoId: revisao.id,
      unidadeId: unidade.id,
      action: "CREATE",
      user,
      after: item,
    });

    return item;
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json(
    { item: serializeItemWithSinalizacoes(created) },
    { status: 201 }
  );
}
