import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, unidadeTag } from "@/lib/cache-tags";
import { prisma } from "@/lib/prisma";
import { CreateFatoRelevanteSchema } from "@/types/domain";
import { parseJsonBody, requireActiveUser } from "../../../auth/_session";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const unidade = await prisma.unidade.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!unidade) {
    return NextResponse.json(
      { error: "Unidade não encontrada." },
      { status: 404 }
    );
  }

  const fatosRelevantes = await prisma.fatoRelevanteUnidade.findMany({
    where: { unidadeId: id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  return NextResponse.json({ fatosRelevantes });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const unidade = await prisma.unidade.findUnique({
    where: { id },
    select: { id: true, ativa: true, archivedAt: true },
  });

  if (!unidade) {
    return NextResponse.json(
      { error: "Unidade não encontrada." },
      { status: 404 }
    );
  }

  if (!unidade.ativa || unidade.archivedAt !== null) {
    return NextResponse.json(
      { error: "Não é possível registrar fatos relevantes em uma unidade arquivada." },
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

  const parsed = CreateFatoRelevanteSchema.safeParse(body);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message ?? "Dados do fato relevante inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const fato = await tx.fatoRelevanteUnidade.create({
      data: {
        unidadeId: id,
        descricao: parsed.data.descricao,
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    await tx.auditLog.create({
      data: {
        entityType: "FATO_RELEVANTE_UNIDADE",
        entityId: fato.id,
        unidadeId: id,
        action: "CREATE",
        afterJson: JSON.stringify(fato),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return fato;
  });

  invalidateCacheTags(CACHE_TAGS.UNIDADES, unidadeTag(id), CACHE_TAGS.REVISOES);

  return NextResponse.json({ fatoRelevante: created }, { status: 201 });
}
