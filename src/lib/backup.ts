import { prisma } from "@/lib/prisma";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import type { Prisma } from "@prisma/client";

async function dadosContratuais(db: Prisma.TransactionClient) {
  const [schema] = await db.$queryRaw<{ instalado: boolean }[]>`
    SELECT to_regclass('"ProcessoContratacao"') IS NOT NULL AS instalado
  `;
  if (!schema?.instalado) return null;
  const [
    processos,
    disputas,
    itens,
    tentativas,
    instrumentos,
    lotes,
    lotesUnidades,
    coberturas,
    ordens,
    itensOrdem,
    ordemFiscais,
    aditivos,
    itensAditivo,
    indenizatorios,
    fiscais,
    contratoFiscais,
  ] = await Promise.all([
    db.processoContratacao.findMany(),
    db.disputaContratacao.findMany(),
    db.itemDisputa.findMany(),
    db.tentativaDisputa.findMany(),
    db.instrumentoFornecedor.findMany(),
    db.loteInstrumento.findMany(),
    db.loteUnidadeInstrumento.findMany(),
    db.coberturaInstrumento.findMany(),
    db.ordemInstrumento.findMany(),
    db.itemOrdemInstrumento.findMany(),
    db.ordemFiscal.findMany(),
    db.aditivoInstrumento.findMany(),
    db.itemAditivoInstrumento.findMany(),
    db.atendimentoIndenizatorio.findMany(),
    db.fiscal.findMany(),
    db.contratoFiscal.findMany(),
  ]);
  return {
    processos,
    disputas,
    itens,
    tentativas,
    instrumentos,
    lotes,
    lotesUnidades,
    coberturas,
    ordens,
    itensOrdem,
    ordemFiscais,
    aditivos,
    itensAditivo,
    indenizatorios,
    fiscais,
    contratoFiscais,
  };
}

const SAFE_BACKUP_FILENAME_RE = /^pdt-backup-[a-zA-Z0-9_-]+\.json$/;
const MAX_STORED_SNAPSHOTS = 30;

export interface BackupFileInfo {
  filename: string;
  sizeBytes: number;
  createdAt: Date;
  reason: string;
}

export interface BackupSnapshotRecord {
  filename: string;
  sizeBytes: number;
  payloadJson: string;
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

export function isValidBackupFilename(filename: string): boolean {
  return Boolean(filename) && SAFE_BACKUP_FILENAME_RE.test(filename);
}

/**
 * Exports a full JSON snapshot of the database (excluding passwordHash) and persists it in BackupSnapshot.
 * Keeps at most the latest 30 snapshots.
 */
export async function createDatabaseBackup(
  reason = "manual",
  createdById?: string
): Promise<BackupFileInfo> {
  const now = new Date();
  const safeReason = sanitizeReason(reason);
  const baseStamp = formatTimestamp(now);
  let filename = `pdt-backup-${baseStamp}-${safeReason}.json`;

  const existing = await prisma.backupSnapshot.findUnique({
    where: { filename },
    select: { id: true },
  });
  if (existing) {
    filename = `pdt-backup-${baseStamp}-${safeReason}-${now.getMilliseconds()}.json`;
  }

  const [
    users,
    unidades,
    linhas,
    historicos,
    revisoes,
    itensRevisao,
    fatosRelevantes,
    auditLogs,
    gestaoContratos,
  ] = await prisma.$transaction((db) => Promise.all([
    db.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    db.unidade.findMany({ orderBy: { createdAt: "asc" } }),
    db.linhaPdt.findMany({ orderBy: { createdAt: "asc" } }),
    db.historicoLinhaPdt.findMany({ orderBy: { dataArquivamento: "asc" } }),
    db.revisaoPdt.findMany({ orderBy: { createdAt: "asc" } }),
    db.itemRevisaoPdt.findMany({ orderBy: { createdAt: "asc" } }),
    db.fatoRelevanteUnidade.findMany({ orderBy: { createdAt: "asc" } }),
    db.auditLog.findMany({ orderBy: { createdAt: "asc" } }),
    contratosHabilitados ? dadosContratuais(db) : null,
  ]), { isolationLevel: "RepeatableRead", timeout: 30000 });

  const payload = {
    schemaVersion: gestaoContratos ? 3 : 2,
    exportedAt: now.toISOString(),
    reason: safeReason,
    counts: {
      users: users.length,
      unidades: unidades.length,
      linhas: linhas.length,
      historicos: historicos.length,
      revisoes: revisoes.length,
      itensRevisao: itensRevisao.length,
      fatosRelevantes: fatosRelevantes.length,
      auditLogs: auditLogs.length,
    },
    data: {
      users,
      unidades,
      linhas,
      historicos,
      revisoes,
      itensRevisao,
      fatosRelevantes,
      auditLogs,
      ...(gestaoContratos ? { gestaoContratos } : {}),
    },
  };

  const payloadJson = JSON.stringify(payload, null, 2);
  const sizeBytes = Buffer.byteLength(payloadJson, "utf8");

  const created = await prisma.backupSnapshot.create({
    data: {
      filename,
      reason: safeReason,
      sizeBytes,
      payloadJson,
      createdById: createdById ?? null,
    },
    select: {
      filename: true,
      sizeBytes: true,
      createdAt: true,
      reason: true,
    },
  });

  const olderSnapshots = await prisma.backupSnapshot.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: MAX_STORED_SNAPSHOTS,
    select: { id: true },
  });

  if (olderSnapshots.length > 0) {
    await prisma.backupSnapshot.deleteMany({
      where: { id: { in: olderSnapshots.map((s) => s.id) } },
    });
  }

  return created;
}

/**
 * Lists all persisted backup snapshots, sorted from newest to oldest.
 */
export async function listBackups(): Promise<BackupFileInfo[]> {
  return prisma.backupSnapshot.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      filename: true,
      sizeBytes: true,
      createdAt: true,
      reason: true,
    },
  });
}

/**
 * Retrieves a single snapshot by filename after strict format validation.
 */
export async function getBackupSnapshotByFilename(
  filename: string
): Promise<BackupSnapshotRecord | null> {
  if (!isValidBackupFilename(filename)) {
    throw new Error("Nome de arquivo de backup inválido.");
  }

  return prisma.backupSnapshot.findUnique({
    where: { filename },
    select: {
      filename: true,
      sizeBytes: true,
      payloadJson: true,
    },
  });
}
