import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "../src/lib/prisma";
import { parseCurrencyBRL, parseDateBR, roundCurrency } from "../src/lib/format";
import type { Custeio, StatusContrato, TipoContrato } from "../src/types/domain";

export function loadLocalEnv(): void {
  if (process.env.DATABASE_URL) return;
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1).trim();
    const val = rawVal.replace(/^["']|["']$/g, "");
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadLocalEnv();

const SPREADSHEET_ID = "1wJI78I1NeaKj4bt1j-JMWoESsqCvdtgdI87qAWRv7tI";
const SHEET_RANGE = "'Geral_Nova'!A3:AF1200";
export const DEFAULT_SEED_JSON_PATH = path.resolve(
  process.cwd(),
  "prisma",
  "seed-data",
  "geral_nova.json"
);

export interface ParsedUnidade {
  nome: string;
  categoria: string;
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao: Date;
  ativa: boolean;
}

export interface ParsedLinhaPdt {
  unidadeNome: string;
  codigoLinha: string | null;
  area: string | null;
  descricao: string;
  custeio: Custeio;
  valorAtual: number;
  statusContratoAtual: StatusContrato | null;
  tipoContratoAtual: TipoContrato | null;
  processoSeiContratacao: string | null;
  fornecedorNome: string | null;
  observacao: string | null;
  ativa: boolean;
}

export interface ParsedGeralNova {
  unidades: ParsedUnidade[];
  linhas: ParsedLinhaPdt[];
  totalValorAtual: number;
}

function cleanOptionalText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text || text === "-" || text === "—") return null;
  return text;
}

function mapCusteio(value: unknown): Custeio {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (normalized === "INVESTIMENTO") return "INVESTIMENTO";
  return "REGULAR";
}

function mapStatusContrato(value: unknown): StatusContrato | null {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (!normalized || normalized === "-") return null;
  if (normalized === "CONTRATO EM EXECUÇÃO" || normalized === "CONTRATO EM EXECUCAO") {
    return "CONTRATO_EM_EXECUCAO";
  }
  if (
    normalized === "CONTRATAÇÃO EM ANDAMENTO" ||
    normalized === "CONTRATACAO EM ANDAMENTO"
  ) {
    return "CONTRATACAO_EM_ANDAMENTO";
  }
  if (normalized === "NÃO CONTRATADO" || normalized === "NAO CONTRATADO") {
    return "NAO_CONTRATADO";
  }
  if (normalized === "N/A") return "NAO_CONTRATADO";
  return null;
}

function mapTipoContrato(value: unknown): TipoContrato | null {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (!normalized || normalized === "-") return null;
  if (normalized === "LICITATÓRIO" || normalized === "LICITATORIO") {
    return "LICITATORIO";
  }
  if (normalized === "INDENIZATÓRIO" || normalized === "INDENIZATORIO") {
    return "INDENIZATORIO";
  }
  if (
    normalized === "EMERGENCIAL" ||
    normalized === "DISPENSA LICITAÇÃO" ||
    normalized === "DISPENSA LICITACAO"
  ) {
    return "EMERGENCIAL";
  }
  if (
    normalized === "ATA DE REGISTRO DE PREÇO" ||
    normalized === "ATA DE REGISTRO DE PRECO" ||
    normalized === "ATA_REGISTRO_PRECO"
  ) {
    return "ATA_REGISTRO_PRECO";
  }
  if (normalized === "N/A") return "NAO_CONTRATADO";
  return null;
}

function pickMostFrequent<T extends string>(values: T[], fallback: T): T {
  const counts = new Map<T, number>();
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best = fallback;
  let bestCount = -1;
  for (const [val, count] of counts.entries()) {
    if (count > bestCount) {
      best = val;
      bestCount = count;
    }
  }
  return best;
}

function pickMostFrequentDate(dates: Date[]): Date | null {
  if (dates.length === 0) return null;
  const counts = new Map<string, { date: Date; count: number }>();
  for (const d of dates) {
    const key = d.toISOString();
    const entry = counts.get(key);
    if (entry) {
      entry.count += 1;
    } else {
      counts.set(key, { date: d, count: 1 });
    }
  }
  let best: { date: Date; count: number } | null = null;
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) {
      best = entry;
    }
  }
  return best?.date ?? null;
}

