export const modalidades = [
  "LICITATORIO",
  "EMERGENCIAL",
  "INDENIZATORIO",
  "ATA_REGISTRO_PRECO",
] as const;
export type ModalidadeContratacao = (typeof modalidades)[number];

export const agrupamentos = ["LOTE_UNICO", "POR_ITEM", "POR_LOTE"] as const;
export type AgrupamentoContratacao = (typeof agrupamentos)[number];

export const resultados = ["HOMOLOGADA", "FRACASSADA"] as const;
export const bases = ["MENSAL", "PONTUAL"] as const;
export const tiposOrdem = ["SERVICO", "FORNECIMENTO"] as const;
export const custeiosItem = ["REGULAR", "INVESTIMENTO"] as const;
export const modosAlocacao = ["POR_UNIDADE", "POR_LOTE"] as const;
export type ModoAlocacao = (typeof modosAlocacao)[number];
export const tiposFiscal = ["FISCAL_ADMINISTRATIVO", "FISCAL_TECNICO"] as const;
export type TipoFiscalContrato = (typeof tiposFiscal)[number];
export type TipoFiscal = TipoFiscalContrato;

export const TIPO_FISCAL_LABELS: Record<TipoFiscal, string> = {
  FISCAL_ADMINISTRATIVO: "Fiscal Administrativo",
  FISCAL_TECNICO: "Fiscal Técnico",
};

export interface FiscalRecord {
  id: string;
  nomeCompleto: string;
  matricula: string;
  cargo: string;
  unidadeId: string | null;
  unidadeNome: string;
  sedeEmserh: boolean;
  setorSede: string | null;
  ativo: boolean;
  totalContratos: number;
  createdAt: string;
}

export interface ContratoFiscalExibicao {
  id: string;
  fiscalId: string;
  tipo: TipoFiscal;
  nomeCompleto: string;
  matricula: string;
  cargo: string;
  unidadeNome: string;
  sedeEmserh: boolean;
  setorSede: string | null;
}

export function modalidadeComDisputa(modalidade: string): boolean {
  return modalidade === "LICITATORIO" || modalidade === "ATA_REGISTRO_PRECO";
}

export const labels: Record<string, string> = {
  LICITATORIO: "Licitação",
  EMERGENCIAL: "Emergencial",
  DISPENSA_LICITACAO: "Emergencial",
  INDENIZATORIO: "Indenizatório",
  ATA_REGISTRO_PRECO: "Ata de Registro de Preço",
  LOTE_UNICO: "Lote único",
  POR_ITEM: "Por item",
  POR_LOTE: "Por Lote",
  POR_UNIDADE: "Por Unidade",
  FISCAL_ADMINISTRATIVO: "Fiscal Administrativo",
  FISCAL_TECNICO: "Fiscal Técnico",
  REGULAR: "Regular (Mensal)",
  INVESTIMENTO: "Investimento (Pontual)",
  PENDENTE: "Pendente",
  HOMOLOGADA: "Homologado",
  FRACASSADA: "Fracassado",
  MENSAL: "Mensal",
  PONTUAL: "Total pontual",
  SERVICO: "Ordem de Serviço",
  FORNECIMENTO: "Ordem de Fornecimento",
  NAO_INICIADO: "Não Iniciado",
  ABERTA_LICITACAO: "Processo Licitatório Aberto",
  ABERTA_ATA: "Abertura de Ata de Registro de Preço",
  ABERTA_EMERGENCIAL: "Abertura de Processo Emergencial",
  ABERTA_INDENIZATORIO: "Abertura de Processo Indenizatório",
  ABERTA_DISPENSA: "Abertura de Processo Emergencial",
  AUTORIZADA: "Autorizada",
  PARCIAL: "Resultado parcial",
  ASSINADO: "Contrato assinado",
  EM_EXECUCAO: "Contrato em Execução",
  ENCERRADO: "Encerrado",
  ARQUIVADO: "Arquivado",
};

export const diaISO = (date: Date) => date.toISOString().slice(0, 10);
export const diaBanco = (value: string) => new Date(value + "T00:00:00.000Z");

const SAO_PAULO_DATE_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function hojeSaoPaulo(now = new Date()) {
  const parts = SAO_PAULO_DATE_FORMATTER.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;
  return [get("year"), get("month"), get("day")].join("-");
}

