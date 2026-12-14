import { z } from "zod";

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

const id = z.string().trim().min(1).max(100);
const optionalId = z.union([id, z.literal("").transform(() => null)]).nullable().optional();
const shortText = z.string().trim().min(1).max(120);
const optionalShortText = z
  .union([shortText, z.literal("").transform(() => undefined)])
  .nullable()
  .optional()
  .transform((value) => value ?? undefined);
const nullableShortText = z
  .union([shortText, z.literal("").transform(() => null)])
  .nullable()
  .optional();
const longText = z.string().trim().min(1).max(1500);
const optionalLongText = z
  .union([longText, z.literal("").transform(() => undefined)])
  .nullable()
  .optional()
  .transform((value) => value ?? undefined);
const nullableLongText = z
  .union([longText, z.literal("").transform(() => null)])
  .nullable()
  .optional();
const money = z.number().nonnegative().max(999999999999).finite().multipleOf(0.01);
const quantity = z.number().positive().max(99999999).finite().multipleOf(0.0001);
const date = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01") return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}, "Informe uma data válida no formato AAAA-MM-DD.");
const optionalDate = z
  .union([date, z.literal("").transform(() => undefined)])
  .nullable()
  .optional()
  .transform((value) => value ?? undefined);
const cnpj = shortText
  .transform((value) => value.replace(/[./\s-]/g, "").toUpperCase())
  .refine((value) => /^[A-Z0-9]{12}\d{2}$/.test(value), "Informe um CNPJ com 14 caracteres.");

const processFields = {
  modalidade: z.enum(modalidades),
  agrupamento: z.enum(agrupamentos).default("LOTE_UNICO"),
  quantidadeLotes: z.number().int().min(1).max(100).nullable().optional(),
  objeto: longText,
  sei: optionalShortText,
  origemTentativaId: id.optional(),
  legado: z.boolean().default(false),
};

export const contratoFiscalInputSchema = z.object({
  fiscalId: id,
  tipo: z.enum(tiposFiscal),
});

export const loteUnidadeInputSchema = z.object({
  sedeEmserh: z.boolean().default(false),
  unidadeId: optionalId,
  linhaId: optionalId,
  foraDoPlano: z.boolean().default(false),
  descricaoObjeto: optionalLongText,
});

export const loteItemInputSchema = z.object({
  descricaoObjeto: longText,
  custeio: z.enum(custeiosItem),
  quantidade: quantity,
  valorUnitario: money.nullable().optional(),
  valorContrato: money.nullable().optional(),
  base: z.enum(bases).optional(),
});

export const loteInputSchema = z.object({
  codigo: shortText,
  descricao: optionalLongText,
  unidades: z.array(loteUnidadeInputSchema).min(1).max(500),
  itens: z.array(loteItemInputSchema).min(1).max(500),
});

export const contractSchema = z.object({
  numero: shortText,
  numeroAditivo: optionalShortText,
  objeto: optionalLongText,
  seiKitContrato: optionalShortText,
  modoAlocacao: z.enum(modosAlocacao).default("POR_UNIDADE"),
  fornecedor: shortText,
  cnpj,
  assinatura: optionalDate,
  inicioVigencia: date,
  fimVigencia: date,
  valorGlobal: money,
  coberturas: z.array(z.object({
    itemId: id,
    tentativaId: id,
    quantidade: quantity,
    valorContrato: money.nullable().optional(),
    valorUnitario: money.nullable().optional(),
    base: z.enum(bases).optional(),
  })).max(2000).default([]),
  lotes: z.array(loteInputSchema).max(200).optional(),
  fiscais: z.array(contratoFiscalInputSchema).max(100).optional(),
});

export const orderItemSchema = z.object({
  coberturaId: id,
  quantidade: quantity,
});

export const orderSchema = z.object({
  contratoId: id,
  loteId: optionalId,
  loteUnidadeId: optionalId,
  justificativaTetoPdt: optionalLongText,
  tipo: z.enum(tiposOrdem),
  numero: shortText,
  inicio: date,
  itens: z.array(orderItemSchema).min(1).max(2000).optional(),
  coberturaIds: z.array(id).min(1).max(2000).optional(),
  fiscalIds: z.array(id).max(50).optional(),
});

export const aditivoItemSchema = z.object({
  coberturaId: id,
  novaQuantidade: quantity.optional(),
  novoValorUnitario: money.optional(),
});

