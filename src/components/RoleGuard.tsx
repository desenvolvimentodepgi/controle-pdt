import type { ReactNode } from "react";
import type { RoleSubject } from "@/lib/permissions";
import type { Role } from "@/types/constants";
import { ROLES } from "@/types/constants";

export interface RoleGuardProps {
  user: RoleSubject;
  allow: readonly Role[] | ((user: RoleSubject) => boolean);
  children: ReactNode;
  fallback?: ReactNode;
}

function resolveUserRole(user: RoleSubject): Role | null {
  if (!user) return null;
  const raw = typeof user === "string" ? user : user.role;
  return (ROLES as readonly string[]).includes(raw) ? (raw as Role) : null;
}

export function RoleGuard({
  user,
  allow,
  children,
  fallback = null,
}: RoleGuardProps) {
  let allowed = false;

  if (typeof allow === "function") {
    allowed = allow(user);
  } else {
    const role = resolveUserRole(user);
    allowed = role !== null && allow.includes(role);
  }

  return <>{allowed ? children : fallback}</>;
}

export default RoleGuard;
