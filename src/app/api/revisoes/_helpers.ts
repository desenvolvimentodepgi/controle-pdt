import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { parseDateBR, parseSinalizacoes, roundCurrency } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import type {
  AuditAction,
  EntityType,
  ResultadoRetorno,
  SessionUser,
  SinalizacaoItem,
} from "@/types/domain";
import {
  formatAlteracoesSolicitadas,
  hasAlterarNomenclatura,
  hasExclusaoAlteracao,
  parseAlteracoesSolicitadas,
  requiresJustificativaTecnica,
  requiresMemoriaCalculo,
  RoleSchema,
} from "@/types/domain";

export type DbClient = Prisma.TransactionClient | typeof prisma;

export interface AuthenticatedContext {
  user: SessionUser;
}

/**
 * Validates the current JWT session and verifies the user still exists and is active in SQLite.
 */
export async function requireAuthenticatedUser(
  request: Request
): Promise<{ user: SessionUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }> {
  const session = await getSessionUser(request);
  if (!session) {
    return {
      errorResponse: NextResponse.json({ error: "Não autenticado." }, { status: 401 }),
    };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, email: true, role: true, active: true },
  });

  if (!dbUser || !dbUser.active) {
    return {
      errorResponse: NextResponse.json(
        { error: "Sessão inválida ou usuário desativado." },
        { status: 401 }
      ),
    };
  }

  const roleParsed = RoleSchema.safeParse(dbUser.role);
  if (!roleParsed.success) {
    return {
      errorResponse: NextResponse.json({ error: "Perfil de usuário inválido." }, { status: 403 }),
    };
  }

  return {
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: roleParsed.data,
    },
  };
}

/**
 * Parses a required JSON body from a Request, returning a 400 NextResponse on malformed JSON.
 */
export async function readJsonBody(
  request: Request
): Promise<{ data: Record<string, unknown>; errorResponse?: never } | { data?: never; errorResponse: NextResponse }> {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return {
        errorResponse: NextResponse.json(
          { error: "O corpo da requisição deve ser um objeto JSON." },
          { status: 400 }
        ),
      };
    }
    return { data: body as Record<string, unknown> };
  } catch {
    return {
      errorResponse: NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 }
      ),
    };
  }
}

/**
 * Parses an optional JSON body (returns `{}` when the request body is empty).
 */
export async function readOptionalJsonBody(
  request: Request
): Promise<{ data: Record<string, unknown>; errorResponse?: never } | { data?: never; errorResponse: NextResponse }> {
  try {
    const text = await request.text();
    if (!text.trim()) {
      return { data: {} };
    }
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        errorResponse: NextResponse.json(
          { error: "O corpo da requisição deve ser um objeto JSON." },
          { status: 400 }
        ),
      };
    }
    return { data: parsed as Record<string, unknown> };
  } catch {
    return {
      errorResponse: NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 }
      ),
    };
  }
}

/**
 * Validates and parses an optional date input using parseDateBR.
 * Distinguishes intentional clearing (null/""/"-") from malformed non-empty dates.
 */
export function parseOptionalDateInput(
  raw: string | Date | null | undefined,
  fieldLabel: string
): { provided: boolean; date: Date | null | undefined; error?: string } {
  if (raw === undefined) {
    return { provided: false, date: undefined };
  }
  if (raw === null) {
    return { provided: true, date: null };
  }
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      return { provided: true, date: null, error: `${fieldLabel} inválida.` };
    }
    return { provided: true, date: raw };
  }

  const trimmed = raw.trim();
  if (!trimmed || trimmed === "-" || trimmed === "—" || trimmed.toUpperCase() === "N/A") {
    return { provided: true, date: null };
  }

  const parsed = parseDateBR(trimmed);
  if (!parsed) {
    return {
      provided: true,
      date: null,
      error: `${fieldLabel} inválida. Utilize o formato DD/MM/AAAA ou AAAA-MM-DD.`,
    };
  }
  return { provided: true, date: parsed };
}

const REVISAO_DATE_FIELDS = [
  ["dataChegada", "Data de chegada"],
  ["dataEnvio", "Data de envio"],
  ["prazoRespostaSei", "Prazo de resposta SEI"],
  ["dataEnvioCorrecao", "Data de envio para correção"],
  ["dataRetornoCorrecao", "Data de retorno da correção"],
  ["dataEnvioGcg", "Data de envio para GCG"],
  ["dataRetorno", "Data de retorno"],
] as const;

