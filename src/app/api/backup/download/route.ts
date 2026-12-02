import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSafeBackupPath } from "@/lib/backup";
import { canManageBackups } from "@/lib/permissions";
import { requireActiveUser } from "../../auth/_session";

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageBackups(auth.user)) {
    return NextResponse.json(
      { error: "Acesso restrito ao Analista Administrativo." },
      { status: 403 }
    );
  }

  const fileParam = new URL(request.url).searchParams.get("file")?.trim() ?? "";
  if (!fileParam) {
    return NextResponse.json(
      { error: "Parâmetro 'file' obrigatório." },
      { status: 400 }
    );
  }

  let safePath: string;
  try {
    safePath = getSafeBackupPath(fileParam);
  } catch {
    return NextResponse.json(
      { error: "Nome de arquivo de backup inválido." },
      { status: 400 }
    );
  }

  if (!fs.existsSync(safePath)) {
    return NextResponse.json(
      { error: "Arquivo de backup não encontrado." },
      { status: 404 }
    );
  }

  const fileBytes = await fs.promises.readFile(safePath);
  const safeName = path.basename(safePath);

  return new NextResponse(fileBytes, {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Content-Length": String(fileBytes.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
