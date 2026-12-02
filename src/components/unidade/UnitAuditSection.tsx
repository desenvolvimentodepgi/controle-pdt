"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileClock,
  ShieldCheck,
} from "lucide-react";
import {
  CUSTEIO_LABELS,
  RESULTADO_RETORNO_LABELS,
  STATUS_CONTRATO_LABELS,
  STATUS_REVISAO_LABELS,
  TIPO_CONTRATO_LABELS,
  TIPO_CUSTEIO_REVISAO_LABELS,
  formatCurrencyBRL,
  formatDateBR,
  formatDateTimeBR,
  formatQuantityBR,
  getEnumLabel,
} from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import type { AuditLogRecord } from "./types";

export interface UnitAuditSectionProps {
  auditLogs: AuditLogRecord[];
}

const ENTITY_TYPE_LABELS: Record<string, string> = {
  UNIDADE: "Unidade",
  LINHA_PDT: "Linha do PDT",
  REVISAO_PDT: "Revisão do PDT",
  ITEM_REVISAO_PDT: "Item de Revisão",
  USER: "Usuário",
  BACKUP: "Backup",
};

const FIELD_LABELS: Record<string, string> = {
  nome: "Nome",
  categoria: "Categoria",
  contratoGestao: "Contrato de Gestão",
  aditivoAtual: "Aditivo Atual",
  vigenciaContratoGestao: "Vigência",
  ativa: "Ativa",
  codigoLinha: "Código",
  codigoItem: "Código",
  area: "Área",
  descricao: "Descrição",
  custeio: "Custeio",
  quantidade: "Quantidade",
  valorUnitario: "Valor Unitário",
  valorAtual: "Valor Atual",
  statusContratoAtual: "Status Contrato",
  tipoContratoAtual: "Tipo Contrato",
  processoSeiContratacao: "Processo SEI Contratação",
  fornecedorNome: "Fornecedor",
  observacao: "Observação",
  tituloReferencia: "Título",
  processoSei: "Processo SEI",
  aditivoAlvo: "Aditivo Alvo",
  tipoCusteio: "Tipo Custeio",
  statusRevisao: "Status da Revisão",
  dataChegada: "Data de Chegada",
  dataEnvio: "Data de Envio",
  dataRetorno: "Data de Retorno",
  observacaoGeral: "Observação Geral",
  valorVigente: "Valor Vigente",
  valorProposto: "Valor Proposto",
  alteracaoSolicitada: "Alteração Solicitada",
  resultadoRetorno: "Resultado Retorno",
  valorAprovado: "Valor Aprovado",
  notaQuestionamento: "Nota de Questionamento",
};

const TRACKED_FIELDS = Object.keys(FIELD_LABELS);
const CURRENCY_FIELDS = new Set([
  "valorUnitario",
  "valorAtual",
  "valorVigente",
  "valorProposto",
  "valorAprovado",
]);
const DATE_FIELDS = new Set([
  "vigenciaContratoGestao",
  "dataChegada",
  "dataEnvio",
  "dataRetorno",
]);

function safeParseJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function formatFieldValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (CURRENCY_FIELDS.has(field) && typeof value === "number") {
    return formatCurrencyBRL(value);
  }
  if (field === "quantidade" && typeof value === "number") {
    return formatQuantityBR(value);
  }
  if (DATE_FIELDS.has(field) && typeof value === "string") {
    return formatDateBR(value);
  }
  if (field === "custeio" && typeof value === "string") {
    return getEnumLabel(CUSTEIO_LABELS, value);
  }
  if (field === "statusContratoAtual" && typeof value === "string") {
    return getEnumLabel(STATUS_CONTRATO_LABELS, value);
  }
  if (field === "tipoContratoAtual" && typeof value === "string") {
    return getEnumLabel(TIPO_CONTRATO_LABELS, value);
  }
  if (field === "tipoCusteio" && typeof value === "string") {
    return getEnumLabel(TIPO_CUSTEIO_REVISAO_LABELS, value);
  }
  if (field === "statusRevisao" && typeof value === "string") {
    return getEnumLabel(STATUS_REVISAO_LABELS, value);
  }
  if (field === "resultadoRetorno" && typeof value === "string") {
    return getEnumLabel(RESULTADO_RETORNO_LABELS, value);
  }
  const str = String(value);
  return str.length > 90 ? `${str.slice(0, 87)}...` : str;
}

