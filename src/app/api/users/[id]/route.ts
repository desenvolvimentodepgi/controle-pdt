import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { UpdateUserSchema } from "@/types/domain";
import { parseJsonBody, requireActiveUser } from "../../auth/_session";

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageUsers(auth.user)) {
    return NextResponse.json(
      { error: "Acesso restrito ao Analista Administrativo." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.user.findUnique({
    where: { id },
    select: USER_PUBLIC_SELECT,
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Usuário não encontrado." },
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

  const parsed = UpdateUserSchema.safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados de atualização inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.issues },
      { status: 400 }
    );
  }

  if (id === auth.user.id && parsed.data.active === false) {
    return NextResponse.json(
      { error: "Você não pode desativar seu próprio usuário." },
      { status: 400 }
    );
  }

  if (parsed.data.email && parsed.data.email !== existing.email) {
    const duplicate = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true },
    });
    if (duplicate && duplicate.id !== id) {
      return NextResponse.json(
        { error: "Já existe outro usuário cadastrado com este e-mail." },
        { status: 409 }
      );
    }
  }

  const updateData: {
    name?: string;
    email?: string;
    role?: string;
    active?: boolean;
    passwordHash?: string;
  } = {};

  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.email !== undefined) updateData.email = parsed.data.email;
  if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
  if (parsed.data.active !== undefined) updateData.active = parsed.data.active;
  if (parsed.data.password !== undefined) {
    updateData.passwordHash = await hashPassword(parsed.data.password);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id },
      data: updateData,
      select: USER_PUBLIC_SELECT,
    });

    await tx.auditLog.create({
      data: {
        entityType: "USER",
        entityId: id,
        action: "UPDATE",
        beforeJson: JSON.stringify(existing),
        afterJson: JSON.stringify(
          parsed.data.password ? { ...user, passwordUpdated: true } : user
        ),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return user;
  });

  return NextResponse.json({ user: updated }, { status: 200 });
}
