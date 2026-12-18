import { formatCurrencyBRL, roundCurrency } from "@/lib/format";
import type { RevisaoSlaInfo } from "@/lib/sla-revisao";
import {
  type AuditAction,
  type Custeio,
  type EntityType,
  type OrigemItemRevisao,
  type ResultadoRetorno,
  type Role,
  type SinalizacaoItem,
  type StatusRevisao,
  type TipoCusteioRevisao,
  hasExclusaoAlteracao,
  parseAlteracoesSolicitadas,
} from "@/types/constants";

export interface RevisaoCriadorResumo {
  id: string;
  name: string;
  email: string;
  role: Role | string;
}

export interface RevisaoUnidadeResumo {
  id: string;
  nome: string;
}

export interface RevisaoTotais {
  totalVigente: number;
  totalProposto: number;
  diferencaSolicitada: number;
  totalAprovado: number;
  totalItens: number;
  unidadesCount: number;
  aguardandoCount: number;
  aprovadosIntegralCount: number;
  aprovadosParcialCount: number;
  negadosCount: number;
}

export interface RevisaoListaItem {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  tipoCusteio?: TipoCusteioRevisao | null;
  statusRevisao: StatusRevisao;
  dataChegada: string | null;
  dataCriacao: string;
  dataEnvio: string | null;
  prazoRespostaSei: string | null;
  dataEnvioCorrecao: string | null;
  dataRetornoCorrecao: string | null;
  dataEnvioGcg: string | null;
  dataRetorno: string | null;
  observacaoGeral: string | null;
  criadoPorId: string | null;
  createdAt: string;
  updatedAt: string;
  criadoPor: RevisaoCriadorResumo | null;
  totalItens: number;
  unidadesCount: number;
  unidades: RevisaoUnidadeResumo[];
  totais: RevisaoTotais;
  contagemRetorno: Record<ResultadoRetorno, number>;
  sla: RevisaoSlaInfo;
}

export type RevisaoResumo = RevisaoListaItem;

export interface FatoRelevanteResumo {
  id: string;
  unidadeId: string;
  descricao: string;
  userId: string;
  userName: string;
  userRole: Role | string;
  createdAt: string;
  updatedAt: string;
}

export interface LinhaComObservacaoResumo {
  id: string;
  codigoLinha: string | null;
  area: string | null;
  descricao: string;
  custeio: Custeio | string;
  observacao: string;
}

export interface UnidadeContratoOption {
  id: string;
  nome: string;
  categoria: string;
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao?: string;
  _count: { linhas: number };
  totalLinhas: number;
  totalLinhasRegular: number;
  totalLinhasInvestimento: number;
  valorTotalVigente: number;
  fatosRelevantes: FatoRelevanteResumo[];
  linhasComObservacao: LinhaComObservacaoResumo[];
}

export interface ContratoGrupo {
  contratoGestao: string;
  totalUnidades: number;
  totalLinhasAtivas: number;
  valorTotalVigente: number;
  aditivosAtuais: string[];
  unidades: UnidadeContratoOption[];
}

export interface LinhaPdtOption {
  id: string;
  unidadeId: string;
  codigoLinha: string | null;
  area: string | null;
  descricao: string;
  custeio: Custeio;
  quantidade?: number | null;
  valorUnitario?: number | null;
  valorAtual: number;
  statusContratoAtual: string | null;
  tipoContratoAtual: string | null;
  processoSeiContratacao: string | null;
  fornecedorNome: string | null;
  observacao: string | null;
}

export interface UnidadeDoContrato {
  id: string;
  nome: string;
  categoria: string;
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao?: string;
  linhas: LinhaPdtOption[];
  fatosRelevantes: FatoRelevanteResumo[];
}

export interface ItemRevisaoDetalhe {
  id: string;
  revisaoId: string;
  unidadeId: string;
  linhaPdtId: string | null;
  origemItem: OrigemItemRevisao;
  codigoItem: string | null;
  area: string;
  custeio: Custeio;
  descricao: string;
  novaNomenclatura?: string | null;
  quantidade: number | null;
  valorUnitario: number | null;
  valorVigente: number | null;
  valorProposto: number | null;
  diferencaSolicitada: number | null;
  alteracaoSolicitada: string;
  justificativaTecnica: string | null;
  memoriaCalculo: string | null;
  sinalizacoes: string;
  sinalizacoesList: SinalizacaoItem[];
  resultadoRetorno: ResultadoRetorno;
  valorAprovado: number | null;
  diferencaAprovada: number | null;
  notaQuestionamento: string | null;
  precisaCorrecao: boolean;
  motivoDevolucao: string | null;
  createdAt: string;
  updatedAt: string;
  unidade: {
    id: string;
    nome: string;
    categoria: string;
    aditivoAtual: string;
    contratoGestao: string;
    vigenciaContratoGestao?: string;
  };
  linhaPdt: {
    id: string;
    codigoLinha: string | null;
    area: string | null;
    descricao: string;
    custeio: Custeio;
    quantidade?: number | null;
    valorUnitario?: number | null;
    valorAtual: number;
    statusContratoAtual: string | null;
    tipoContratoAtual: string | null;
    processoSeiContratacao: string | null;
    fornecedorNome: string | null;
    observacao: string | null;
    ativa: boolean;
    archivedAt: string | null;
  } | null;
}