export const aditivoSchema = z.object({
  contratoId: id,
  numero: optionalShortText,
  aditivoPrazo: z.boolean().default(false),
  aditivoQuantidade: z.boolean().default(false),
  aditivoValor: z.boolean().default(false),
  novoFimVigencia: optionalDate,
  novoValorGlobal: money.optional(),
  motivoValor: optionalLongText,
  observacao: optionalLongText,
  itens: z.array(aditivoItemSchema).default([]),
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

const groupItem = z.object({
  sedeEmserh: z.boolean().default(false),
  unidadeId: optionalId,
  linhaId: optionalId,
  foraDoPlano: z.boolean().default(false),
  objeto: optionalLongText,
  custeio: z.enum(custeiosItem).optional(),
  quantidade: quantity.default(1),
  valorMapaApuracao: money.nullable().optional(),
  valorUnitarioLicitado: money.nullable().optional(),
  valorLicitado: money.nullable().optional(),
});

const legacyItem = z.object({
  sedeEmserh: z.boolean().default(false),
  unidadeId: optionalId,
  linhaId: optionalId,
  foraDoPlano: z.boolean().default(false),
  descricaoObjeto: optionalLongText,
  custeio: z.enum(custeiosItem).optional(),
  quantidade: quantity,
  valorContrato: money.nullable().optional(),
  valorUnitario: money.nullable().optional(),
  base: z.enum(bases).optional(),
});

const referenceInput = z.object({
  numero: shortText,
  numeroAditivo: optionalShortText,
  objeto: optionalLongText,
  seiKitContrato: optionalShortText,
  modoAlocacao: z.enum(modosAlocacao).default("POR_UNIDADE"),
  fornecedor: shortText,
  cnpj,
  assinatura: optionalDate,
  inicioVigencia: date,
  fimVigencia: date,
  valorGlobal: money,
  linhas: z.array(legacyItem).max(2000).default([]),
  lotes: z.array(loteInputSchema).max(200).optional(),
  fiscais: z.array(contratoFiscalInputSchema).max(100).optional(),
  ordens: z.array(z.object({
    tipo: z.enum(tiposOrdem),
    numero: shortText,
    inicio: date,
    linhaIds: z.array(id).min(1),
  })).max(2000).default([]),
});

export const resultadoItemInputSchema = z.object({
  itemId: id,
  quantidade: quantity.optional(),
  valorUnitarioLicitado: money.nullable().optional(),
  valorLicitado: money.nullable().optional(),
});

export const actionSchema = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("criar"), ...processFields }),
  z.object({
    acao: z.literal("editar"),
    objeto: optionalLongText,
    agrupamento: z.enum(agrupamentos).optional(),
    quantidadeLotes: z.number().int().min(1).max(100).nullable().optional(),
  }),
  z.object({
    acao: z.literal("configurarLotes"),
    quantidadeLotes: z.number().int().min(1).max(100),
    alocacoes: z.array(z.object({
      disputaId: id,
      loteNumero: z.number().int().min(1).max(100).nullable(),
    })).max(2000),
  }),
  z.object({
    acao: z.literal("editarContrato"),
    contratoId: id,
    seiKitContrato: nullableShortText,
    objeto: nullableLongText,
    fiscais: z.array(contratoFiscalInputSchema).max(100).optional(),
  }),
  z.object({ acao: z.literal("abrir"), sei: shortText, data: date }),
  z.object({ acao: z.literal("autorizar"), data: date }),
  z.object({
    acao: z.literal("incluirDisputa"),
    codigo: optionalShortText,
    objeto: optionalLongText,
    loteNumero: z.number().int().min(1).max(100).nullable().optional(),
    itens: z.array(groupItem).min(1).max(2000),
  }),
  z.object({
    acao: z.literal("editarDisputa"),
    disputaId: id,
    codigo: shortText,
    objeto: optionalLongText,
    loteNumero: z.number().int().min(1).max(100).nullable().optional(),
    itens: z.array(groupItem).min(1).max(2000),
  }),
  z.object({
    acao: z.literal("atualizarValoresItem"),
    itemId: id,
    quantidade: quantity.optional(),
    valorMapaApuracao: money.nullable().optional(),
    valorUnitarioLicitado: money.nullable().optional(),
    valorLicitado: money.nullable().optional(),
  }),
  z.object({
    acao: z.literal("atualizarValorCobertura"),
    contratoId: id,
    coberturaId: id,
    valorUnitario: money.nullable().optional(),
    valorContrato: money.nullable().optional(),
  }),
  z.object({
    acao: z.literal("registrarResultado"),
    tentativaId: id.optional(),
    tentativaIds: z.array(id).min(1).max(500).optional(),
    loteNumero: z.number().int().min(1).max(100).optional(),
    resultado: z.enum(resultados),
    data: date,
    observacao: optionalLongText,
    itensValores: z.array(resultadoItemInputSchema).max(500).optional(),
  }),
  z.object({
    acao: z.literal("repetir"),
    disputaId: id.optional(),
    disputaIds: z.array(id).min(1).max(500).optional(),
  }),
  z.object({ acao: z.literal("assinar"), ...contractSchema.shape }),
  z.object({ acao: z.literal("ordinacao"), ...orderSchema.shape }),
  z.object({
    acao: z.literal("atualizarUnidadesLote"),
    contratoId: id,
    loteId: id,
    unidades: z.array(loteUnidadeInputSchema).min(1).max(500),
  }),
  z.object({ acao: z.literal("aditivo"), ...aditivoSchema.shape }),
  z.object({ acao: z.literal("indenizatorio"), ...indemnitySchema.shape }),
  z.object({ acao: z.literal("arquivar"), contratoId: id.optional(), motivo: longText }),
  z.object({
    acao: z.literal("legado"),
    modalidade: z.enum(modalidades),
    agrupamento: z.enum(agrupamentos).default("LOTE_UNICO"),
    objeto: optionalLongText,
    sei: optionalShortText,
    origemTentativaId: id.optional(),
    legado: z.boolean().default(true),
    contrato: referenceInput,
  }),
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
