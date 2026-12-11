import { cache } from "react";
import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { CACHE_TAGS, userTag } from "@/lib/cache-tags";
import { prisma } from "@/lib/prisma";
import { RoleSchema, type Role } from "@/types/domain";

export interface AuthenticatedDbUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
}

export interface ActiveDbUserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  mustChangePassword: boolean;
}

export type AuthCheckResult =
  | { user: AuthenticatedDbUser; errorResponse: null }
  | { user: null; errorResponse: NextResponse };

/**
 * Deduplicated (per-request via React `cache`) + cross-request (`unstable_cache`, 60s)
 * user lookup invalidated on any user/password mutation.
 */
export const getActiveDbUser = cache(
  async (userId: string): Promise<ActiveDbUserRow | null> => {
    const load = unstable_cache(
      async (id: string) =>
        prisma.user.findUnique({
          where: { id },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
            mustChangePassword: true,
          },
        }),
      ["active-db-user", userId],
      {
        tags: [CACHE_TAGS.USERS, userTag(userId)],
        revalidate: 60,
      }
    );
    return load(userId);
  }
);

/**
 * Validates the JWT cookie and verifies that the user still exists and is active.
 */
export async function requireActiveUser(
  request: Request,
  options: { allowPendingPasswordChange?: boolean } = {}
): Promise<AuthCheckResult> {
  const session = await getSessionUser(request);
  if (!session) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: "Não autenticado" }, { status: 401 }),
    };
  }

  const dbUser = await getActiveDbUser(session.id);

  if (!dbUser || !dbUser.active) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Sessão inválida ou usuário inativo." },
        { status: 401 }
      ),
    };
  }

  if (dbUser.mustChangePassword && !options.allowPendingPasswordChange) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        {
          error: "Você precisa cadastrar uma nova senha antes de continuar.",
          code: "MUST_CHANGE_PASSWORD",
        },
        { status: 403 }
      ),
    };
  }

  const roleParsed = RoleSchema.safeParse(dbUser.role);
  if (!roleParsed.success) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Perfil de usuário inválido." },
        { status: 401 }
      ),
    };
  }

  return {
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: roleParsed.data,
      active: dbUser.active,
      mustChangePassword: dbUser.mustChangePassword,
    },
    errorResponse: null,
  };
}

/** Safely parses a JSON request body, returning null if malformed. */
export async function parseJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Extracts an optional JSON body without failing on empty bodies (e.g. DELETE). */
export async function parseOptionalJsonBody(
  request: Request
): Promise<Record<string, unknown>> {
  try {
    const text = await request.text();
    if (!text.trim()) return {};
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}
