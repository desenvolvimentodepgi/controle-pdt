import { NextResponse } from "next/server";
import { createDatabaseBackup, listBackups } from "@/lib/backup";
import { canManageBackups } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "../auth/_session";

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageBackups(auth.user)) {
    return NextResponse.json(
      { error: "Acesso restrito ao Analista Administrativo." },
      { status: 403 }
    );
  }

  const rawBackups = await listBackups();
  const backups = rawBackups.map(({ filename, sizeBytes, createdAt, reason }) => ({
    filename,
    sizeBytes,
    createdAt,
    reason,
  }));

  return NextResponse.json({ backups }, { status: 200 });
}

export async function POST(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageBackups(auth.user)) {
    return NextResponse.json(
      { error: "Acesso restrito ao Analista Administrativo." },
      { status: 403 }
    );
  }

  const backup = await createDatabaseBackup("manual", auth.user.id);

  await prisma.auditLog.create({
    data: {
      entityType: "BACKUP",
      entityId: backup.filename,
      action: "BACKUP_CREATE",
      afterJson: JSON.stringify({
        filename: backup.filename,
        sizeBytes: backup.sizeBytes,
        reason: backup.reason,
      }),
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
    },
  });

  return NextResponse.json(
    {
      backup: {
        filename: backup.filename,
        sizeBytes: backup.sizeBytes,
        createdAt: backup.createdAt,
        reason: backup.reason,
      },
    },
    { status: 201 }
  );
}
