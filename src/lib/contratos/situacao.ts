export interface LinhaCamposContratuais {
  statusContratoAtual: string | null;
  tipoContratoAtual: string | null;
  fornecedorNome: string | null;
  processoSeiContratacao: string | null;
}

export type EstagioAtendimento =
  | "EM_EXECUCAO"
  | "ASSINADO"
  | "PROCESSO_LICITATORIO_ABERTO"
  | "EM_ANDAMENTO";

export interface ReferenciaAtendimentoResumo {
  processoId: string;
  rota?: "/licitacoes" | "/contratos";
  ancora?: string;
  estagio?: EstagioAtendimento;
  contratoNumero?: string | null;
  nome: string;
  fornecedor: string | null;
  tipo: string;
  sei: string | null;
  inicio: string | null;
  fim: string | null;
  ordem: string | null;
  quantidade?: number | null;
  valorUnitario?: number | null;
  valorContratado?: number | null;
}

export interface MetricasLinhaFinanceira {
  quantidade: number | null;
  valorUnitario: number | null;
  valorTotalPdt: number;
  valorTotalContratado: number | null;
  diferenca: number | null;
  percentualDiferenca: number | null;
}

export function derivarMetricasLinha(
  linha: {
    quantidade?: number | null;
    valorUnitario?: number | null;
    valorAtual: number;
  },
  situacao?: SituacaoContratualResumo | null,
): MetricasLinhaFinanceira {
  const refAtiva = situacao?.vigente ?? situacao?.sucessor ?? null;
  const isContrato = Boolean(
    situacao?.vigente ||
      (situacao?.sucessor &&
        (situacao.sucessor.estagio === "ASSINADO" ||
          Boolean(situacao.sucessor.contratoNumero) ||
          situacao.sucessor.rota === "/contratos")),
  );

  const quantidade =
    refAtiva?.quantidade !== undefined && refAtiva.quantidade !== null
      ? refAtiva.quantidade
      : linha.quantidade !== undefined && linha.quantidade !== null
        ? linha.quantidade
        : null;

  const valorUnitario =
    refAtiva?.valorUnitario !== undefined && refAtiva.valorUnitario !== null
      ? refAtiva.valorUnitario
      : linha.valorUnitario !== undefined && linha.valorUnitario !== null
        ? linha.valorUnitario
        : null;

  const valorTotalPdt = Math.round(linha.valorAtual * 100) / 100;
  const valorTotalContratado =
    isContrato && refAtiva?.valorContratado !== undefined && refAtiva.valorContratado !== null
      ? Math.round(refAtiva.valorContratado * 100) / 100
      : null;

  const diferenca =
    valorTotalContratado !== null
      ? Math.round((valorTotalContratado - valorTotalPdt) * 100) / 100
      : null;
  const percentualDiferenca =
    diferenca !== null && valorTotalPdt > 0
      ? Math.round((diferenca / valorTotalPdt) * 1000) / 10
      : null;

  return {
    quantidade,
    valorUnitario,
    valorTotalPdt,
    valorTotalContratado,
    diferenca,
    percentualDiferenca,
  };
}

export interface SituacaoContratualResumo {
  vigente: ReferenciaAtendimentoResumo | null;
  sucessor: ReferenciaAtendimentoResumo | null;
  historico: ReferenciaAtendimentoResumo[];
}

export function normalizarStatusContrato(status: string | null | undefined): string {
  const trimmed = status?.trim();
  if (!trimmed || trimmed === "N_A") return "NAO_CONTRATADO";
  return trimmed;
}

export function normalizarTipoContrato(tipo: string | null | undefined): string {
  const trimmed = tipo?.trim();
  if (!trimmed || trimmed === "N_A") return "NAO_CONTRATADO";
  if (trimmed === "DISPENSA_LICITACAO") return "EMERGENCIAL";
  return trimmed;
}

/**
 * Pure helper (safe for client & server) that derives the effective contractual
 * status/type/supplier/SEI fields for a PDT line from its real Gestão de Contratos /
 * Gestão de Licitações state, falling back to stored manual fields (normalized to
 * "NAO_CONTRATADO" instead of null/"N_A").
 */
export function derivarCamposContratuais(
  linha: LinhaCamposContratuais,
  situacao?: SituacaoContratualResumo | null,
): LinhaCamposContratuais {
  if (situacao?.vigente) {
    return {
      statusContratoAtual: "CONTRATO_EM_EXECUCAO",
      tipoContratoAtual: normalizarTipoContrato(situacao.vigente.tipo),
      fornecedorNome: situacao.vigente.fornecedor,
      processoSeiContratacao: situacao.vigente.sei,
    };
  }
  if (situacao?.sucessor) {
    const isAssinado =
      situacao.sucessor.estagio === "ASSINADO" ||
      Boolean(situacao.sucessor.contratoNumero) ||
      situacao.sucessor.rota === "/contratos";
    const statusContratoAtual = isAssinado
      ? "CONTRATO_ASSINADO"
      : situacao.sucessor.estagio === "PROCESSO_LICITATORIO_ABERTO"
        ? "PROCESSO_LICITATORIO_ABERTO"
        : "CONTRATACAO_EM_ANDAMENTO";
    return {
      statusContratoAtual,
      tipoContratoAtual: normalizarTipoContrato(situacao.sucessor.tipo),
      fornecedorNome: situacao.sucessor.fornecedor ?? linha.fornecedorNome,
      processoSeiContratacao: situacao.sucessor.sei ?? linha.processoSeiContratacao,
    };
  }
  if (situacao && situacao.historico.length > 0) {
    return {
      statusContratoAtual: "NAO_CONTRATADO",
      tipoContratoAtual: "NAO_CONTRATADO",
      fornecedorNome: null,
      processoSeiContratacao: null,
    };
  }
  return {
    statusContratoAtual: normalizarStatusContrato(linha.statusContratoAtual),
    tipoContratoAtual: normalizarTipoContrato(linha.tipoContratoAtual),
    fornecedorNome: linha.fornecedorNome,
    processoSeiContratacao: linha.processoSeiContratacao,
  };
}
