import type { MonitoramentoSlaData, RevisaoSlaInfo } from "@/lib/sla-revisao";
import type { StatusRevisao } from "@/types/domain";

export interface DashboardGerencialFilters {
  categoria: string;
  unidadeId: string;
  contratoGestao: string;
  custeio: string;
  subcategoria: string;
  servico: string;
  statusContrato: string;
  tipoContrato: string;
}

export const EMPTY_DASHBOARD_FILTERS: DashboardGerencialFilters = {
  categoria: "",
  unidadeId: "",
  contratoGestao: "",
  custeio: "",
  subcategoria: "",
  servico: "",
  statusContrato: "",
  tipoContrato: "",
};

export interface FilterOptionItem {
  value: string;
  label: string;
}

export interface UnidadeFilterOption {
  id: string;
  nome: string;
  categoria: string;
}

export interface ServicoFilterOption {
  value: string;
  label: string;
  subcategoria: string;
  categoriaObjeto: string;
}

export interface DashboardFilterOptions {
  categorias: string[];
  unidades: UnidadeFilterOption[];
  contratos: string[];
  subcategorias: string[];
  servicos: ServicoFilterOption[];
  statusContratos: FilterOptionItem[];
  tiposContrato: FilterOptionItem[];
}

export interface DashboardGerencialKpis {
  valorTotalAnualizado: number;
  valorRegularMensal: number;
  valorRegularAnual: number;
  valorInvestimento: number;
  pctRegularAnual: number;
  pctInvestimento: number;
  totalUnidades: number;
  unidadesComLinhas: number;
  totalLinhas: number;
  totalLinhasRegular: number;
  totalLinhasInvestimento: number;
  totalObjetos: number;
  totalGrupos: number;
  totalClassificadosStatus: number;
  totalEmExecucao: number;
  pctEmExecucaoClassificados: number;
  pctEmExecucaoTotal: number;
  totalNaoInformadoStatus: number;
  valorAnualNaoInformadoStatus: number;
  totalNaoContratado: number;
  valorAnualNaoContratado: number;
  totalIndenizatorio: number;
  valorAnualIndenizatorio: number;
  revisoesEmAndamento: number;
  revisoesTotal: number;
}

export interface TipoUnidadeResumo {
  categoria: string;
  qtdUnidades: number;
  qtdLinhas: number;
  valorRegularMensal: number;
  valorRegularAnual: number;
  valorInvestimento: number;
  valorTotalAnualizado: number;
  pctTotal: number;
}

export interface GovernancaSlice {
  key: string;
  label: string;
  qtdLinhas: number;
  valorTotalAnualizado: number;
  pctLinhas: number;
}

export interface GovernancaContratualData {
  porStatus: GovernancaSlice[];
  porTipoContrato: GovernancaSlice[];
  taxaPreenchimentoStatus: number;
  taxaPreenchimentoTipo: number;
}

export interface ParetoGrupoItem {
  subcategoria: string;
  qtdUnidades: number;
  qtdLinhas: number;
  valorTotalAnualizado: number;
  pctTotal: number;
  pctAcumulado: number;
}

export interface ParetoObjetoItem {
  label: string;
  subcategoria: string;
  qtdUnidades: number;
  qtdLinhas: number;
  valorTotalAnualizado: number;
  pctTotal: number;
  pctAcumulado: number;
}

export interface ParetoServicoItem {
  label: string;
  subcategoria: string;
  categoriaObjeto: string;
  qtdUnidades: number;
  qtdLinhas: number;
  valorTotalAnualizado: number;
  pctTotal: number;
  pctAcumulado: number;
}

export interface ParetoLinhaDetalhe {
  linhaId: string;
  unidadeId: string;
  unidadeNome: string;
  unidadeCategoria: string;
  descricao: string;
  subcategoria: string;
  categoriaObjeto: string;
  custeio: string;
  quantidade: number | null;
  valorUnitario: number | null;
  valorTotal: number;
  valorTotalContratado: number | null;
  diferencaContratado: number | null;
  percentualDiferenca: number | null;
  valorAnualizado: number;
  statusContratoKey: string;
  statusContratoLabel: string;
  tipoContratoKey: string;
  tipoContratoLabel: string;
}

export type VigenciaBucketKey =
  | "VENCIDOS"
  | "ATE_90_DIAS"
  | "ATE_12_MESES"
  | "ACIMA_12_MESES";

export type RadarVigenciaBucketKey = VigenciaBucketKey;

export interface VigenciaBucket {
  key: VigenciaBucketKey;
  label: string;
  qtdContratos: number;
  qtdUnidades: number;
  valorTotalAnualizado: number;
}

export interface ProximoVencimentoItem {
  contratoGestao: string;
  aditivoAtual: string;
  proximaVigencia: string;
  diasRestantes: number;
  bucket: VigenciaBucketKey;
  qtdUnidades: number;
  valorTotalAnualizado: number;
}

