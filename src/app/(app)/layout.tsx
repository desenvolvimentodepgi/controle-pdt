import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RoleSchema, type SessionUser } from "@/types/domain";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSessionUser();
  if (!session) {
    redirect("/login");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      mustChangePassword: true,
    },
  });

  if (!dbUser || !dbUser.active) {
    redirect("/login?session=invalid");
  }

  if (dbUser.mustChangePassword) {
    redirect("/trocar-senha");
  }

  const parsedRole = RoleSchema.safeParse(dbUser.role);
  if (!parsedRole.success) {
    redirect("/login?session=invalid");
  }

  const currentUser: SessionUser = {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    role: parsedRole.data,
  };

  return <AppShell user={currentUser}>{children}</AppShell>;
}
