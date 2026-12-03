import { NextResponse } from "next/server";
import {
  COOKIE_NAME,
  getSessionCookieOptions,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LoginSchema, RoleSchema, type SessionUser } from "@/types/domain";
import { parseJsonBody } from "../_session";

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (body === null) {
    return NextResponse.json(
      { error: "Corpo da requisição JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados de login inválidos.";
    return NextResponse.json({ error: firstError }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    return NextResponse.json(
      { error: "E-mail ou senha inválidos." },
      { status: 401 }
    );
  }

  const passwordOk = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!passwordOk) {
    return NextResponse.json(
      { error: "E-mail ou senha inválidos." },
      { status: 401 }
    );
  }

  if (!user.active) {
    return NextResponse.json(
      { error: "Usuário inativo. Contate o Analista." },
      { status: 401 }
    );
  }

  const roleParsed = RoleSchema.safeParse(user.role);
  if (!roleParsed.success) {
    return NextResponse.json(
      { error: "Perfil do usuário não reconhecido." },
      { status: 401 }
    );
  }

  const sessionUser: SessionUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: roleParsed.data,
  };

  const token = await signSessionToken(sessionUser);
  const response = NextResponse.json(
    { user: sessionUser, mustChangePassword: user.mustChangePassword },
    { status: 200 }
  );
  response.cookies.set(COOKIE_NAME, token, getSessionCookieOptions());
  return response;
}