interface AuditDiffItem {
  label: string;
  before: string;
  after: string;
}

function buildAuditDetails(log: AuditLogRecord): {
  entityLabel: string;
  subjectLabel: string | null;
  changes: AuditDiffItem[];
  snapshotInfo: string | null;
} {
  const entityLabel =
    ENTITY_TYPE_LABELS[log.entityType] ?? log.entityType;
  const before = safeParseJson(log.beforeJson);
  const after = safeParseJson(log.afterJson);
  const ref = after ?? before;

  let subjectLabel: string | null = null;
  if (ref) {
    if (typeof ref.descricao === "string" && ref.descricao.trim()) {
      const code =
        typeof ref.codigoLinha === "string" && ref.codigoLinha.trim()
          ? `[${ref.codigoLinha.trim()}] `
          : typeof ref.codigoItem === "string" && ref.codigoItem.trim()
            ? `[${ref.codigoItem.trim()}] `
            : "";
      subjectLabel = `${code}${ref.descricao.trim()}`;
    } else if (
      typeof ref.tituloReferencia === "string" &&
      ref.tituloReferencia.trim()
    ) {
      subjectLabel = ref.tituloReferencia.trim();
    } else if (typeof ref.nome === "string" && ref.nome.trim()) {
      subjectLabel = ref.nome.trim();
    }
  }

  const changes: AuditDiffItem[] = [];
  if (before && after) {
    for (const field of TRACKED_FIELDS) {
      const prevVal = before[field] ?? null;
      const nextVal = after[field] ?? null;
      if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
        changes.push({
          label: FIELD_LABELS[field],
          before: formatFieldValue(field, prevVal),
          after: formatFieldValue(field, nextVal),
        });
      }
    }
  }

  let snapshotInfo: string | null = null;
  if (!before && after) {
    if (
      log.entityType === "LINHA_PDT" &&
      typeof after.valorAtual === "number"
    ) {
      const custeioText =
        typeof after.custeio === "string"
          ? getEnumLabel(CUSTEIO_LABELS, after.custeio)
          : "";
      snapshotInfo = `Custeio ${custeioText} · Valor ${formatCurrencyBRL(
        after.valorAtual
      )}`;
    } else if (
      log.entityType === "REVISAO_PDT" &&
      typeof after.aditivoAlvo === "string"
    ) {
      snapshotInfo = `Aditivo alvo: ${after.aditivoAlvo}`;
    } else if (
      log.entityType === "UNIDADE" &&
      typeof after.contratoGestao === "string"
    ) {
      snapshotInfo = `Contrato ${after.contratoGestao} · ${String(
        after.aditivoAtual ?? ""
      )}`;
    }
  } else if (before && !after && typeof before.valorAtual === "number") {
    snapshotInfo = `Valor anterior: ${formatCurrencyBRL(before.valorAtual)}`;
  }

  return { entityLabel, subjectLabel, changes, snapshotInfo };
}

