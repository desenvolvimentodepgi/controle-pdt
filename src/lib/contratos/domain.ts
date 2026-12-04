import { z } from "zod";

export const modalidades = ["LICITATORIO", "DISPENSA_LICITACAO"] as const;
export const agrupamentos = ["LOTE_UNICO", "POR_ITEM", "POR_LOTE"] as const;
export const resultados = ["HOMOLOGADA", "FRACASSADA"] as const;
export const bases = ["MENSAL", "PONTUAL"] as const;
export const tiposOrdem = ["SERVICO", "FORNECIMENTO"] as const;

export const labels: Record<string, string> = {
  LICITATORIO: "Licitação",
  DISPENSA_LICITACAO: "Dispensa de licitação",
  INDENIZATORIO: "Indenizatório",
  LOTE_UNICO: "Lote único",
  POR_ITEM: "Por item",
  POR_LOTE: "Por lote",
  PENDENTE: "Pendente",
  HOMOLOGADA: "Homologado",
  FRACASSADA: "Fracassado",
  MENSAL: "Mensal",
  PONTUAL: "Total pontual",
  SERVICO: "Ordem de Serviço",
  FORNECIMENTO: "Ordem de Fornecimento",
  NAO_INICIADO: "Não Iniciado",
  ABERTA_LICITACAO: "Abertura do Processo Licitatório",
  ABERTA_DISPENSA: "Abertura do Processo de Dispensa",
  AUTORIZADA: "Autorizada",
  PARCIAL: "Resultado parcial",
  ASSINADO: "Contrato assinado",
  EM_EXECUCAO: "Contrato em Execução",
  ENCERRADO: "Encerrado",
  ARQUIVADO: "Arquivado",
};

const id = z.string().trim().min(1).max(100);
const shortText = z.string().trim().min(1).max(120);
const longText = z.string().trim().min(1).max(1500);
const money = z.number().nonnegative().max(999999999999).finite().multipleOf(0.01);
const quantity = z.number().positive().max(99999999).finite().multipleOf(0.0001);
const date = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01") return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}, "Informe uma data válida no formato AAAA-MM-DD.");
const cnpj = shortText.transform((value) => value.replace(/[./\s-]/g, "").toUpperCase())
  .refine((value) => /^[A-Z0-9]{12}\d{2}$/.test(value), "Informe um CNPJ com 14 caracteres.");

const processFields = {
  modalidade: z.enum(modalidades),
  agrupamento: z.enum(agrupamentos),
  objeto: longText,
  sei: shortText.optional(),
  origemTentativaId: id.optional(),
  legado: z.boolean().default(false),
};

export const contractSchema = z.object({
  numero: shortText,
  fornecedor: shortText,
  cnpj,
  assinatura: date,
  inicioVigencia: date,
  fimVigencia: date,
  valorGlobal: money,
  coberturas: z.array(z.object({
    itemId: id,
    tentativaId: id,
    quantidade: quantity,
    valorUnitario: money,
    base: z.enum(bases),
  })).min(1).max(2000),
});

export const orderSchema = z.object({
  contratoId: id,
  tipo: z.enum(tiposOrdem),
  numero: shortText,
  inicio: date,
  coberturaIds: z.array(id).min(1).max(2000),
});

export const indemnitySchema = z.object({
  processoId: id,
  linhaId: id,
  fornecedor: shortText,
  quantidade: quantity,
  valorUnitario: money,
  inicio: date,
  tipoOrdem: z.enum(tiposOrdem),
  numeroOrdem: shortText,
});

const groupItem = z.object({ linhaId: id, objeto: longText });
const referenceInput = z.object({
  numero: shortText,
  fornecedor: shortText,
  cnpj,
  assinatura: date,
  inicioVigencia: date,
  fimVigencia: date,
  valorGlobal: money,
  linhas: z.array(z.object({ linhaId: id, quantidade: quantity, valorUnitario: money, base: z.enum(bases) })).min(1).max(2000),
  ordens: z.array(z.object({
    tipo: z.enum(tiposOrdem), numero: shortText, inicio: date, linhaIds: z.array(id).min(1),
  })).max(2000).default([]),
});

