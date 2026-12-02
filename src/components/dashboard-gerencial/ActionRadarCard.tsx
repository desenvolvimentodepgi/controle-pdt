"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  FilePlus2,
  FileSpreadsheet,
  GitPullRequestDraft,
  X,
} from "lucide-react";
import { formatCurrencyBRL, formatDateBR } from "@/lib/format";
import { canStartRevision } from "@/lib/permissions";
import { useSessionUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatCompactBRL,
  type ProximoVencimentoItem,
  type RadarRevisoesData,
  type RadarVigenciasData,
  type VigenciaBucketKey,
} from "./types";

interface ActionRadarCardProps {
  radarVigencias: RadarVigenciasData | null;
  radarRevisoes: RadarRevisoesData | null;
  selectedContrato?: string;
  loading?: boolean;
  onSelectContrato?: (contratoGestao: string) => void;
  className?: string;
}

const BUCKET_STYLES: Record<
  VigenciaBucketKey,
  {
    card: string;
    cardActive: string;
    focusRing: string;
    badge: string;
    bar: string;
    dot: string;
    shortLabel: string;
    filterHeading: string;
  }
> = {
  VENCIDOS: {
    card: "border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 hover:border-rose-300",
    cardActive:
      "border-rose-500 bg-rose-100/90 ring-2 ring-rose-500/30 shadow-xs",
    focusRing: "focus-visible:ring-rose-500",
    badge: "text-rose-700",
    bar: "bg-rose-600",
    dot: "bg-rose-600",
    shortLabel: "Vencidos",
    filterHeading: "Vencidos",
  },
  ATE_90_DIAS: {
    card: "border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 hover:border-amber-300",
    cardActive:
      "border-amber-500 bg-amber-100/90 ring-2 ring-amber-500/30 shadow-xs",
    focusRing: "focus-visible:ring-amber-500",
    badge: "text-amber-700",
    bar: "bg-amber-500",
    dot: "bg-amber-500",
    shortLabel: "≤ 90 dias",
    filterHeading: "Vencendo em ≤ 90 dias",
  },
  ATE_12_MESES: {
    card: "border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 hover:border-sky-300",
    cardActive:
      "border-sky-500 bg-sky-100/90 ring-2 ring-sky-500/30 shadow-xs",
    focusRing: "focus-visible:ring-sky-500",
    badge: "text-sky-700",
    bar: "bg-sky-600",
    dot: "bg-sky-600",
    shortLabel: "≤ 12 meses",
    filterHeading: "Vencendo em ≤ 12 meses",
  },
  ACIMA_12_MESES: {
    card: "border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 hover:border-emerald-300",
    cardActive:
      "border-emerald-500 bg-emerald-100/90 ring-2 ring-emerald-500/30 shadow-xs",
    focusRing: "focus-visible:ring-emerald-500",
    badge: "text-emerald-700",
    bar: "bg-emerald-600",
    dot: "bg-emerald-600",
    shortLabel: "> 12 meses",
    filterHeading: "Acima de 12 meses",
  },
};

function resolveItemBucket(item: ProximoVencimentoItem): VigenciaBucketKey {
  if (item.bucket) return item.bucket;
  if (item.diasRestantes < 0) return "VENCIDOS";
  if (item.diasRestantes <= 90) return "ATE_90_DIAS";
  if (item.diasRestantes <= 365) return "ATE_12_MESES";
  return "ACIMA_12_MESES";
}

