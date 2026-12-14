import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags, userTag } from "@/lib/cache-tags";
import { canManageUsers } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { DEFAULT_PASSWORD } from "@/types/domain";
import { requireActiveUser } from "../../../auth/_session";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageUsers(auth.user)) {
    return NextResponse.json(
      { error: "Acesso restrito ao Analista ou Diretor." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true },
  });
  if (!target) {
    return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
  }

  const passwordHash = await hashPassword(DEFAULT_PASSWORD);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { passwordHash, mustChangePassword: true },
    });
    await tx.auditLog.create({
      data: {
        entityType: "USER",
        entityId: id,
        action: "UPDATE",
        afterJson: JSON.stringify({ passwordReset: true, email: target.email }),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });
  });

  invalidateCacheTags(CACHE_TAGS.USERS, userTag(id));

  return NextResponse.json({ ok: true }, { status: 200 });
}
