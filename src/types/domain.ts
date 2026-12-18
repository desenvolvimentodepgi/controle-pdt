import { z } from "zod";
import {
  ROLES,
  CUSTEIOS,
  STATUS_CONTRATO,
  TIPO_CONTRATO,
  TIPO_CUSTEIO_REVISAO,
  STATUS_REVISAO,
  ORIGEM_ITEM_REVISAO,
  RESULTADO_RETORNO,
  SINALIZACOES_ITEM,
  ENTITY_TYPES,
  AUDIT_ACTIONS,
  STATUS_ENVIO_SEI,
  UNIDADE_CATEGORIAS,
  ALTERACAO_SOLICITADA_OPCOES,
  ALTERACAO_SOLICITADA_SUGESTOES,
  ALTERACOES_EXIGEM_JUSTIFICATIVA,
  ALTERACOES_EXIGEM_MEMORIA,
  LINHA_CONTRACT_FIELDS,
  DEFAULT_PASSWORD,
  parseAlteracoesSolicitadas,
  formatAlteracoesSolicitadas,
  requiresJustificativaTecnica,
  requiresMemoriaCalculo,
  hasExclusaoAlteracao,
  hasAlterarNomenclatura,
  type Role,
  type Custeio,
  type StatusContrato,
  type TipoContrato,
  type TipoCusteioRevisao,
  type StatusRevisao,
  type OrigemItemRevisao,
  type ResultadoRetorno,
  type SinalizacaoItem,
  type EntityType,
  type AuditAction,
  type StatusEnvioSei,
  type UnidadeCategoria,
  type AlteracaoSolicitadaOpcao,
  type LinhaContractField,
  type SessionUser,
} from "./constants";

export {
  ROLES,
  CUSTEIOS,
  STATUS_CONTRATO,
  TIPO_CONTRATO,
  TIPO_CUSTEIO_REVISAO,
  STATUS_REVISAO,
  ORIGEM_ITEM_REVISAO,
  RESULTADO_RETORNO,
  SINALIZACOES_ITEM,
  ENTITY_TYPES,
  AUDIT_ACTIONS,
  STATUS_ENVIO_SEI,
  UNIDADE_CATEGORIAS,
  ALTERACAO_SOLICITADA_OPCOES,
  ALTERACAO_SOLICITADA_SUGESTOES,
  ALTERACOES_EXIGEM_JUSTIFICATIVA,
  ALTERACOES_EXIGEM_MEMORIA,
  LINHA_CONTRACT_FIELDS,
  DEFAULT_PASSWORD,
  parseAlteracoesSolicitadas,
  formatAlteracoesSolicitadas,
  requiresJustificativaTecnica,
  requiresMemoriaCalculo,
  hasExclusaoAlteracao,
  hasAlterarNomenclatura,
};
export type {
  Role,
  Custeio,
  StatusContrato,
  TipoContrato,
  TipoCusteioRevisao,
  StatusRevisao,
  OrigemItemRevisao,
  ResultadoRetorno,
  SinalizacaoItem,
  EntityType,
  AuditAction,
  StatusEnvioSei,
  UnidadeCategoria,
  AlteracaoSolicitadaOpcao,
  LinhaContractField,
  SessionUser,
};

export const RoleSchema = z.enum(ROLES);
export const CusteioSchema = z.enum(CUSTEIOS);
export const StatusContratoSchema = z.enum(STATUS_CONTRATO);
export const TipoContratoSchema = z.enum(TIPO_CONTRATO);

const StatusContratoInputSchema = z.preprocess(
  (val) => (val === null || val === "" || val === "N_A" ? "NAO_CONTRATADO" : val),
  StatusContratoSchema
);

const TipoContratoInputSchema = z.preprocess(
  (val) => (val === null || val === "" || val === "N_A" ? "NAO_CONTRATADO" : val),
  TipoContratoSchema
);

export const TipoCusteioRevisaoSchema = z.enum(TIPO_CUSTEIO_REVISAO);
export const StatusRevisaoSchema = z.enum(STATUS_REVISAO);
export const OrigemItemRevisaoSchema = z.enum(ORIGEM_ITEM_REVISAO);
export const ResultadoRetornoSchema = z.enum(RESULTADO_RETORNO);
export const SinalizacaoItemSchema = z.enum(SINALIZACOES_ITEM);
export const EntityTypeSchema = z.enum(ENTITY_TYPES);
export const AuditActionSchema = z.enum(AUDIT_ACTIONS);
export const StatusEnvioSeiSchema = z.enum(STATUS_ENVIO_SEI);
export const UnidadeCategoriaSchema = z.enum(UNIDADE_CATEGORIAS, {
  errorMap: () => ({
    message:
      "Tipo da Unidade inválido. Selecione uma das 7 categorias permitidas.",
  }),
});

export const LoginSchema = z.object({
  email: z.string().trim().email("E-mail inválido"),
  password: z.string().min(1, "Senha obrigatória"),
});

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
