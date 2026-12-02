import { NextResponse } from "next/server";
import {
  canEditOpenRevision,
  canEditRevisionHeader,
  isRevisaoSetor,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { computeRevisaoSla } from "@/lib/sla-revisao";
import { UpdateRevisaoSchema } from "@/types/domain";
import {
  compareItensRevisao,
  computeRevisaoTotais,
  ITEM_REVISAO_INCLUDE,
  parseRevisaoDateUpdates,
  readJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
  serializeItemWithSinalizacoes,
} from "../_helpers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;

  const revisao = await prisma.revisaoPdt.findFirst({
    where: { id, archivedAt: null },
    include: {
      criadoPor: {
        select: { id: true, name: true, email: true, role: true },
      },
      itens: {
        where: { archivedAt: null },
        orderBy: [
          { unidade: { nome: "asc" } },
          { codigoItem: "asc" },
          { descricao: "asc" },
        ],
        include: ITEM_REVISAO_INCLUDE,
      },
    },
  });

  if (!revisao) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  const [unidadesDoContratoRaw, auditLogs] = await Promise.all([
    prisma.unidade.findMany({
      where: {
        contratoGestao: revisao.contratoGestao,
        archivedAt: null,
        ativa: true,
      },
      orderBy: { nome: "asc" },
      select: {
        id: true,
        nome: true,
        categoria: true,
        contratoGestao: true,
        aditivoAtual: true,
        vigenciaContratoGestao: true,
        linhas: {
          where: { archivedAt: null, ativa: true },
          orderBy: [{ codigoLinha: "asc" }, { descricao: "asc" }],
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
            statusContratoAtual: true,
            tipoContratoAtual: true,
            processoSeiContratacao: true,
            fornecedorNome: true,
            observacao: true,
          },
        },
        fatosRelevantes: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: {
            id: true,
            unidadeId: true,
            descricao: true,
            userId: true,
            userName: true,
            userRole: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    }),
    prisma.auditLog.findMany({
      where: { revisaoId: id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const unidadesDoContrato = [...unidadesDoContratoRaw].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR")
  );

  const totalItensRevisao = revisao.itens.length;
  const itensParaCorrecao = revisao.itens.filter((item) => item.precisaCorrecao);
  const itensParaCorrecaoCount = itensParaCorrecao.length;

  const itensVisiveis =
    isRevisaoSetor(auth.user) &&
    revisao.statusRevisao === "DEVOLVIDA_SETOR" &&
    itensParaCorrecaoCount > 0
      ? itensParaCorrecao
      : revisao.itens;

  const itensEnriquecidos = [...itensVisiveis]
    .sort(compareItensRevisao)
    .map((item) => serializeItemWithSinalizacoes(item));
  const { totais } = computeRevisaoTotais(itensVisiveis);

  const { itens: _itensOmitted, ...revisaoHeader } = revisao;
  void _itensOmitted;

  return NextResponse.json({
    revisao: revisaoHeader,
    itens: itensEnriquecidos,
    unidadesDoContrato,
    totais,
    auditLogs,
    sla: computeRevisaoSla(revisaoHeader),
    totalItensRevisao,
    itensParaCorrecaoCount,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { id } = await context.params;
  const existing = await prisma.revisaoPdt.findFirst({
    where: { id, archivedAt: null },
  });

  if (!existing) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  if (!canEditOpenRevision(user, existing.statusRevisao)) {
    return NextResponse.json(
      { error: "Revisão travada. Somente o Analista pode corrigir ou devolver após o envio." },
      { status: 409 }
    );
  }

  if (!canEditRevisionHeader(user, existing.statusRevisao)) {
    return NextResponse.json(
      {
        error:
          "Acesso restrito: apenas Analista Administrativo ou Diretor podem editar o cabeçalho da revisão.",
      },
      { status: 403 }
    );
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = UpdateRevisaoSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const dateParseResult = parseRevisaoDateUpdates(data);
  if (dateParseResult.error) {
    return NextResponse.json({ error: dateParseResult.error }, { status: 400 });
  }

  const updateData: {
    tituloReferencia?: string;
    processoSei?: string;
    contratoGestao?: string;
    aditivoAlvo?: string;
    tipoCusteio?: string | null;
    observacaoGeral?: string | null;
    dataChegada?: Date | null;
    dataEnvio?: Date | null;
    prazoRespostaSei?: Date | null;
    dataEnvioCorrecao?: Date | null;
    dataRetornoCorrecao?: Date | null;
    dataEnvioGcg?: Date | null;
    dataRetorno?: Date | null;
  } = {
    ...dateParseResult.updates,
  };

  if (data.tituloReferencia !== undefined) updateData.tituloReferencia = data.tituloReferencia;
  if (data.processoSei !== undefined) updateData.processoSei = data.processoSei;
  if (data.contratoGestao !== undefined) updateData.contratoGestao = data.contratoGestao;
  if (data.aditivoAlvo !== undefined) updateData.aditivoAlvo = data.aditivoAlvo;
  if (data.tipoCusteio !== undefined) updateData.tipoCusteio = data.tipoCusteio;
  if (data.observacaoGeral !== undefined) updateData.observacaoGeral = data.observacaoGeral;

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json(
      { error: "Nenhum campo válido enviado para atualização." },
      { status: 400 }
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const revisao = await tx.revisaoPdt.update({
      where: { id },
      data: updateData,
      include: {
        criadoPor: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    await recordAuditLog(tx, {
      entityType: "REVISAO_PDT",
      entityId: id,
      revisaoId: id,
      action: "UPDATE",
      user,
      before: existing,
      after: revisao,
    });

    return revisao;
  });

  return NextResponse.json({ revisao: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { id } = await context.params;
  const existing = await prisma.revisaoPdt.findFirst({
    where: { id, archivedAt: null },
  });

  if (!existing) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  const canArchive =
    existing.statusRevisao === "EM_ELABORACAO" || user.role === "ANALISTA";

  if (!canArchive) {
    return NextResponse.json(
      {
        error:
          "Apenas revisões em elaboração podem ser arquivadas por este perfil. Solicite ao Analista.",
      },
      { status: 409 }
    );
  }

  const archivedAt = new Date();
  await prisma.$transaction(async (tx) => {
    const archived = await tx.revisaoPdt.update({
      where: { id },
      data: { archivedAt },
    });

    await recordAuditLog(tx, {
      entityType: "REVISAO_PDT",
      entityId: id,
      revisaoId: id,
      action: "ARCHIVE",
      user,
      before: existing,
      after: archived,
    });
  });

  return NextResponse.json({ ok: true, id, archivedAt });
}
