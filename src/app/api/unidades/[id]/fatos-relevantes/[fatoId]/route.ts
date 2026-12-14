import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, unidadeTag } from "@/lib/cache-tags";
import { prisma } from "@/lib/prisma";
import { UpdateFatoRelevanteSchema } from "@/types/domain";
import {
  parseJsonBody,
  parseOptionalJsonBody,
  requireActiveUser,
} from "../../../../auth/_session";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; fatoId: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id, fatoId } = await context.params;
  const existing = await prisma.fatoRelevanteUnidade.findFirst({
    where: { id: fatoId, unidadeId: id },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Fato relevante não encontrado." },
      { status: 404 }
    );
  }

  if (existing.userId !== auth.user.id && auth.user.role !== "ANALISTA") {
    return NextResponse.json(
      {
        error:
          "Apenas o autor do registro ou o Analista pode editar este fato relevante.",
      },
      { status: 403 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Corpo da requisição JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = UpdateFatoRelevanteSchema.safeParse(body);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message ?? "Dados do fato relevante inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const fato = await tx.fatoRelevanteUnidade.update({
      where: { id: fatoId },
      data: {
        descricao: parsed.data.descricao,
      },
    });

    await tx.auditLog.create({
      data: {
        entityType: "FATO_RELEVANTE_UNIDADE",
        entityId: fatoId,
        unidadeId: id,
        action: "UPDATE",
        beforeJson: JSON.stringify(existing),
        afterJson: JSON.stringify(fato),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return fato;
  });

  invalidateCacheTags(CACHE_TAGS.UNIDADES, unidadeTag(id), CACHE_TAGS.REVISOES);

  return NextResponse.json({ fatoRelevante: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; fatoId: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id, fatoId } = await context.params;
  const existing = await prisma.fatoRelevanteUnidade.findFirst({
    where: { id: fatoId, unidadeId: id },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Fato relevante não encontrado." },
      { status: 404 }
    );
  }

  if (existing.userId !== auth.user.id && auth.user.role !== "ANALISTA") {
    return NextResponse.json(
      {
        error:
          "Apenas o autor do registro ou o Analista pode excluir este fato relevante.",
      },
      { status: 403 }
    );
  }

  const optionalBody = await parseOptionalJsonBody(request);
  const motivo =
    typeof optionalBody.motivo === "string" && optionalBody.motivo.trim()
      ? optionalBody.motivo.trim()
      : null;

  await prisma.$transaction(async (tx) => {
    await tx.fatoRelevanteUnidade.delete({
      where: { id: fatoId },
    });

    await tx.auditLog.create({
      data: {
        entityType: "FATO_RELEVANTE_UNIDADE",
        entityId: fatoId,
        unidadeId: id,
        action: "ARCHIVE",
        motivo,
        beforeJson: JSON.stringify(existing),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });
  });

  invalidateCacheTags(CACHE_TAGS.UNIDADES, unidadeTag(id), CACHE_TAGS.REVISOES);

  return NextResponse.json({ ok: true, id: fatoId });
}
