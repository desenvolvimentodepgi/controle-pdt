import { z } from "zod";

export const ROLES = ["DIRETOR", "ANALISTA", "REVISOR"] as const;
export type Role = (typeof ROLES)[number];
export const RoleSchema = z.enum(ROLES);

export const CUSTEIOS = ["REGULAR", "INVESTIMENTO"] as const;
export type Custeio = (typeof CUSTEIOS)[number];
export const CusteioSchema = z.enum(CUSTEIOS);

export const STATUS_CONTRATO = [
  "CONTRATO_EM_EXECUCAO",
  "CONTRATO_ASSINADO",
  "CONTRATACAO_EM_ANDAMENTO",
  "PROCESSO_LICITATORIO_ABERTO",
  "NAO_CONTRATADO",
] as const;
export type StatusContrato = (typeof STATUS_CONTRATO)[number];
export const StatusContratoSchema = z.enum(STATUS_CONTRATO);

export const TIPO_CONTRATO = [
  "LICITATORIO",
  "EMERGENCIAL",
  "INDENIZATORIO",
  "ATA_REGISTRO_PRECO",
  "NAO_CONTRATADO",
] as const;
export type TipoContrato = (typeof TIPO_CONTRATO)[number];
export const TipoContratoSchema = z.enum(TIPO_CONTRATO);

const StatusContratoInputSchema = z.preprocess(
  (val) => (val === null || val === "" || val === "N_A" ? "NAO_CONTRATADO" : val),
  StatusContratoSchema
);

const TipoContratoInputSchema = z.preprocess(
  (val) => (val === null || val === "" || val === "N_A" ? "NAO_CONTRATADO" : val),
  TipoContratoSchema
);

export const TIPO_CUSTEIO_REVISAO = ["CUSTEIO_REGULAR", "INVESTIMENTO"] as const;
export type TipoCusteioRevisao = (typeof TIPO_CUSTEIO_REVISAO)[number];
export const TipoCusteioRevisaoSchema = z.enum(TIPO_CUSTEIO_REVISAO);

export const STATUS_REVISAO = [
  "EM_ELABORACAO",
  "AGUARDANDO_RESPOSTA",
  "DEVOLVIDA_SETOR",
  "EM_COMPARACAO",
  "CONCLUIDA",
] as const;
export type StatusRevisao = (typeof STATUS_REVISAO)[number];
export const StatusRevisaoSchema = z.enum(STATUS_REVISAO);

export const ORIGEM_ITEM_REVISAO = ["LINHA_ATUAL", "SUGESTAO_INCLUSAO"] as const;
export type OrigemItemRevisao = (typeof ORIGEM_ITEM_REVISAO)[number];
export const OrigemItemRevisaoSchema = z.enum(ORIGEM_ITEM_REVISAO);

export const RESULTADO_RETORNO = [
  "AGUARDANDO",
  "APROVADO_INTEGRAL",
  "APROVADO_PARCIAL",
  "NEGADO",
] as const;
export type ResultadoRetorno = (typeof RESULTADO_RETORNO)[number];
export const ResultadoRetornoSchema = z.enum(RESULTADO_RETORNO);

export const SINALIZACOES_ITEM = [
  "JA_POSSUI_CONTRATO",
  "NECESSARIO_AVALIACAO_OUTRA_AREA",
  "LINHA_EXECUTADA_FORA_DO_PLANO",
] as const;
export type SinalizacaoItem = (typeof SINALIZACOES_ITEM)[number];
export const SinalizacaoItemSchema = z.enum(SINALIZACOES_ITEM);

export const ENTITY_TYPES = [
  "UNIDADE",
  "LINHA_PDT",
  "REVISAO_PDT",
  "ITEM_REVISAO_PDT",
  "FATO_RELEVANTE_UNIDADE",
  "USER",
  "BACKUP",
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];
export const EntityTypeSchema = z.enum(ENTITY_TYPES);