export function parseGeralNovaRows(rawRows: unknown[][]): ParsedGeralNova {
  if (!Array.isArray(rawRows) || rawRows.length < 2) {
    throw new Error("Arquivo geral_nova.json inválido ou sem linhas de dados.");
  }

  const dataRows = rawRows.slice(1).filter((row) => {
    if (!Array.isArray(row)) return false;
    return String(row[3] ?? "").trim().length > 0;
  });

  // Map each contratoGestao -> most frequent valid Date across the sheet as fallback for '-' cells
  const contractDatesMap = new Map<string, Date[]>();
  const rowsByUnit = new Map<string, unknown[][]>();

  for (const row of dataRows) {
    const unitName = String(row[3] ?? "").trim();
    if (!rowsByUnit.has(unitName)) {
      rowsByUnit.set(unitName, []);
    }
    rowsByUnit.get(unitName)!.push(row);

    const ct = String(row[0] ?? "").trim();
    const vig = parseDateBR(row[2] != null ? String(row[2]) : null);
    if (ct && vig) {
      if (!contractDatesMap.has(ct)) {
        contractDatesMap.set(ct, []);
      }
      contractDatesMap.get(ct)!.push(vig);
    }
  }

  const unidades: ParsedUnidade[] = [];
  const linhas: ParsedLinhaPdt[] = [];

  for (const [unitName, rows] of rowsByUnit.entries()) {
    const activeUnitRows = rows.filter(
      (r) => String(r[5] ?? "").trim().toUpperCase() === "TRUE"
    );
    const sourceRows = activeUnitRows.length > 0 ? activeUnitRows : rows;

    const categoria = pickMostFrequent(
      sourceRows.map((r) => String(r[4] ?? "").trim()).filter(Boolean),
      "SERVIÇOS DIVERSOS"
    );
    const contratoGestao = pickMostFrequent(
      sourceRows.map((r) => String(r[0] ?? "").trim()).filter(Boolean),
      "N/I"
    );
    const aditivoAtual = pickMostFrequent(
      sourceRows.map((r) => String(r[1] ?? "").trim()).filter(Boolean),
      "ORIGINAL"
    );

    const parsedDates = sourceRows
      .map((r) => parseDateBR(r[2] != null ? String(r[2]) : null))
      .filter((d): d is Date => d !== null);

    let vigenciaContratoGestao = pickMostFrequentDate(parsedDates);
    if (!vigenciaContratoGestao) {
      const ctDates = contractDatesMap.get(contratoGestao) ?? [];
      vigenciaContratoGestao =
        pickMostFrequentDate(ctDates) ?? new Date(Date.UTC(2026, 11, 31, 12, 0, 0, 0));
    }

    unidades.push({
      nome: unitName,
      categoria,
      contratoGestao,
      aditivoAtual,
      vigenciaContratoGestao,
      ativa: true,
    });

    for (const row of activeUnitRows) {
      const descricao = String(row[6] ?? "").trim();
      if (!descricao) continue;

      const valorVigente = parseCurrencyBRL(row[29] as string | number | null | undefined);
      const valorAtualFallback = parseCurrencyBRL(
        row[8] as string | number | null | undefined
      );
      const valorAtual = roundCurrency(valorVigente ?? valorAtualFallback ?? 0);

      linhas.push({
        unidadeNome: unitName,
        codigoLinha: null,
        area: null,
        descricao,
        custeio: mapCusteio(row[7]),
        valorAtual,
        statusContratoAtual: mapStatusContrato(row[9]),
        tipoContratoAtual: mapTipoContrato(row[10]),
        processoSeiContratacao: cleanOptionalText(row[11]),
        fornecedorNome: cleanOptionalText(row[12]),
        observacao: cleanOptionalText(row[13]),
        ativa: true,
      });
    }
  }

  const totalValorAtual = roundCurrency(
    linhas.reduce((sum, item) => sum + item.valorAtual, 0)
  );

  return { unidades, linhas, totalValorAtual };
}

export function loadGeralNovaFromJson(jsonPath = DEFAULT_SEED_JSON_PATH): ParsedGeralNova {
  let rawText = fs.readFileSync(jsonPath, "utf8");
  if (rawText.charCodeAt(0) === 0xfeff) {
    rawText = rawText.slice(1);
  }
  const rawRows = JSON.parse(rawText) as unknown[][];
  return parseGeralNovaRows(rawRows);
}

