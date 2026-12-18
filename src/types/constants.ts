export const ROLES = ["DIRETOR", "ANALISTA", "REVISOR"] as const;
export type Role = (typeof ROLES)[number];

export const CUSTEIOS = ["REGULAR", "INVESTIMENTO"] as const;
export type Custeio = (typeof CUSTEIOS)[number];

export const STATUS_CONTRATO = [
  "CONTRATO_EM_EXECUCAO",
  "CONTRATO_ASSINADO",
  "CONTRATACAO_EM_ANDAMENTO",
  "PROCESSO_LICITATORIO_ABERTO",
  "NAO_CONTRATADO",
] as const;
export type StatusContrato = (typeof STATUS_CONTRATO)[number];

export const TIPO_CONTRATO = [
  "LICITATORIO",
  "EMERGENCIAL",
  "INDENIZATORIO",
  "ATA_REGISTRO_PRECO",
  "NAO_CONTRATADO",
] as const;
export type TipoContrato = (typeof TIPO_CONTRATO)[number];

export const TIPO_CUSTEIO_REVISAO = ["CUSTEIO_REGULAR", "INVESTIMENTO"] as const;
export type TipoCusteioRevisao = (typeof TIPO_CUSTEIO_REVISAO)[number];

export const STATUS_REVISAO = [
  "EM_ELABORACAO",
  "AGUARDANDO_RESPOSTA",
  "DEVOLVIDA_SETOR",
  "EM_COMPARACAO",
  "CONCLUIDA",
] as const;
export type StatusRevisao = (typeof STATUS_REVISAO)[number];

export const ORIGEM_ITEM_REVISAO = ["LINHA_ATUAL", "SUGESTAO_INCLUSAO"] as const;
export type OrigemItemRevisao = (typeof ORIGEM_ITEM_REVISAO)[number];

export const RESULTADO_RETORNO = [
  "AGUARDANDO",
  "APROVADO_INTEGRAL",
  "APROVADO_PARCIAL",
  "NEGADO",
] as const;
export type ResultadoRetorno = (typeof RESULTADO_RETORNO)[number];

export const SINALIZACOES_ITEM = [
  "JA_POSSUI_CONTRATO",
  "NECESSARIO_AVALIACAO_OUTRA_AREA",
  "LINHA_EXECUTADA_FORA_DO_PLANO",
] as const;
export type SinalizacaoItem = (typeof SINALIZACOES_ITEM)[number];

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

export const STATUS_ENVIO_SEI = [
  "PENDENTE",
  "ENVIADO_NO_PRAZO",
  "ENVIADO_EM_ATRASO",
  "ENVIADO_SEM_PRAZO",
] as const;
export type StatusEnvioSei = (typeof STATUS_ENVIO_SEI)[number];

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

export const DEFAULT_PASSWORD = "12345678";
