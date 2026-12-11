import { jwtVerify } from "jose";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import type { Role, SessionUser } from "@/types/domain";

const COOKIE_NAME = "pdt_session";
const PUBLIC_ASSET_RE = /\.(png|jpg|jpeg|svg|ico|webp)$/i;
const VALID_ROLES = new Set<Role>(["DIRETOR", "ANALISTA", "REVISOR"]);

let cachedSecretStr: string | undefined;
let cachedSecretBytes: Uint8Array | null = null;

function getJwtSecretBytes(): Uint8Array | null {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    return null;
  }
  if (secret !== cachedSecretStr || !cachedSecretBytes) {
    cachedSecretStr = secret;
    cachedSecretBytes = new TextEncoder().encode(secret);
  }
  return cachedSecretBytes;
}

function isValidRole(value: unknown): value is Role {
  return typeof value === "string" && VALID_ROLES.has(value as Role);
}

/**
 * Edge-safe JWT session verification matching src/lib/auth.ts claims.
 * Avoids bundling zod, domain schemas, bcryptjs, or next/headers into Edge middleware.
 */
async function verifySessionTokenEdge(
  token: string | undefined | null
): Promise<SessionUser | null> {
  if (!token) return null;
  const secretBytes = getJwtSecretBytes();
  if (!secretBytes) return null;

  try {
    const { payload } = await jwtVerify(token, secretBytes);
    const id = typeof payload.sub === "string" ? payload.sub : "";
    const name = typeof payload.name === "string" ? payload.name : "";
    const email = typeof payload.email === "string" ? payload.email : "";
    if (!id || !name || !email || !isValidRole(payload.role)) {
      return null;
    }
    return {
      id,
      name,
      email,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    PUBLIC_ASSET_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

  if (pathname === "/api/auth/login") {
    return NextResponse.next();
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  const session = await verifySessionTokenEdge(token);

  if (pathname === "/login") {
    if (request.nextUrl.searchParams.get("session") === "invalid") {
      const response = NextResponse.next();
      response.cookies.set(COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
        secure:
          process.env.COOKIE_SECURE !== undefined
            ? process.env.COOKIE_SECURE === "true"
            : process.env.NODE_ENV === "production",
      });
      return response;
    }
    if (session) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/") || pathname === "/api") {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