export interface RevisaoCabecalho {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  tipoCusteio?: TipoCusteioRevisao | null;
  statusRevisao: StatusRevisao;
  dataChegada: string | null;
  dataCriacao: string;
  dataEnvio: string | null;
  prazoRespostaSei: string | null;
  dataEnvioCorrecao: string | null;
  dataRetornoCorrecao: string | null;
  dataEnvioGcg: string | null;
  dataRetorno: string | null;
  observacaoGeral: string | null;
  criadoPorId: string | null;
  createdAt: string;
  updatedAt: string;
  criadoPor: RevisaoCriadorResumo | null;
}

export type RevisaoDetalhe = RevisaoCabecalho;

export interface AuditLogEntry {
  id: string;
  entityType: EntityType | string;
  entityId: string;
  revisaoId: string | null;
  unidadeId: string | null;
  action: AuditAction | string;
  motivo: string | null;
  beforeJson: string | null;
  afterJson: string | null;
  userId: string;
  userName: string;
  userRole: Role | string;
  createdAt: string;
}

export interface RevisaoDetalheResponse {
  revisao: RevisaoCabecalho;
  itens: ItemRevisaoDetalhe[];
  unidadesDoContrato: UnidadeDoContrato[];
  totais: RevisaoTotais;
  auditLogs: AuditLogEntry[];
  sla: RevisaoSlaInfo;
  totalItensRevisao?: number;
  itensParaCorrecaoCount?: number;
}

export interface UnidadeImpactadaOption {
  id: string;
  nome: string;
  aditivoAtual: string;
  vigenciaContratoGestao?: string;
}

export interface ConclusaoResumo {
  atualizadas: number;
  incluidas: number;
  excluidas: number;
  negadas: number;
  atualizarAditivoUnidades: boolean;
  unidadesAditivoAtualizadas: number;
  novaVigencia?: string | null;
  unidadesVigenciaAtualizadas?: number;
  backupFile: string;
}

const CURRENCY_INPUT_FMT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats a numeric value for Brazilian text inputs (e.g. 1234.56 -> "1.234,56"). */
export function formatCurrencyInputBR(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  return CURRENCY_INPUT_FMT.format(roundCurrency(value));
}

