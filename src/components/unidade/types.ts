import { roundCurrency } from "@/lib/format";
import type { SituacaoContratualLinha } from "@/lib/contratos/consultas";
import type { RevisaoSlaInfo } from "@/lib/sla-revisao";
import type {
  AuditAction,
  Custeio,
  EntityType,
  OrigemItemRevisao,
  ResultadoRetorno,
  Role,
  SinalizacaoItem,
  StatusContrato,
  StatusRevisao,
  TipoContrato,
  TipoCusteioRevisao,
} from "@/types/domain";

export interface UnidadeDetail {
  id: string;
  nome: string;
  categoria: string;
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao: string;
  ativa: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  totalLinhas: number;
  valorTotalVigente: number;
  valorRegular: number;
  valorInvestimento: number;
  statusRevisaoMaisRecente: StatusRevisao | null;
  ultimaRevisaoId: string | null;
  ultimaRevisaoTitulo: string | null;
}

export interface LinhaPdtRecord {
  id: string;
  unidadeId: string;
  codigoLinha: string | null;
  area: string | null;
  descricao: string;
  custeio: Custeio | string;
  quantidade?: number | null;
  valorUnitario?: number | null;
  valorAtual: number;
  statusContratoAtual: StatusContrato | string | null;
  tipoContratoAtual: TipoContrato | string | null;
  processoSeiContratacao: string | null;
  fornecedorNome: string | null;
  contratacao?: SituacaoContratualLinha;
  observacao: string | null;
  ativa: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HistoricoLinhaRecord {
  id: string;
  linhaPdtId: string;
  unidadeId: string;
  revisaoId: string | null;
  aditivoReferencia: string;
  descricaoAnterior: string;
  custeioAnterior: Custeio | string;
  valorAnterior: number;
  dataArquivamento: string;
  revisao: {
    id: string;
    tituloReferencia: string;
    processoSei: string;
  } | null;
  linhaPdt: {
    id: string;
    codigoLinha: string | null;
    area: string | null;
    descricao: string;
    ativa: boolean;
  } | null;
}

export interface UnidadeItemRevisaoRecord {
  id: string;
  revisaoId: string;
  unidadeId: string;
  linhaPdtId: string | null;
  origemItem: OrigemItemRevisao | string;
  codigoItem: string | null;
  area: string;
  custeio: Custeio | string;
  descricao: string;
  novaNomenclatura?: string | null;
  quantidade?: number | null;
  valorUnitario?: number | null;
  valorVigente: number | null;
  valorProposto: number | null;
  diferencaSolicitada: number | null;
  diferencaAprovada: number | null;
  alteracaoSolicitada: string;
  justificativaTecnica: string | null;
  memoriaCalculo: string | null;
  sinalizacoes: string;
  sinalizacoesParsed?: SinalizacaoItem[];
  resultadoRetorno: ResultadoRetorno | string;
  valorAprovado: number | null;
  notaQuestionamento: string | null;
  precisaCorrecao?: boolean;
  motivoDevolucao?: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RevisaoComparativoSummary {
  totalItens: number;
  totalVigente: number;
  totalProposto: number;
  diferencaSolicitada: number;
  totalAprovado: number;
  diferencaAprovada: number;
  aguardandoCount: number;
  aprovadosIntegralCount: number;
  aprovadosParcialCount: number;
  negadosCount: number;
}

export interface UnidadeRevisaoRecord {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  tipoCusteio?: TipoCusteioRevisao | string | null;
  statusRevisao: StatusRevisao | string;
  dataChegada: string | null;
  dataCriacao: string;
  dataEnvio: string | null;
  prazoRespostaSei: string | null;
  dataEnvioCorrecao: string | null;
  dataRetornoCorrecao: string | null;
  dataEnvioGcg: string | null;
  dataRetorno: string | null;
  observacaoGeral: string | null;
  createdAt: string;
  updatedAt: string;
  itens: UnidadeItemRevisaoRecord[];
  comparativo: RevisaoComparativoSummary;
  sla?: RevisaoSlaInfo;
}

export interface FatoRelevanteUnidadeRecord {
  id: string;
  unidadeId: string;
  descricao: string;
  userId: string;
  userName: string;
  userRole: Role | string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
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

export interface UnidadeDetailResponse {
  unidade: UnidadeDetail;
  linhas: LinhaPdtRecord[];
  historicos: HistoricoLinhaRecord[];
  revisoes: UnidadeRevisaoRecord[];
  fatosRelevantes: FatoRelevanteUnidadeRecord[];
  auditLogs: AuditLogRecord[];
}

/** Accent- and case-insensitive search normalization for PT-BR strings. */
export function normalizeSearchText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const decimalBRFormatter = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats a numeric value as PT-BR decimal (e.g. "9.019,87") for form inputs. */
export function formatDecimalInputBR(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return decimalBRFormatter.format(roundCurrency(value));
}

const signedCurrencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats a currency delta with explicit + / - prefix and semantic color class. */
export function formatSignedDeltaBRL(delta: number | null | undefined): {
  text: string;
  colorClass: string;
} {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return { text: "—", colorClass: "text-slate-400" };
  }
  const rounded = roundCurrency(delta);
  if (rounded > 0) {
    return {
      text: `+${signedCurrencyFormatter.format(rounded)}`,
      colorClass: "text-amber-700",
    };
  }
  if (rounded < 0) {
    return {
      text: `-${signedCurrencyFormatter.format(Math.abs(rounded))}`,
      colorClass: "text-emerald-700",
    };
  }
  return {
    text: signedCurrencyFormatter.format(0),
    colorClass: "text-slate-600",
  };
}
