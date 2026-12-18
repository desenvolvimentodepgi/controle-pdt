"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  MessageSquareWarning,
  NotebookText,
} from "lucide-react";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatQuantityBR,
  roundCurrency,
} from "@/lib/format";
import { canStartRevision } from "@/lib/permissions";
import {
  hasExclusaoAlteracao,
  parseAlteracoesSolicitadas,
  type SessionUser,
} from "@/types/constants";
import { StatusBadge } from "@/components/StatusBadge";
import { useMediaQuery } from "@/hooks/useIsDesktop";
import {
  formatSignedDeltaBRL,
  type UnidadeItemRevisaoRecord,
  type UnidadeRevisaoRecord,
} from "./types";

export interface UnitRevisionsSectionProps {
  revisoes: UnidadeRevisaoRecord[];
  unidadeId: string;
  contratoGestao: string;
  user: SessionUser | null;
}

function getEffectiveApprovedValue(
  item: UnidadeItemRevisaoRecord
): number | null {
  if (item.resultadoRetorno === "AGUARDANDO") return null;
  if (item.resultadoRetorno === "NEGADO") {
    return item.origemItem === "LINHA_ATUAL" ? (item.valorVigente ?? 0) : 0;
  }
  const alteracoes = parseAlteracoesSolicitadas(item.alteracaoSolicitada);
  if (
    item.resultadoRetorno === "APROVADO_INTEGRAL" &&
    hasExclusaoAlteracao(alteracoes)
  ) {
    return 0;
  }
  if (item.valorAprovado !== null && item.valorAprovado !== undefined) {
    return item.valorAprovado;
  }
  if (item.resultadoRetorno === "APROVADO_INTEGRAL") {
    return item.valorProposto ?? item.valorVigente ?? 0;
  }
  return 0;
}

function buildItemDisplayData(item: UnidadeItemRevisaoRecord) {
  const alteracoes = parseAlteracoesSolicitadas(item.alteracaoSolicitada);
  const itemDeltaSolicitado = formatSignedDeltaBRL(item.diferencaSolicitada);
  const effectiveApproved = getEffectiveApprovedValue(item);
  const effectiveDeltaAprovado =
    effectiveApproved !== null
      ? roundCurrency(effectiveApproved - (item.valorVigente ?? 0))
      : null;
  const itemDeltaAprovado = formatSignedDeltaBRL(effectiveDeltaAprovado);
  const isMantidoVigente =
    item.resultadoRetorno === "NEGADO" && item.origemItem === "LINHA_ATUAL";
  const hasQtdUnit =
    item.quantidade !== null &&
    item.quantidade !== undefined &&
    item.valorUnitario !== null &&
    item.valorUnitario !== undefined;
  const hasDoc = Boolean(item.justificativaTecnica || item.memoriaCalculo);

  return {
    alteracoes,
    itemDeltaSolicitado,
    effectiveApproved,
    itemDeltaAprovado,
    isMantidoVigente,
    hasQtdUnit,
    hasDoc,
  };
}

