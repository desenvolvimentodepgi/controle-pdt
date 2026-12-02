"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, History, MessageSquareWarning } from "lucide-react";
import {
  RESULTADO_RETORNO_LABELS,
  STATUS_REVISAO_LABELS,
  formatCurrencyBRL,
  formatDateBR,
  formatDateTimeBR,
  getEnumLabel,
} from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import type { AuditLogEntry } from "./types";

export interface AuditLogTimelineProps {
  logs: AuditLogEntry[];
}

function safeParseJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function buildAuditSummary(log: AuditLogEntry): string | null {
  const before = safeParseJson(log.beforeJson);
  const after = safeParseJson(log.afterJson);

  if (log.action === "CREATE" && log.entityType === "REVISAO_PDT" && after) {
    const itensCount =
      typeof after.itensCriadosCount === "number" ? after.itensCriadosCount : 0;
    const titulo = typeof after.tituloReferencia === "string" ? after.tituloReferencia : "";
    return itensCount > 0
      ? `Revisão "${titulo}" criada com ${itensCount} item(ns) importado(s) do PDT vigente.`
      : `Revisão "${titulo}" criada.`;
  }

  if (log.action === "SUBMIT_REVISION" && after) {
    const totalItens = typeof after.totalItens === "number" ? after.totalItens : null;
    return totalItens !== null
      ? `Solicitação finalizada e travada com ${totalItens} item(ns) ativo(s).`
      : "Solicitação finalizada e travada para aguardar resposta.";
  }

  if (log.action === "SEND_TO_GCG") {
    const dt =
      after && typeof after.dataEnvioGcg === "string"
        ? formatDateBR(after.dataEnvioGcg)
        : null;
    return dt
      ? `Envio para GCG registrado em ${dt}.`
      : "Envio para a GCG registrado.";
  }

  if (log.action === "REGISTER_RETURN" && log.entityType === "REVISAO_PDT") {
    return "Retorno do contrato assinado registrado; revisão liberada para etapa Em Comparação.";
  }

  if (log.action === "REGISTER_RETURN" && log.entityType === "ITEM_REVISAO_PDT" && after) {
    const desc = typeof after.descricao === "string" ? after.descricao : "Item";
    const res =
      typeof after.resultadoRetorno === "string"
        ? getEnumLabel(RESULTADO_RETORNO_LABELS, after.resultadoRetorno)
        : "Atualizado";
    const val =
      typeof after.valorAprovado === "number"
        ? formatCurrencyBRL(after.valorAprovado)
        : null;
    return `${desc}: ${res}${val ? ` (${val})` : ""}.`;
  }

  if (log.action === "RETURN_TO_SECTOR" && before && after) {
    const fromLabel =
      typeof before.statusRevisao === "string"
        ? getEnumLabel(STATUS_REVISAO_LABELS, before.statusRevisao)
        : "";
    const toLabel =
      typeof after.statusRevisao === "string"
        ? getEnumLabel(STATUS_REVISAO_LABELS, after.statusRevisao)
        : "Devolvida ao Setor";
    return fromLabel ? `Status alterado de ${fromLabel} para ${toLabel}.` : `Status alterado para ${toLabel}.`;
  }

  if (log.action === "CONCLUDE_REVISION" && after) {
    const atualizadas = typeof after.atualizadas === "number" ? after.atualizadas : 0;
    const incluidas = typeof after.incluidas === "number" ? after.incluidas : 0;
    const excluidas = typeof after.excluidas === "number" ? after.excluidas : 0;
    const negadas = typeof after.negadas === "number" ? after.negadas : 0;
    const backupFile = typeof after.backupFile === "string" ? after.backupFile : null;
    return `Aplicado ao PDT: ${atualizadas} atualizada(s), ${incluidas} incluída(s), ${excluidas} arquivada(s)/excluída(s), ${negadas} negada(s).${backupFile ? ` Backup: ${backupFile}.` : ""}`;
  }

  if (log.entityType === "ITEM_REVISAO_PDT") {
    const desc =
      (after && typeof after.descricao === "string" && after.descricao) ||
      (before && typeof before.descricao === "string" && before.descricao) ||
      null;
    if (log.action === "CREATE" && desc) return `Item adicionado: ${desc}`;
    if (log.action === "ARCHIVE" && desc) return `Item removido da revisão: ${desc}`;
    if (desc) return `Item alterado: ${desc}`;
  }

  if (log.entityType === "REVISAO_PDT" && log.action === "POST_LOCK_CORRECTION") {
    return "Dados do cabeçalho corrigidos após envio.";
  }

  if (log.entityType === "REVISAO_PDT" && log.action === "UPDATE") {
    return "Cabeçalho da revisão atualizado.";
  }

  return null;
}

const ENTITY_LABELS: Record<string, string> = {
  REVISAO_PDT: "Revisão",
  ITEM_REVISAO_PDT: "Item da Revisão",
  LINHA_PDT: "Linha do PDT",
  UNIDADE: "Unidade",
  FATO_RELEVANTE_UNIDADE: "Fato Relevante",
};

const AUDIT_ACTION_LABEL_MAP: Record<string, string> = {
  SEND_TO_GCG: "Envio para GCG",
};

export function AuditLogTimeline({ logs }: AuditLogTimelineProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5 ${
          isExpanded ? "border-b border-slate-100" : ""
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <History className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Histórico e Log de Auditoria
            </h2>
            <p className="text-xs text-slate-500">
              Registro cronológico de criações, envios, retornos, devoluções e correções pós-finalização.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
            {logs.length} {logs.length === 1 ? "evento" : "eventos"}
          </span>
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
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
      </div>

      {isExpanded ? (
        logs.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Nenhum evento de auditoria registrado até o momento.
          </div>
        ) : (
          <ol className="divide-y divide-slate-100">
            {logs.map((log) => {
              const summary = buildAuditSummary(log);
              const entityLabel = ENTITY_LABELS[log.entityType] ?? log.entityType;

              return (
                <li key={log.id} className="px-4 py-3.5 sm:px-5 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        kind="auditAction"
                        value={log.action}
                        label={AUDIT_ACTION_LABEL_MAP[log.action]}
                      />
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {entityLabel}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">
                        {log.userName}
                      </span>
                      <StatusBadge kind="role" value={log.userRole} />
                    </div>

                    <time className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
                      {formatDateTimeBR(log.createdAt)}
                    </time>
                  </div>

                  {summary ? (
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {summary}
                    </p>
                  ) : null}

                  {log.motivo ? (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                      <MessageSquareWarning className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <div>
                        <span className="font-semibold">Motivo: </span>
                        <span>{log.motivo}</span>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )
      ) : null}
    </section>
  );
}
