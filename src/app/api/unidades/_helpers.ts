import { roundCurrency } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import type { StatusRevisao } from "@/types/domain";
import { STATUS_REVISAO } from "@/types/domain";

export interface LinhaTotals {
  totalLinhas: number;
  valorTotalVigente: number;
  valorRegular: number;
  valorInvestimento: number;
}

export interface LatestUnitRevisionInfo {
  id: string;
  tituloReferencia: string;
  statusRevisao: StatusRevisao;
}

/** Normalizes text for accent-insensitive, case-insensitive Portuguese search. */
export function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Computes active PDT line count and currency totals for a unit's lines. */
export function computeLinhaTotals(
  linhas: ReadonlyArray<{
    custeio: string;
    valorAtual: number;
    ativa: boolean;
    archivedAt: Date | null;
  }>
): LinhaTotals {
  let totalLinhas = 0;
  let regularSum = 0;
  let investimentoSum = 0;

  for (const linha of linhas) {
    if (!linha.ativa || linha.archivedAt !== null) continue;
    totalLinhas += 1;
    if (linha.custeio === "INVESTIMENTO") {
      investimentoSum += linha.valorAtual;
    } else {
      regularSum += linha.valorAtual;
    }
  }

  const valorRegular = roundCurrency(regularSum);
  const valorInvestimento = roundCurrency(investimentoSum);
  const valorTotalVigente = roundCurrency(valorRegular + valorInvestimento);

  return {
    totalLinhas,
    valorTotalVigente,
    valorRegular,
    valorInvestimento,
  };
}

/** Maps each unidadeId to its most recent non-archived revision. */
export async function buildLatestRevisionByUnitMap(): Promise<
  Map<string, LatestUnitRevisionInfo>
> {
  const revisoes = await prisma.revisaoPdt.findMany({
    where: { archivedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      tituloReferencia: true,
      statusRevisao: true,
      itens: {
        where: { archivedAt: null },
        select: { unidadeId: true },
      },
    },
  });

  const validStatuses = new Set<string>(STATUS_REVISAO);
  const latestMap = new Map<string, LatestUnitRevisionInfo>();

  for (const revisao of revisoes) {
    if (!validStatuses.has(revisao.statusRevisao)) continue;
    const info: LatestUnitRevisionInfo = {
      id: revisao.id,
      tituloReferencia: revisao.tituloReferencia,
      statusRevisao: revisao.statusRevisao as StatusRevisao,
    };
    for (const item of revisao.itens) {
      if (!latestMap.has(item.unidadeId)) {
        latestMap.set(item.unidadeId, info);
      }
    }
  }

  return latestMap;
}

/** Compares PDT lines with non-null codes first (natural PT-BR numeric order), then description. */
export function compareLinhas<
  T extends { ativa: boolean; codigoLinha: string | null; descricao: string },
>(a: T, b: T): number {
  if (a.ativa !== b.ativa) {
    return a.ativa ? -1 : 1;
  }

  const codeA = a.codigoLinha?.trim() ?? "";
  const codeB = b.codigoLinha?.trim() ?? "";
  if (codeA && !codeB) return -1;
  if (!codeA && codeB) return 1;
  if (codeA && codeB) {
    const codeCmp = codeA.localeCompare(codeB, "pt-BR", { numeric: true });
    if (codeCmp !== 0) return codeCmp;
  }

  return a.descricao.localeCompare(b.descricao, "pt-BR");
}