export function UnitRevisionsSection({
  revisoes,
  unidadeId,
  contratoGestao,
  user,
}: UnitRevisionsSectionProps) {
  const allowStartRevision = canStartRevision(user);
  const isDesktop = useMediaQuery("(min-width: 1024px)", true);
  const [showPreviousRevisions, setShowPreviousRevisions] = useState(false);
  const [expandedRevIds, setExpandedRevIds] = useState<Record<string, boolean>>(
    () => (revisoes.length > 0 ? { [revisoes[0].id]: true } : {})
  );
  const [expandedItemDetails, setExpandedItemDetails] = useState<
    Record<string, boolean>
  >({});

  // Garante que a revisão mais recente inicie expandida caso revisoes carregue após a montagem
  useEffect(() => {
    if (revisoes.length === 0) return;
    const latestId = revisoes[0].id;
    setExpandedRevIds((prev) => {
      if (latestId in prev) return prev;
      return { ...prev, [latestId]: true };
    });
  }, [revisoes]);

  function toggleRevision(id: string) {
    setExpandedRevIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function toggleItemDetail(itemId: string) {
    setExpandedItemDetails((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  }

  function handleTogglePreviousRevisions() {
    const next = !showPreviousRevisions;
    setShowPreviousRevisions(next);
    if (!next && revisoes.length > 0) {
      const latestId = revisoes[0].id;
      setExpandedRevIds((curr) => ({
        [latestId]: curr[latestId] ?? true,
      }));
    }
  }

  const latestRevision = revisoes[0] ?? null;
  const previousRevisions = revisoes.slice(1);
  const visibleRevisions = showPreviousRevisions
    ? revisoes
    : latestRevision
      ? [latestRevision]
      : [];

  const newRevisionHref = `/revisoes/nova?contratoGestao=${encodeURIComponent(
    contratoGestao
  )}&unidadeId=${encodeURIComponent(unidadeId)}`;

  return (
    <section
      id="revisoes"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Cabeçalho do Bloco */}
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Revisões e Comparativo (Solicitado vs. Aprovado)
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
              {revisoes.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Exibindo a revisão mais recente desta unidade, comparando valores
            vigentes, propostos e aprovados.
          </p>
        </div>

        {revisoes.length > 1 ? (
          <button
            type="button"
            onClick={handleTogglePreviousRevisions}
            aria-expanded={showPreviousRevisions}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {showPreviousRevisions ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Ocultar revisões anteriores</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>
                  Ver revisões anteriores ({previousRevisions.length})
                </span>
              </>
            )}
          </button>
        ) : null}
      </div>

      {revisoes.length === 0 ? (
        <div className="p-8 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800">
              Nenhuma revisão registrada para esta unidade
            </p>
            <p className="text-xs text-slate-500">
              {allowStartRevision
                ? "Inicie uma solicitação de revisão para comparar propostas de reajuste, inclusão ou alteração de serviços."
                : "As revisões iniciadas para esta unidade aparecerão aqui para acompanhamento."}
            </p>
          </div>
          {allowStartRevision ? (
            <Link
              href={newRevisionHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>Iniciar Revisão</span>
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {visibleRevisions.map((rev, index) => {
            const isExpanded = Boolean(expandedRevIds[rev.id]);
            const comp = rev.comparativo;
            const allAwaiting =
              comp.totalItens > 0 && comp.aguardandoCount === comp.totalItens;

            const deltaSolicitado = formatSignedDeltaBRL(
              comp.diferencaSolicitada
            );
            const deltaAprovado = formatSignedDeltaBRL(comp.diferencaAprovada);

            return (
              <Fragment key={rev.id}>
                {index === 1 ? (
                  <div className="bg-slate-50/90 px-4 py-2 sm:px-5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Revisões anteriores ({previousRevisions.length})
                  </div>
                ) : null}

                <article className="p-4 sm:p-5 space-y-4">
                  {/* Cabeçalho da Revisão */}
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {index === 0 ? (
                          <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                            Mais recente
                          </span>
                        ) : null}
                        <StatusBadge
                          kind="statusRevisao"
                          value={rev.statusRevisao}
                          size="sm"
                        />
                      </div>

                      <h3 className="text-base sm:text-lg font-bold text-slate-900">
                        {rev.tituloReferencia}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          Processo SEI:{" "}
                          <strong className="font-mono text-slate-800">
                            {rev.processoSei}
                          </strong>
                        </span>
                        <span>
                          Aditivo Alvo:{" "}
                          <strong className="text-slate-900">
                            {rev.aditivoAlvo}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          Recebimento (SEI):{" "}
                          <strong className="text-slate-800">
                            {formatDateBR(rev.dataChegada)}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          Prazo (SEI):{" "}
                          <strong className="text-slate-800">
                            {formatDateBR(rev.prazoRespostaSei)}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          Retorno GTIC:{" "}
                          <strong className="text-slate-800">
                            {formatDateBR(rev.dataEnvio)}
                          </strong>
                        </span>
                        {rev.dataEnvioCorrecao ? (
                          <span className="tabular-nums">
                            Envio para Correção:{" "}
                            <strong className="text-slate-800">
                              {formatDateBR(rev.dataEnvioCorrecao)}
                            </strong>
                          </span>
                        ) : null}
                        {rev.dataRetornoCorrecao ? (
                          <span className="tabular-nums">
                            Retorno da Correção:{" "}
                            <strong className="text-slate-800">
                              {formatDateBR(rev.dataRetornoCorrecao)}
                            </strong>
                          </span>
                        ) : null}
                        <span className="tabular-nums">
                          Envio GCG:{" "}
                          <strong className="text-slate-800">
                            {formatDateBR(rev.dataEnvioGcg)}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          Retorno Contrato:{" "}
                          <strong className="text-slate-800">
                            {formatDateBR(rev.dataRetorno)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Link
                        href={`/revisoes/${rev.id}`}
                        prefetch={false}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition-colors"
                      >
                        <span>Abrir Revisão</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>

                      <button
                        type="button"
                        onClick={() => toggleRevision(rev.id)}
                        aria-expanded={isExpanded}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>Ocultar comparativo</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>
                              Ver comparativo ({rev.itens.length}{" "}
                              {rev.itens.length === 1 ? "item" : "itens"})
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Observação geral da revisão, se houver */}
                  {rev.observacaoGeral ? (
                    <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      <strong className="font-semibold text-slate-900">
                        Observação geral:
                      </strong>{" "}
                      {rev.observacaoGeral}
                    </p>
                  ) : null}

                  {/* Cards de Resumo Financeiro da Revisão */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Total Vigente
                      </div>
                      <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(comp.totalVigente)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {comp.totalItens}{" "}
                        {comp.totalItens === 1 ? "item" : "itens"} na unidade
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Total Proposto
                      </div>
                      <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(comp.totalProposto)}
                      </div>
                      <div
                        className={`mt-0.5 text-[11px] font-semibold tabular-nums ${deltaSolicitado.colorClass}`}
                      >
                        Δ Solicitado: {deltaSolicitado.text}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Total Aprovado
                      </div>
                      <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 tabular-nums">
                        {allAwaiting
                          ? "—"
                          : formatCurrencyBRL(comp.totalAprovado)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {allAwaiting
                          ? "Aguardando retorno"
                          : comp.aguardandoCount > 0
                            ? `${comp.aguardandoCount} item(ns) aguardando`
                            : "Retorno registrado"}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Diferença
                      </div>
                      {allAwaiting ? (
                        <>
                          <div
                            className={`mt-1 text-sm sm:text-base font-bold tabular-nums ${deltaSolicitado.colorClass}`}
                          >
                            {deltaSolicitado.text}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Proposto vs. Vigente
                          </div>
                        </>
                      ) : (
                        <>
                          <div
                            className={`mt-1 text-sm sm:text-base font-bold tabular-nums ${deltaAprovado.colorClass}`}
                          >
                            {deltaAprovado.text}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Aprovado vs. Vigente
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Contadores rápidos de retorno */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-medium text-emerald-700 tabular-nums">
                      Aprov. Integral: {comp.aprovadosIntegralCount}
                    </span>
                    <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-medium text-amber-700 tabular-nums">
                      Aprov. Parcial: {comp.aprovadosParcialCount}
                    </span>
                    <span className="rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 font-medium text-rose-700 tabular-nums">
                      Negados: {comp.negadosCount}
                    </span>
                    <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 font-medium text-slate-600 tabular-nums">
                      Aguardando: {comp.aguardandoCount}
                    </span>
                  </div>

                  {/* Tabela / Cards Comparativos Diretos */}
                  {isExpanded ? (
                    rev.itens.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                        Nenhum item cadastrado para esta unidade nesta revisão.
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-200 overflow-hidden">
                        {isDesktop ? (
                          /* Tabela Desktop */
                          <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                                <th className="px-3 py-2.5 min-w-[240px]">
                                  Origem e Item
                                </th>
                                <th className="px-3 py-2.5 min-w-[140px]">
                                  Alteração Solicitada
                                </th>
                                <th className="px-3 py-2.5 whitespace-nowrap text-right">
                                  Valor Vigente
                                </th>
                                <th className="px-3 py-2.5 whitespace-nowrap text-right">
                                  Valor Proposto (Δ)
                                </th>
                                <th className="px-3 py-2.5 whitespace-nowrap">
                                  Resultado Retorno
                                </th>
                                <th className="px-3 py-2.5 whitespace-nowrap text-right">
                                  Valor Aprovado (Δ)
                                </th>
                                <th className="px-3 py-2.5 min-w-[170px]">
                                  Nota de Questionamento
                                </th>
                                <th className="px-3 py-2.5 whitespace-nowrap text-right">
                                  Justificativa / Memória
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700">
                              {rev.itens.map((item) => {
                                const display = buildItemDisplayData(item);
                                const docOpen = Boolean(
                                  expandedItemDetails[item.id]
                                );

                                return (
                                  <Fragment key={item.id}>
                                    <tr className="hover:bg-slate-50/70 align-top">
                                      <td className="px-3 py-3 space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <StatusBadge
                                            kind="origemItem"
                                            value={item.origemItem}
                                            size="sm"
                                          />
                                          <StatusBadge
                                            kind="custeio"
                                            value={item.custeio}
                                            size="sm"
                                          />
                                          {item.codigoItem ? (
                                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                                              {item.codigoItem}
                                            </span>
                                          ) : null}
                                          {item.area ? (
                                            <span className="text-[11px] font-medium text-slate-500">
                                              {item.area}
                                            </span>
                                          ) : null}
                                        </div>

                                        <div className="font-medium text-slate-900 leading-snug">
                                          {item.descricao}
                                        </div>
                                        {item.novaNomenclatura?.trim() ? (
                                          <div className="mt-1 rounded border border-blue-200 bg-blue-50/60 px-2 py-0.5 text-[11px] text-blue-950">
                                            <span className="font-semibold">Nova nomenclatura: </span>
                                            <span>{item.novaNomenclatura.trim()}</span>
                                          </div>
                                        ) : null}
                                      </td>

                                      <td className="px-3 py-3">
                                        {display.alteracoes.length > 0 ? (
                                          <div className="flex flex-wrap gap-1">
                                            {display.alteracoes.map((alt) => (
                                              <span
                                                key={alt}
                                                className="inline-block rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                                              >
                                                {alt}
                                              </span>
                                            ))}
                                          </div>
                                        ) : (
                                          <span className="text-slate-400">
                                            —
                                          </span>
                                        )}
                                      </td>

                                      <td className="px-3 py-3 whitespace-nowrap text-right font-medium text-slate-800 tabular-nums">
                                        {formatCurrencyBRL(item.valorVigente)}
                                      </td>

                                      <td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">
                                        <div className="font-bold text-slate-900">
                                          {formatCurrencyBRL(
                                            item.valorProposto
                                          )}
                                        </div>
                                        <div
                                          className={`text-[11px] font-semibold ${display.itemDeltaSolicitado.colorClass}`}
                                        >
                                          {display.itemDeltaSolicitado.text}
                                        </div>
                                        {display.hasQtdUnit ? (
                                          <div className="mt-0.5 text-[10px] font-medium text-slate-500">
                                            {formatQuantityBR(item.quantidade)}{" "}
                                            ×{" "}
                                            {formatCurrencyBRL(
                                              item.valorUnitario
                                            )}
                                          </div>
                                        ) : null}
                                      </td>

                                      <td className="px-3 py-3 whitespace-nowrap">
                                        <StatusBadge
                                          kind="resultadoRetorno"
                                          value={item.resultadoRetorno}
                                          size="sm"
                                        />
                                      </td>

                                      <td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">
                                        {display.effectiveApproved === null ? (
                                          <span className="text-slate-400">
                                            —
                                          </span>
                                        ) : (
                                          <>
                                            <div className="font-bold text-slate-900">
                                              {formatCurrencyBRL(
                                                display.effectiveApproved
                                              )}
                                            </div>
                                            <div
                                              className={`text-[11px] font-semibold ${display.itemDeltaAprovado.colorClass}`}
                                            >
                                              {display.itemDeltaAprovado.text}
                                            </div>
                                            {display.isMantidoVigente ? (
                                              <span className="mt-1 inline-block rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                                Mantido vigente
                                              </span>
                                            ) : null}
                                          </>
                                        )}
                                      </td>

                                      <td className="px-3 py-3 text-slate-700 leading-relaxed">
                                        {item.notaQuestionamento ? (
                                          <div className="rounded-md border border-amber-200 bg-amber-50/70 px-2 py-1 text-[11px] text-amber-950 whitespace-pre-wrap">
                                            {item.notaQuestionamento}
                                          </div>
                                        ) : (
                                          <span className="text-slate-400">
                                            —
                                          </span>
                                        )}
                                      </td>

                                      <td className="px-3 py-3 whitespace-nowrap text-right">
                                        {display.hasDoc ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleItemDetail(item.id)
                                            }
                                            aria-expanded={docOpen}
                                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                          >
                                            <NotebookText className="h-3 w-3 text-slate-500" />
                                            <span>
                                              {docOpen
                                                ? "Ocultar"
                                                : "Ver texto"}
                                            </span>
                                          </button>
                                        ) : (
                                          <span className="text-[11px] text-slate-400">
                                            —
                                          </span>
                                        )}
                                      </td>
                                    </tr>

                                    {display.hasDoc && docOpen ? (
                                      <tr className="bg-slate-50/80">
                                        <td colSpan={8} className="px-4 py-3">
                                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                            <div>
                                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                Justificativa Técnica
                                              </div>
                                              <p className="mt-1 whitespace-pre-wrap text-slate-800 leading-relaxed">
                                                {item.justificativaTecnica ||
                                                  "—"}
                                              </p>
                                            </div>
                                            <div>
                                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                Memória de Cálculo
                                              </div>
                                              <p className="mt-1 whitespace-pre-wrap text-slate-800 leading-relaxed">
                                                {item.memoriaCalculo || "—"}
                                              </p>
                                            </div>
                                          </div>
                                        </td>
                                      </tr>
                                    ) : null}
                                  </Fragment>
                                );
                              })}
                            </tbody>
                          </table>
                          </div>
                        ) : (
                          /* Cards Comparativos Mobile e Tablet */
                          <div className="divide-y divide-slate-200">
                          {rev.itens.map((item) => {
                            const display = buildItemDisplayData(item);
                            const docOpen = Boolean(
                              expandedItemDetails[item.id]
                            );

                            return (
                              <div
                                key={item.id}
                                className="p-3.5 sm:p-4 space-y-3"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <StatusBadge
                                      kind="origemItem"
                                      value={item.origemItem}
                                      size="sm"
                                    />
                                    <StatusBadge
                                      kind="custeio"
                                      value={item.custeio}
                                      size="sm"
                                    />
                                    {item.codigoItem ? (
                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                                        {item.codigoItem}
                                      </span>
                                    ) : null}
                                    {item.area ? (
                                      <span className="text-[11px] text-slate-500">
                                        {item.area}
                                      </span>
                                    ) : null}
                                  </div>

                                  <h4 className="text-sm font-semibold text-slate-900 leading-snug">
                                    {item.descricao}
                                  </h4>
                                  {item.novaNomenclatura?.trim() ? (
                                    <div className="rounded border border-blue-200 bg-blue-50/60 px-2 py-1 text-xs text-blue-950">
                                      <span className="font-semibold">Nova nomenclatura: </span>
                                      <span>{item.novaNomenclatura.trim()}</span>
                                    </div>
                                  ) : null}

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {display.alteracoes.map((alt) => (
                                      <span
                                        key={alt}
                                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                                      >
                                        {alt}
                                      </span>
                                    ))}
                                    <StatusBadge
                                      kind="resultadoRetorno"
                                      value={item.resultadoRetorno}
                                      size="sm"
                                    />
                                  </div>
                                </div>

                                {/* Comparativo numérico em 3 colunas */}
                                <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs tabular-nums">
                                  <div>
                                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                                      Vigente
                                    </div>
                                    <div className="mt-0.5 font-semibold text-slate-900">
                                      {formatCurrencyBRL(item.valorVigente)}
                                    </div>
                                  </div>

                                  <div>
                                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                                      Proposto
                                    </div>
                                    <div className="mt-0.5 font-bold text-slate-900">
                                      {formatCurrencyBRL(item.valorProposto)}
                                    </div>
                                    <div
                                      className={`text-[10px] font-semibold ${display.itemDeltaSolicitado.colorClass}`}
                                    >
                                      {display.itemDeltaSolicitado.text}
                                    </div>
                                    {display.hasQtdUnit ? (
                                      <div className="mt-0.5 text-[10px] text-slate-500">
                                        {formatQuantityBR(item.quantidade)} ×{" "}
                                        {formatCurrencyBRL(item.valorUnitario)}
                                      </div>
                                    ) : null}
                                  </div>

                                  <div>
                                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                                      Aprovado
                                    </div>
                                    {display.effectiveApproved === null ? (
                                      <div className="mt-0.5 text-slate-400">
                                        —
                                      </div>
                                    ) : (
                                      <>
                                        <div className="mt-0.5 font-bold text-slate-900">
                                          {formatCurrencyBRL(
                                            display.effectiveApproved
                                          )}
                                        </div>
                                        <div
                                          className={`text-[10px] font-semibold ${display.itemDeltaAprovado.colorClass}`}
                                        >
                                          {display.itemDeltaAprovado.text}
                                        </div>
                                        {display.isMantidoVigente ? (
                                          <span className="mt-1 inline-block rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                            Mantido vigente
                                          </span>
                                        ) : null}
                                      </>
                                    )}
                                  </div>
                                </div>

                                {item.notaQuestionamento ? (
                                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-2.5 text-xs text-amber-950">
                                    <MessageSquareWarning className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                                    <div>
                                      <div className="text-[11px] font-semibold text-amber-900">
                                        Nota de Questionamento
                                      </div>
                                      <p className="mt-0.5 whitespace-pre-wrap">
                                        {item.notaQuestionamento}
                                      </p>
                                    </div>
                                  </div>
                                ) : null}

                                {display.hasDoc ? (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => toggleItemDetail(item.id)}
                                      aria-expanded={docOpen}
                                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
                                    >
                                      <NotebookText className="h-3.5 w-3.5" />
                                      <span>
                                        {docOpen
                                          ? "Ocultar justificativa e memória"
                                          : "Ver justificativa técnica e memória de cálculo"}
                                      </span>
                                    </button>

                                    {docOpen ? (
                                      <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                                        <div>
                                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                            Justificativa Técnica
                                          </div>
                                          <p className="mt-0.5 whitespace-pre-wrap text-slate-800">
                                            {item.justificativaTecnica || "—"}
                                          </p>
                                        </div>
                                        <div>
                                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                            Memória de Cálculo
                                          </div>
                                          <p className="mt-0.5 whitespace-pre-wrap text-slate-800">
                                            {item.memoriaCalculo || "—"}
                                          </p>
                                        </div>
                                      </div>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                          </div>
                        )}
                      </div>
                    )
                  ) : null}
                </article>
              </Fragment>
            );
          })}
        </div>
      )}
    </section>
  );
}
