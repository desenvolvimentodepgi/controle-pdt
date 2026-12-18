"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight } from "lucide-react";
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

const INT_PT_FMT = new Intl.NumberFormat("pt-BR");
const ONE_DECIMAL_PT_FMT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatAvgDays(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const fmt = Number.isInteger(value) ? INT_PT_FMT : ONE_DECIMAL_PT_FMT;
  return `${fmt.format(value)}d`;
}

function formatDaysShort(days: number | null): string {
  if (days === null || !Number.isFinite(days)) return "—";
  return `${days}d`;
}

function formatEnvioSeiDetail(info: StatusEnvioSeiInfo): {
  text: string;
  color: string;
} {
  switch (info.status) {
    case "PENDENTE": {
      if (info.diasParaPrazo === null) {
        return {
          text: "Sem prazo SEI definido",
          color: "var(--text-muted)",
        };
      }
      if (info.pendenteEmAtraso) {
        return {
          text: `${info.diasAtraso}d de atraso`,
          color: "var(--rose)",
        };
      }
      if (info.diasParaPrazo === 0) {
        return {
          text: "Vence hoje",
          color: "var(--amber)",
        };
      }
      return {
        text: `Restam ${info.diasParaPrazo}d`,
        color: "var(--amber)",
      };
    }
    case "ENVIADO_NO_PRAZO": {
      if (info.diasParaPrazo === 0) {
        return {
          text: "Enviado no dia limite",
          color: "var(--emerald)",
        };
      }
      if (info.diasParaPrazo !== null && info.diasParaPrazo > 0) {
        return {
          text: `${info.diasParaPrazo}d antes do prazo`,
          color: "var(--emerald)",
        };
      }
      return {
        text: "Dentro do prazo",
        color: "var(--emerald)",
      };
    }
    case "ENVIADO_EM_ATRASO":
      return {
        text: `${info.diasAtraso}d de atraso`,
        color: "var(--rose)",
      };
    case "ENVIADO_SEM_PRAZO":
      return {
        text: "Prazo SEI não informado",
        color: "var(--text-muted)",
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
        <span className="font-semibold">
          {gtic.totalDias} {gtic.totalDias === 1 ? "dia" : "dias"}
        </span>
        {gtic.emAndamento ? (
          <span
            className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: "var(--amber-soft)",
              border: "1px solid var(--amber-border)",
              color: "var(--amber)",
            }}
          >
            Em andamento
          </span>
        ) : null}
      </div>

      {gtic.teveDevolucao ? (
        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          Ciclo 1: {formatDaysShort(gtic.ciclo1Dias)} + Ciclo 2:{" "}
          {hasC2 ? formatDaysShort(gtic.ciclo2Dias) : "—"}
        </div>
      ) : hasC1 ? (
        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {gtic.ciclo1EmAndamento
            ? `Ciclo 1 em andamento (${gtic.ciclo1Dias}d)`
            : `Ciclo 1: ${gtic.ciclo1Dias}d`}
        </div>
      ) : (
        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          Sem ciclo apurado
        </div>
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
      label: "No Prazo",
      count: counts.ENVIADO_NO_PRAZO,
    },
    {
      key: "ENVIADO_EM_ATRASO",
      label: "Em Atraso",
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
      ? `${(Number.isInteger(data.taxaCumprimentoPrazo) ? INT_PT_FMT : ONE_DECIMAL_PT_FMT).format(data.taxaCumprimentoPrazo)}%`
      : "—";

  const avaliadosCount =
    (data?.enviadosNoPrazo ?? 0) + (data?.enviadosEmAtraso ?? 0);

  return (
    <section
      className={`surface-card rounded-xl flex flex-col ${
        compact ? "p-5 gap-4" : "p-5 gap-4"
      } ${className}`.trim()}
    >
      {/* Header + Quick Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">{title}</h2>
            {data && data.pendentesEmAtraso > 0 ? (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--rose-soft)",
                  border: "1px solid var(--rose-border)",
                  color: "var(--rose)",
                }}
              >
                <AlertTriangle className="h-3 w-3" />
                {data.pendentesEmAtraso}{" "}
                {data.pendentesEmAtraso === 1
                  ? "prazo SEI vencido"
                  : "prazos SEI vencidos"}
              </span>
            ) : null}
          </div>
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            Acompanhamento de Prazo de Resposta (SEI), Envio para GCG, Tempo de
            Resposta da GTIC e Status de Envio.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap p-0.5 rounded-lg text-xs"
          style={{
            backgroundColor: "var(--bg-inset)",
            border: "1px solid var(--border-hairline)",
          }}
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
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-primary)",
                        fontWeight: 600,
                      }
                    : { color: "var(--text-muted)" }
                }
              >
                <span>{btn.label}</span>
                <span className="mono text-[11px] tabular-nums">
                  ({loading && !data ? "—" : btn.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 Summary KPIs */}
      {loading && !data ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 animate-pulse">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="surface-inset h-20 rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
          {/* Pendentes */}
          <div
            className="surface-inset rounded-lg p-3"
            style={{
              borderLeft: `3px solid ${
                (data?.pendentesEmAtraso ?? 0) > 0
                  ? "var(--rose)"
                  : "var(--amber)"
              }`,
            }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{
                color:
                  (data?.pendentesEmAtraso ?? 0) > 0
                    ? "var(--rose)"
                    : "var(--amber)",
              }}
            >
              Pendentes
            </div>
            <div className="text-xl font-bold mt-1">
              {data?.pendentesEnvioSei ?? 0}
            </div>
            <div
              className="text-[11px] mt-0.5"
              style={{
                color:
                  (data?.pendentesEmAtraso ?? 0) > 0
                    ? "var(--rose)"
                    : "var(--text-muted)",
              }}
            >
              {(data?.pendentesEmAtraso ?? 0) > 0
                ? `${data?.pendentesEmAtraso} com prazo vencido`
                : "Dentro do prazo SEI"}
            </div>
          </div>

          {/* Enviados no Prazo */}
          <div
            className="surface-inset rounded-lg p-3"
            style={{ borderLeft: "3px solid var(--emerald)" }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--emerald)" }}
            >
              Enviados no Prazo
            </div>
            <div className="text-xl font-bold mt-1">
              {data?.enviadosNoPrazo ?? 0}
            </div>
            <div
              className="text-[11px] mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {(data?.enviadosSemPrazo ?? 0) > 0
                ? `+ ${data?.enviadosSemPrazo} sem prazo SEI`
                : "Até o limite SEI"}
            </div>
          </div>

          {/* Enviados em Atraso */}
          <div
            className="surface-inset rounded-lg p-3"
            style={{ borderLeft: "3px solid var(--rose)" }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--rose)" }}
            >
              Enviados em Atraso
            </div>
            <div className="text-xl font-bold mt-1">
              {data?.enviadosEmAtraso ?? 0}
            </div>
            <div
              className="text-[11px] mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              Após o prazo SEI
            </div>
          </div>

          {/* % No Prazo */}
          <div
            className="surface-inset rounded-lg p-3"
            style={{ borderLeft: "3px solid var(--brand)" }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--brand-text)" }}
            >
              % No Prazo
            </div>
            <div className="text-xl font-bold mt-1">{taxaNoPrazoLabel}</div>
            <div
              className="text-[11px] mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {avaliadosCount > 0
                ? `${data?.enviadosNoPrazo ?? 0} de ${avaliadosCount} envios avaliados`
                : "Sem envios avaliados"}
            </div>
          </div>

          {/* Tempo Médio GTIC (dias) */}
          <div
            className="col-span-2 sm:col-span-1 surface-inset rounded-lg p-3"
            style={{ borderLeft: "3px solid var(--sky)" }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--sky)" }}
            >
              Tempo Médio GTIC
            </div>
            <div className="text-xl font-bold mt-1">
              {formatAvgDays(data?.tempoMedioGticDias ?? null)}
            </div>
            <div
              className="text-[11px] mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              Ciclo 1: {formatAvgDays(data?.tempoMedioCiclo1Dias ?? null)} + Ciclo
              2: {formatAvgDays(data?.tempoMedioCiclo2Dias ?? null)}
            </div>
          </div>
        </div>
      )}

      {/* Table / Mobile Cards */}
      {loading && !data ? (
        <div
          className="surface-inset rounded-lg p-8 text-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          Carregando monitoramento de prazos SEI e tempos da GTIC...
        </div>
      ) : itens.length === 0 ? (
        <div
          className="surface-inset rounded-lg border-dashed px-4 py-8 text-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          Nenhuma revisão registrada para monitoramento de SLA neste recorte.
        </div>
      ) : filteredItens.length === 0 ? (
        <div className="surface-inset rounded-lg border-dashed px-4 py-6 text-center space-y-2">
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Nenhuma revisão encontrada para o filtro selecionado.
          </p>
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            Mostrar todas
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div
            className={`hidden md:block rounded-lg overflow-x-auto ${
              compact
                ? "max-h-[380px] overflow-y-auto"
                : "max-h-[480px] overflow-y-auto"
            }`}
            style={{ border: "1px solid var(--border-hairline)" }}
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead
                className="sticky top-0 z-10 text-[11px] font-semibold uppercase tracking-wider"
                style={{
                  backgroundColor: "var(--bg-inset)",
                  color: "var(--text-muted)",
                  borderBottom: "1px solid var(--border-hairline)",
                }}
              >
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
              <tbody
                className="divide-y"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-hairline)",
                }}
              >
                {filteredItens.map((item) => {
                  const detail = formatEnvioSeiDetail(item.envioSei);
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:opacity-95"
                      style={{
                        borderBottom: "1px solid var(--border-hairline)",
                      }}
                    >
                      <td className="py-2.5 px-3 align-top">
                        <Link
                          href={`/revisoes/${item.id}`}
                          prefetch={false}
                          className="group block min-w-[200px]"
                        >
                          <div className="font-semibold group-hover:underline">
                            {item.tituloReferencia || `SEI ${item.processoSei}`}
                          </div>
                          <div
                            className="mono mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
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
                          <span className="font-medium">
                            {formatDateBR(item.prazoRespostaSei)}
                          </span>
                        ) : (
                          <span style={{ color: "var(--text-muted)" }}>
                            Sem prazo
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-top whitespace-nowrap tabular-nums">
                        {item.dataEnvioGcg ? (
                          <span className="font-medium">
                            {formatDateBR(item.dataEnvioGcg)}
                          </span>
                        ) : (
                          <span style={{ color: "var(--text-muted)" }}>
                            Não enviado
                          </span>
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
                          <span
                            className="text-[11px] font-medium"
                            style={{ color: detail.color }}
                          >
                            {detail.text}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                        <Link
                          href={`/revisoes/${item.id}`}
                          prefetch={false}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-opacity hover:opacity-85"
                          style={{
                            backgroundColor: "var(--bg-inset)",
                            border: "1px solid var(--border-hairline)",
                            color: "var(--text-primary)",
                          }}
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
                  prefetch={false}
                  className="surface-inset block rounded-lg p-3 space-y-2.5 transition-opacity hover:opacity-90"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">
                        {item.tituloReferencia || `SEI ${item.processoSei}`}
                      </div>
                      <div
                        className="mono text-[11px] mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        SEI {item.processoSei} · {item.contratoGestao} (
                        {item.aditivoAlvo})
                      </div>
                    </div>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    />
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
                    <span
                      className="text-[11px] font-medium"
                      style={{ color: detail.color }}
                    >
                      · {detail.text}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-2 gap-2 pt-2 text-[11px] tabular-nums"
                    style={{ borderTop: "1px solid var(--border-hairline)" }}
                  >
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>
                        Prazo de Resposta (SEI)
                      </div>
                      <div className="font-medium">
                        {item.prazoRespostaSei
                          ? formatDateBR(item.prazoRespostaSei)
                          : "Sem prazo"}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>
                        Envio para GCG
                      </div>
                      <div className="font-medium">
                        {item.dataEnvioGcg
                          ? formatDateBR(item.dataEnvioGcg)
                          : "Não enviado"}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div style={{ color: "var(--text-muted)" }}>
                        Tempo GTIC (dias)
                      </div>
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
