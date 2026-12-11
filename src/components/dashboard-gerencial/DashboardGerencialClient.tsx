"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AlertCircle, BarChart3, RefreshCw } from "lucide-react";
import { DashboardFilterBar } from "@/components/dashboard-gerencial/DashboardFilterBar";
import { ExecutiveFinancialTable } from "@/components/dashboard-gerencial/ExecutiveFinancialTable";
import { HeroKpiSection } from "@/components/dashboard-gerencial/HeroKpiSection";
import { ParetoConcentrationCard } from "@/components/dashboard-gerencial/ParetoConcentrationCard";
import { RevisaoSlaMonitorCard } from "@/components/dashboard-gerencial/RevisaoSlaMonitorCard";
import {
  EMPTY_DASHBOARD_FILTERS,
  type DashboardGerencialFilters,
  type DashboardGerencialResponse,
} from "@/components/dashboard-gerencial/types";

function BudgetChartSkeleton() {
  return (
    <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
      <div className="h-5 w-52 animate-pulse rounded bg-slate-200" />
      <div className="h-3.5 w-64 animate-pulse rounded bg-slate-100" />
      <div className="h-[260px] animate-pulse rounded-lg bg-slate-100" />
    </section>
  );
}

function GovernanceCardSkeleton() {
  return (
    <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
      <div className="h-5 w-44 animate-pulse rounded bg-slate-200" />
      <div className="h-3.5 w-36 animate-pulse rounded bg-slate-100" />
      <div className="h-[220px] animate-pulse rounded-lg bg-slate-100" />
      <div className="grid grid-cols-2 gap-2 pt-2">
        <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
        <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
      </div>
    </section>
  );
}

const BudgetByUnitTypeChart = dynamic(
  () =>
    import("@/components/dashboard-gerencial/BudgetByUnitTypeChart").then(
      (m) => m.BudgetByUnitTypeChart
    ),
  { ssr: false, loading: () => <BudgetChartSkeleton /> }
);

const ContractGovernanceCard = dynamic(
  () =>
    import("@/components/dashboard-gerencial/ContractGovernanceCard").then(
      (m) => m.ContractGovernanceCard
    ),
  { ssr: false, loading: () => <GovernanceCardSkeleton /> }
);