export type RevisaoDateFieldKey = (typeof REVISAO_DATE_FIELDS)[number][0];

/**
 * Parses and validates all supported optional header date fields for RevisaoPdt.
 */
export function parseRevisaoDateUpdates(
  input: Partial<Record<RevisaoDateFieldKey, string | Date | null | undefined>>
):
  | {
      updates: Partial<Record<RevisaoDateFieldKey, Date | null>>;
      error?: never;
    }
  | { updates?: never; error: string } {
  const updates: Partial<Record<RevisaoDateFieldKey, Date | null>> = {};
  for (const [fieldKey, label] of REVISAO_DATE_FIELDS) {
    const result = parseOptionalDateInput(input[fieldKey], label);
    if (result.error) {
      return { error: result.error };
    }
    if (result.provided) {
      updates[fieldKey] = result.date ?? null;
    }
  }
  return { updates };
}

/**
 * Computes diferencaSolicitada = valorProposto - (valorVigente ?? 0) rounded to 2 decimals.
 * Returns null when valorProposto is absent.
 */
export function computeDiferencaSolicitada(
  valorVigente: number | null | undefined,
  valorProposto: number | null | undefined
): number | null {
  if (valorProposto === null || valorProposto === undefined) {
    return null;
  }
  return roundCurrency(valorProposto - (valorVigente ?? 0));
}

/**
 * Normalizes text for accent- and case-insensitive search in Portuguese (SQLite LIKE lacks UTF-8 folding).
 */
export function normalizeSearchText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export interface RevisaoTotais {
  totalVigente: number;
  totalProposto: number;
  diferencaSolicitada: number;
  totalAprovado: number;
  totalItens: number;
  unidadesCount: number;
  aguardandoCount: number;
  aprovadosIntegralCount: number;
  aprovadosParcialCount: number;
  negadosCount: number;
}

export const ITEM_REVISAO_INCLUDE = {
  unidade: {
    select: {
      id: true,
      nome: true,
      categoria: true,
      aditivoAtual: true,
      contratoGestao: true,
      vigenciaContratoGestao: true,
    },
  },
  linhaPdt: {
    select: {
      id: true,
      codigoLinha: true,
      area: true,
      descricao: true,
      custeio: true,
      quantidade: true,
      valorUnitario: true,
      valorAtual: true,
      statusContratoAtual: true,
      tipoContratoAtual: true,
      processoSeiContratacao: true,
      fornecedorNome: true,
      observacao: true,
      ativa: true,
      archivedAt: true,
    },
  },
} as const;

export interface ItemMetricsInput {
  unidadeId: string;
  origemItem: string;
  alteracaoSolicitada?: string;
  valorVigente: number | null;
  valorProposto: number | null;
  diferencaSolicitada: number | null;
  resultadoRetorno: string;
  valorAprovado: number | null;
}

/**
 * Resolves the effective approved monetary value for a revision item based on return status,
 * origin (`LINHA_ATUAL` vs `SUGESTAO_INCLUSAO`), and requested alterations (`Excluir`).
 */
export function computeEffectiveApprovedValue(item: {
  origemItem: string;
  alteracaoSolicitada?: string | null;
  resultadoRetorno: string;
  valorVigente: number | null;
  valorProposto: number | null;
  valorAprovado: number | null;
}): number | null {
  if (item.resultadoRetorno === "NEGADO") {
    return item.origemItem === "LINHA_ATUAL"
      ? roundCurrency(item.valorVigente ?? 0)
      : 0;
  }
  if (item.resultadoRetorno === "APROVADO_INTEGRAL") {
    if (hasExclusaoAlteracao(parseAlteracoesSolicitadas(item.alteracaoSolicitada))) {
      return 0;
    }
    return roundCurrency(
      item.valorAprovado ?? item.valorProposto ?? item.valorVigente ?? 0
    );
  }
  if (item.resultadoRetorno === "APROVADO_PARCIAL") {
    return item.valorAprovado !== null && item.valorAprovado !== undefined
      ? roundCurrency(item.valorAprovado)
      : null;
  }
  return null;
}

