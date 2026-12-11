import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, unidadeTag } from "@/lib/cache-tags";
import { getUnidadeDetalheData } from "@/lib/data/unidades";
import { parseDateBR } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { UpdateUnidadeSchema } from "@/types/domain";
import {
  parseJsonBody,
  parseOptionalJsonBody,
  requireActiveUser,
} from "../../auth/_session";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const data = await getUnidadeDetalheData(id);

  if (!data) {
    return NextResponse.json(
      { error: "Unidade não encontrada." },
      { status: 404 }
    );
  }

  return NextResponse.json(data, { status: 200 });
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

  invalidateCacheTags(CACHE_TAGS.UNIDADES, unidadeTag(id));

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

  invalidateCacheTags(CACHE_TAGS.UNIDADES, unidadeTag(id));

  return NextResponse.json({ unidade: updated }, { status: 200 });
}
