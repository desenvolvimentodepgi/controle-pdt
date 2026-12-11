"use client";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { formatCurrencyBRL } from "@/lib/format";
import {
  formatCompactBRL,
  formatPercentBR,
  type DashboardGerencialKpis,
  type GovernancaContratualData,
  type GovernancaSlice,
} from "./types";

interface ContractGovernanceCardProps {
  data: GovernancaContratualData | null;
  kpis: DashboardGerencialKpis | null;
  selectedStatusContrato: string;
  selectedTipoContrato: string;
  loading?: boolean;
  onSelectStatusContrato: (key: string) => void;
  onSelectTipoContrato: (key: string) => void;
}

const STATUS_COLORS: Record<string, string> = {
  CONTRATO_EM_EXECUCAO: "#059669", // emerald-600
  CONTRATO_ASSINADO: "#2563eb", // blue-600
  CONTRATACAO_EM_ANDAMENTO: "#d97706", // amber-600
  PROCESSO_LICITATORIO_ABERTO: "#0284c7", // sky-600
  NAO_CONTRATADO: "#e11d48", // rose-600
  N_A: "#94a3b8", // slate-400
  NAO_INFORMADO: "#cbd5e1", // slate-300
};

const TIPO_COLORS: Record<string, string> = {
  LICITATORIO: "#1d4ed8", // blue-700
  EMERGENCIAL: "#7c3aed", // violet-600
  INDENIZATORIO: "#ea580c", // orange-600
  ATA_REGISTRO_PRECO: "#0891b2", // cyan-600
  NAO_CONTRATADO: "#e11d48", // rose-600
  DISPENSA_LICITACAO: "#7c3aed", // violet-600 (legado)
  N_A: "#94a3b8", // slate-400
  NAO_INFORMADO: "#cbd5e1", // slate-300
};

interface GovernanceTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: GovernancaSlice }>;
}