export const actionSchema = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("criar"), ...processFields }),
  z.object({ acao: z.literal("editar"), objeto: longText }),
  z.object({ acao: z.literal("abrir"), sei: shortText, data: date }),
  z.object({ acao: z.literal("autorizar"), data: date }),
  z.object({ acao: z.literal("incluirDisputa"), codigo: shortText, objeto: longText, itens: z.array(groupItem).min(1).max(2000) }),
  z.object({ acao: z.literal("editarDisputa"), disputaId: id, codigo: shortText, objeto: longText, itens: z.array(groupItem).min(1).max(2000) }),
  z.object({ acao: z.literal("registrarResultado"), tentativaId: id, resultado: z.enum(resultados), data: date, observacao: longText.optional() }),
  z.object({ acao: z.literal("repetir"), disputaId: id }),
  z.object({ acao: z.literal("assinar"), ...contractSchema.shape }),
  z.object({ acao: z.literal("ordinacao"), ...orderSchema.shape }),
  z.object({ acao: z.literal("indenizatorio"), ...indemnitySchema.shape }),
  z.object({ acao: z.literal("arquivar"), contratoId: id.optional(), motivo: longText }),
  z.object({ acao: z.literal("legado"), ...processFields, contrato: referenceInput }),
]);

export type ContractAction = z.infer<typeof actionSchema>;
export type ContractActor = { id: string; name: string; role: string };

export const diaISO = (date: Date) => date.toISOString().slice(0, 10);
export const diaBanco = (value: string) => new Date(value + "T00:00:00.000Z");

export function hojeSaoPaulo(now = new Date()) {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return [get("year"), get("month"), get("day")].join("-");
}

export function compararValores(aprovado: number, contratado: number) {
  const diferenca = Math.round((contratado - aprovado) * 100) / 100;
  return { aprovado, contratado, diferenca, percentual: aprovado > 0 ? diferenca / aprovado * 100 : null };
}

export function resumoDisputas(resultadosAtuais: string[]) {
  const homologados = resultadosAtuais.filter((r) => r === "HOMOLOGADA").length;
  const fracassados = resultadosAtuais.filter((r) => r === "FRACASSADA").length;
  return { homologados, fracassados, pendentes: resultadosAtuais.length - homologados - fracassados };
}

export function estadoProcesso(
  modalidade: string,
  aberto: boolean,
  autorizado: boolean,
  { homologados, fracassados, pendentes }: ReturnType<typeof resumoDisputas>,
  arquivado = false,
) {
  if (arquivado) return "ARQUIVADO";
  if (modalidade === "DISPENSA_LICITACAO" && autorizado) return "AUTORIZADA";
  if (homologados && fracassados) return "PARCIAL";
  if (fracassados && !homologados && !pendentes) return "FRACASSADA";
  if (homologados && !pendentes) return "HOMOLOGADA";
  if (!aberto) return "NAO_INICIADO";
  return modalidade === "LICITATORIO" ? "ABERTA_LICITACAO" : "ABERTA_DISPENSA";
}

export function rotuloEtapaProcesso(value: string) {
  if (value === "FRACASSADA") return "Fracassada";
  if (value === "HOMOLOGADA") return "Homologada";
  return labels[value] ?? value;
}

export function statusInstrumento(
  hoje: string,
  fimVigencia: string,
  inicios: string[],
  arquivado = false,
) {
  if (arquivado) return "ARQUIVADO";
  if (fimVigencia < hoje) return "ENCERRADO";
  return inicios.some((inicio) => inicio <= hoje) ? "EM_EXECUCAO" : "ASSINADO";
}
