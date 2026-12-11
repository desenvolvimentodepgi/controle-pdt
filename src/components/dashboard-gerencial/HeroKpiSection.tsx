"use client";

import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Landmark,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { formatCurrencyBRL } from "@/lib/format";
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

  return (
    <section
      aria-label="Indicadores executivos principais"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4"
    >
      {/* Hero Card (4 cols): Valor Vigente Total Anualizado + Micro-barra empilhada */}
      <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-700 via-blue-600 to-amber-500"
        />

        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                Valor Vigente Total (Anualizado)
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Regular (×12) + Investimento único
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Landmark className="h-4.5 w-4.5" />
            </div>
          </div>

          <div className="pt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums break-words">
            {loading && !kpis
              ? "—"
              : formatCurrencyBRL(kpis?.valorTotalAnualizado ?? 0)}
          </div>
        </div>

        {/* Micro-barra empilhada (% Regular Anual vs % Investimento) */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
            role="img"
            aria-label={`Composição anualizada: ${formatPercentBR(pctRegular)} Regular Anual e ${formatPercentBR(pctInvest)} Investimento`}
          >
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${Math.max(0, Math.min(100, pctRegular))}%` }}
            />
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${Math.max(0, Math.min(100, pctInvest))}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 text-[11px] tabular-nums">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="h-2 w-2 rounded-full bg-blue-700 shrink-0" />
              <span className="text-slate-600 truncate">Regular (×12)</span>
              <span className="font-semibold text-slate-900">
                {loading && !kpis ? "—" : formatPercentBR(pctRegular)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
              <span className="text-slate-600 truncate">Investimento</span>
              <span className="font-semibold text-slate-900">
                {loading && !kpis ? "—" : formatPercentBR(pctInvest)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Compact Support KPIs (8 cols) */}
      <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: Regular (Mensal) + Anual (×12) */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Regular (Mensal)
            </span>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <CalendarClock className="h-3.5 w-3.5" />
            </div>
          </div>

          <div>
            <div className="text-base sm:text-lg font-bold tracking-tight text-slate-900 tabular-nums break-words">
              {loading && !kpis
                ? "—"
                : formatCurrencyBRL(kpis?.valorRegularMensal ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
              Anual (×12):{" "}
              <span className="font-semibold text-slate-800">
                {loading && !kpis
                  ? "—"
                  : formatCompactBRL(kpis?.valorRegularAnual ?? 0)}
              </span>
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-700">
              {loading && !kpis ? "—" : kpis?.totalLinhasRegular ?? 0}
            </span>{" "}
            linhas regulares
          </div>
        </div>

        {/* KPI 2: Investimento */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Investimento
            </span>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <TrendingUp className="h-3.5 w-3.5" />
            </div>
          </div>

          <div>
            <div className="text-base sm:text-lg font-bold tracking-tight text-slate-900 tabular-nums break-words">
              {loading && !kpis
                ? "—"
                : formatCurrencyBRL(kpis?.valorInvestimento ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
              <span className="font-semibold text-amber-700">
                {loading && !kpis ? "—" : formatPercentBR(pctInvest)}
              </span>{" "}
              do total anualizado
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-700">
              {loading && !kpis ? "—" : kpis?.totalLinhasInvestimento ?? 0}
            </span>{" "}
            linhas pontuais
          </div>
        </div>

        {/* KPI 3: Cobertura da Rede */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Cobertura da Rede
            </span>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Building2 className="h-3.5 w-3.5" />
            </div>
          </div>

          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {loading && !kpis ? "—" : kpis?.totalUnidades ?? 0}
              </span>
              <span className="text-xs font-medium text-slate-500">
                unidades
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
              <span className="font-semibold text-slate-800">
                {loading && !kpis ? "—" : kpis?.totalLinhas ?? 0}
              </span>{" "}
              linhas ativas
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-700">
              {loading && !kpis ? "—" : kpis?.totalObjetos ?? 0}
            </span>{" "}
            objetos ·{" "}
            <span className="font-semibold text-slate-700">
              {loading && !kpis ? "—" : kpis?.totalGrupos ?? 0}
            </span>{" "}
            grupos
          </div>
        </div>

        {/* KPI 4: Saúde Contratual */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Saúde Contratual
            </span>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
            </div>
          </div>

          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
                {loading && !kpis
                  ? "—"
                  : formatPercentBR(kpis?.pctEmExecucaoTotal ?? 0)}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
              em execução ({kpis?.totalEmExecucao ?? 0} de {kpis?.totalLinhas ?? 0} linhas)
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1">
            <button
              type="button"
              onClick={onFilterNaoContratado}
              disabled={!kpis || kpis.totalNaoContratado === 0}
              title={`Filtrar linhas Não Contratadas (${formatCurrencyBRL(kpis?.valorAnualNaoContratado ?? 0)}/ano)`}
              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 tabular-nums transition-colors"
            >
              <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
              <span>{kpis?.totalNaoContratado ?? 0} s/ contr.</span>
            </button>

            {(kpis?.totalNaoInformadoStatus ?? 0) > 0 ? (
              <button
                type="button"
                onClick={onFilterNaoInformado}
                title={`Filtrar linhas sem status informado para iniciar contratação (${formatCurrencyBRL(kpis?.valorAnualNaoInformadoStatus ?? 0)}/ano)`}
                className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 tabular-nums transition-colors"
              >
                <span>{kpis?.totalNaoInformadoStatus ?? 0} em branco</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onFilterIndenizatorio}
              disabled={!kpis || kpis.totalIndenizatorio === 0}
              title={`Filtrar linhas Indenizatórias (${formatCurrencyBRL(kpis?.valorAnualIndenizatorio ?? 0)}/ano)`}
              className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 hover:bg-orange-100 disabled:opacity-50 tabular-nums transition-colors"
            >
              <span>{kpis?.totalIndenizatorio ?? 0} indeniz.</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