/**
 * Computes consolidated monetary totals and outcome counts for a revision's active items.
 */
export function computeRevisaoTotais(items: ItemMetricsInput[]): {
  totais: RevisaoTotais;
  contagemRetorno: Record<ResultadoRetorno, number>;
} {
  let totalVigente = 0;
  let totalProposto = 0;
  let diferencaSolicitada = 0;
  let totalAprovado = 0;

  let aguardandoCount = 0;
  let aprovadosIntegralCount = 0;
  let aprovadosParcialCount = 0;
  let negadosCount = 0;

  const unidadeIds = new Set<string>();

  for (const item of items) {
    unidadeIds.add(item.unidadeId);
    totalVigente += item.valorVigente ?? 0;
    totalProposto += item.valorProposto ?? 0;
    diferencaSolicitada +=
      item.diferencaSolicitada ??
      (computeDiferencaSolicitada(item.valorVigente, item.valorProposto) ?? 0);

    const effectiveApproved = computeEffectiveApprovedValue(item);

    switch (item.resultadoRetorno) {
      case "APROVADO_INTEGRAL":
        aprovadosIntegralCount += 1;
        totalAprovado += effectiveApproved ?? 0;
        break;
      case "APROVADO_PARCIAL":
        aprovadosParcialCount += 1;
        totalAprovado += effectiveApproved ?? 0;
        break;
      case "NEGADO":
        negadosCount += 1;
        totalAprovado += effectiveApproved ?? 0;
        break;
      case "AGUARDANDO":
      default:
        aguardandoCount += 1;
        break;
    }
  }

  const totais: RevisaoTotais = {
    totalVigente: roundCurrency(totalVigente),
    totalProposto: roundCurrency(totalProposto),
    diferencaSolicitada: roundCurrency(diferencaSolicitada),
    totalAprovado: roundCurrency(totalAprovado),
    totalItens: items.length,
    unidadesCount: unidadeIds.size,
    aguardandoCount,
    aprovadosIntegralCount,
    aprovadosParcialCount,
    negadosCount,
  };

  return {
    totais,
    contagemRetorno: {
      AGUARDANDO: aguardandoCount,
      APROVADO_INTEGRAL: aprovadosIntegralCount,
      APROVADO_PARCIAL: aprovadosParcialCount,
      NEGADO: negadosCount,
    },
  };
}

/**
 * Adds parsed `sinalizacoesList` array and `diferencaAprovada` to an ItemRevisaoPdt record.
 */
export function serializeItemWithSinalizacoes<
  T extends {
    sinalizacoes: string;
    origemItem: string;
    alteracaoSolicitada: string;
    resultadoRetorno: string;
    valorVigente: number | null;
    valorProposto: number | null;
    valorAprovado: number | null;
  },
>(
  item: T
): T & { sinalizacoesList: SinalizacaoItem[]; diferencaAprovada: number | null } {
  const effectiveApprovedValue = computeEffectiveApprovedValue(item);

  const diferencaAprovada =
    effectiveApprovedValue !== null
      ? roundCurrency(effectiveApprovedValue - (item.valorVigente ?? 0))
      : null;

  return {
    ...item,
    sinalizacoesList: parseSinalizacoes(item.sinalizacoes),
    diferencaAprovada,
  };
}

/**
 * Sorts revision items naturally by unit name, numeric item code, and description.
 */
export function compareItensRevisao<
  T extends {
    unidade: { nome: string };
    codigoItem: string | null;
    descricao: string;
  },
>(a: T, b: T): number {
  const unitCmp = a.unidade.nome.localeCompare(b.unidade.nome, "pt-BR");
  if (unitCmp !== 0) return unitCmp;

  const codeA = a.codigoItem?.trim() ?? "";
  const codeB = b.codigoItem?.trim() ?? "";
  if (codeA && !codeB) return -1;
  if (!codeA && codeB) return 1;
  if (codeA && codeB) {
    const codeCmp = codeA.localeCompare(codeB, "pt-BR", { numeric: true });
    if (codeCmp !== 0) return codeCmp;
  }

  return a.descricao.localeCompare(b.descricao, "pt-BR");
}

/**
 * Creates an AuditLog entry inside a transaction or directly on PrismaClient.
 */
