import type {
  AuditAction,
  Custeio,
  OrigemItemRevisao,
  ResultadoRetorno,
  Role,
  SinalizacaoItem,
  StatusContrato,
  StatusEnvioSei,
  StatusRevisao,
  TipoContrato,
  TipoCusteioRevisao,
} from "@/types/constants";
import { SINALIZACOES_ITEM } from "@/types/constants";

/** Rounds a currency number to 2 decimal places safely across positive and negative values. */
export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded =
    Math.sign(value) * (Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100);
  return Object.is(rounded, -0) ? 0 : rounded;
}

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const qtyFormatter = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Formats a quantity in pt-BR (integer without decimals, fractional up to 2 decimal places). */
export function formatQuantityBR(
  value: number | null | undefined,
  fallback = "—"
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return qtyFormatter.format(roundCurrency(value));
}

/** Formats a numeric value in Brazilian Real (R$). Returns fallback when null/undefined. */
export function formatCurrencyBRL(
  value: number | null | undefined,
  fallback = "—"
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return brlFormatter.format(roundCurrency(value));
}

/**
 * Parses currency strings like "R$ 9.019,87", "-", "", "N/A", or raw numbers into a 2-decimal number.
 * Returns null for empty/dash values.
 */
export function parseCurrencyBRL(
  input: string | number | null | undefined
): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    return Number.isFinite(input) ? roundCurrency(input) : null;
  }

  const trimmed = input.trim();
  if (!trimmed || trimmed === "-" || trimmed === "—" || trimmed.toUpperCase() === "N/A") {
    return null;
  }

  let normalized = trimmed.replace(/R\$/gi, "").replace(/[\s\u00A0]/g, "");
  if (normalized.includes(",")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? roundCurrency(parsed) : null;
}

/**
 * Parses DD/MM/YYYY (or YYYY-MM-DD) using UTC 12:00:00Z to prevent timezone day shifts.
 * Returns null for empty, "-", or invalid calendar dates.
 */