export async function importGeralNovaToDb(
  prismaClient: PrismaClient,
  jsonPath = DEFAULT_SEED_JSON_PATH
): Promise<{
  unidadesCount: number;
  linhasCount: number;
  totalValorAtual: number;
}> {
  const parsed = loadGeralNovaFromJson(jsonPath);

  await prismaClient.$transaction(
    async (tx) => {
      const unitIdByName = new Map<string, string>();

      for (const u of parsed.unidades) {
        const upserted = await tx.unidade.upsert({
          where: { nome: u.nome },
          update: {
            categoria: u.categoria,
            contratoGestao: u.contratoGestao,
            aditivoAtual: u.aditivoAtual,
            vigenciaContratoGestao: u.vigenciaContratoGestao,
            ativa: u.ativa,
          },
          create: {
            nome: u.nome,
            categoria: u.categoria,
            contratoGestao: u.contratoGestao,
            aditivoAtual: u.aditivoAtual,
            vigenciaContratoGestao: u.vigenciaContratoGestao,
            ativa: u.ativa,
          },
        });
        unitIdByName.set(u.nome, upserted.id);
      }

      const existingLines = await tx.linhaPdt.findMany({
        where: { archivedAt: null },
        select: {
          id: true,
          unidadeId: true,
          descricao: true,
          custeio: true,
        },
      });

      const existingByKey = new Map<string, string>();
      for (const line of existingLines) {
        existingByKey.set(
          `${line.unidadeId}|||${line.descricao}|||${line.custeio}`,
          line.id
        );
      }

      const toCreate: Array<{
        unidadeId: string;
        codigoLinha: string | null;
        area: string | null;
        descricao: string;
        custeio: string;
        valorAtual: number;
        statusContratoAtual: string | null;
        tipoContratoAtual: string | null;
        processoSeiContratacao: string | null;
        fornecedorNome: string | null;
        observacao: string | null;
        ativa: boolean;
      }> = [];

      for (const line of parsed.linhas) {
        const unidadeId = unitIdByName.get(line.unidadeNome);
        if (!unidadeId) {
          throw new Error(`Unidade não encontrada após upsert: ${line.unidadeNome}`);
        }
        const key = `${unidadeId}|||${line.descricao}|||${line.custeio}`;
        const existingId = existingByKey.get(key);

        const payload = {
          unidadeId,
          codigoLinha: line.codigoLinha,
          area: line.area,
          descricao: line.descricao,
          custeio: line.custeio,
          valorAtual: line.valorAtual,
          statusContratoAtual: line.statusContratoAtual,
          tipoContratoAtual: line.tipoContratoAtual,
          processoSeiContratacao: line.processoSeiContratacao,
          fornecedorNome: line.fornecedorNome,
          observacao: line.observacao,
          ativa: line.ativa,
        };

        if (existingId) {
          await tx.linhaPdt.update({
            where: { id: existingId },
            data: payload,
          });
        } else {
          toCreate.push(payload);
        }
      }

      if (toCreate.length > 0) {
        await tx.linhaPdt.createMany({ data: toCreate });
      }
    },
    { maxWait: 20000, timeout: 120000 }
  );

  return {
    unidadesCount: parsed.unidades.length,
    linhasCount: parsed.linhas.length,
    totalValorAtual: parsed.totalValorAtual,
  };
}

function refreshJsonFromGoogleSheets(jsonPath: string): void {
  const raw = execSync(
    `gsheets readonly read ${SPREADSHEET_ID} "${SHEET_RANGE}" --json`,
    { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 }
  );
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(jsonPath, raw, "utf8");
}

async function runCli(): Promise<void> {
  const shouldRefresh = process.argv.includes("--refresh");
  if (shouldRefresh) {
    console.log("Exportando aba Geral_Nova do Google Sheets...");
    refreshJsonFromGoogleSheets(DEFAULT_SEED_JSON_PATH);
  }

  const result = await importGeralNovaToDb(defaultPrisma, DEFAULT_SEED_JSON_PATH);
  console.log("Importação concluída:", result);
  await defaultPrisma.$disconnect();
}

const invokedPath = process.argv[1] ? path.basename(process.argv[1]) : "";
if (invokedPath === "import-sheets.ts" || invokedPath === "import-sheets.js") {
  runCli().catch(async (err) => {
    console.error("Erro na importação da planilha:", err);
    await defaultPrisma.$disconnect();
    process.exit(1);
  });
}
