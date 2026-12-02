"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, ExternalLink, History } from "lucide-react";
import { formatCurrencyBRL, formatDateBR, formatDateTimeBR } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import type { HistoricoLinhaRecord } from "./types";

export interface UnitHistorySectionProps {
  historicos: HistoricoLinhaRecord[];
}

interface HistoricoGroup {
  key: string;
  revisao: HistoricoLinhaRecord["revisao"];
  aditivoReferencia: string;
  latestDataArquivamento: string;
  latestTimestamp: number;
  items: HistoricoLinhaRecord[];
}

export function UnitHistorySection({ historicos }: UnitHistorySectionProps) {
  const [expandedGroupIds, setExpandedGroupIds] = useState<
    Record<string, boolean>
  >({});

  const groups = useMemo<HistoricoGroup[]>(() => {
    const map = new Map<string, HistoricoGroup>();

    for (const h of historicos) {
      const key = h.revisao?.id ?? `aditivo:${h.aditivoReferencia}`;
      const parsedTime = new Date(h.dataArquivamento).getTime();
      const ts = Number.isFinite(parsedTime) ? parsedTime : 0;

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          revisao: h.revisao,
          aditivoReferencia: h.aditivoReferencia,
          latestDataArquivamento: h.dataArquivamento,
          latestTimestamp: ts,
          items: [h],
        });
      } else {
        existing.items.push(h);
        if (ts > existing.latestTimestamp) {
          existing.latestTimestamp = ts;
          existing.latestDataArquivamento = h.dataArquivamento;
        }
      }
    }

    const result = Array.from(map.values());
    for (const group of result) {
      group.items.sort((a, b) => {
        const ta = new Date(a.dataArquivamento).getTime();
        const tb = new Date(b.dataArquivamento).getTime();
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      });
    }
    result.sort((a, b) => b.latestTimestamp - a.latestTimestamp);
    return result;
  }, [historicos]);

  function toggleGroup(key: string) {
    setExpandedGroupIds((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const allExpanded =
    groups.length > 0 && groups.every((g) => Boolean(expandedGroupIds[g.key]));

  function toggleAllGroups() {
    if (allExpanded) {
      setExpandedGroupIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of groups) next[g.key] = true;
      setExpandedGroupIds(next);
    }
  }

  return (
    <section
      id="historico"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Cabeçalho do Bloco */}
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Histórico de Versões Anteriores
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
              {historicos.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Retrato anterior de linhas atualizadas ou excluídas após a conclusão
            de revisões do PDT, agrupado por revisão.
          </p>
        </div>

        {groups.length > 1 ? (
          <button
            type="button"
            onClick={toggleAllGroups}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {allExpanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Recolher todas</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Expandir todas</span>
              </>
            )}
          </button>
        ) : null}
      </div>

      {historicos.length === 0 ? (
        <div className="p-8 text-center space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <History className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-slate-700">
            Nenhum histórico de versão registrado
          </p>
          <p className="text-xs text-slate-500">
            Quando revisões forem concluídas com alteração ou exclusão de
            linhas, o estado anterior aparecerá aqui.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {groups.map((group) => {
            const isExpanded = Boolean(expandedGroupIds[group.key]);

            return (
              <div key={group.key}>
                {/* Cabeçalho clicável do grupo (accordion) */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={() => toggleGroup(group.key)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleGroup(group.key);
                    }
                  }}
                  className="flex flex-col gap-3 p-4 sm:px-5 sm:flex-row sm:items-center sm:justify-between cursor-pointer hover:bg-slate-50/80 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {group.revisao ? (
                        <Link
                          href={`/revisoes/${group.revisao.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-sm sm:text-base font-bold text-blue-700 hover:underline"
                        >
                          <span>{group.revisao.tituloReferencia}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </Link>
                      ) : (
                        <span className="text-sm sm:text-base font-bold text-slate-800">
                          Alterações sem revisão vinculada
                        </span>
                      )}

                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                        {group.items.length}{" "}
                        {group.items.length === 1
                          ? "linha arquivada"
                          : "linhas arquivadas"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {group.revisao?.processoSei ? (
                        <span>
                          Processo SEI:{" "}
                          <strong className="font-mono text-slate-800">
                            {group.revisao.processoSei}
                          </strong>
                        </span>
                      ) : null}
                      <span>
                        Aditivo Referência:{" "}
                        <strong className="text-slate-900">
                          {group.aditivoReferencia}
                        </strong>
                      </span>
                      <span className="tabular-nums">
                        Arquivado em:{" "}
                        <strong className="text-slate-800">
                          {formatDateTimeBR(group.latestDataArquivamento)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 self-start sm:self-center">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">
                      {isExpanded ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>Recolher</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>Ver linhas</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Conteúdo expandido do grupo */}
                {isExpanded ? (
                  <div className="border-t border-slate-100 bg-slate-50/40">
                    {/* Tabela Desktop */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                            <th className="px-4 py-2.5 whitespace-nowrap">
                              Data Arquivamento
                            </th>
                            <th className="px-4 py-2.5 whitespace-nowrap">
                              Aditivo Referência
                            </th>
                            <th className="px-4 py-2.5 min-w-[260px]">
                              Código / Descrição Anterior
                            </th>
                            <th className="px-4 py-2.5 whitespace-nowrap">
                              Custeio Anterior
                            </th>
                            <th className="px-4 py-2.5 whitespace-nowrap text-right">
                              Valor Anterior
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white text-slate-700">
                          {group.items.map((h) => (
                            <tr
                              key={h.id}
                              className="hover:bg-slate-50/80 transition-colors align-top"
                            >
                              <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                                <div className="font-medium text-slate-900">
                                  {formatDateBR(h.dataArquivamento)}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {formatDateTimeBR(h.dataArquivamento).split(
                                    " "
                                  )[1] ?? ""}
                                </div>
                              </td>

                              <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-800">
                                {h.aditivoReferencia}
                              </td>

                              <td className="px-4 py-3 text-slate-900 leading-relaxed">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {h.linhaPdt?.codigoLinha ? (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                      {h.linhaPdt.codigoLinha}
                                    </span>
                                  ) : null}
                                  <span className="font-medium">
                                    {h.descricaoAnterior}
                                  </span>
                                  {h.linhaPdt && !h.linhaPdt.ativa ? (
                                    <StatusBadge
                                      label="Linha Arquivada"
                                      colorClass="bg-slate-100 text-slate-600 border-slate-300"
                                      size="sm"
                                    />
                                  ) : null}
                                </div>
                              </td>

                              <td className="px-4 py-3 whitespace-nowrap">
                                <StatusBadge
                                  kind="custeio"
                                  value={h.custeioAnterior}
                                  size="sm"
                                />
                              </td>

                              <td className="px-4 py-3 whitespace-nowrap text-right font-bold text-slate-900 tabular-nums">
                                {formatCurrencyBRL(h.valorAnterior)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Cards Mobile */}
                    <div className="divide-y divide-slate-200 bg-white md:hidden">
                      {group.items.map((h) => (
                        <article key={h.id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {h.linhaPdt?.codigoLinha ? (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                  {h.linhaPdt.codigoLinha}
                                </span>
                              ) : null}
                              <StatusBadge
                                kind="custeio"
                                value={h.custeioAnterior}
                                size="sm"
                              />
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                {h.aditivoReferencia}
                              </span>
                              {h.linhaPdt && !h.linhaPdt.ativa ? (
                                <StatusBadge
                                  label="Linha Arquivada"
                                  colorClass="bg-slate-100 text-slate-600 border-slate-300"
                                  size="sm"
                                />
                              ) : null}
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[11px] text-slate-500">
                                Valor Anterior
                              </div>
                              <div className="text-sm font-bold text-slate-900 tabular-nums">
                                {formatCurrencyBRL(h.valorAnterior)}
                              </div>
                            </div>
                          </div>

                          <p className="text-sm font-medium text-slate-900 leading-snug">
                            {h.descricaoAnterior}
                          </p>

                          <div className="text-xs text-slate-600 tabular-nums pt-0.5">
                            Arquivado em{" "}
                            <strong className="text-slate-800">
                              {formatDateTimeBR(h.dataArquivamento)}
                            </strong>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
