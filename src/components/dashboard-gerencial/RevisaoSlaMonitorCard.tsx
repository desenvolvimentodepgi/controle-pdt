"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Send,
  Timer,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateBR } from "@/lib/format";
import type {
  MonitoramentoSlaData,
  MonitoramentoSlaItem,
  StatusEnvioSeiInfo,
} from "@/lib/sla-revisao";
import type { StatusEnvioSei } from "@/types/domain";

export type SlaEnvioFilter = "ALL" | StatusEnvioSei;

interface RevisaoSlaMonitorCardProps {
  data: MonitoramentoSlaData | null;
  loading?: boolean;
  title?: string;
  compact?: boolean;
  className?: string;
}

function formatAvgDays(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1,
    maximumFractionDigits: 1,
  })}d`;
}

function formatDaysShort(days: number | null): string {
  if (days === null || !Number.isFinite(days)) return "—";
  return `${days}d`;
}

function formatEnvioSeiDetail(info: StatusEnvioSeiInfo): {
  text: string;
  toneClass: string;
} {
  switch (info.status) {
    case "PENDENTE": {
      if (info.diasParaPrazo === null) {
        return {
          text: "Sem prazo SEI definido",
          toneClass: "text-slate-500",
        };
      }
      if (info.pendenteEmAtraso) {
        return {
          text: `${info.diasAtraso}d de atraso`,
          toneClass: "text-rose-700 font-medium",
        };
      }
      if (info.diasParaPrazo === 0) {
        return {
          text: "Vence hoje",
          toneClass: "text-amber-700 font-medium",
        };
      }
      return {
        text: `Restam ${info.diasParaPrazo}d`,
        toneClass: "text-amber-700",
      };
    }
    case "ENVIADO_NO_PRAZO": {
      if (info.diasParaPrazo === 0) {
        return {
          text: "Enviado no dia limite",
          toneClass: "text-emerald-700",
        };
      }
      if (info.diasParaPrazo !== null && info.diasParaPrazo > 0) {
        return {
          text: `${info.diasParaPrazo}d antes do prazo`,
          toneClass: "text-emerald-700",
        };
      }
      return {
        text: "Dentro do prazo",
        toneClass: "text-emerald-700",
      };
    }
    case "ENVIADO_EM_ATRASO":
      return {
        text: `${info.diasAtraso}d de atraso`,
        toneClass: "text-rose-700 font-medium",
      };
    case "ENVIADO_SEM_PRAZO":
      return {
        text: "Prazo SEI não informado",
        toneClass: "text-slate-500",
      };
  }
}

function renderGticCell(item: MonitoramentoSlaItem) {
  const { gtic } = item;
  const hasC1 = gtic.ciclo1Dias !== null;
  const hasC2 = gtic.ciclo2Dias !== null;

  return (
    <div className="space-y-0.5 tabular-nums">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-slate-900">
          {gtic.totalDias} {gtic.totalDias === 1 ? "dia" : "dias"}
        </span>
        {gtic.emAndamento ? (
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
            Em andamento
          </span>
        ) : null}
      </div>

      {gtic.teveDevolucao ? (
        <div className="text-[11px] text-slate-500">
          Ciclo 1: {formatDaysShort(gtic.ciclo1Dias)} + Ciclo 2:{" "}
          {hasC2 ? formatDaysShort(gtic.ciclo2Dias) : "—"}
        </div>
      ) : hasC1 ? (
        <div className="text-[11px] text-slate-500">
          {gtic.ciclo1EmAndamento
            ? `Ciclo 1 em andamento (${gtic.ciclo1Dias}d)`
            : `Ciclo 1: ${gtic.ciclo1Dias}d`}
        </div>
      ) : (
        <div className="text-[11px] text-slate-400">Sem ciclo apurado</div>
      )}
    </div>
  );
}

export function RevisaoSlaMonitorCard({
  data,
  loading = false,
  title = "Monitoramento SEI / GTIC / GCG",
  compact = false,
  className = "",
}: RevisaoSlaMonitorCardProps) {
  const [statusFilter, setStatusFilter] = useState<SlaEnvioFilter>("ALL");

  const itens = useMemo(() => data?.itens ?? [], [data?.itens]);

  const counts = useMemo(() => {
    const map: Record<StatusEnvioSei, number> = {
      PENDENTE: 0,
      ENVIADO_NO_PRAZO: 0,
      ENVIADO_EM_ATRASO: 0,
      ENVIADO_SEM_PRAZO: 0,
    };
    for (const item of itens) {
      map[item.envioSei.status] += 1;
    }
    return map;
  }, [itens]);

  const filteredItens = useMemo(() => {
    if (statusFilter === "ALL") return itens;
    return itens.filter((item) => item.envioSei.status === statusFilter);
  }, [itens, statusFilter]);

  const filterButtons: Array<{
    key: SlaEnvioFilter;
    label: string;
    count: number;
  }> = [
    { key: "ALL", label: "Todos", count: itens.length },
    { key: "PENDENTE", label: "Pendente", count: counts.PENDENTE },
    {
      key: "ENVIADO_NO_PRAZO",
      label: "Enviado no Prazo",
      count: counts.ENVIADO_NO_PRAZO,
    },
    {
      key: "ENVIADO_EM_ATRASO",
      label: "Enviado em Atraso",
      count: counts.ENVIADO_EM_ATRASO,
    },
  ];

  if (counts.ENVIADO_SEM_PRAZO > 0) {
    filterButtons.push({
      key: "ENVIADO_SEM_PRAZO",
      label: "Sem Prazo",
      count: counts.ENVIADO_SEM_PRAZO,
    });
  }

  const taxaNoPrazoLabel =
    data && data.taxaCumprimentoPrazo !== null
      ? `${data.taxaCumprimentoPrazo.toLocaleString("pt-BR", {
          minimumFractionDigits: Number.isInteger(data.taxaCumprimentoPrazo) ? 0 : 1,
          maximumFractionDigits: 1,
        })}%`
      : "—";

  const avaliadosCount =
    (data?.enviadosNoPrazo ?? 0) + (data?.enviadosEmAtraso ?? 0);

  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col ${
        compact ? "p-4 gap-3.5" : "p-4 sm:p-5 gap-4"
      } ${className}`.trim()}
    >
      {/* Header + Quick Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">
              {title}
            </h2>
            {data && data.pendentesEmAtraso > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                <AlertTriangle className="h-3 w-3" />
                {data.pendentesEmAtraso}{" "}
                {data.pendentesEmAtraso === 1
                  ? "prazo SEI vencido"
                  : "prazos SEI vencidos"}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Acompanhamento de Prazo de Resposta (SEI), Envio para GCG, Tempo de Resposta da GTIC e Status de Envio.
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrar revisões por Status de Envio SEI"
        >
          {filterButtons.map((btn) => {
            const active = statusFilter === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(btn.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-blue-600 bg-blue-50 text-blue-700 font-semibold"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                    active
                      ? "bg-blue-100 text-blue-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {loading && !data ? "—" : btn.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 Summary KPIs */}
      {loading && !data ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 animate-pulse">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-20 rounded-lg border border-slate-100 bg-slate-100/70"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {/* Pendentes */}
          <div
            className={`rounded-lg border p-3 ${
              (data?.pendentesEmAtraso ?? 0) > 0
                ? "border-rose-200 bg-rose-50/40"
                : "border-amber-200/80 bg-amber-50/40"
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <span>Pendentes</span>
              <Clock
                className={`h-3.5 w-3.5 ${
                  (data?.pendentesEmAtraso ?? 0) > 0
                    ? "text-rose-600"
                    : "text-amber-600"
                }`}
              />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {data?.pendentesEnvioSei ?? 0}
            </div>
            <div
              className={`mt-0.5 text-[11px] tabular-nums ${
                (data?.pendentesEmAtraso ?? 0) > 0
                  ? "font-semibold text-rose-700"
                  : "text-slate-500"
              }`}
            >
              {(data?.pendentesEmAtraso ?? 0) > 0
                ? `${data?.pendentesEmAtraso} com prazo vencido`
                : "Nenhum prazo vencido"}
            </div>
          </div>

          {/* Enviados no Prazo */}
          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-3">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <span>Enviados no Prazo</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {data?.enviadosNoPrazo ?? 0}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {(data?.enviadosSemPrazo ?? 0) > 0
                ? `+ ${data?.enviadosSemPrazo} sem prazo SEI`
                : "Enviados até o limite SEI"}
            </div>
          </div>

          {/* Enviados em Atraso */}
          <div className="rounded-lg border border-rose-200/80 bg-rose-50/30 p-3">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <span>Enviados em Atraso</span>
              <Send className="h-3.5 w-3.5 text-rose-600" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {data?.enviadosEmAtraso ?? 0}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              Após o Prazo de Resposta SEI
            </div>
          </div>

          {/* % No Prazo */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <span>% No Prazo</span>
              <CalendarClock className="h-3.5 w-3.5 text-blue-600" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {taxaNoPrazoLabel}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {avaliadosCount > 0
                ? `${data?.enviadosNoPrazo ?? 0} de ${avaliadosCount} com prazo`
                : "Sem envios avaliados"}
            </div>
          </div>

          {/* Tempo Médio GTIC (dias) */}
          <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <span>Tempo Médio GTIC</span>
              <Timer className="h-3.5 w-3.5 text-indigo-600" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatAvgDays(data?.tempoMedioGticDias ?? null)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              Ciclo 1: {formatAvgDays(data?.tempoMedioCiclo1Dias ?? null)} + Ciclo 2:{" "}
              {formatAvgDays(data?.tempoMedioCiclo2Dias ?? null)}
            </div>
          </div>
        </div>
      )}

      {/* Table / Mobile Cards */}
      {loading && !data ? (
        <div className="rounded-lg border border-slate-200 p-8 text-center text-xs text-slate-500">
          Carregando monitoramento de prazos SEI e tempos da GTIC...
        </div>
      ) : itens.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500">
          Nenhuma revisão registrada para monitoramento de SLA neste recorte.
        </div>
      ) : filteredItens.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center space-y-2">
          <p className="text-xs text-slate-600">
            Nenhuma revisão encontrada para o filtro selecionado.
          </p>
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Mostrar todas
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div
            className={`hidden md:block rounded-lg border border-slate-200 overflow-x-auto ${
              compact ? "max-h-[380px] overflow-y-auto" : "max-h-[480px] overflow-y-auto"
            }`}
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Processo SEI / Contrato</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    Prazo de Resposta (SEI)
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    Envio para GCG
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    Tempo GTIC (dias)
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    Status de Envio (SEI)
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Ação
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredItens.map((item) => {
                  const detail = formatEnvioSeiDetail(item.envioSei);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-2.5 px-3 align-top">
                        <Link
                          href={`/revisoes/${item.id}`}
                          className="group block min-w-[200px]"
                        >
                          <div className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                            {item.tituloReferencia || `SEI ${item.processoSei}`}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span>SEI {item.processoSei}</span>
                            <span>·</span>
                            <span>
                              {item.contratoGestao} ({item.aditivoAlvo})
                            </span>
                            <StatusBadge
                              kind="statusRevisao"
                              value={item.statusRevisao}
                            />
                          </div>
                        </Link>
                      </td>

                      <td className="py-2.5 px-3 align-top whitespace-nowrap tabular-nums">
                        {item.prazoRespostaSei ? (
                          <span className="font-medium text-slate-800">
                            {formatDateBR(item.prazoRespostaSei)}
                          </span>
                        ) : (
                          <span className="text-slate-400">Sem prazo</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-top whitespace-nowrap tabular-nums">
                        {item.dataEnvioGcg ? (
                          <span className="font-medium text-slate-800">
                            {formatDateBR(item.dataEnvioGcg)}
                          </span>
                        ) : (
                          <span className="text-slate-400">Não enviado</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        {renderGticCell(item)}
                      </td>

                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <div className="flex flex-col items-start gap-0.5">
                          <StatusBadge
                            kind="statusEnvioSei"
                            value={item.envioSei.status}
                            pendenteEmAtraso={item.envioSei.pendenteEmAtraso}
                          />
                          <span className={`text-[11px] ${detail.toneClass}`}>
                            {detail.text}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                        <Link
                          href={`/revisoes/${item.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-colors"
                        >
                          <span>Abrir</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {filteredItens.map((item) => {
              const detail = formatEnvioSeiDetail(item.envioSei);
              return (
                <Link
                  key={item.id}
                  href={`/revisoes/${item.id}`}
                  className="block rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 hover:border-blue-300 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.tituloReferencia || `SEI ${item.processoSei}`}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        SEI {item.processoSei} · {item.contratoGestao} (
                        {item.aditivoAlvo})
                      </div>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      kind="statusRevisao"
                      value={item.statusRevisao}
                    />
                    <StatusBadge
                      kind="statusEnvioSei"
                      value={item.envioSei.status}
                      pendenteEmAtraso={item.envioSei.pendenteEmAtraso}
                    />
                    <span className={`text-[11px] ${detail.toneClass}`}>
                      · {detail.text}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px] tabular-nums">
                    <div>
                      <div className="text-slate-500">Prazo de Resposta (SEI)</div>
                      <div className="font-medium text-slate-800">
                        {item.prazoRespostaSei
                          ? formatDateBR(item.prazoRespostaSei)
                          : "Sem prazo"}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Envio para GCG</div>
                      <div className="font-medium text-slate-800">
                        {item.dataEnvioGcg
                          ? formatDateBR(item.dataEnvioGcg)
                          : "Não enviado"}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-slate-500">Tempo GTIC (dias)</div>
                      {renderGticCell(item)}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

export default RevisaoSlaMonitorCard;