export async function recordAuditLog(
  db: DbClient,
  params: {
    entityType: EntityType;
    entityId: string;
    action: AuditAction;
    user: SessionUser;
    revisaoId?: string | null;
    unidadeId?: string | null;
    motivo?: string | null;
    before?: unknown;
    after?: unknown;
  }
) {
  return db.auditLog.create({
    data: {
      entityType: params.entityType,
      entityId: params.entityId,
      revisaoId: params.revisaoId ?? null,
      unidadeId: params.unidadeId ?? null,
      action: params.action,
      motivo: params.motivo ?? null,
      beforeJson: params.before !== undefined ? JSON.stringify(params.before) : null,
      afterJson: params.after !== undefined ? JSON.stringify(params.after) : null,
      userId: params.user.id,
      userName: params.user.name,
      userRole: params.user.role,
    },
  });
}

/**
 * Resolves valorAprovado consistently from a RegisterItemReturn payload and existing item amounts.
 */
export function resolveValorAprovado(params: {
  resultadoRetorno: ResultadoRetorno;
  origemItem: string;
  alteracaoSolicitada?: string | null;
  valorAprovado: number | null | undefined;
  valorProposto: number | null;
  valorVigente: number | null;
  currentValorAprovado?: number | null;
}): number | null {
  const {
    resultadoRetorno,
    origemItem,
    alteracaoSolicitada,
    valorAprovado,
    valorProposto,
    valorVigente,
    currentValorAprovado,
  } = params;

  if (resultadoRetorno === "NEGADO") {
    return origemItem === "LINHA_ATUAL" ? roundCurrency(valorVigente ?? 0) : 0;
  }
  if (resultadoRetorno === "APROVADO_INTEGRAL") {
    if (hasExclusaoAlteracao(parseAlteracoesSolicitadas(alteracaoSolicitada))) {
      return 0;
    }
    if (valorAprovado !== undefined && valorAprovado !== null) {
      return roundCurrency(valorAprovado);
    }
    return roundCurrency(valorProposto ?? valorVigente ?? 0);
  }
  if (resultadoRetorno === "APROVADO_PARCIAL") {
    if (valorAprovado !== undefined) {
      return valorAprovado === null ? null : roundCurrency(valorAprovado);
    }
    return currentValorAprovado ?? null;
  }
  // AGUARDANDO
  if (valorAprovado !== undefined && valorAprovado !== null) {
    return roundCurrency(valorAprovado);
  }
  return null;
}

/**
 * Normalizes array or semicolon-separated requested alterations into a deduplicated `; `-joined string.
 */
export function resolveAlteracaoSolicitadaInput(body: {
  alteracoesSolicitadas?: string[];
  alteracaoSolicitada?: string;
}): string {
  const list =
    body.alteracoesSolicitadas !== undefined
      ? parseAlteracoesSolicitadas(body.alteracoesSolicitadas)
      : parseAlteracoesSolicitadas(body.alteracaoSolicitada);
  return formatAlteracoesSolicitadas(list);
}

/**
 * Validates conditional fields required by requested alterations and item origin (`SUGESTAO_INCLUSAO`).
 */
export function validateConditionalItemRequirements(params: {
  alteracoes: string[];
  justificativaTecnica?: string | null;
  memoriaCalculo?: string | null;
  novaNomenclatura?: string | null;
  origemItem: string;
  quantidade?: number | null;
  valorUnitario?: number | null;
}): string | null {
  const {
    alteracoes,
    justificativaTecnica,
    memoriaCalculo,
    novaNomenclatura,
    origemItem,
    quantidade,
    valorUnitario,
  } = params;

  if (hasAlterarNomenclatura(alteracoes)) {
    const trimmedNom = novaNomenclatura?.trim() ?? "";
    if (trimmedNom.length < 2) {
      return "Informe a nova nomenclatura (mínimo 2 caracteres) ao selecionar Alterar nomenclatura.";
    }
  }

  if (requiresJustificativaTecnica(alteracoes) && !justificativaTecnica?.trim()) {
    return "Justificativa técnica é obrigatória para: Reajustar valor, Incluir, Reduzir escopo ou Excluir.";
  }

  if (requiresMemoriaCalculo(alteracoes) && !memoriaCalculo?.trim()) {
    return "Memória de cálculo é obrigatória para: Reajustar valor, Incluir ou Reduzir escopo.";
  }

  if (origemItem === "SUGESTAO_INCLUSAO") {
    if (quantidade == null || !Number.isFinite(quantidade) || quantidade <= 0) {
      return "Para sugestão de inclusão, a quantidade é obrigatória e deve ser maior que zero.";
    }
    if (valorUnitario == null || !Number.isFinite(valorUnitario) || valorUnitario < 0) {
      return "Para sugestão de inclusão, o valor unitário é obrigatório e não pode ser negativo.";
    }
  }

  return null;
}

