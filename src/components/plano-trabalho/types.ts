import type { SituacaoContratualLinha } from "@/lib/contratos/consultas";

export interface PlanoLinhaPdt {
  id: string;
  codigoLinha: string | null;
  area: string | null;
  descricao: string;
  custeio: string;
  quantidade: number | null;
  valorUnitario: number | null;
  valorAtual: number;
  statusContratoAtual: string | null;
  tipoContratoAtual: string | null;
  fornecedorNome: string | null;
  processoSeiContratacao: string | null;
  contratacao?: SituacaoContratualLinha;
  matchServico?: boolean;
}

export interface PlanoUnidadeItem {
  id: string;
  nome: string;
  categoria: string;
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao: string;
  ativa: boolean;
  archivedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  totalLinhas: number;
  valorTotalVigente: number;
  valorRegular: number;
  valorRegularAnual: number;
  valorInvestimento: number;
  valorTotalAnualizado: number;
  statusRevisaoMaisRecente: string | null;
  ultimaRevisaoId?: string | null;
  ultimaRevisaoTitulo?: string | null;
  linhasMatchCount?: number;
  linhas: PlanoLinhaPdt[];
}

export interface UnidadesApiResponse {
  unidades: PlanoUnidadeItem[];
  categoriasDisponiveis?: string[];
  contratosGestaoDisponiveis?: string[];
  servicosDisponiveis?: string[];
}
