export interface LinhaCamposContratuais {
  statusContratoAtual: string | null;
  tipoContratoAtual: string | null;
  fornecedorNome: string | null;
  processoSeiContratacao: string | null;
}

export type EstagioAtendimento = "EM_EXECUCAO" | "ASSINADO" | "EM_ANDAMENTO";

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
}

export interface SituacaoContratualResumo {
  vigente: ReferenciaAtendimentoResumo | null;
  sucessor: ReferenciaAtendimentoResumo | null;
  historico: ReferenciaAtendimentoResumo[];
}

function normalizarTipoContrato(tipo: string | null): string | null {
  if (tipo === "DISPENSA_LICITACAO") return "EMERGENCIAL";
  return tipo;
}

/**
 * Pure helper (safe for client & server) that derives the effective contractual
 * status/type/supplier/SEI fields for a PDT line from its real Gestão de Contratos /
 * Gestão de Licitações state, falling back to stored manual fields when unmanaged.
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
    return {
      statusContratoAtual: isAssinado ? "CONTRATO_ASSINADO" : "CONTRATACAO_EM_ANDAMENTO",
      tipoContratoAtual: normalizarTipoContrato(situacao.sucessor.tipo),
      fornecedorNome: situacao.sucessor.fornecedor ?? linha.fornecedorNome,
      processoSeiContratacao: situacao.sucessor.sei ?? linha.processoSeiContratacao,
    };
  }
  if (situacao && situacao.historico.length > 0) {
    return {
      statusContratoAtual: "NAO_CONTRATADO",
      tipoContratoAtual: null,
      fornecedorNome: null,
      processoSeiContratacao: null,
    };
  }
  return {
    statusContratoAtual: linha.statusContratoAtual,
    tipoContratoAtual: normalizarTipoContrato(linha.tipoContratoAtual),
    fornecedorNome: linha.fornecedorNome,
    processoSeiContratacao: linha.processoSeiContratacao,
  };
}
