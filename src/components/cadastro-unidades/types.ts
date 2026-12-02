import type { StatusRevisao, UnidadeCategoria } from "@/types/domain";

export interface CadastroUnidadeItem {
  id: string;
  nome: string;
  categoria: UnidadeCategoria | string;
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
  valorRegularAnual: number;
  valorInvestimento: number;
  valorTotalAnualizado: number;
  statusRevisaoMaisRecente: StatusRevisao | null;
  ultimaRevisaoId: string | null;
  ultimaRevisaoTitulo: string | null;
}

export interface CadastroUnidadesResponse {
  unidades: CadastroUnidadeItem[];
  categoriasDisponiveis: string[];
  contratosGestaoDisponiveis: string[];
}

export function isUnidadeAtiva(
  unidade: Pick<CadastroUnidadeItem, "ativa" | "archivedAt">
): boolean {
  return unidade.ativa && unidade.archivedAt === null;
}

export function normalizeSearchPT(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