export function parseDateBR(
  input: string | Date | null | undefined
): Date | null {
  if (input === null || input === undefined) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }

  const trimmed = input.trim();
  if (!trimmed || trimmed === "-" || trimmed === "—" || trimmed.toUpperCase() === "N/A") {
    return null;
  }

  const brMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    const candidate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
    if (
      candidate.getUTCFullYear() === year &&
      candidate.getUTCMonth() === month - 1 &&
      candidate.getUTCDate() === day
    ) {
      return candidate;
    }
    return null;
  }

  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDateMatch) {
    const year = Number(isoDateMatch[1]);
    const month = Number(isoDateMatch[2]);
    const day = Number(isoDateMatch[3]);
    const candidate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
    if (
      candidate.getUTCFullYear() === year &&
      candidate.getUTCMonth() === month - 1 &&
      candidate.getUTCDate() === day
    ) {
      return candidate;
    }
    return null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const dateFormatterUTC = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const dateTimeFormatterBRT = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Formats a date as DD/MM/YYYY in UTC (safe against timezone shifts on 12:00:00Z dates). */
export function formatDateBR(
  input: Date | string | null | undefined,
  fallback = "—"
): string {
  const date = parseDateBR(input);
  if (!date) return fallback;
  return dateFormatterUTC.format(date);
}

/** Formats a timestamp as DD/MM/YYYY HH:mm in America/Sao_Paulo. */
export function formatDateTimeBR(
  input: Date | string | null | undefined,
  fallback = "—"
): string {
  const date = parseDateBR(input);
  if (!date) return fallback;
  return dateTimeFormatterBRT.format(date).replace(", ", " ");
}

/** Formats a date as YYYY-MM-DD in UTC for HTML date inputs. */
export function formatDateInputISO(input: Date | string | null | undefined): string {
  const date = parseDateBR(input);
  if (!date) return "";
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Safely parses JSON string array of SinalizacaoItem values. */
export function parseSinalizacoes(raw: string | string[] | null | undefined): SinalizacaoItem[] {
  if (!raw) return [];
  const allowed = new Set<string>(SINALIZACOES_ITEM);
  if (Array.isArray(raw)) {
    return raw.filter((item): item is SinalizacaoItem => allowed.has(item));
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SinalizacaoItem => typeof item === "string" && allowed.has(item)
    );
  } catch {
    return [];
  }
}

export const ROLE_LABELS: Record<Role, string> = {
  DIRETOR: "Diretor",
  ANALISTA: "Analista",
  REVISOR: "Revisor",
};

export const ROLE_COLORS: Record<Role, string> = {
  ANALISTA: "bg-indigo-50 text-indigo-700 border-indigo-200",
  REVISOR: "bg-sky-50 text-sky-700 border-sky-200",
  DIRETOR: "bg-slate-100 text-slate-800 border-slate-300",
};

export const CUSTEIO_LABELS: Record<Custeio, string> = {
  REGULAR: "Regular (Valor Mensal)",
  INVESTIMENTO: "Investimento (Valor Único)",
};

export const CUSTEIO_COLORS: Record<Custeio, string> = {
  REGULAR: "bg-emerald-50 text-emerald-700 border-emerald-200",
  INVESTIMENTO: "bg-amber-50 text-amber-700 border-amber-200",
};

export const STATUS_CONTRATO_LABELS: Record<StatusContrato, string> = {
  CONTRATO_EM_EXECUCAO: "Contrato em Execução",
  CONTRATO_ASSINADO: "Contrato Assinado",
  CONTRATACAO_EM_ANDAMENTO: "Contratação em Andamento",
  PROCESSO_LICITATORIO_ABERTO: "Processo Licitatório Aberto",
  NAO_CONTRATADO: "Não Contratado",
};

export const STATUS_CONTRATO_COLORS: Record<StatusContrato, string> = {
  CONTRATO_EM_EXECUCAO: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CONTRATO_ASSINADO: "bg-blue-50 text-blue-700 border-blue-200",
  CONTRATACAO_EM_ANDAMENTO: "bg-amber-50 text-amber-700 border-amber-200",
  PROCESSO_LICITATORIO_ABERTO: "bg-sky-50 text-sky-700 border-sky-200",
  NAO_CONTRATADO: "bg-rose-50 text-rose-700 border-rose-200",
};

export const TIPO_CONTRATO_LABELS: Record<TipoContrato, string> = {
  LICITATORIO: "Licitatório",
  EMERGENCIAL: "Emergencial",
  INDENIZATORIO: "Indenizatório",
  ATA_REGISTRO_PRECO: "Ata de Registro de Preço",
  NAO_CONTRATADO: "Não Contratado",
};

export const TIPO_CONTRATO_COLORS: Record<TipoContrato, string> = {
  LICITATORIO: "bg-blue-50 text-blue-700 border-blue-200",
  EMERGENCIAL: "bg-purple-50 text-purple-700 border-purple-200",
  INDENIZATORIO: "bg-orange-50 text-orange-700 border-orange-200",
  ATA_REGISTRO_PRECO: "bg-teal-50 text-teal-700 border-teal-200",
  NAO_CONTRATADO: "bg-rose-50 text-rose-700 border-rose-200",
};

export const TIPO_CUSTEIO_REVISAO_LABELS: Record<TipoCusteioRevisao, string> = {
  CUSTEIO_REGULAR: "Custeio Regular",
  INVESTIMENTO: "Investimento",
};

export const TIPO_CUSTEIO_REVISAO_COLORS: Record<TipoCusteioRevisao, string> = {
  CUSTEIO_REGULAR: "bg-emerald-50 text-emerald-700 border-emerald-200",
  INVESTIMENTO: "bg-amber-50 text-amber-700 border-amber-200",
};

export const STATUS_REVISAO_LABELS: Record<StatusRevisao, string> = {
  EM_ELABORACAO: "Em Elaboração",
  AGUARDANDO_RESPOSTA: "Aguardando Resposta",
  DEVOLVIDA_SETOR: "Devolvida ao Setor",
  EM_COMPARACAO: "Em Comparação",
  CONCLUIDA: "Concluída",
};

export const STATUS_REVISAO_COLORS: Record<StatusRevisao, string> = {
  EM_ELABORACAO: "bg-slate-100 text-slate-700 border-slate-300",
  AGUARDANDO_RESPOSTA: "bg-amber-50 text-amber-700 border-amber-200",
  DEVOLVIDA_SETOR: "bg-orange-50 text-orange-700 border-orange-200",
  EM_COMPARACAO: "bg-sky-50 text-sky-700 border-sky-200",
  CONCLUIDA: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export const STATUS_ENVIO_SEI_LABELS: Record<StatusEnvioSei, string> = {
  PENDENTE: "Pendente de Envio",
  ENVIADO_NO_PRAZO: "Enviado no Prazo",
  ENVIADO_EM_ATRASO: "Enviado em Atraso",
  ENVIADO_SEM_PRAZO: "Enviado (Sem Prazo)",
};

export const STATUS_ENVIO_SEI_COLORS: Record<StatusEnvioSei, string> = {
  PENDENTE: "bg-amber-50 text-amber-700 border-amber-200",
  ENVIADO_NO_PRAZO: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ENVIADO_EM_ATRASO: "bg-rose-50 text-rose-700 border-rose-200",
  ENVIADO_SEM_PRAZO: "bg-slate-100 text-slate-700 border-slate-200",
};

export const ORIGEM_ITEM_LABELS: Record<OrigemItemRevisao, string> = {
  LINHA_ATUAL: "Linha Atual",
  SUGESTAO_INCLUSAO: "Sugestão de Inclusão",
};

export const ORIGEM_ITEM_COLORS: Record<OrigemItemRevisao, string> = {
  LINHA_ATUAL: "bg-slate-100 text-slate-700 border-slate-200",
  SUGESTAO_INCLUSAO: "bg-teal-50 text-teal-700 border-teal-200",
};

export const RESULTADO_RETORNO_LABELS: Record<ResultadoRetorno, string> = {
  AGUARDANDO: "Aguardando",
  APROVADO_INTEGRAL: "Aprovado Integralmente",
  APROVADO_PARCIAL: "Aprovado Parcialmente",
  NEGADO: "Negado",
};

export const RESULTADO_RETORNO_COLORS: Record<ResultadoRetorno, string> = {
  AGUARDANDO: "bg-slate-100 text-slate-600 border-slate-200",
  APROVADO_INTEGRAL: "bg-emerald-50 text-emerald-700 border-emerald-200",
  APROVADO_PARCIAL: "bg-amber-50 text-amber-700 border-amber-200",
  NEGADO: "bg-rose-50 text-rose-700 border-rose-200",
};

export const SINALIZACAO_LABELS: Record<SinalizacaoItem, string> = {
  JA_POSSUI_CONTRATO: "Já possui contrato",
  NECESSARIO_AVALIACAO_OUTRA_AREA: "Necessário avaliação de outra área",
  LINHA_EXECUTADA_FORA_DO_PLANO: "Linha executada fora do plano",
};

export const SINALIZACAO_COLORS: Record<SinalizacaoItem, string> = {
  JA_POSSUI_CONTRATO: "bg-indigo-50 text-indigo-700 border-indigo-200",
  NECESSARIO_AVALIACAO_OUTRA_AREA: "bg-amber-50 text-amber-700 border-amber-200",
  LINHA_EXECUTADA_FORA_DO_PLANO: "bg-rose-50 text-rose-700 border-rose-200",
};

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CREATE: "Criação",
  UPDATE: "Atualização",
  ARCHIVE: "Arquivamento",
  RESTORE: "Restauração",
  SUBMIT_REVISION: "Envio da Revisão",
  SEND_TO_GCG: "Envio para GCG",
  REGISTER_RETURN: "Registro de Retorno",
  CONCLUDE_REVISION: "Conclusão da Revisão",
  POST_LOCK_CORRECTION: "Correção Pós-Finalização",
  RETURN_TO_SECTOR: "Devolução ao Setor",
  BACKUP_CREATE: "Backup Manual",
};

const LEGACY_ENUM_ALIASES: Record<string, string> = {
  DISPENSA_LICITACAO: "EMERGENCIAL",
  N_A: "NAO_CONTRATADO",
};

/** Safe lookup helper returning the localized label or the raw code as fallback. */
export function getEnumLabel(
  labels: Record<string, string>,
  value: string | null | undefined,
  fallback = "—"
): string {
  if (!value) return fallback;
  const alias = LEGACY_ENUM_ALIASES[value];
  return labels[value] ?? (alias ? labels[alias] : undefined) ?? value;
}

/** Safe lookup helper returning the badge CSS classes or neutral default classes. */
export function getEnumColor(
  colors: Record<string, string>,
  value: string | null | undefined,
  fallback = "bg-slate-100 text-slate-600 border-slate-200"
): string {
  if (!value) return fallback;
  const alias = LEGACY_ENUM_ALIASES[value];
  return colors[value] ?? (alias ? colors[alias] : undefined) ?? fallback;
}

/** Normalizes text for accent- and case-insensitive search in Portuguese. */
export { normalizeSearchText } from "@/lib/text-normalize";
