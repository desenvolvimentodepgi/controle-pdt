import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/types/domain";
import {
  UsuariosBackupClient,
  type UserRecord,
} from "@/components/usuarios/UsuariosBackupClient";
import UsuariosLoading from "./loading";

async function UsuariosLoader() {
  const session = await getSessionUser();
  if (!canManageUsers(session)) {
    return <UsuariosBackupClient />;
  }

  const rows = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      cargo: true,
      active: true,
      mustChangePassword: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { name: "asc" },
  });

  const initialUsers: UserRecord[] = rows.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role as Role,
    cargo: u.cargo,
    active: u.active,
    mustChangePassword: u.mustChangePassword,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  }));

  return <UsuariosBackupClient initialUsers={initialUsers} />;
}

export default function UsuariosBackupPage() {
  return (
    <Suspense fallback={<UsuariosLoading />}>
      <UsuariosLoader />
    </Suspense>
  );
}