export interface RadarVigenciasData {
  buckets: VigenciaBucket[];
  contratos: ProximoVencimentoItem[];
  proximosVencimentos: ProximoVencimentoItem[];
}

export interface RevisaoStatusCount {
  key: StatusRevisao;
  label: string;
  qtd: number;
}

export interface RevisaoRecenteItem {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  statusRevisao: StatusRevisao;
  dataCriacao?: string;
  dataEnvio?: string | null;
  prazoRespostaSei?: string | null;
  dataEnvioCorrecao?: string | null;
  dataRetornoCorrecao?: string | null;
  dataEnvioGcg?: string | null;
  dataRetorno?: string | null;
  sla?: RevisaoSlaInfo;
}

export interface RadarRevisoesData {
  totalRevisoes: number;
  emAndamento: number;
  porStatus: RevisaoStatusCount[];
  financeiro: {
    valorVigente: number;
    valorProposto: number;
    valorAprovado: number;
    deltaProposto: number;
    deltaAprovado: number;
  };
  recentes: RevisaoRecenteItem[];
}

export interface MatrizContratoRow {
  contratoGestao: string;
  aditivoAtual: string;
  proximaVigencia: string;
  diasRestantes: number;
  qtdUnidades: number;
  qtdLinhas: number;
  valorRegularMensal: number;
  valorRegularAnual: number;
  valorInvestimento: number;
  valorTotalAnualizado: number;
  pctTotal: number;
}

export interface MatrizUnidadeRow {
  id: string;
  nome: string;
  categoria: string;
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao: string;
  qtdLinhas: number;
  valorRegularMensal: number;
  valorRegularAnual: number;
  valorInvestimento: number;
  valorTotalAnualizado: number;
  pctTotal: number;
}

export interface DashboardGerencialResponse {
  filterOptions: DashboardFilterOptions;
  kpis: DashboardGerencialKpis;
  porTipoUnidade: TipoUnidadeResumo[];
  governancaContratual: GovernancaContratualData;
  paretoGrupos: ParetoGrupoItem[];
  paretoObjetos: ParetoObjetoItem[];
  paretoServicos: ParetoServicoItem[];
  paretoLinhas: ParetoLinhaDetalhe[];
  radarVigencias?: RadarVigenciasData;
  radarRevisoes?: RadarRevisoesData;
  monitoramentoSla: MonitoramentoSlaData;
  matrizContratos: MatrizContratoRow[];
  matrizUnidades: MatrizUnidadeRow[];
}

/** Formats BRL in concise PT-BR notation for chart axes & labels (e.g. R$ 13,2M, R$ 550K). */
export function formatCompactBRL(value: number): string {
  if (!Number.isFinite(value)) return "R$ 0";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);

  if (abs >= 1_000_000_000) {
    const formatted = (abs / 1_000_000_000).toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `${sign}R$ ${formatted}B`;
  }
  if (abs >= 1_000_000) {
    const formatted = (abs / 1_000_000).toLocaleString("pt-BR", {
      minimumFractionDigits: abs >= 100_000_000 ? 0 : 1,
      maximumFractionDigits: 1,
    });
    return `${sign}R$ ${formatted}M`;
  }
  if (abs >= 1_000) {
    const formatted = (abs / 1_000).toLocaleString("pt-BR", {
      minimumFractionDigits: abs >= 100_000 ? 0 : 1,
      maximumFractionDigits: abs >= 100_000 ? 0 : 1,
    });
    return `${sign}R$ ${formatted}K`;
  }
  return `${sign}R$ ${Math.round(abs).toLocaleString("pt-BR")}`;
}

export function formatPercentBR(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return "0,0%";
  return `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function shortenUnitCategory(categoria: string): string {
  switch (categoria.toUpperCase()) {
    case "UNIDADES DE PRONTO ATENDIMENTO":
      return "UPAs";
    case "CENTRO ESPECIALIZADO":
      return "Centro Esp.";
    case "SERVIÇOS DIVERSOS":
      return "Serv. Diversos";
    case "POLICLINICAS":
      return "Policlínicas";
    case "LABORATÓRIO":
      return "Laboratório";
    case "HEMORREDE":
      return "Hemorrede";
    case "HOSPITAL":
      return "Hospitais";
    default:
      return categoria;
  }
}

export function formatUnitCategoryLabel(categoria: string): string {
  switch (categoria.toUpperCase()) {
    case "UNIDADES DE PRONTO ATENDIMENTO":
      return "Unidades de Pronto Atendimento (UPA)";
    case "CENTRO ESPECIALIZADO":
      return "Centro Especializado";
    case "SERVIÇOS DIVERSOS":
      return "Serviços Diversos";
    case "POLICLINICAS":
      return "Policlínicas";
    case "LABORATÓRIO":
      return "Laboratório";
    case "HEMORREDE":
      return "Hemorrede";
    case "HOSPITAL":
      return "Hospital";
    default:
      return categoria;
  }
}