export function compararValores(aprovado: number, contratado: number) {
  const diferenca = Math.round((contratado - aprovado) * 100) / 100;
  return {
    aprovado,
    contratado,
    diferenca,
    percentual: aprovado > 0 ? (diferenca / aprovado) * 100 : null,
  };
}

export function resumoDisputas(resultadosAtuais: string[]) {
  const homologados = resultadosAtuais.filter((r) => r === "HOMOLOGADA").length;
  const fracassados = resultadosAtuais.filter((r) => r === "FRACASSADA").length;
  return {
    homologados,
    fracassados,
    pendentes: resultadosAtuais.length - homologados - fracassados,
  };
}

export function estadoProcesso(
  modalidade: string,
  aberto: boolean,
  autorizado: boolean,
  { homologados, fracassados, pendentes }: ReturnType<typeof resumoDisputas>,
  arquivado = false,
) {
  if (arquivado) return "ARQUIVADO";
  if (!modalidadeComDisputa(modalidade) && autorizado) return "AUTORIZADA";
  if (homologados && fracassados) return "PARCIAL";
  if (fracassados && !homologados && !pendentes) return "FRACASSADA";
  if (homologados && !pendentes) return "HOMOLOGADA";
  if (!aberto) return "NAO_INICIADO";
  if (modalidade === "LICITATORIO") return "ABERTA_LICITACAO";
  if (modalidade === "ATA_REGISTRO_PRECO") return "ABERTA_ATA";
  if (modalidade === "INDENIZATORIO") return "ABERTA_INDENIZATORIO";
  return "ABERTA_EMERGENCIAL";
}

export function rotuloEtapaProcesso(value: string) {
  if (value === "FRACASSADA") return "Fracassada";
  if (value === "HOMOLOGADA") return "Homologada";
  return labels[value] ?? value;
}

export type StatusInstrumento = "ARQUIVADO" | "ENCERRADO" | "EM_EXECUCAO" | "ASSINADO";

export function statusInstrumento(
  hoje: string,
  inicioVigencia: string,
  fimVigencia: string,
  iniciosOrdens: string[],
  arquivado = false,
  legado = false,
  modoAlocacao: string = "POR_UNIDADE",
): StatusInstrumento {
  if (arquivado) return "ARQUIVADO";
  if (fimVigencia < hoje) return "ENCERRADO";
  if (legado && modoAlocacao === "POR_UNIDADE") {
    return inicioVigencia <= hoje ? "EM_EXECUCAO" : "ASSINADO";
  }
  return iniciosOrdens.some((inicio) => inicio <= hoje) ? "EM_EXECUCAO" : "ASSINADO";
}

export function formatarUnidadeFiscal(fiscal: {
  sedeEmserh: boolean;
  setorSede?: string | null;
  unidade?: { nome: string } | null;
}): string {
  if (fiscal.sedeEmserh) {
    const setor = fiscal.setorSede?.trim();
    return setor ? `Sede EMSERH — ${setor}` : "Sede EMSERH";
  }
  return fiscal.unidade?.nome ?? "Não informada";
}

export function ordenarFiscaisContrato<T extends { tipo: string; nomeCompleto: string }>(
  fiscais: T[]
): T[] {
  const peso = (tipo: string) => (tipo === "FISCAL_ADMINISTRATIVO" ? 0 : 1);
  return [...fiscais].sort((a, b) => {
    const diff = peso(a.tipo) - peso(b.tipo);
    if (diff !== 0) return diff;
    return a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR", {
      sensitivity: "base",
    });
  });
}

export function validarListaFiscaisContrato(
  fiscais: Array<{ fiscalId: string; tipo: string }>
): string | null {
  if (!fiscais.length) {
    return "Informe os fiscais do contrato (obrigatório ao menos 1 Fiscal Administrativo e 1 Fiscal Técnico).";
  }
  const vistos = new Set<string>();
  let temAdmin = false;
  let temTecnico = false;
  for (const item of fiscais) {
    if (!item.fiscalId) return "Selecione um fiscal válido.";
    if (vistos.has(item.fiscalId)) {
      return "O mesmo funcionário não pode ser adicionado duas vezes como fiscal do mesmo contrato.";
    }
    vistos.add(item.fiscalId);
    if (item.tipo === "FISCAL_ADMINISTRATIVO") temAdmin = true;
    if (item.tipo === "FISCAL_TECNICO") temTecnico = true;
  }
  if (!temAdmin || !temTecnico) {
    return "É obrigatório informar pelo menos 1 Fiscal Administrativo e 1 Fiscal Técnico.";
  }
  return null;
}