function buildQueryString(filters: DashboardGerencialFilters): string {
  const params = new URLSearchParams();
  if (filters.unidadeId) params.set("unidadeId", filters.unidadeId);
  if (filters.categoria) params.set("categoria", filters.categoria);
  if (filters.contratoGestao) params.set("contratoGestao", filters.contratoGestao);
  if (filters.custeio) params.set("custeio", filters.custeio);
  if (filters.subcategoria) params.set("subcategoria", filters.subcategoria);
  if (filters.servico) params.set("servico", filters.servico);
  if (filters.statusContrato) params.set("statusContrato", filters.statusContrato);
  if (filters.tipoContrato) params.set("tipoContrato", filters.tipoContrato);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

interface DashboardGerencialClientProps {
  initialData: DashboardGerencialResponse;
}

export function DashboardGerencialClient({
  initialData,
}: DashboardGerencialClientProps) {
  const [filters, setFilters] = useState<DashboardGerencialFilters>(
    EMPTY_DASHBOARD_FILTERS
  );
  const [data, setData] = useState<DashboardGerencialResponse>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastSyncedKeyRef = useRef<string>(
    buildQueryString(EMPTY_DASHBOARD_FILTERS)
  );

  const loadData = useCallback(async (activeFilters: DashboardGerencialFilters) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const qs = buildQueryString(activeFilters);
      const response = await fetch(`/api/dashboard/gerencial${qs}`, {
        cache: "no-store",
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => ({}))) as Partial<
        DashboardGerencialResponse
      > & { error?: string };

      if (!response.ok) {
        throw new Error(
          payload.error || "Não foi possível carregar o Dashboard Gerencial."
        );
      }

      setData(payload as DashboardGerencialResponse);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao carregar o Dashboard Gerencial."
      );
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const nextKey = buildQueryString(filters);
    if (nextKey === lastSyncedKeyRef.current) {
      return;
    }
    lastSyncedKeyRef.current = nextKey;
    void loadData(filters);
    return () => {
      abortRef.current?.abort();
    };
  }, [filters, loadData]);

  const handleFilterChange = useCallback(
    (patch: Partial<DashboardGerencialFilters>) => {
      setFilters((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleClearAll = useCallback(() => {
    setFilters(EMPTY_DASHBOARD_FILTERS);
  }, []);

  const kpis = data.kpis;

  return (
    <div className="space-y-5">
      {/* Header Executivo */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-white shadow-xs">
              <BarChart3 className="h-4.5 w-4.5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Dashboard Gerencial
            </h1>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Visão executiva anualizada dos Planos de Trabalho e governança contratual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scope Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs tabular-nums">
            <span
              className={`h-2 w-2 rounded-full ${
                loading ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
              }`}
            />
            <span>
              <strong className="text-slate-900">{kpis.totalUnidades}</strong>{" "}
              {kpis.totalUnidades === 1 ? "unidade" : "unidades"} ·{" "}
              <strong className="text-slate-900">{kpis.totalLinhas}</strong>{" "}
              {kpis.totalLinhas === 1 ? "linha" : "linhas"} no recorte
            </span>
          </div>

          <button
            type="button"
            onClick={() => void loadData(filters)}
            disabled={loading}
            title="Atualizar dados"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </button>
        </div>
      </header>

      {/* Filter Bar */}
      <DashboardFilterBar
        filters={filters}
        options={data.filterOptions}
        loading={loading}
        onChange={handleFilterChange}
        onClearAll={handleClearAll}
      />

      {/* Error State */}
      {error ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData(filters)}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : null}

      {/* Row 1: Bento Hero (4 cols) + 4 Compact Support KPIs (8 cols) */}
      <HeroKpiSection
        kpis={kpis}
        loading={loading}
        onFilterNaoContratado={() =>
          handleFilterChange({
            statusContrato:
              filters.statusContrato === "NAO_CONTRATADO" ? "" : "NAO_CONTRATADO",
          })
        }
        onFilterIndenizatorio={() =>
          handleFilterChange({
            tipoContrato:
              filters.tipoContrato === "INDENIZATORIO" ? "" : "INDENIZATORIO",
          })
        }
        onFilterNaoInformado={() =>
          handleFilterChange({
            statusContrato:
              filters.statusContrato === "NAO_INFORMADO" ? "" : "NAO_INFORMADO",
          })
        }
      />

      {/* Row 2: Orçamento por Tipo de Unidade (7 cols) + Governança Contratual (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <BudgetByUnitTypeChart
          data={data.porTipoUnidade}
          selectedCategoria={filters.categoria}
          loading={loading}
          onSelectCategoria={(categoria) => handleFilterChange({ categoria })}
        />

        <ContractGovernanceCard
          data={data.governancaContratual}
          kpis={kpis}
          selectedStatusContrato={filters.statusContrato}
          selectedTipoContrato={filters.tipoContrato}
          loading={loading}
          onSelectStatusContrato={(statusContrato) =>
            handleFilterChange({ statusContrato })
          }
          onSelectTipoContrato={(tipoContrato) =>
            handleFilterChange({ tipoContrato })
          }
        />
      </div>

      {/* Row 3: Concentração de Gastos Pareto (12 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ParetoConcentrationCard
          paretoGrupos={data.paretoGrupos}
          paretoObjetos={data.paretoObjetos}
          paretoServicos={data.paretoServicos}
          selectedSubcategoria={filters.subcategoria}
          selectedServico={filters.servico}
          loading={loading}
          onSelectSubcategoria={(subcategoria) =>
            handleFilterChange({ subcategoria })
          }
          onSelectServico={(servico) => handleFilterChange({ servico })}
          className="lg:col-span-12"
        />
      </div>

      {/* Row 4: Monitoramento SEI / GTIC / GCG (12 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <RevisaoSlaMonitorCard
          data={data.monitoramentoSla}
          loading={loading}
          className="lg:col-span-12"
        />
      </div>

      {/* Row 5: Matriz Executiva Financeira (12 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ExecutiveFinancialTable
          matrizContratos={data.matrizContratos}
          matrizUnidades={data.matrizUnidades}
          kpis={kpis}
          loading={loading}
        />
      </div>
    </div>
  );
}
