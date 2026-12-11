import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags, userTag } from "@/lib/cache-tags";
import { canManageUsers } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { CreateUserSchema, DEFAULT_PASSWORD } from "@/types/domain";
import { parseJsonBody, requireActiveUser } from "../auth/_session";

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  cargo: true,
  active: true,
  mustChangePassword: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageUsers(auth.user)) {
    return NextResponse.json(
      { error: "Acesso restrito ao Analista." },
      { status: 403 }
    );
  }

  const users = await prisma.user.findMany({
    select: USER_PUBLIC_SELECT,
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ users }, { status: 200 });
}

export async function POST(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageUsers(auth.user)) {
    return NextResponse.json(
      { error: "Acesso restrito ao Analista." },
      { status: 403 }
    );
  }

  const body = await parseJsonBody(request);
  if (body === null) {
    return NextResponse.json(
      { error: "Corpo da requisição JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = CreateUserSchema.safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados do usuário inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Já existe um usuário cadastrado com este e-mail." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(DEFAULT_PASSWORD);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        cargo: parsed.data.cargo || null,
        role: parsed.data.role,
        active: parsed.data.active,
        mustChangePassword: true,
      },
      select: USER_PUBLIC_SELECT,
    });

    await tx.auditLog.create({
      data: {
        entityType: "USER",
        entityId: user.id,
        action: "CREATE",
        afterJson: JSON.stringify(user),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return user;
  });

  invalidateCacheTags(CACHE_TAGS.USERS, userTag(created.id));

  return NextResponse.json({ user: created }, { status: 201 });
}
