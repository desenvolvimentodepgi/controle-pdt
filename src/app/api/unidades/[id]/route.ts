import { NextResponse } from "next/server";
import { parseDateBR, parseSinalizacoes, roundCurrency } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { situacaoContratualLinhas } from "@/lib/contratos/consultas";
import { computeRevisaoSla } from "@/lib/sla-revisao";
import { UpdateUnidadeSchema } from "@/types/domain";
import {
  parseJsonBody,
  parseOptionalJsonBody,
  requireActiveUser,
} from "../../auth/_session";
import { computeEffectiveApprovedValue } from "../../revisoes/_helpers";
import { compareLinhas, computeLinhaTotals } from "../_helpers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;

  const unidade = await prisma.unidade.findUnique({
    where: { id },
  });

  if (!unidade) {
    return NextResponse.json(
      { error: "Unidade não encontrada." },
      { status: 404 }
    );
  }

  const [linhasRaw, historicos, revisoesRaw, fatosRelevantes] = await Promise.all([
    prisma.linhaPdt.findMany({
      where: { unidadeId: id, archivedAt: null },
    }),
    prisma.historicoLinhaPdt.findMany({
      where: { unidadeId: id },
      orderBy: { dataArquivamento: "desc" },
      include: {
        revisao: {
          select: {
            id: true,
            tituloReferencia: true,
            processoSei: true,
          },
        },
        linhaPdt: {
          select: {
            id: true,
            codigoLinha: true,
            area: true,
            descricao: true,
            ativa: true,
          },
        },
      },
    }),
    prisma.revisaoPdt.findMany({
      where: {
        archivedAt: null,
        itens: {
          some: {
            unidadeId: id,
            archivedAt: null,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        itens: {
          where: {
            unidadeId: id,
            archivedAt: null,
          },
        },
      },
    }),
    prisma.fatoRelevanteUnidade.findMany({
      where: { unidadeId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
  ]);

  const linhas = [...linhasRaw].sort(compareLinhas);
  const totals = computeLinhaTotals(linhas);
  const situacoes = contratosHabilitados ? await situacaoContratualLinhas(linhas) : null;

  const revisoes = revisoesRaw.map((rev) => {
    const sortedItems = [...rev.itens].sort((a, b) => {
      const codeA = a.codigoItem?.trim() ?? "";
      const codeB = b.codigoItem?.trim() ?? "";
      if (codeA && !codeB) return -1;
      if (!codeA && codeB) return 1;
      if (codeA && codeB) {
        const cmp = codeA.localeCompare(codeB, "pt-BR", { numeric: true });
        if (cmp !== 0) return cmp;
      }
      return a.descricao.localeCompare(b.descricao, "pt-BR");
    });

    let totalVigente = 0;
    let totalProposto = 0;
    let totalAprovado = 0;
    let aguardandoCount = 0;
    let aprovadosIntegralCount = 0;
    let aprovadosParcialCount = 0;
    let negadosCount = 0;

    const itens = sortedItems.map((item) => {
      const valorVigente = item.valorVigente ?? null;
      const valorProposto = item.valorProposto ?? null;
      const diferencaSolicitada =
        item.diferencaSolicitada ??
        (valorProposto !== null || valorVigente !== null
          ? roundCurrency((valorProposto ?? 0) - (valorVigente ?? 0))
          : null);

      if (item.resultadoRetorno === "AGUARDANDO") aguardandoCount += 1;
      else if (item.resultadoRetorno === "APROVADO_INTEGRAL")
        aprovadosIntegralCount += 1;
      else if (item.resultadoRetorno === "APROVADO_PARCIAL")
        aprovadosParcialCount += 1;
      else if (item.resultadoRetorno === "NEGADO") negadosCount += 1;

      totalVigente += valorVigente ?? 0;
      totalProposto += valorProposto ?? 0;

      const effectiveApprovedValue = computeEffectiveApprovedValue({
        origemItem: item.origemItem,
        alteracaoSolicitada: item.alteracaoSolicitada,
        resultadoRetorno: item.resultadoRetorno,
        valorVigente,
        valorProposto,
        valorAprovado: item.valorAprovado ?? null,
      });

      if (effectiveApprovedValue !== null) {
        totalAprovado += effectiveApprovedValue;
      }

      const diferencaAprovada =
        effectiveApprovedValue !== null
          ? roundCurrency(effectiveApprovedValue - (valorVigente ?? 0))
          : null;

      return {
        ...item,
        diferencaSolicitada,
        diferencaAprovada,
        sinalizacoesParsed: parseSinalizacoes(item.sinalizacoes),
      };
    });

    const roundedVigente = roundCurrency(totalVigente);
    const roundedProposto = roundCurrency(totalProposto);
    const roundedAprovado = roundCurrency(totalAprovado);

    return {
      id: rev.id,
      tituloReferencia: rev.tituloReferencia,
      processoSei: rev.processoSei,
      contratoGestao: rev.contratoGestao,
      aditivoAlvo: rev.aditivoAlvo,
      tipoCusteio: rev.tipoCusteio,
      statusRevisao: rev.statusRevisao,
      dataChegada: rev.dataChegada,
      dataCriacao: rev.dataCriacao,
      dataEnvio: rev.dataEnvio,
      prazoRespostaSei: rev.prazoRespostaSei,
      dataEnvioCorrecao: rev.dataEnvioCorrecao,
      dataRetornoCorrecao: rev.dataRetornoCorrecao,
      dataEnvioGcg: rev.dataEnvioGcg,
      dataRetorno: rev.dataRetorno,
      observacaoGeral: rev.observacaoGeral,
      createdAt: rev.createdAt,
      updatedAt: rev.updatedAt,
      itens,
      sla: computeRevisaoSla(rev),
      comparativo: {
        totalItens: itens.length,
        totalVigente: roundedVigente,
        totalProposto: roundedProposto,
        diferencaSolicitada: roundCurrency(roundedProposto - roundedVigente),
        totalAprovado: roundedAprovado,
        diferencaAprovada: roundCurrency(roundedAprovado - roundedVigente),
        aguardandoCount,
        aprovadosIntegralCount,
        aprovadosParcialCount,
        negadosCount,
      },
    };
  });

  const revisaoIds = revisoes.map((r) => r.id);
  const auditLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { unidadeId: id },
        { entityId: id },
        ...(revisaoIds.length > 0 ? [{ revisaoId: { in: revisaoIds } }] : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const latestRevision = revisoes[0] ?? null;
  const valorRegularAnual = roundCurrency(totals.valorRegular * 12);
  const valorTotalAnualizado = roundCurrency(
    valorRegularAnual + totals.valorInvestimento
  );

  return NextResponse.json(
    {
      unidade: {
        ...unidade,
        totalLinhas: totals.totalLinhas,
        valorTotalVigente: totals.valorTotalVigente,
        valorRegular: totals.valorRegular,
        valorRegularAnual,
        valorInvestimento: totals.valorInvestimento,
        valorTotalAnualizado,
        statusRevisaoMaisRecente: latestRevision?.statusRevisao ?? null,
        ultimaRevisaoId: latestRevision?.id ?? null,
        ultimaRevisaoTitulo: latestRevision?.tituloReferencia ?? null,
      },
      linhas: situacoes ? linhas.map((linha) => ({ ...linha, contratacao: situacoes.get(linha.id) })) : linhas,
      historicos,
      revisoes,
      fatosRelevantes,
      auditLogs,
    },
    { status: 200 }
  );
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageUnit(auth.user)) {
    return NextResponse.json(
      { error: "Você não tem permissão para editar unidades." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.unidade.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json(
      { error: "Unidade não encontrada." },
      { status: 404 }
    );
  }

  const body = await parseJsonBody(request);
  if (body === null) {
    return NextResponse.json(
      { error: "Corpo da requisição JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = UpdateUnidadeSchema.safeParse(body);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message ?? "Dados de atualização inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.issues },
      { status: 400 }
    );
  }

  let vigenciaDate: Date | undefined;
  if (parsed.data.vigenciaContratoGestao !== undefined) {
    const parsedDate = parseDateBR(parsed.data.vigenciaContratoGestao);
    if (!parsedDate) {
      return NextResponse.json(
        {
          error:
            "Data de vigência do contrato de gestão inválida. Use DD/MM/AAAA ou AAAA-MM-DD.",
        },
        { status: 400 }
      );
    }
    vigenciaDate = parsedDate;
  }

  if (parsed.data.nome && parsed.data.nome !== existing.nome) {
    const duplicate = await prisma.unidade.findUnique({
      where: { nome: parsed.data.nome },
      select: { id: true },
    });
    if (duplicate && duplicate.id !== id) {
      return NextResponse.json(
        { error: "Já existe outra unidade cadastrada com este nome." },
        { status: 409 }
      );
    }
  }

  const updateData: {
    nome?: string;
    categoria?: string;
    contratoGestao?: string;
    aditivoAtual?: string;
    vigenciaContratoGestao?: Date;
    ativa?: boolean;
    archivedAt?: Date | null;
  } = {};

  if (parsed.data.nome !== undefined) updateData.nome = parsed.data.nome;
  if (parsed.data.categoria !== undefined)
    updateData.categoria = parsed.data.categoria;
  if (parsed.data.contratoGestao !== undefined)
    updateData.contratoGestao = parsed.data.contratoGestao;
  if (parsed.data.aditivoAtual !== undefined)
    updateData.aditivoAtual = parsed.data.aditivoAtual;
  if (vigenciaDate !== undefined)
    updateData.vigenciaContratoGestao = vigenciaDate;
  if (parsed.data.ativa !== undefined) {
    updateData.ativa = parsed.data.ativa;
    updateData.archivedAt = parsed.data.ativa ? null : new Date();
  }

  const hasNonStatusFieldChange =
    parsed.data.nome !== undefined ||
    parsed.data.categoria !== undefined ||
    parsed.data.contratoGestao !== undefined ||
    parsed.data.aditivoAtual !== undefined ||
    vigenciaDate !== undefined;

  let auditAction: "UPDATE" | "ARCHIVE" | "RESTORE" = "UPDATE";
  if (!hasNonStatusFieldChange && parsed.data.ativa !== undefined) {
    if (!parsed.data.ativa && existing.ativa) {
      auditAction = "ARCHIVE";
    } else if (parsed.data.ativa && !existing.ativa) {
      auditAction = "RESTORE";
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const unidade = await tx.unidade.update({
      where: { id },
      data: updateData,
    });

    await tx.auditLog.create({
      data: {
        entityType: "UNIDADE",
        entityId: id,
        unidadeId: id,
        action: auditAction,
        beforeJson: JSON.stringify(existing),
        afterJson: JSON.stringify(unidade),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return unidade;
  });

  return NextResponse.json({ unidade: updated }, { status: 200 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageUnit(auth.user)) {
    return NextResponse.json(
      { error: "Você não tem permissão para arquivar unidades." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.unidade.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json(
      { error: "Unidade não encontrada." },
      { status: 404 }
    );
  }

  if (existing.archivedAt !== null && !existing.ativa) {
    return NextResponse.json(
      { error: "Esta unidade já está arquivada." },
      { status: 400 }
    );
  }

  const optionalBody = await parseOptionalJsonBody(request);
  const motivo =
    typeof optionalBody.motivo === "string" && optionalBody.motivo.trim()
      ? optionalBody.motivo.trim()
      : null;

  const updated = await prisma.$transaction(async (tx) => {
    const unidade = await tx.unidade.update({
      where: { id },
      data: {
        ativa: false,
        archivedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        entityType: "UNIDADE",
        entityId: id,
        unidadeId: id,
        action: "ARCHIVE",
        motivo,
        beforeJson: JSON.stringify(existing),
        afterJson: JSON.stringify(unidade),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return unidade;
  });

  return NextResponse.json({ unidade: updated }, { status: 200 });
}