export function UnitAuditSection({ auditLogs }: UnitAuditSectionProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [entityFilter, setEntityFilter] = useState<string>("TODAS");
  const [showAll, setShowAll] = useState(false);

  const filteredLogs = useMemo(() => {
    if (entityFilter === "TODAS") return auditLogs;
    return auditLogs.filter((log) => log.entityType === entityFilter);
  }, [auditLogs, entityFilter]);

  const INITIAL_LIMIT = 15;
  const visibleLogs = showAll
    ? filteredLogs
    : filteredLogs.slice(0, INITIAL_LIMIT);

  return (
    <section
      id="auditoria"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Cabeçalho do Bloco */}
      <div
        className={`flex flex-col gap-3 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between ${
          isExpanded ? "border-b border-slate-100" : ""
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Log de Auditoria
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
              {auditLogs.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Registro cronológico de alterações cadastrais, movimentações de
            revisão, devoluções e correções.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
        >
          {isExpanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Ocultar</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Expandir</span>
            </>
          )}
        </button>
      </div>

      {isExpanded ? (
        <>
          {auditLogs.length > 0 ? (
            <div className="flex flex-col gap-2 border-b border-slate-100 bg-slate-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <span className="text-xs text-slate-600 tabular-nums">
                Exibindo{" "}
                <strong className="text-slate-900">{filteredLogs.length}</strong>{" "}
                de{" "}
                <strong className="text-slate-900">{auditLogs.length}</strong>{" "}
                {auditLogs.length === 1 ? "registro" : "registros"}
              </span>

              <select
                value={entityFilter}
                onChange={(e) => {
                  setEntityFilter(e.target.value);
                  setShowAll(false);
                }}
                aria-label="Filtrar log de auditoria por tipo"
                className="w-full sm:w-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              >
                <option value="TODAS">
                  Todos os eventos ({auditLogs.length})
                </option>
                <option value="UNIDADE">Unidade</option>
                <option value="LINHA_PDT">Linhas do PDT</option>
                <option value="REVISAO_PDT">Revisões</option>
                <option value="ITEM_REVISAO_PDT">Itens de Revisão</option>
              </select>
            </div>
          ) : null}

          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-slate-700">
                Nenhum evento de auditoria encontrado
              </p>
              <p className="text-xs text-slate-500">
                {entityFilter === "TODAS"
                  ? "As ações realizadas nesta unidade e em suas revisões serão registradas aqui."
                  : "Tente selecionar outro filtro de entidade para visualizar os registros."}
              </p>
            </div>
          ) : (
            <div className="p-4 sm:p-6">
              <ol className="relative border-l-2 border-slate-200 ml-2.5 space-y-5">
                {visibleLogs.map((log) => {
                  const details = buildAuditDetails(log);

                  return (
                    <li key={log.id} className="pl-5 sm:pl-6 relative">
                      {/* Marcador da timeline */}
                      <span
                        aria-hidden="true"
                        className="absolute -left-[9px] top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-blue-600 shadow-2xs"
                      />

                      <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 sm:p-4 space-y-2.5">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge
                              kind="auditAction"
                              value={log.action}
                              size="sm"
                            />
                            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              {details.entityLabel}
                            </span>
                            {log.revisaoId ? (
                              <Link
                                href={`/revisoes/${log.revisaoId}`}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                              >
                                <span>Abrir revisão</span>
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            ) : null}
                          </div>

                          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums shrink-0">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            <span>{formatDateTimeBR(log.createdAt)}</span>
                          </div>
                        </div>

                        {/* Usuário e Papel */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                          <span>
                            Por{" "}
                            <strong className="font-semibold text-slate-900">
                              {log.userName}
                            </strong>
                          </span>
                          <StatusBadge
                            kind="role"
                            value={log.userRole}
                            size="sm"
                          />
                        </div>

                        {/* Motivo quando presente */}
                        {log.motivo ? (
                          <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
                            <span className="font-semibold text-amber-900">
                              Motivo:
                            </span>{" "}
                            <span className="whitespace-pre-wrap">
                              {log.motivo}
                            </span>
                          </div>
                        ) : null}

                        {/* Detalhes resumidos */}
                        {details.subjectLabel ||
                        details.snapshotInfo ||
                        details.changes.length > 0 ? (
                          <div className="space-y-1.5 pt-0.5 text-xs text-slate-700">
                            {details.subjectLabel ? (
                              <div className="flex items-start gap-1.5 font-medium text-slate-900">
                                <FileClock className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                                <span>{details.subjectLabel}</span>
                              </div>
                            ) : null}

                            {details.snapshotInfo ? (
                              <p className="text-slate-600 pl-5">
                                {details.snapshotInfo}
                              </p>
                            ) : null}

                            {details.changes.length > 0 ? (
                              <ul className="space-y-1 pl-5 text-[11px] text-slate-600">
                                {details.changes.slice(0, 6).map((ch, idx) => (
                                  <li
                                    key={`${log.id}-${idx}`}
                                    className="flex flex-wrap items-baseline gap-1"
                                  >
                                    <span className="font-semibold text-slate-700">
                                      {ch.label}:
                                    </span>
                                    <span className="line-through text-slate-400">
                                      {ch.before}
                                    </span>
                                    <span className="text-slate-400">→</span>
                                    <span className="font-medium text-slate-900">
                                      {ch.after}
                                    </span>
                                  </li>
                                ))}
                                {details.changes.length > 6 ? (
                                  <li className="text-[11px] text-slate-500">
                                    +{details.changes.length - 6} campo(s)
                                    alterado(s)
                                  </li>
                                ) : null}
                              </ul>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {filteredLogs.length > INITIAL_LIMIT ? (
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {showAll
                      ? "Mostrar apenas os mais recentes"
                      : `Exibir todos os ${filteredLogs.length} registros`}
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