export const AUDIT_ACTIONS = [
  "CREATE",
  "UPDATE",
  "ARCHIVE",
  "RESTORE",
  "SUBMIT_REVISION",
  "SEND_TO_GCG",
  "REGISTER_RETURN",
  "CONCLUDE_REVISION",
  "POST_LOCK_CORRECTION",
  "RETURN_TO_SECTOR",
  "BACKUP_CREATE",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export const AuditActionSchema = z.enum(AUDIT_ACTIONS);

export const STATUS_ENVIO_SEI = [
  "PENDENTE",
  "ENVIADO_NO_PRAZO",
  "ENVIADO_EM_ATRASO",
  "ENVIADO_SEM_PRAZO",
] as const;
export type StatusEnvioSei = (typeof STATUS_ENVIO_SEI)[number];
export const StatusEnvioSeiSchema = z.enum(STATUS_ENVIO_SEI);

export const UNIDADE_CATEGORIAS = [
  "HOSPITAL",
  "UNIDADES DE PRONTO ATENDIMENTO",
  "SERVIÇOS DIVERSOS",
  "POLICLINICAS",
  "CENTRO ESPECIALIZADO",
  "LABORATÓRIO",
  "HEMORREDE",
] as const;
export type UnidadeCategoria = (typeof UNIDADE_CATEGORIAS)[number];
export const UnidadeCategoriaSchema = z.enum(UNIDADE_CATEGORIAS, {
  errorMap: () => ({
    message:
      "Tipo da Unidade inválido. Selecione uma das 7 categorias permitidas.",
  }),
});

export const ALTERACAO_SOLICITADA_OPCOES = [
  "Alterar nomenclatura",
  "Excluir",
  "Incluir",
  "Manter",
  "Reajustar valor",
  "Reduzir escopo",
] as const;
export type AlteracaoSolicitadaOpcao = (typeof ALTERACAO_SOLICITADA_OPCOES)[number];
export const ALTERACAO_SOLICITADA_SUGESTOES = ALTERACAO_SOLICITADA_OPCOES;

export const ALTERACOES_EXIGEM_JUSTIFICATIVA = [
  "Reajustar valor",
  "Incluir",
  "Reduzir escopo",
  "Excluir",
] as const;

export const ALTERACOES_EXIGEM_MEMORIA = [
  "Reajustar valor",
  "Incluir",
  "Reduzir escopo",
] as const;

const JUSTIFICATIVA_REQUIRED_SET = new Set(
  ALTERACOES_EXIGEM_JUSTIFICATIVA.map((item) => item.toLowerCase())
);
const MEMORIA_REQUIRED_SET = new Set(
  ALTERACOES_EXIGEM_MEMORIA.map((item) => item.toLowerCase())
);

/** Parses `;`-separated or array-form requested alterations, trimming empties and deduplicating in order. */
export function parseAlteracoesSolicitadas(
  raw: string | string[] | null | undefined
): string[] {
  if (!raw) return [];
  const tokens = Array.isArray(raw)
    ? raw.flatMap((entry) => (typeof entry === "string" ? entry.split(";") : []))
    : raw.split(";");
  const seen = new Set<string>();
  const result: string[] = [];
  for (const token of tokens) {
    const trimmed = token.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

/** Formats a list of requested alterations into a deduplicated `; `-joined string. */
export function formatAlteracoesSolicitadas(list: string[]): string {
  return parseAlteracoesSolicitadas(list).join("; ");
}

/** Returns true when at least one requested alteration requires technical justification. */
export function requiresJustificativaTecnica(alteracoes: string[]): boolean {
  return parseAlteracoesSolicitadas(alteracoes).some((item) =>
    JUSTIFICATIVA_REQUIRED_SET.has(item.toLowerCase())
  );
}

/** Returns true when at least one requested alteration requires a calculation memory. */
export function requiresMemoriaCalculo(alteracoes: string[]): boolean {
  return parseAlteracoesSolicitadas(alteracoes).some((item) =>
    MEMORIA_REQUIRED_SET.has(item.toLowerCase())
  );
}

/** Returns true when at least one requested alteration represents an exclusion ("excluir"...). */
export function hasExclusaoAlteracao(alteracoes: string[]): boolean {
  return parseAlteracoesSolicitadas(alteracoes).some((item) => {
    const normalized = item.toLowerCase();
    return normalized === "excluir" || normalized.startsWith("excluir");
  });
}

/** Returns true when at least one requested alteration is "Alterar nomenclatura". */
export function hasAlterarNomenclatura(alteracoes: string[]): boolean {
  return parseAlteracoesSolicitadas(alteracoes).some(
    (item) => item.toLowerCase() === "alterar nomenclatura"
  );
}

export const LINHA_CONTRACT_FIELDS = [
  "statusContratoAtual",
  "tipoContratoAtual",
  "processoSeiContratacao",
  "fornecedorNome",
  "observacao",
] as const;
export type LinhaContractField = (typeof LINHA_CONTRACT_FIELDS)[number];

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export const LoginSchema = z.object({
  email: z.string().trim().email("E-mail inválido"),
  password: z.string().min(1, "Senha obrigatória"),
});

export const DEFAULT_PASSWORD = "12345678";

/** Mínimo 8 caracteres, com ao menos um número e um caractere especial. */
export const NewPasswordSchema = z
  .string()
  .min(8, "A nova senha deve ter no mínimo 8 caracteres.")
  .regex(/[0-9]/, "A nova senha deve conter ao menos um número.")
  .regex(
    /[^A-Za-z0-9]/,
    "A nova senha deve conter ao menos um caractere especial."
  );

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual."),
  newPassword: NewPasswordSchema,
  confirmPassword: z.string().min(1, "Repita a nova senha."),
});

export const CreateUserSchema = z.object({
  name: z.string().trim().min(2, "Nome obrigatório"),
  email: z.string().trim().email("E-mail inválido").toLowerCase(),
  cargo: z.string().trim().max(120).optional(),
  role: RoleSchema,
  active: z.boolean().optional().default(true),
});

export const UpdateUserSchema = z.object({
  name: z.string().trim().min(2, "Nome obrigatório").optional(),
  email: z.string().trim().email("E-mail inválido").toLowerCase().optional(),
  cargo: z.string().trim().max(120).optional(),
  role: RoleSchema.optional(),
  active: z.boolean().optional(),
});
export const CreateUnidadeSchema = z.object({
  nome: z.string().trim().min(2, "Nome da unidade obrigatório"),
  categoria: UnidadeCategoriaSchema,
  contratoGestao: z.string().trim().min(1, "Contrato de Gestão obrigatório"),
  aditivoAtual: z.string().trim().min(1, "Aditivo atual obrigatório"),
  vigenciaContratoGestao: z.union([z.string().min(1), z.date()]),
  ativa: z.boolean().optional().default(true),
});

export const UpdateUnidadeSchema = z.object({
  nome: z.string().trim().min(2, "Nome da unidade obrigatório").optional(),
  categoria: UnidadeCategoriaSchema.optional(),
  contratoGestao: z.string().trim().min(1, "Contrato de Gestão obrigatório").optional(),
  aditivoAtual: z.string().trim().min(1, "Aditivo atual obrigatório").optional(),
  vigenciaContratoGestao: z.union([z.string().min(1), z.date()]).optional(),
  ativa: z.boolean().optional(),
});

export const CreateLinhaPdtSchema = z.object({
  unidadeId: z.string().trim().min(1, "Unidade obrigatória"),
  codigoLinha: z.string().trim().nullable().optional(),
  area: z.string().trim().nullable().optional(),
  descricao: z.string().trim().min(2, "Descrição obrigatória"),
  custeio: CusteioSchema,
  valorAtual: z.number().min(0, "Valor não pode ser negativo"),
  statusContratoAtual: StatusContratoInputSchema.optional().default("NAO_CONTRATADO"),
  tipoContratoAtual: TipoContratoInputSchema.optional().default("NAO_CONTRATADO"),
  processoSeiContratacao: z.string().trim().nullable().optional(),
  fornecedorNome: z.string().trim().nullable().optional(),
  observacao: z.string().trim().nullable().optional(),
  ativa: z.boolean().optional().default(true),
});

export const CreateManualLinhaPdtSchema = CreateLinhaPdtSchema.extend({
  motivoInclusao: z
    .string()
    .trim()
    .min(5, "Informe o motivo de inclusão com pelo menos 5 caracteres"),
});

export const UpdateLinhaPdtSchema = CreateLinhaPdtSchema.omit({ unidadeId: true }).partial();

export const UpdateLinhaContractFieldsSchema = z.object({
  statusContratoAtual: StatusContratoInputSchema.optional(),
  tipoContratoAtual: TipoContratoInputSchema.optional(),
  processoSeiContratacao: z.string().trim().nullable().optional(),
  fornecedorNome: z.string().trim().nullable().optional(),
  observacao: z.string().trim().nullable().optional(),
});

export const CreateRevisaoSchema = z.object({
  tituloReferencia: z.string().trim().min(2, "Título de referência obrigatório"),
  processoSei: z.string().trim().min(1, "Processo SEI obrigatório"),
  contratoGestao: z.string().trim().min(1, "Contrato de Gestão obrigatório"),
  aditivoAlvo: z.string().trim().min(1, "Aditivo alvo obrigatório"),
  tipoCusteio: TipoCusteioRevisaoSchema.nullable().optional(),
  dataChegada: z.union([z.string(), z.date()]).nullable().optional(),
  dataEnvio: z.union([z.string(), z.date()]).nullable().optional(),
  prazoRespostaSei: z.union([z.string(), z.date()]).nullable().optional(),
  dataEnvioCorrecao: z.union([z.string(), z.date()]).nullable().optional(),
  dataRetornoCorrecao: z.union([z.string(), z.date()]).nullable().optional(),
  dataEnvioGcg: z.union([z.string(), z.date()]).nullable().optional(),
  observacaoGeral: z.string().trim().nullable().optional(),
});

export const UpdateRevisaoSchema = CreateRevisaoSchema.partial().extend({
  tipoCusteio: TipoCusteioRevisaoSchema.nullable().optional(),
  dataRetorno: z.union([z.string(), z.date()]).nullable().optional(),
});

const BaseItemRevisaoSchema = z.object({
  unidadeId: z.string().trim().min(1, "Unidade obrigatória"),
  linhaPdtId: z.string().trim().nullable().optional(),
  origemItem: OrigemItemRevisaoSchema,
  codigoItem: z.string().trim().nullable().optional(),
  area: z.string().trim().min(1).default("DEPGI"),
  custeio: CusteioSchema,
  descricao: z.string().trim().min(2, "Descrição obrigatória"),
  novaNomenclatura: z.string().trim().nullable().optional(),
  quantidade: z.number().positive("Quantidade deve ser maior que zero").nullable().optional(),
  valorUnitario: z.number().min(0, "Valor unitário não pode ser negativo").nullable().optional(),
  valorVigente: z.number().min(0).nullable().optional(),
  valorProposto: z.number().min(0).nullable().optional(),
  alteracaoSolicitada: z.string().trim().optional(),
  alteracoesSolicitadas: z
    .array(z.string().trim().min(1))
    .min(1, "Selecione ao menos uma alteração solicitada")
    .optional(),
  justificativaTecnica: z.string().trim().nullable().optional(),
  memoriaCalculo: z.string().trim().nullable().optional(),
  sinalizacoes: z.array(SinalizacaoItemSchema).optional().default([]),
});

export const CreateItemRevisaoSchema = BaseItemRevisaoSchema.refine(
  (data) =>
    (data.alteracoesSolicitadas !== undefined && data.alteracoesSolicitadas.length > 0) ||
    (typeof data.alteracaoSolicitada === "string" && data.alteracaoSolicitada.trim().length > 0),
  {
    message: "Alteração solicitada obrigatória",
    path: ["alteracaoSolicitada"],
  }
);

export const UpdateItemRevisaoSchema = BaseItemRevisaoSchema.partial()
  .extend({
    resultadoRetorno: ResultadoRetornoSchema.optional(),
    valorAprovado: z.number().min(0).nullable().optional(),
    notaQuestionamento: z.string().trim().nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.alteracaoSolicitada === undefined) return true;
      if (data.alteracoesSolicitadas !== undefined && data.alteracoesSolicitadas.length > 0) {
        return true;
      }
      return data.alteracaoSolicitada.trim().length > 0;
    },
    {
      message: "Alteração solicitada não pode ficar vazia",
      path: ["alteracaoSolicitada"],
    }
  );

export const RegisterItemReturnSchema = z.object({
  resultadoRetorno: ResultadoRetornoSchema,
  valorAprovado: z.number().min(0).nullable().optional(),
  notaQuestionamento: z.string().trim().nullable().optional(),
});

export const PostLockActionSchema = z.object({
  motivo: z.string().trim().min(5, "Informe o motivo com pelo menos 5 caracteres"),
});

export const DevolverItemSchema = z.object({
  itemId: z.string().trim().min(1, "Item obrigatório"),
  motivo: z
    .string()
    .trim()
    .min(3, "Informe o motivo da devolução para o item com pelo menos 3 caracteres"),
});

export const DevolverSetorSchema = z.object({
  itensDevolucao: z
    .array(DevolverItemSchema)
    .min(1, "Selecione ao menos um item para devolução ao setor"),
  motivoGeral: z.string().trim().nullable().optional(),
});

export const CreateFatoRelevanteSchema = z.object({
  descricao: z
    .string()
    .trim()
    .min(3, "A descrição do fato relevante deve ter pelo menos 3 caracteres"),
});

export const UpdateFatoRelevanteSchema = CreateFatoRelevanteSchema;
