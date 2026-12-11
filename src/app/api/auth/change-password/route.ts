import { NextResponse } from "next/server";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags, userTag } from "@/lib/cache-tags";
import { prisma } from "@/lib/prisma";
import { ChangePasswordSchema, DEFAULT_PASSWORD } from "@/types/domain";
import { parseJsonBody, requireActiveUser } from "../_session";

export async function POST(request: Request) {
  const auth = await requireActiveUser(request, {
    allowPendingPasswordChange: true,
  });
  if (auth.errorResponse) return auth.errorResponse;

  const body = await parseJsonBody(request);
  if (body === null) {
    return NextResponse.json(
      { error: "Corpo da requisição JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = ChangePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const { currentPassword, newPassword, confirmPassword } = parsed.data;

  if (newPassword !== confirmPassword) {
    return NextResponse.json(
      { error: "A repetição da senha não coincide com a nova senha." },
      { status: 400 }
    );
  }
  if (newPassword === DEFAULT_PASSWORD) {
    return NextResponse.json(
      { error: "A nova senha não pode ser a senha padrão." },
      { status: 400 }
    );
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: { passwordHash: true },
  });
  if (!dbUser || !(await verifyPassword(currentPassword, dbUser.passwordHash))) {
    return NextResponse.json(
      { error: "A senha atual está incorreta." },
      { status: 400 }
    );
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: auth.user.id },
      data: { passwordHash, mustChangePassword: false },
    });
    await tx.auditLog.create({
      data: {
        entityType: "USER",
        entityId: auth.user.id,
        action: "UPDATE",
        afterJson: JSON.stringify({ passwordChangedByUser: true }),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });
  });

  invalidateCacheTags(CACHE_TAGS.USERS, userTag(auth.user.id));

  return NextResponse.json({ ok: true }, { status: 200 });
}