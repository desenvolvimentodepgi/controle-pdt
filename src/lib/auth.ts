import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { cache } from "react";
import type { SessionUser } from "@/types/domain";
import { RoleSchema } from "@/types/domain";

export const COOKIE_NAME = "pdt_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 hours

let cachedJwtSecretStr: string | undefined;
let cachedJwtSecretBytes: Uint8Array | null = null;

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("JWT_SECRET não configurado ou muito curto no ambiente.");
  }
  if (secret !== cachedJwtSecretStr || !cachedJwtSecretBytes) {
    cachedJwtSecretStr = secret;
    cachedJwtSecretBytes = new TextEncoder().encode(secret);
  }
  return cachedJwtSecretBytes;
}

/** Hashes a plaintext password using bcryptjs (salt rounds = 10). */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/** Compares a plaintext password against a stored bcrypt hash. */
export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

/** Signs a compact HS256 JWT containing the authenticated user's session claims. */
export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    name: user.name,
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

/** Verifies and decodes a session JWT, returning null if expired or malformed. */
export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    const id = typeof payload.sub === "string" ? payload.sub : "";
    const name = typeof payload.name === "string" ? payload.name : "";
    const email = typeof payload.email === "string" ? payload.email : "";
    const roleParsed = RoleSchema.safeParse(payload.role);
    if (!id || !name || !email || !roleParsed.success) {
      return null;
    }
    return {
      id,
      name,
      email,
      role: roleParsed.data,
    };
  } catch {
    return null;
  }
}

function extractCookieFromHeader(
  cookieHeader: string | null,
  cookieName: string
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const name = part.slice(0, eqIndex).trim();
    if (name === cookieName) {
      const value = part.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

const getServerSessionCached = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
});

/**
 * Reads and verifies the current session cookie from an incoming Request or Next.js cookies().
 */
export async function getSessionUser(request?: Request): Promise<SessionUser | null> {
  if (request) {
    const token = extractCookieFromHeader(request.headers.get("cookie"), COOKIE_NAME);
    return verifySessionToken(token);
  }
  return getServerSessionCached();
}

/** Standard cookie attributes for setting/clearing the pdt_session cookie. */
export function getSessionCookieOptions(maxAge = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
    secure:
      process.env.COOKIE_SECURE !== undefined
        ? process.env.COOKIE_SECURE === "true"
        : process.env.NODE_ENV === "production",
  };
}
