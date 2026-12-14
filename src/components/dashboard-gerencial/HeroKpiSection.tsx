"use client";

import { AlertTriangle } from "lucide-react";
import { formatCurrencyBRL } from "@/lib/format";
import { TickGauge } from "@/components/TickGauge";
import {
  formatCompactBRL,
  formatPercentBR,
  type DashboardGerencialKpis,
} from "./types";

interface HeroKpiSectionProps {
  kpis: DashboardGerencialKpis | null;
  loading?: boolean;
  onFilterNaoContratado?: () => void;
  onFilterIndenizatorio?: () => void;
  onFilterNaoInformado?: () => void;
}

export function HeroKpiSection({
  kpis,
  loading = false,
  onFilterNaoContratado,
  onFilterIndenizatorio,
  onFilterNaoInformado,
}: HeroKpiSectionProps) {
  const pctRegular = kpis?.pctRegularAnual ?? 0;
  const pctInvest = kpis?.pctInvestimento ?? 0;
  const totalLinhas = kpis?.totalLinhas ?? 0;
  const regularSharePct =
    totalLinhas > 0
      ? Math.round(((kpis?.totalLinhasRegular ?? 0) / totalLinhas) * 100)
      : 0;

  return (
    <section
      aria-label="Indicadores executivos principais"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4"
    >
      {/* Hero Card (4 cols): Orçamento Vigente Anualizado + Hatch Stacked Bar */}
      <div className="lg:col-span-4 surface-hero rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-hero-muted)" }}
            >
              Orçamento Vigente Anualizado
            </span>
            <p
              className="text-[11px] mt-0.5"
              style={{ color: "var(--text-hero-muted)" }}
            >
              Regular (×12) + Investimento pontual
            </p>
          </div>
          <span
            className="mono text-[11px] px-1.5 py-0.5 rounded shrink-0"
            style={{
              backgroundColor: "rgba(56,189,248,0.16)",
              color: "#7dd3fc",
            }}
          >
            Anualizado
          </span>
        </div>

        <div className="text-2xl sm:text-[26px] font-bold tracking-tight tabular-nums break-words">
          {loading && !kpis
            ? "—"
            : formatCurrencyBRL(kpis?.valorTotalAnualizado ?? 0)}
        </div>

        <div className="space-y-1.5">
          <div
            className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 hatch-track"
            role="img"
            aria-label={`Composição anualizada: ${formatPercentBR(pctRegular)} Regular Anual e ${formatPercentBR(pctInvest)} Investimento`}
          >
            <div
              className="h-full hatch-fill rounded-l-full transition-all duration-300"
              style={{ width: `${Math.max(0, Math.min(100, pctRegular))}%` }}
            />
            <div
              className="h-full rounded-r-full transition-all duration-300"
              style={{
                width: `${Math.max(0, Math.min(100, pctInvest))}%`,
                backgroundColor: "#f59e0b",
              }}
            />
          </div>
          <div
            className="flex items-center justify-between text-[11px] tabular-nums"
            style={{ color: "var(--text-hero-muted)" }}
          >
            <span>
              Regular{" "}
              <strong style={{ color: "var(--text-hero)" }}>
                {loading && !kpis ? "—" : formatPercentBR(pctRegular)}
              </strong>
            </span>
            <span>
              Investimento{" "}
              <strong style={{ color: "var(--text-hero)" }}>
                {loading && !kpis ? "—" : formatPercentBR(pctInvest)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* 4 Compact Support KPIs (8 cols) */}
      <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: Custeio Regular (Mensal) */}
        <div className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-2 text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: "var(--brand)" }}
              />
              <span className="truncate">Regular (Mensal)</span>
            </span>
            <span
              className="mono text-[11px] shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {loading && !kpis ? "—" : `${kpis?.totalLinhasRegular ?? 0} linhas`}
            </span>
          </div>

          <div>
            <div className="text-lg sm:text-xl font-bold tracking-tight tabular-nums break-words">
              {loading && !kpis
                ? "—"
                : formatCurrencyBRL(kpis?.valorRegularMensal ?? 0)}
            </div>
            <div
              className="text-xs mt-1 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              Anual (×12):{" "}
              <strong style={{ color: "var(--text-primary)" }}>
                {loading && !kpis
                  ? "—"
                  : formatCompactBRL(kpis?.valorRegularAnual ?? 0)}
              </strong>
            </div>
          </div>

          <TickGauge
            percent={loading && !kpis ? 0 : regularSharePct}
            color="var(--brand)"
          />
        </div>

        {/* KPI 2: Investimento */}
        <div className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-2 text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: "var(--amber)" }}
              />
              <span className="truncate">Investimento</span>
            </span>
            <span
              className="mono text-[11px] shrink-0"
              style={{ color: "var(--amber)" }}
            >
              {loading && !kpis
                ? "—"
                : `${kpis?.totalLinhasInvestimento ?? 0} pontuais`}
            </span>
          </div>

          <div>
            <div className="text-lg sm:text-xl font-bold tracking-tight tabular-nums break-words">
              {loading && !kpis
                ? "—"
                : formatCurrencyBRL(kpis?.valorInvestimento ?? 0)}
            </div>
            <div
              className="text-xs mt-1 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              <strong style={{ color: "var(--amber)" }}>
                {loading && !kpis ? "—" : formatPercentBR(pctInvest)}
              </strong>{" "}
              do total anualizado
            </div>
          </div>

          <TickGauge
            percent={loading && !kpis ? 0 : pctInvest}
            color="var(--amber)"
          />
        </div>

        {/* KPI 3: Cobertura da Rede */}
        <div className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-2 text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: "var(--sky)" }}
              />
              <span className="truncate">Cobertura da Rede</span>
            </span>
            <span
              className="mono text-[11px] shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {loading && !kpis ? "—" : `${kpis?.totalLinhas ?? 0} linhas`}
            </span>
          </div>

          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                {loading && !kpis ? "—" : kpis?.totalUnidades ?? 0}
              </span>
              <span
                className="text-xs font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                unidades
              </span>
            </div>
            <div
              className="text-xs mt-1 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              <strong style={{ color: "var(--text-primary)" }}>
                {loading && !kpis ? "—" : kpis?.totalObjetos ?? 0}
              </strong>{" "}
              objetos ·{" "}
              <strong style={{ color: "var(--text-primary)" }}>
                {loading && !kpis ? "—" : kpis?.totalGrupos ?? 0}
              </strong>{" "}
              grupos
            </div>
          </div>

          <TickGauge
            filled={loading && !kpis ? 0 : totalLinhas > 0 ? 36 : 0}
            color="var(--sky)"
          />
        </div>

        {/* KPI 4: Saúde Contratual */}
        <div className="surface-card rounded-xl p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-2 text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: "var(--emerald)" }}
              />
              <span className="truncate">Em Execução</span>
            </span>
            <span
              className="mono text-[11px] font-semibold shrink-0"
              style={{ color: "var(--emerald)" }}
            >
              {loading && !kpis
                ? "—"
                : `${kpis?.totalEmExecucao ?? 0}/${kpis?.totalLinhas ?? 0}`}
            </span>
          </div>

          <div>
            <div
              className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums"
              style={{ color: "var(--emerald)" }}
            >
              {loading && !kpis
                ? "—"
                : formatPercentBR(kpis?.pctEmExecucaoTotal ?? 0)}
            </div>

            <div className="mt-1.5 flex flex-wrap gap-1">
              <button
                type="button"
                onClick={onFilterNaoContratado}
                disabled={!kpis || kpis.totalNaoContratado === 0}
                title={`Filtrar linhas Não Contratadas (${formatCurrencyBRL(kpis?.valorAnualNaoContratado ?? 0)}/ano)`}
                className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold disabled:opacity-50 tabular-nums transition-opacity hover:opacity-85"
                style={{
                  backgroundColor: "var(--rose-soft)",
                  border: "1px solid var(--rose-border)",
                  color: "var(--rose)",
                }}
              >
                <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                <span>{kpis?.totalNaoContratado ?? 0} s/ contr.</span>
              </button>

              <button
                type="button"
                onClick={onFilterNaoInformado}
                disabled={!kpis || kpis.totalNaoInformadoStatus === 0}
                title={`Filtrar linhas sem status informado (${formatCurrencyBRL(kpis?.valorAnualNaoInformadoStatus ?? 0)}/ano)`}
                className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold disabled:opacity-50 tabular-nums transition-opacity hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-inset)",
                  border: "1px solid var(--border-strong)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>{kpis?.totalNaoInformadoStatus ?? 0} em branco</span>
              </button>

              <button
                type="button"
                onClick={onFilterIndenizatorio}
                disabled={!kpis || kpis.totalIndenizatorio === 0}
                title={`Filtrar linhas Indenizatórias (${formatCurrencyBRL(kpis?.valorAnualIndenizatorio ?? 0)}/ano)`}
                className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold disabled:opacity-50 tabular-nums transition-opacity hover:opacity-85"
                style={{
                  backgroundColor: "var(--amber-soft)",
                  border: "1px solid var(--amber-border)",
                  color: "var(--amber)",
                }}
              >
                <span>{kpis?.totalIndenizatorio ?? 0} indeniz.</span>
              </button>
            </div>
          </div>

          <TickGauge
            percent={loading && !kpis ? 0 : kpis?.pctEmExecucaoTotal ?? 0}
            color="var(--emerald)"
          />
        </div>
      </div>
    </section>
  );
}
