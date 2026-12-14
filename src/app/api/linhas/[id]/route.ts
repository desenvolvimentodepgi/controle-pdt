import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, unidadeTag } from "@/lib/cache-tags";
import { roundCurrency } from "@/lib/format";
import {
  canCreateEditLinhaFull,
  canEditLinhaContractFields,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  LINHA_CONTRACT_FIELDS,
  UpdateLinhaContractFieldsSchema,
  UpdateLinhaPdtSchema,
} from "@/types/domain";
import {
  parseJsonBody,
  parseOptionalJsonBody,
  requireActiveUser,
} from "../../auth/_session";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existingWithUnit = await prisma.linhaPdt.findUnique({
    where: { id },
    include: {
      unidade: {
        select: {
          id: true,
          ativa: true,
          archivedAt: true,
        },
      },
    },
  });
  if (!existingWithUnit) {
    return NextResponse.json(
      { error: "Linha do PDT não encontrada." },
      { status: 404 }
    );
  }

  const { unidade: parentUnidade, ...existing } = existingWithUnit;
  if (
    !parentUnidade ||
    !parentUnidade.ativa ||
    parentUnidade.archivedAt !== null
  ) {
    return NextResponse.json(
      {
        error:
          "Não é possível editar linhas de uma unidade inativa ou arquivada.",
      },
      { status: 400 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Corpo da requisição JSON inválido." },
      { status: 400 }
    );
  }

  const rawBody = body as Record<string, unknown>;
  const isFullEditor = canCreateEditLinhaFull(auth.user);

  if (!isFullEditor) {
    if (!canEditLinhaContractFields(auth.user)) {
      return NextResponse.json(
        { error: "Você não tem permissão para editar esta linha." },
        { status: 403 }
      );
    }

    const allowedFields = new Set<string>(LINHA_CONTRACT_FIELDS);
    const forbiddenFields = Object.keys(rawBody).filter(
      (key) => !allowedFields.has(key)
    );

    if (forbiddenFields.length > 0) {
      return NextResponse.json(
        {
          error:
            "Seu perfil permite editar somente os campos contratuais (status do contrato, tipo, processo SEI, fornecedor e observação).",
          forbiddenFields,
        },
        { status: 403 }
      );
    }

    const parsedContract = UpdateLinhaContractFieldsSchema.safeParse(rawBody);
    if (!parsedContract.success) {
      const firstError =
        parsedContract.error.issues[0]?.message ??
        "Dados contratuais inválidos.";
      return NextResponse.json(
        { error: firstError, issues: parsedContract.error.issues },
        { status: 400 }
      );
    }

    const contractUpdateData: {
      statusContratoAtual?: string | null;
      tipoContratoAtual?: string | null;
      processoSeiContratacao?: string | null;
      fornecedorNome?: string | null;
      observacao?: string | null;
    } = {};

    if (parsedContract.data.statusContratoAtual !== undefined) {
      contractUpdateData.statusContratoAtual =
        parsedContract.data.statusContratoAtual;
    }
    if (parsedContract.data.tipoContratoAtual !== undefined) {
      contractUpdateData.tipoContratoAtual =
        parsedContract.data.tipoContratoAtual;
    }
    if (parsedContract.data.processoSeiContratacao !== undefined) {
      contractUpdateData.processoSeiContratacao =
        parsedContract.data.processoSeiContratacao;
    }
    if (parsedContract.data.fornecedorNome !== undefined) {
      contractUpdateData.fornecedorNome = parsedContract.data.fornecedorNome;
    }
    if (parsedContract.data.observacao !== undefined) {
      contractUpdateData.observacao = parsedContract.data.observacao;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const linha = await tx.linhaPdt.update({
        where: { id },
        data: contractUpdateData,
      });

      await tx.auditLog.create({
        data: {
          entityType: "LINHA_PDT",
          entityId: id,
          unidadeId: existing.unidadeId,
          action: "UPDATE",
          beforeJson: JSON.stringify(existing),
          afterJson: JSON.stringify(linha),
          userId: auth.user.id,
          userName: auth.user.name,
          userRole: auth.user.role,
        },
      });

      return linha;
    });

    invalidateCacheTags(CACHE_TAGS.LINHAS, CACHE_TAGS.UNIDADES, unidadeTag(existing.unidadeId));

    return NextResponse.json({ linha: updated }, { status: 200 });
  }

  const parsedFull = UpdateLinhaPdtSchema.safeParse(rawBody);
  if (!parsedFull.success) {
    const firstError =
      parsedFull.error.issues[0]?.message ?? "Dados da linha inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsedFull.error.issues },
      { status: 400 }
    );
  }

  const fullUpdateData: {
    codigoLinha?: string | null;
    area?: string | null;
    descricao?: string;
    custeio?: string;
    valorAtual?: number;
    statusContratoAtual?: string | null;
    tipoContratoAtual?: string | null;
    processoSeiContratacao?: string | null;
    fornecedorNome?: string | null;
    observacao?: string | null;
    ativa?: boolean;
    archivedAt?: Date | null;
  } = {};

  if (parsedFull.data.codigoLinha !== undefined)
    fullUpdateData.codigoLinha = parsedFull.data.codigoLinha;
  if (parsedFull.data.area !== undefined)
    fullUpdateData.area = parsedFull.data.area;
  if (parsedFull.data.descricao !== undefined)
    fullUpdateData.descricao = parsedFull.data.descricao;
  if (parsedFull.data.custeio !== undefined)
    fullUpdateData.custeio = parsedFull.data.custeio;
  if (parsedFull.data.valorAtual !== undefined)
    fullUpdateData.valorAtual = roundCurrency(parsedFull.data.valorAtual);
  if (parsedFull.data.statusContratoAtual !== undefined)
    fullUpdateData.statusContratoAtual = parsedFull.data.statusContratoAtual;
  if (parsedFull.data.tipoContratoAtual !== undefined)
    fullUpdateData.tipoContratoAtual = parsedFull.data.tipoContratoAtual;
  if (parsedFull.data.processoSeiContratacao !== undefined)
    fullUpdateData.processoSeiContratacao =
      parsedFull.data.processoSeiContratacao;
  if (parsedFull.data.fornecedorNome !== undefined)
    fullUpdateData.fornecedorNome = parsedFull.data.fornecedorNome;
  if (parsedFull.data.observacao !== undefined)
    fullUpdateData.observacao = parsedFull.data.observacao;
  if (parsedFull.data.ativa !== undefined) {
    fullUpdateData.ativa = parsedFull.data.ativa;
    fullUpdateData.archivedAt = parsedFull.data.ativa
      ? null
      : existing.archivedAt ?? new Date();
  }

  const updated = await prisma.$transaction(async (tx) => {
    const linha = await tx.linhaPdt.update({
      where: { id },
      data: fullUpdateData,
    });

    await tx.auditLog.create({
      data: {
        entityType: "LINHA_PDT",
        entityId: id,
        unidadeId: existing.unidadeId,
        action: "UPDATE",
        beforeJson: JSON.stringify(existing),
        afterJson: JSON.stringify(linha),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return linha;
  });

  invalidateCacheTags(CACHE_TAGS.LINHAS, CACHE_TAGS.UNIDADES, unidadeTag(existing.unidadeId));

  return NextResponse.json({ linha: updated }, { status: 200 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canCreateEditLinhaFull(auth.user)) {
    return NextResponse.json(
      { error: "Você não tem permissão para arquivar linhas do PDT." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existingWithUnit = await prisma.linhaPdt.findUnique({
    where: { id },
    include: {
      unidade: {
        select: {
          id: true,
          ativa: true,
          archivedAt: true,
        },
      },
    },
  });
  if (!existingWithUnit) {
    return NextResponse.json(
      { error: "Linha do PDT não encontrada." },
      { status: 404 }
    );
  }

  const { unidade: parentUnidade, ...existing } = existingWithUnit;
  if (
    !parentUnidade ||
    !parentUnidade.ativa ||
    parentUnidade.archivedAt !== null
  ) {
    return NextResponse.json(
      {
        error:
          "Não é possível arquivar linhas de uma unidade inativa ou arquivada.",
      },
      { status: 400 }
    );
  }

  if (existing.archivedAt !== null && !existing.ativa) {
    return NextResponse.json(
      { error: "Esta linha já está arquivada." },
      { status: 400 }
    );
  }

  const optionalBody = await parseOptionalJsonBody(request);
  const motivo =
    typeof optionalBody.motivo === "string" && optionalBody.motivo.trim()
      ? optionalBody.motivo.trim()
      : null;

  const updated = await prisma.$transaction(async (tx) => {
    const linha = await tx.linhaPdt.update({
      where: { id },
      data: {
        ativa: false,
        archivedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        entityType: "LINHA_PDT",
        entityId: id,
        unidadeId: existing.unidadeId,
        action: "ARCHIVE",
        motivo,
        beforeJson: JSON.stringify(existing),
        afterJson: JSON.stringify(linha),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return linha;
  });

  invalidateCacheTags(CACHE_TAGS.LINHAS, CACHE_TAGS.UNIDADES, unidadeTag(existing.unidadeId));

  return NextResponse.json({ linha: updated }, { status: 200 });
}
