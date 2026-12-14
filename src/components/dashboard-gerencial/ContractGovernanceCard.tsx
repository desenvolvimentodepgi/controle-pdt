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
  CONTRATO_EM_EXECUCAO: "var(--emerald)",
  CONTRATO_ASSINADO: "var(--brand)",
  CONTRATACAO_EM_ANDAMENTO: "var(--amber)",
  PROCESSO_LICITATORIO_ABERTO: "var(--sky)",
  NAO_CONTRATADO: "var(--rose)",
  N_A: "#94a3b8",
  NAO_INFORMADO: "var(--border-strong)",
};

const TIPO_COLORS: Record<string, string> = {
  LICITATORIO: "var(--brand)",
  EMERGENCIAL: "#7c3aed",
  INDENIZATORIO: "var(--amber)",
  ATA_REGISTRO_PRECO: "var(--sky)",
  NAO_CONTRATADO: "var(--rose)",
  DISPENSA_LICITACAO: "#8b5cf6",
  N_A: "#94a3b8",
  NAO_INFORMADO: "var(--border-strong)",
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
    <div
      className="surface-card relative z-50 rounded-xl p-3 shadow-lg text-xs min-w-[200px]"
      style={{ borderColor: "var(--border-strong)" }}
    >
      <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
        {slice.label}
      </div>
      <div className="mt-2 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span style={{ color: "var(--text-muted)" }}>Linhas</span>
          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
            {slice.qtdLinhas} ({formatPercentBR(slice.pctLinhas)})
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span style={{ color: "var(--text-muted)" }}>Valor Anualizado</span>
          <span className="font-semibold" style={{ color: "var(--brand-text)" }}>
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
    <section className="lg:col-span-5 surface-card rounded-xl p-5 flex flex-col justify-between gap-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Governança Contratual</h2>
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            Preenchimento:{" "}
            <strong
              className="tabular-nums"
              style={{ color: "var(--text-primary)" }}
            >
              {formatPercentBR(fillRate)}
            </strong>{" "}
            das linhas
          </p>
        </div>

        <div
          className="inline-flex rounded-lg p-0.5 text-[11px] font-medium"
          style={{
            backgroundColor: "var(--bg-inset)",
            border: "1px solid var(--border-hairline)",
          }}
          role="tablist"
          aria-label="Dimensão de governança contratual"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "status"}
            onClick={() => setMode("status")}
            className="rounded-md px-2.5 py-1 transition-colors"
            style={
              mode === "status"
                ? {
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontWeight: 600,
                  }
                : { color: "var(--text-muted)" }
            }
          >
            Status
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "tipo"}
            onClick={() => setMode("tipo")}
            className="rounded-md px-2.5 py-1 transition-colors"
            style={
              mode === "tipo"
                ? {
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontWeight: 600,
                  }
                : { color: "var(--text-muted)" }
            }
          >
            Tipo de Contrato
          </button>
        </div>
      </div>

      {loading && slices.length === 0 ? (
        <div
          className="h-[220px] flex items-center justify-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          Carregando governança contratual...
        </div>
      ) : slices.length === 0 ? (
        <div
          className="h-[220px] flex flex-col items-center justify-center gap-2 text-center"
          style={{ color: "var(--text-muted)" }}
        >
          <ShieldAlert className="h-7 w-7 opacity-40" />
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
              <span
                className="text-xl font-bold tabular-nums leading-none"
                style={{ color: "var(--text-primary)" }}
              >
                {totalLinhas}
              </span>
              <span
                className="mt-1 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {totalLinhas === 1 ? "linha" : "linhas"}
              </span>
            </div>

            <ResponsiveContainer width="100%" height="100%" minWidth={0} className="relative z-10">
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
                  stroke="var(--bg-card)"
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
                  wrapperStyle={{ zIndex: 30 }}
                  content={<CustomGovernanceTooltip />}
                />
              </PieChart>
            </ResponsiveContainer>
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
                  className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-opacity ${
                    dimmed ? "opacity-55" : ""
                  }`}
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
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: colorMap[slice.key] ?? "#64748b",
                      }}
                    />
                    <span
                      className="text-xs font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {slice.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {slice.qtdLinhas}
                    </span>
                    <span
                      className="text-[11px] w-11 text-right"
                      style={{ color: "var(--text-muted)" }}
                    >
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
      <div
        className="grid grid-cols-2 gap-2 pt-2.5"
        style={{ borderTop: "1px solid var(--border-hairline)" }}
      >
        <button
          type="button"
          onClick={() => {
            setMode("status");
            onSelectStatusContrato(
              selectedStatusContrato === "NAO_CONTRATADO" ? "" : "NAO_CONTRATADO"
            );
          }}
          className="rounded-lg px-2.5 py-2 text-left transition-opacity hover:opacity-90"
          style={{
            backgroundColor: "var(--rose-soft)",
            border:
              selectedStatusContrato === "NAO_CONTRATADO"
                ? "1px solid var(--rose)"
                : "1px solid var(--rose-border)",
          }}
        >
          <div
            className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--rose)" }}
          >
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span>Não Contratado</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-1 tabular-nums">
            <span
              className="text-xs font-bold"
              style={{ color: "var(--text-primary)" }}
            >
              {formatCompactBRL(kpis?.valorAnualNaoContratado ?? 0)}
            </span>
            <span
              className="text-[10px] font-medium"
              style={{ color: "var(--rose)" }}
            >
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
          className="rounded-lg px-2.5 py-2 text-left transition-opacity hover:opacity-90"
          style={{
            backgroundColor: "var(--amber-soft)",
            border:
              selectedTipoContrato === "INDENIZATORIO"
                ? "1px solid var(--amber)"
                : "1px solid var(--amber-border)",
          }}
        >
          <div
            className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--amber)" }}
          >
            <ShieldAlert className="h-3 w-3 shrink-0" />
            <span>Indenizatório</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-1 tabular-nums">
            <span
              className="text-xs font-bold"
              style={{ color: "var(--text-primary)" }}
            >
              {formatCompactBRL(kpis?.valorAnualIndenizatorio ?? 0)}
            </span>
            <span
              className="text-[10px] font-medium"
              style={{ color: "var(--amber)" }}
            >
              {kpis?.totalIndenizatorio ?? 0} linhas
            </span>
          </div>
        </button>
      </div>
    </section>
  );
}
