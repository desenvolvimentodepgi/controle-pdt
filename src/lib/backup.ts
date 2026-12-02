import fs from "node:fs";
import path from "node:path";

const BACKUP_DIR = path.resolve(process.cwd(), "backups");
const SAFE_BACKUP_FILENAME_RE = /^pdt-backup-[a-zA-Z0-9_-]+\.db$/;

export interface BackupFileInfo {
  filename: string;
  path: string;
  sizeBytes: number;
  createdAt: Date;
  reason: string;
}

function resolveSqliteDbPath(): string {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl && dbUrl.startsWith("file:")) {
    const filePart = dbUrl.slice("file:".length).split("?")[0];
    if (path.isAbsolute(filePart)) {
      return filePart;
    }
    return path.resolve(process.cwd(), "prisma", filePart);
  }
  return path.resolve(process.cwd(), "prisma", "dev.db");
}

function sanitizeReason(reason: string): string {
  const cleaned = reason
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return cleaned || "manual";
}

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

function extractReasonFromFilename(filename: string): string {
  const match = /^pdt-backup-\d{8}-\d{6}-(.+)\.db$/.exec(filename);
  return match ? match[1] : "manual";
}

/**
 * Validates and resolves a backup filename inside backups/, blocking any path traversal.
 */
export function getSafeBackupPath(filename: string): string {
  if (
    !filename ||
    filename.includes("..") ||
    filename.includes("/") ||
    filename.includes("\\") ||
    path.basename(filename) !== filename ||
    !SAFE_BACKUP_FILENAME_RE.test(filename)
  ) {
    throw new Error("Nome de arquivo de backup inválido.");
  }

  const resolved = path.resolve(BACKUP_DIR, filename);
  if (!resolved.startsWith(BACKUP_DIR + path.sep)) {
    throw new Error("Caminho de backup fora do diretório permitido.");
  }
  return resolved;
}

/**
 * Copies prisma/dev.db to backups/pdt-backup-YYYYMMDD-HHmmss-<reason>.db.
 */
export async function createSqliteBackup(reason = "manual"): Promise<BackupFileInfo> {
  const dbPath = resolveSqliteDbPath();
  if (!fs.existsSync(dbPath)) {
    throw new Error("Banco de dados SQLite não encontrado para backup.");
  }

  await fs.promises.mkdir(BACKUP_DIR, { recursive: true });

  const now = new Date();
  const safeReason = sanitizeReason(reason);
  const baseStamp = formatTimestamp(now);
  let filename = `pdt-backup-${baseStamp}-${safeReason}.db`;
  let destPath = getSafeBackupPath(filename);

  if (fs.existsSync(destPath)) {
    filename = `pdt-backup-${baseStamp}-${safeReason}-${now.getMilliseconds()}.db`;
    destPath = getSafeBackupPath(filename);
  }

  await fs.promises.copyFile(dbPath, destPath);
  const stat = await fs.promises.stat(destPath);

  return {
    filename,
    path: destPath,
    sizeBytes: stat.size,
    createdAt: stat.mtime,
    reason: safeReason,
  };
}

/**
 * Lists all valid backup files inside backups/, sorted from newest to oldest.
 */
export async function listBackups(): Promise<BackupFileInfo[]> {
  if (!fs.existsSync(BACKUP_DIR)) {
    return [];
  }

  const entries = await fs.promises.readdir(BACKUP_DIR, { withFileTypes: true });
  const results: BackupFileInfo[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !SAFE_BACKUP_FILENAME_RE.test(entry.name)) {
      continue;
    }
    const filePath = getSafeBackupPath(entry.name);
    const stat = await fs.promises.stat(filePath);
    results.push({
      filename: entry.name,
      path: filePath,
      sizeBytes: stat.size,
      createdAt: stat.mtime,
      reason: extractReasonFromFilename(entry.name),
    });
  }

  results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return results;
}