/**
 * Computes `valorProposto` from `quantidade * valorUnitario` when both are provided, falling back to `valorProposto`.
 */
export function computeQuantidadeValorProposto(params: {
  origemItem: string;
  quantidade: number | null | undefined;
  valorUnitario: number | null | undefined;
  valorProposto: number | null | undefined;
}): number | null {
  const { quantidade, valorUnitario, valorProposto } = params;
  if (quantidade != null && valorUnitario != null) {
    return roundCurrency(quantidade * valorUnitario);
  }
  return valorProposto !== undefined && valorProposto !== null
    ? roundCurrency(valorProposto)
    : null;
}

/**
 * Enforces server-side immutability of `valorVigente` and validates `LinhaPdt` ownership for revision items.
 */
export async function resolveImmutableLinhaAndVigente(params: {
  origemItem: string;
  unidadeId: string;
  requestedLinhaPdtId?: string | null;
  existing?: {
    origemItem: string;
    unidadeId: string;
    linhaPdtId: string | null;
    valorVigente: number | null;
  };
}): Promise<
  | {
      linhaPdtId: string | null;
      valorVigente: number | null;
      codigoLinha?: string | null;
      errorResponse?: never;
    }
  | {
      errorResponse: NextResponse;
      linhaPdtId?: never;
      valorVigente?: never;
      codigoLinha?: never;
    }
> {
  const { origemItem, unidadeId, requestedLinhaPdtId, existing } = params;

  if (origemItem === "SUGESTAO_INCLUSAO") {
    return { linhaPdtId: null, valorVigente: null };
  }

  const targetLinhaPdtId = existing
    ? requestedLinhaPdtId !== undefined
      ? requestedLinhaPdtId
      : existing.linhaPdtId
    : (requestedLinhaPdtId ?? null);

  if (
    requestedLinhaPdtId === null ||
    (!existing && !targetLinhaPdtId) ||
    (existing && existing.origemItem !== "LINHA_ATUAL" && !targetLinhaPdtId)
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "Para item de Linha Atual, selecione a linha do PDT vinculada." },
        { status: 400 }
      ),
    };
  }

  if (!targetLinhaPdtId) {
    return {
      linhaPdtId: null,
      valorVigente: existing ? existing.valorVigente : null,
    };
  }

  const switchingLinha =
    !existing ||
    existing.origemItem !== "LINHA_ATUAL" ||
    targetLinhaPdtId !== existing.linhaPdtId;
  const changingUnit = Boolean(existing && unidadeId !== existing.unidadeId);

  if (switchingLinha || changingUnit) {
    const linha = await prisma.linhaPdt.findFirst({
      where: { id: targetLinhaPdtId, archivedAt: null },
      select: { id: true, unidadeId: true, valorAtual: true, codigoLinha: true },
    });

    if (!linha) {
      return {
        errorResponse: NextResponse.json(
          { error: "Linha do PDT vinculada não foi encontrada." },
          { status: 404 }
        ),
      };
    }

    if (linha.unidadeId !== unidadeId) {
      return {
        errorResponse: NextResponse.json(
          { error: "A linha do PDT selecionada não pertence à unidade informada." },
          { status: 400 }
        ),
      };
    }

    return {
      linhaPdtId: linha.id,
      valorVigente: switchingLinha
        ? roundCurrency(linha.valorAtual)
        : (existing?.valorVigente ?? roundCurrency(linha.valorAtual)),
      codigoLinha: linha.codigoLinha,
    };
  }

  return {
    linhaPdtId: existing.linhaPdtId,
    valorVigente: existing.valorVigente,
  };
}