function CustomGovernanceTooltip({ active, payload }: GovernanceTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const slice = payload[0]?.payload;
  if (!slice) return null;

  return (
    <div className="relative z-50 rounded-xl border border-slate-200 bg-white p-3 shadow-lg text-xs min-w-[200px]">
      <div className="font-semibold text-slate-900">{slice.label}</div>
      <div className="mt-2 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">Linhas</span>
          <span className="font-semibold text-slate-900">
            {slice.qtdLinhas} ({formatPercentBR(slice.pctLinhas)})
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">Valor Anualizado</span>
          <span className="font-semibold text-blue-700">
            {formatCurrencyBRL(slice.valorTotalAnualizado)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function ContractGovernanceCard({
  data,
  kpis,
  selectedStatusContrato,
  selectedTipoContrato,
  loading = false,
  onSelectStatusContrato,
  onSelectTipoContrato,
}: ContractGovernanceCardProps) {
  const [mode, setMode] = useState<"status" | "tipo">("status");

  const slices =
    mode === "status" ? (data?.porStatus ?? []) : (data?.porTipoContrato ?? []);
  const colorMap = mode === "status" ? STATUS_COLORS : TIPO_COLORS;
  const activeKey =
    mode === "status" ? selectedStatusContrato : selectedTipoContrato;
  const fillRate =
    mode === "status"
      ? (data?.taxaPreenchimentoStatus ?? 0)
      : (data?.taxaPreenchimentoTipo ?? 0);

  const totalLinhas = slices.reduce((sum, s) => sum + s.qtdLinhas, 0);

  function handleSelect(key: string) {
    if (mode === "status") {
      onSelectStatusContrato(selectedStatusContrato === key ? "" : key);
    } else {
      onSelectTipoContrato(selectedTipoContrato === key ? "" : key);
    }
  }

  return (
    <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-900">
            Governança Contratual
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Preenchimento:{" "}
            <strong className="text-slate-700 tabular-nums">
              {formatPercentBR(fillRate)}
            </strong>{" "}
            das linhas
          </p>
        </div>

        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-[11px] font-medium"
          role="tablist"
          aria-label="Dimensão de governança contratual"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "status"}
            onClick={() => setMode("status")}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              mode === "status"
                ? "bg-white text-blue-700 shadow-2xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Status
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "tipo"}
            onClick={() => setMode("tipo")}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              mode === "tipo"
                ? "bg-white text-blue-700 shadow-2xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tipo de Contrato
          </button>
        </div>
      </div>

      {loading && slices.length === 0 ? (
        <div className="h-[220px] flex items-center justify-center text-xs text-slate-400">
          Carregando governança contratual...
        </div>
      ) : slices.length === 0 ? (
        <div className="h-[220px] flex flex-col items-center justify-center gap-2 text-center text-slate-500">
          <ShieldAlert className="h-7 w-7 text-slate-300" />
          <p className="text-xs font-medium">
            Sem linhas no recorte selecionado.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3">
          {/* Donut Chart */}
          <div className="sm:col-span-5 relative h-[196px] w-full">
            {/* Centered Total */}
            <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center">
              <span className="text-xl font-bold text-slate-900 tabular-nums leading-none">
                {totalLinhas}
              </span>
              <span className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                {totalLinhas === 1 ? "linha" : "linhas"}
              </span>
            </div>

            <div className="relative z-10 h-full w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={slices}
                    dataKey="qtdLinhas"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="#ffffff"
                    strokeWidth={2}
                    onClick={(_data, index) => {
                      const slice = slices[index];
                      if (slice?.key) handleSelect(slice.key);
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {slices.map((slice) => {
                      const dimmed = Boolean(activeKey) && activeKey !== slice.key;
                      return (
                        <Cell
                          key={slice.key}
                          fill={colorMap[slice.key] ?? "#64748b"}
                          fillOpacity={dimmed ? 0.25 : 1}
                        />
                      );
                    })}
                  </Pie>
                  <Tooltip
                    content={<CustomGovernanceTooltip />}
                    wrapperStyle={{ zIndex: 50, pointerEvents: "none" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Interactive Custom Legend */}
          <div className="sm:col-span-7 space-y-1.5">
            {slices.map((slice) => {
              const isSelected = activeKey === slice.key;
              const dimmed = Boolean(activeKey) && !isSelected;
              return (
                <button
                  key={slice.key}
                  type="button"
                  onClick={() => handleSelect(slice.key)}
                  className={`w-full flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                    isSelected
                      ? "border-blue-300 bg-blue-50/70"
                      : "border-transparent hover:border-slate-200 hover:bg-slate-50"
                  } ${dimmed ? "opacity-55" : ""}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: colorMap[slice.key] ?? "#64748b",
                      }}
                    />
                    <span className="text-xs font-medium text-slate-700 truncate">
                      {slice.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="text-[11px] font-semibold text-slate-900">
                      {slice.qtdLinhas}
                    </span>
                    <span className="text-[11px] text-slate-500 w-11 text-right">
                      {formatPercentBR(slice.pctLinhas)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Risk Callouts: Não Contratado & Indenizatório */}
      <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100">
        <button
          type="button"
          onClick={() => {
            setMode("status");
            onSelectStatusContrato(
              selectedStatusContrato === "NAO_CONTRATADO" ? "" : "NAO_CONTRATADO"
            );
          }}
          className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
            selectedStatusContrato === "NAO_CONTRATADO"
              ? "border-rose-400 bg-rose-50"
              : "border-rose-200/80 bg-rose-50/50 hover:bg-rose-50"
          }`}
        >
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-rose-700">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span>Não Contratado</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-1 tabular-nums">
            <span className="text-xs font-bold text-rose-900">
              {formatCompactBRL(kpis?.valorAnualNaoContratado ?? 0)}
            </span>
            <span className="text-[10px] font-medium text-rose-700">
              {kpis?.totalNaoContratado ?? 0} linhas
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("tipo");
            onSelectTipoContrato(
              selectedTipoContrato === "INDENIZATORIO" ? "" : "INDENIZATORIO"
            );
          }}
          className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
            selectedTipoContrato === "INDENIZATORIO"
              ? "border-orange-400 bg-orange-50"
              : "border-orange-200/80 bg-orange-50/50 hover:bg-orange-50"
          }`}
        >
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-orange-700">
            <ShieldAlert className="h-3 w-3 shrink-0" />
            <span>Indenizatório</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-1 tabular-nums">
            <span className="text-xs font-bold text-orange-900">
              {formatCompactBRL(kpis?.valorAnualIndenizatorio ?? 0)}
            </span>
            <span className="text-[10px] font-medium text-orange-700">
              {kpis?.totalIndenizatorio ?? 0} linhas
            </span>
          </div>
        </button>
      </div>
    </section>
  );
}