/** Formats a signed monetary delta in BRL (+R$ 100,00 / -R$ 100,00 / R$ 0,00). */
export function formatDeltaBRL(
  value: number | null | undefined,
  fallback = "—"
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = roundCurrency(value);
  if (rounded === 0) return formatCurrencyBRL(0);
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${formatCurrencyBRL(Math.abs(rounded))}`;
}

/** Returns the effective approved monetary amount for a revision item. */
export function getEffectiveApprovedValue(item: {
  resultadoRetorno: ResultadoRetorno | string;
  origemItem?: OrigemItemRevisao | string;
  alteracaoSolicitada?: string | null;
  valorAprovado: number | null;
  valorProposto: number | null;
  valorVigente: number | null;
}): number | null {
  if (item.resultadoRetorno === "NEGADO") {
    return item.origemItem === "LINHA_ATUAL"
      ? roundCurrency(item.valorVigente ?? 0)
      : 0;
  }
  if (item.resultadoRetorno === "APROVADO_INTEGRAL") {
    if (hasExclusaoAlteracao(parseAlteracoesSolicitadas(item.alteracaoSolicitada))) {
      return 0;
    }
    return roundCurrency(item.valorAprovado ?? item.valorProposto ?? item.valorVigente ?? 0);
  }
  if (item.resultadoRetorno === "APROVADO_PARCIAL") {
    return item.valorAprovado !== null
      ? roundCurrency(item.valorAprovado)
      : item.valorProposto !== null
        ? roundCurrency(item.valorProposto)
        : null;
  }
  return null;
}

/** Computes diferenca between approved and proposed amounts. */
export function computeDeltaAprovadoVsProposto(item: {
  resultadoRetorno: ResultadoRetorno | string;
  origemItem?: OrigemItemRevisao | string;
  alteracaoSolicitada?: string | null;
  valorAprovado: number | null;
  valorProposto: number | null;
  valorVigente: number | null;
}): number | null {
  const effectiveApproved = getEffectiveApprovedValue(item);
  if (effectiveApproved === null) return null;
  return roundCurrency(effectiveApproved - (item.valorProposto ?? 0));
}

/** Computes diferenca between approved and vigente amounts. */
export function computeDeltaAprovadoVsVigente(item: {
  resultadoRetorno: ResultadoRetorno | string;
  origemItem?: OrigemItemRevisao | string;
  alteracaoSolicitada?: string | null;
  valorAprovado: number | null;
  valorProposto: number | null;
  valorVigente: number | null;
}): number | null {
  const effectiveApproved = getEffectiveApprovedValue(item);
  if (effectiveApproved === null) return null;
  return roundCurrency(effectiveApproved - (item.valorVigente ?? 0));
}

/** Computes consolidated totals matching backend _helpers.ts for any subset of items. */
export function computeTotalsForItems(items: ItemRevisaoDetalhe[]): RevisaoTotais {
  let totalVigente = 0;
  let totalProposto = 0;
  let diferencaSolicitada = 0;
  let totalAprovado = 0;
  let aguardandoCount = 0;
  let aprovadosIntegralCount = 0;
  let aprovadosParcialCount = 0;
  let negadosCount = 0;
  const unidadeIds = new Set<string>();

  for (const item of items) {
    unidadeIds.add(item.unidadeId);
    totalVigente += item.valorVigente ?? 0;
    totalProposto += item.valorProposto ?? 0;
    diferencaSolicitada +=
      item.diferencaSolicitada ??
      (item.valorProposto !== null ? roundCurrency(item.valorProposto - (item.valorVigente ?? 0)) : 0);

    switch (item.resultadoRetorno) {
      case "APROVADO_INTEGRAL":
        aprovadosIntegralCount += 1;
        totalAprovado += getEffectiveApprovedValue(item) ?? 0;
        break;
      case "APROVADO_PARCIAL":
        aprovadosParcialCount += 1;
        totalAprovado += getEffectiveApprovedValue(item) ?? 0;
        break;
      case "NEGADO":
        negadosCount += 1;
        totalAprovado += getEffectiveApprovedValue(item) ?? 0;
        break;
      case "AGUARDANDO":
      default:
        aguardandoCount += 1;
        break;
    }
  }

  return {
    totalVigente: roundCurrency(totalVigente),
    totalProposto: roundCurrency(totalProposto),
    diferencaSolicitada: roundCurrency(diferencaSolicitada),
    totalAprovado: roundCurrency(totalAprovado),
    totalItens: items.length,
    unidadesCount: unidadeIds.size,
    aguardandoCount,
    aprovadosIntegralCount,
    aprovadosParcialCount,
    negadosCount,
  };
}

/** Estimates conclusion impact counts for preview in the conclusion modal. */
export function computeConclusaoPreview(items: ItemRevisaoDetalhe[]) {
  let atualizadas = 0;
  let incluidas = 0;
  let excluidas = 0;
  let negadas = 0;
  const unidadesImpactadas = new Map<string, UnidadeImpactadaOption>();

  for (const item of items) {
    if (!unidadesImpactadas.has(item.unidadeId)) {
      unidadesImpactadas.set(item.unidadeId, {
        id: item.unidadeId,
        nome: item.unidade.nome,
        aditivoAtual: item.unidade.aditivoAtual,
        vigenciaContratoGestao: item.unidade.vigenciaContratoGestao,
      });
    }

    if (item.resultadoRetorno === "NEGADO") {
      negadas += 1;
      continue;
    }
    if (
      item.resultadoRetorno !== "APROVADO_INTEGRAL" &&
      item.resultadoRetorno !== "APROVADO_PARCIAL"
    ) {
      continue;
    }

    const isExclusao = hasExclusaoAlteracao(
      parseAlteracoesSolicitadas(item.alteracaoSolicitada)
    );

    if (item.origemItem === "LINHA_ATUAL" && item.linhaPdtId) {
      if (isExclusao) {
        excluidas += 1;
      } else {
        atualizadas += 1;
      }
    } else if (!isExclusao) {
      incluidas += 1;
    }
  }

  return {
    atualizadas,
    incluidas,
    excluidas,
    negadas,
    unidadesImpactadas: Array.from(unidadesImpactadas.values()),
  };
}