function formatDaysBadge(dias: number): { label: string; colorClass: string } {
  if (dias < 0) {
    return {
      label: `Vencido há ${Math.abs(dias)}d`,
      colorClass: "bg-rose-100 text-rose-800 border-rose-200",
    };
  }
  if (dias === 0) {
    return {
      label: "Vence hoje",
      colorClass: "bg-rose-100 text-rose-800 border-rose-200",
    };
  }
  if (dias <= 90) {
    return {
      label: `${dias}d restantes`,
      colorClass: "bg-amber-100 text-amber-800 border-amber-200",
    };
  }
  if (dias <= 365) {
    return {
      label: `${dias}d restantes`,
      colorClass: "bg-sky-50 text-sky-700 border-sky-200",
    };
  }
  return {
    label: `${dias}d restantes`,
    colorClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
}

export function ActionRadarCard({
  radarVigencias,
  radarRevisoes,
  selectedContrato = "",
  loading = false,
  onSelectContrato,
  className = "lg:col-span-6",
}: ActionRadarCardProps) {
  const user = useSessionUser();
  const canCreateRevision = canStartRevision(user);
  const [tab, setTab] = useState<"vigencias" | "revisoes">("vigencias");
  const [selectedBucket, setSelectedBucket] =
    useState<VigenciaBucketKey | null>(null);

  const buckets = radarVigencias?.buckets ?? [];
  const totalContratos = buckets.reduce((sum, b) => sum + b.qtdContratos, 0);

  const visibleContratos = useMemo(() => {
    const allContratos =
      radarVigencias?.contratos ?? radarVigencias?.proximosVencimentos ?? [];
    if (selectedBucket) {
      return allContratos.filter(
        (item) => resolveItemBucket(item) === selectedBucket
      );
    }
    const proximos = radarVigencias?.proximosVencimentos ?? allContratos;
    return proximos.slice(0, 5);
  }, [radarVigencias, selectedBucket]);

  const revTotal = radarRevisoes?.totalRevisoes ?? 0;
  const revEmAndamento = radarRevisoes?.emAndamento ?? 0;
  const maxStatusCount = Math.max(
    1,
    ...(radarRevisoes?.porStatus.map((s) => s.qtd) ?? [1])
  );

  const activeBucketStyle = selectedBucket
    ? BUCKET_STYLES[selectedBucket]
    : null;

  return (
    <section
      className={`${className} rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col gap-3.5`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-900">
            Radar de Ação
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tab === "vigencias"
              ? "Horizonte de vencimento dos Contratos de Gestão"
              : "Acompanhamento do fluxo e impacto das revisões PDT"}
          </p>
        </div>

        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-[11px] font-medium"
          role="tablist"
          aria-label="Radar de ação gerencial"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "vigencias"}
            onClick={() => setTab("vigencias")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
              tab === "vigencias"
                ? "bg-white text-blue-700 shadow-2xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <CalendarClock className="h-3 w-3" />
            <span>Vigências</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "revisoes"}
            onClick={() => setTab("revisoes")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
              tab === "revisoes"
                ? "bg-white text-blue-700 shadow-2xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <GitPullRequestDraft className="h-3 w-3" />
            <span>Revisões ({revEmAndamento})</span>
          </button>
        </div>
      </div>

      {tab === "vigencias" ? (
        loading && buckets.length === 0 ? (
          <div className="space-y-3.5 animate-pulse" aria-busy="true">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-24 rounded-lg border border-slate-100 bg-slate-100/80"
                />
              ))}
            </div>
            <div className="space-y-2">
              <div className="h-4 w-40 rounded bg-slate-100" />
              <div className="rounded-lg border border-slate-100 divide-y divide-slate-100">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-12 bg-slate-50/70" />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* 4 Clickable Horizon Filter Buttons */}
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              role="group"
              aria-label="Filtrar contratos por horizonte de vencimento"
            >
              {buckets.map((bucket) => {
                const style = BUCKET_STYLES[bucket.key];
                const isActive = selectedBucket === bucket.key;
                const isDimmed = selectedBucket !== null && !isActive;
                const barPct =
                  totalContratos > 0
                    ? Math.round((bucket.qtdContratos / totalContratos) * 100)
                    : 0;
                return (
                  <button
                    key={bucket.key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() =>
                      setSelectedBucket((prev) =>
                        prev === bucket.key ? null : bucket.key
                      )
                    }
                    title={
                      isActive
                        ? `Remover filtro "${style.shortLabel}"`
                        : `Filtrar contratos em "${style.shortLabel}"`
                    }
                    className={`text-left rounded-lg border p-2.5 flex flex-col justify-between gap-1.5 cursor-pointer transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${style.focusRing} ${
                      isActive ? style.cardActive : style.card
                    } ${isDimmed ? "opacity-65 hover:opacity-100" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wide ${style.badge}`}
                      >
                        {style.shortLabel}
                      </span>
                      {isActive ? (
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${style.dot}`}
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                    <div className="flex items-baseline gap-1 tabular-nums">
                      <span className="text-lg font-bold text-slate-900 leading-none">
                        {bucket.qtdContratos}
                      </span>
                      <span className="text-[10px] text-slate-600">
                        {bucket.qtdContratos === 1 ? "contrato" : "contratos"}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-600 tabular-nums">
                      {bucket.qtdUnidades} un. ·{" "}
                      <span className="font-semibold text-slate-800">
                        {formatCompactBRL(bucket.valorTotalAnualizado)}
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-white/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${style.bar}`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Filtered or Default Próximos Vencimentos List */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <div className="flex items-center gap-1.5">
                  {activeBucketStyle ? (
                    <>
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${activeBucketStyle.dot}`}
                        aria-hidden="true"
                      />
                      <span className="text-slate-700">
                        {activeBucketStyle.filterHeading} (
                        {visibleContratos.length})
                      </span>
                    </>
                  ) : (
                    <span>Próximos Vencimentos</span>
                  )}
                </div>

                {selectedBucket ? (
                  <button
                    type="button"
                    onClick={() => setSelectedBucket(null)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium normal-case tracking-normal text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    <span>Limpar filtro</span>
                  </button>
                ) : (
                  <span>Vigência · Valor Anualizado</span>
                )}
              </div>

              {visibleContratos.length === 0 ? (
                <div className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-6 text-center space-y-2.5">
                  <p className="text-xs text-slate-500">
                    {activeBucketStyle
                      ? `Nenhum contrato em "${activeBucketStyle.filterHeading}" neste recorte.`
                      : "Nenhum contrato no recorte atual."}
                  </p>
                  {selectedBucket ? (
                    <button
                      type="button"
                      onClick={() => setSelectedBucket(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Limpar filtro</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200/80">
                  {visibleContratos.map((item) => {
                    const daysMeta = formatDaysBadge(item.diasRestantes);
                    const isSelected =
                      Boolean(selectedContrato) &&
                      selectedContrato === item.contratoGestao;
                    const contratoHref = `/unidades?contratoGestao=${encodeURIComponent(item.contratoGestao)}`;

                    const rowContent = (
                      <>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900">
                            CT {item.contratoGestao}
                          </span>
                          <span className="text-[10px] text-slate-500 truncate">
                            ({item.aditivoAtual})
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                          <span>
                            {item.qtdUnidades}{" "}
                            {item.qtdUnidades === 1 ? "unidade" : "unidades"}
                          </span>
                          <span>·</span>
                          <span>{formatDateBR(item.proximaVigencia)}</span>
                          <span
                            className={`inline-flex items-center rounded-full border px-1.5 py-0.2 text-[10px] font-semibold ${daysMeta.colorClass}`}
                          >
                            {daysMeta.label}
                          </span>
                        </div>
                      </>
                    );

                    return (
                      <div
                        key={item.contratoGestao}
                        className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                          isSelected
                            ? "bg-blue-50/70"
                            : "bg-white hover:bg-slate-50"
                        }`}
                      >
                        {onSelectContrato ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectContrato(
                                isSelected ? "" : item.contratoGestao
                              )
                            }
                            className="min-w-0 flex-1 text-left focus:outline-none cursor-pointer"
                            title={`Filtrar pelo contrato ${item.contratoGestao}`}
                          >
                            {rowContent}
                          </button>
                        ) : (
                          <Link
                            href={contratoHref}
                            className="min-w-0 flex-1 text-left focus:outline-none"
                            title={`Ver unidades do contrato ${item.contratoGestao}`}
                          >
                            {rowContent}
                          </Link>
                        )}

                        <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                          <span
                            className="font-semibold text-slate-800"
                            title={formatCurrencyBRL(item.valorTotalAnualizado)}
                          >
                            {formatCompactBRL(item.valorTotalAnualizado)}
                          </span>
                          <Link
                            href={contratoHref}
                            title={`Ver unidades do contrato ${item.contratoGestao}`}
                            className="rounded-md p-1 text-slate-400 hover:bg-blue-100 hover:text-blue-700 transition-colors"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )
      ) : loading && !radarRevisoes ? (
        <div className="py-12 text-center text-xs text-slate-400">
          Carregando pipeline de revisões...
        </div>
      ) : revTotal === 0 ? (
        /* Honest empty state for Pipeline de Revisões */
        <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center space-y-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-500 shadow-2xs">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="space-y-1 max-w-sm">
            <p className="text-sm font-semibold text-slate-800">
              Nenhuma revisão PDT registrada neste recorte
            </p>
            <p className="text-xs text-slate-500">
              Quando revisões forem iniciadas, o pipeline de status e o delta
              financeiro (Vigente × Proposto × Aprovado) aparecerão
              automaticamente aqui.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {canCreateRevision ? (
              <Link
                href="/revisoes/nova"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Nova Revisão</span>
              </Link>
            ) : null}
            <Link
              href="/revisoes"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span>Abrir Revisões</span>
            </Link>
          </div>
        </div>
      ) : (
        /* Populated Pipeline de Revisões */
        <div className="space-y-3.5">
          {/* Status pipeline bars */}
          <div className="space-y-2">
            {(radarRevisoes?.porStatus ?? []).map((st) => {
              const pct = Math.round((st.qtd / maxStatusCount) * 100);
              return (
                <div key={st.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      {st.label}
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {st.qtd}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        st.key === "CONCLUIDA"
                          ? "bg-emerald-600"
                          : st.key === "AGUARDANDO_RESPOSTA"
                            ? "bg-amber-500"
                            : st.key === "DEVOLVIDA_SETOR"
                              ? "bg-orange-500"
                              : "bg-blue-600"
                      }`}
                      style={{ width: `${st.qtd > 0 ? Math.max(6, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Financial Delta */}
          {radarRevisoes ? (
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 tabular-nums">
              <div className="rounded-lg bg-slate-50 border border-slate-200/70 p-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Vigente
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-900">
                  {formatCompactBRL(radarRevisoes.financeiro.valorVigente)}
                </div>
              </div>
              <div className="rounded-lg bg-blue-50/70 border border-blue-200/70 p-2.5">
                <div className="text-[10px] font-semibold uppercase text-blue-700">
                  Proposto
                </div>
                <div className="mt-0.5 text-xs font-bold text-blue-900">
                  {formatCompactBRL(radarRevisoes.financeiro.valorProposto)}
                </div>
                <div className="text-[10px] text-blue-700">
                  {radarRevisoes.financeiro.deltaProposto >= 0 ? "+" : ""}
                  {formatCompactBRL(radarRevisoes.financeiro.deltaProposto)}
                </div>
              </div>
              <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 p-2.5">
                <div className="text-[10px] font-semibold uppercase text-emerald-700">
                  Aprovado
                </div>
                <div className="mt-0.5 text-xs font-bold text-emerald-900">
                  {formatCompactBRL(radarRevisoes.financeiro.valorAprovado)}
                </div>
                <div className="text-[10px] text-emerald-700">
                  {radarRevisoes.financeiro.deltaAprovado >= 0 ? "+" : ""}
                  {formatCompactBRL(radarRevisoes.financeiro.deltaAprovado)}
                </div>
              </div>
            </div>
          ) : null}

          {/* Recent Revisions Links */}
          {radarRevisoes && radarRevisoes.recentes.length > 0 ? (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200/80 overflow-hidden">
              {radarRevisoes.recentes.map((rev) => (
                <Link
                  key={rev.id}
                  href={`/revisoes/${rev.id}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {rev.tituloReferencia}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      CT {rev.contratoGestao} ({rev.aditivoAlvo}) · SEI{" "}
                      {rev.processoSei}
                    </div>
                  </div>
                  <StatusBadge kind="statusRevisao" value={rev.statusRevisao} />
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
