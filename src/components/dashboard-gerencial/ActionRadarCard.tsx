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
    accent: string;
    softBg: string;
    shortLabel: string;
    filterHeading: string;
  }
> = {
  VENCIDOS: {
    accent: "var(--rose)",
    softBg: "var(--rose-soft)",
    shortLabel: "Vencidos",
    filterHeading: "Vencidos",
  },
  ATE_90_DIAS: {
    accent: "var(--amber)",
    softBg: "var(--amber-soft)",
    shortLabel: "≤ 90 dias",
    filterHeading: "Vencendo em ≤ 90 dias",
  },
  ATE_12_MESES: {
    accent: "var(--sky)",
    softBg: "var(--sky-soft)",
    shortLabel: "≤ 12 meses",
    filterHeading: "Vencendo em ≤ 12 meses",
  },
  ACIMA_12_MESES: {
    accent: "var(--emerald)",
    softBg: "var(--emerald-soft)",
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

function formatDaysMeta(dias: number): { label: string; color: string } {
  if (dias < 0) {
    return {
      label: `Vencido há ${Math.abs(dias)}d`,
      color: "var(--rose)",
    };
  }
  if (dias === 0) {
    return {
      label: "Vence hoje",
      color: "var(--rose)",
    };
  }
  if (dias <= 90) {
    return {
      label: `${dias}d restantes`,
      color: "var(--amber)",
    };
  }
  if (dias <= 365) {
    return {
      label: `${dias}d restantes`,
      color: "var(--sky)",
    };
  }
  return {
    label: `${dias}d restantes`,
    color: "var(--emerald)",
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
      className={`${className} surface-card rounded-xl p-5 flex flex-col gap-4`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Radar de Ação</h2>
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            {tab === "vigencias"
              ? "Horizonte de vencimento dos Contratos de Gestão"
              : "Acompanhamento do fluxo e impacto das revisões PDT"}
          </p>
        </div>

        <div
          className="inline-flex rounded-lg p-0.5 text-xs font-medium"
          style={{
            backgroundColor: "var(--bg-inset)",
            border: "1px solid var(--border-hairline)",
          }}
          role="tablist"
          aria-label="Radar de ação gerencial"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "vigencias"}
            onClick={() => setTab("vigencias")}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors cursor-pointer"
            style={
              tab === "vigencias"
                ? {
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontWeight: 600,
                  }
                : { color: "var(--text-muted)" }
            }
          >
            <CalendarClock className="h-3 w-3" />
            <span>Vigências</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "revisoes"}
            onClick={() => setTab("revisoes")}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors cursor-pointer"
            style={
              tab === "revisoes"
                ? {
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontWeight: 600,
                  }
                : { color: "var(--text-muted)" }
            }
          >
            <GitPullRequestDraft className="h-3 w-3" />
            <span>Revisões ({revEmAndamento})</span>
          </button>
        </div>
      </div>

      {tab === "vigencias" ? (
        loading && buckets.length === 0 ? (
          <div className="space-y-3.5 animate-pulse" aria-busy="true">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="surface-inset h-22 rounded-lg" />
              ))}
            </div>
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="surface-inset h-12 rounded-lg" />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* 4 Clickable Horizon Filter Buttons (Clean left-accent border) */}
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums"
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
                    className={`text-left rounded-lg p-2.5 flex flex-col justify-between gap-1.5 cursor-pointer transition-opacity focus:outline-none ${
                      isDimmed ? "opacity-60 hover:opacity-100" : ""
                    }`}
                    style={{
                      backgroundColor: isActive
                        ? style.softBg
                        : "var(--bg-inset)",
                      border: `1px solid ${
                        isActive ? style.accent : "var(--border-hairline)"
                      }`,
                      borderLeft: `3px solid ${style.accent}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: style.accent }}
                      >
                        {style.shortLabel}
                      </span>
                      {isActive ? (
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: style.accent }}
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>

                    <div className="text-lg font-bold leading-none mt-0.5">
                      {bucket.qtdContratos}{" "}
                      <span
                        className="text-[11px] font-normal"
                        style={{ color: "var(--text-muted)" }}
                      >
                        ct.
                      </span>
                    </div>

                    <div
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {bucket.qtdUnidades} un. ·{" "}
                      <strong style={{ color: "var(--text-primary)" }}>
                        {formatCompactBRL(bucket.valorTotalAnualizado)}
                      </strong>
                    </div>

                    <div
                      className="h-1 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: "var(--tick-empty)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${barPct}%`,
                          backgroundColor: style.accent,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Filtered or Default Próximos Vencimentos List */}
            <div className="space-y-2">
              <div
                className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider px-1"
                style={{ color: "var(--text-muted)" }}
              >
                <div className="flex items-center gap-1.5">
                  {activeBucketStyle ? (
                    <>
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: activeBucketStyle.accent }}
                        aria-hidden="true"
                      />
                      <span style={{ color: "var(--text-primary)" }}>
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
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium normal-case tracking-normal cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-inset)",
                      border: "1px solid var(--border-hairline)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <X className="h-3 w-3" />
                    <span>Limpar filtro</span>
                  </button>
                ) : (
                  <span>Valor Anualizado</span>
                )}
              </div>

              {visibleContratos.length === 0 ? (
                <div className="surface-inset rounded-lg px-4 py-6 text-center space-y-2.5">
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {activeBucketStyle
                      ? `Nenhum contrato em "${activeBucketStyle.filterHeading}" neste recorte.`
                      : "Nenhum contrato no recorte atual."}
                  </p>
                  {selectedBucket ? (
                    <button
                      type="button"
                      onClick={() => setSelectedBucket(null)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        border: "1px solid var(--border-strong)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Limpar filtro</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="max-h-[340px] overflow-y-auto space-y-2 pr-0.5">
                  {visibleContratos.map((item) => {
                    const daysMeta = formatDaysMeta(item.diasRestantes);
                    const isSelected =
                      Boolean(selectedContrato) &&
                      selectedContrato === item.contratoGestao;
                    const contratoHref = `/unidades?contratoGestao=${encodeURIComponent(item.contratoGestao)}`;

                    const rowContent = (
                      <>
                        <div className="flex items-center gap-1.5">
                          <span className="mono font-semibold text-xs">
                            CT {item.contratoGestao}
                          </span>
                          <span
                            className="text-[11px] truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            ({item.aditivoAtual})
                          </span>
                        </div>
                        <div
                          className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span>
                            {item.qtdUnidades}{" "}
                            {item.qtdUnidades === 1 ? "unidade" : "unidades"}
                          </span>
                          <span>·</span>
                          <span>{formatDateBR(item.proximaVigencia)}</span>
                          <span>·</span>
                          <strong style={{ color: daysMeta.color }}>
                            {daysMeta.label}
                          </strong>
                        </div>
                      </>
                    );

                    return (
                      <div
                        key={item.contratoGestao}
                        className="rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors"
                        style={
                          isSelected
                            ? {
                                backgroundColor: "var(--brand-soft)",
                                border: "1px solid var(--brand-border)",
                              }
                            : {
                                backgroundColor: "var(--bg-inset)",
                                border: "1px solid var(--border-hairline)",
                              }
                        }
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
                            prefetch={false}
                            className="min-w-0 flex-1 text-left focus:outline-none"
                            title={`Ver unidades do contrato ${item.contratoGestao}`}
                          >
                            {rowContent}
                          </Link>
                        )}

                        <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                          <span
                            className="font-bold"
                            title={formatCurrencyBRL(item.valorTotalAnualizado)}
                          >
                            {formatCompactBRL(item.valorTotalAnualizado)}
                          </span>
                          <Link
                            href={contratoHref}
                            prefetch={false}
                            title={`Ver unidades do contrato ${item.contratoGestao}`}
                            className="rounded-md p-1 transition-opacity hover:opacity-80"
                            style={{ color: "var(--text-muted)" }}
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
        <div
          className="py-12 text-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          Carregando pipeline de revisões...
        </div>
      ) : revTotal === 0 ? (
        /* Honest empty state for Pipeline de Revisões */
        <div
          className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center space-y-3"
          style={{
            backgroundColor: "var(--bg-inset)",
            borderColor: "var(--border-strong)",
          }}
        >
          <div
            className="surface-card flex h-10 w-10 items-center justify-center rounded-full"
            style={{ color: "var(--text-muted)" }}
          >
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="space-y-1 max-w-sm">
            <p className="text-sm font-semibold">
              Nenhuma revisão PDT registrada neste recorte
            </p>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Quando revisões forem iniciadas, o pipeline de status e o delta
              financeiro (Vigente × Proposto × Aprovado) aparecerão
              automaticamente aqui.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {canCreateRevision ? (
              <Link
                href="/revisoes/nova"
                className="surface-hero inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Nova Revisão</span>
              </Link>
            ) : null}
            <Link
              href="/revisoes"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-strong)",
                color: "var(--text-primary)",
              }}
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
              const barColor =
                st.key === "CONCLUIDA"
                  ? "var(--emerald)"
                  : st.key === "AGUARDANDO_RESPOSTA"
                    ? "var(--amber)"
                    : st.key === "DEVOLVIDA_SETOR"
                      ? "var(--rose)"
                      : "var(--brand)";
              return (
                <div key={st.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className="font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {st.label}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {st.qtd}
                    </span>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--tick-empty)" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${st.qtd > 0 ? Math.max(6, pct) : 0}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Financial Delta */}
          {radarRevisoes ? (
            <div
              className="grid grid-cols-3 gap-2 pt-2 tabular-nums"
              style={{ borderTop: "1px solid var(--border-hairline)" }}
            >
              <div className="surface-inset rounded-lg p-2.5">
                <div
                  className="text-[10px] font-semibold uppercase"
                  style={{ color: "var(--text-muted)" }}
                >
                  Vigente
                </div>
                <div className="mt-0.5 text-xs font-bold">
                  {formatCompactBRL(radarRevisoes.financeiro.valorVigente)}
                </div>
              </div>
              <div
                className="rounded-lg p-2.5"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  border: "1px solid var(--brand-border)",
                }}
              >
                <div
                  className="text-[10px] font-semibold uppercase"
                  style={{ color: "var(--brand-text)" }}
                >
                  Proposto
                </div>
                <div className="mt-0.5 text-xs font-bold">
                  {formatCompactBRL(radarRevisoes.financeiro.valorProposto)}
                </div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--brand-text)" }}
                >
                  {radarRevisoes.financeiro.deltaProposto >= 0 ? "+" : ""}
                  {formatCompactBRL(radarRevisoes.financeiro.deltaProposto)}
                </div>
              </div>
              <div
                className="rounded-lg p-2.5"
                style={{
                  backgroundColor: "var(--emerald-soft)",
                  border: "1px solid var(--emerald-border)",
                }}
              >
                <div
                  className="text-[10px] font-semibold uppercase"
                  style={{ color: "var(--emerald)" }}
                >
                  Aprovado
                </div>
                <div className="mt-0.5 text-xs font-bold">
                  {formatCompactBRL(radarRevisoes.financeiro.valorAprovado)}
                </div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--emerald)" }}
                >
                  {radarRevisoes.financeiro.deltaAprovado >= 0 ? "+" : ""}
                  {formatCompactBRL(radarRevisoes.financeiro.deltaAprovado)}
                </div>
              </div>
            </div>
          ) : null}

          {/* Recent Revisions Links */}
          {radarRevisoes && radarRevisoes.recentes.length > 0 ? (
            <div className="space-y-1.5">
              {radarRevisoes.recentes.map((rev) => (
                <Link
                  key={rev.id}
                  href={`/revisoes/${rev.id}`}
                  prefetch={false}
                  className="surface-inset flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition-opacity hover:opacity-90"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">
                      {rev.tituloReferencia}
                    </div>
                    <div
                      className="mono text-[11px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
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
