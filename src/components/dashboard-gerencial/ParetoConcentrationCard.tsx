"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Layers } from "lucide-react";
import { formatCurrencyBRL } from "@/lib/format";
import {
  formatCompactBRL,
  formatPercentBR,
  type ParetoGrupoItem,
  type ParetoObjetoItem,
  type ParetoServicoItem,
} from "./types";

interface ParetoConcentrationCardProps {
  paretoGrupos: ParetoGrupoItem[];
  paretoObjetos: ParetoObjetoItem[];
  paretoServicos: ParetoServicoItem[];
  selectedSubcategoria: string;
  selectedServico: string;
  loading?: boolean;
  onSelectSubcategoria: (subcategoria: string) => void;
  onSelectServico: (servico: string) => void;
  className?: string;
}

type ParetoView = "grupo" | "objeto" | "servico";

interface DisplayRow {
  key: string;
  label: string;
  subBadge?: string;
  qtdUnidades: number;
  qtdLinhas: number;
  valorTotalAnualizado: number;
  pctTotal: number;
  pctAcumulado: number;
  isSelected: boolean;
  onClick: () => void;
  drillDownHref?: string;
}

export function ParetoConcentrationCard({
  paretoGrupos,
  paretoObjetos,
  paretoServicos,
  selectedSubcategoria,
  selectedServico,
  loading = false,
  onSelectSubcategoria,
  onSelectServico,
  className = "lg:col-span-6",
}: ParetoConcentrationCardProps) {
  const [view, setView] = useState<ParetoView>("grupo");

  const rows: DisplayRow[] =
    view === "grupo"
      ? paretoGrupos.map((item) => ({
          key: item.subcategoria,
          label: item.subcategoria,
          qtdUnidades: item.qtdUnidades,
          qtdLinhas: item.qtdLinhas,
          valorTotalAnualizado: item.valorTotalAnualizado,
          pctTotal: item.pctTotal,
          pctAcumulado: item.pctAcumulado,
          isSelected: selectedSubcategoria === item.subcategoria,
          onClick: () =>
            onSelectSubcategoria(
              selectedSubcategoria === item.subcategoria
                ? ""
                : item.subcategoria
            ),
        }))
      : view === "objeto"
        ? paretoObjetos.slice(0, 10).map((item) => ({
            key: item.label,
            label: item.label,
            subBadge: item.subcategoria,
            qtdUnidades: item.qtdUnidades,
            qtdLinhas: item.qtdLinhas,
            valorTotalAnualizado: item.valorTotalAnualizado,
            pctTotal: item.pctTotal,
            pctAcumulado: item.pctAcumulado,
            isSelected: selectedServico === item.label,
            onClick: () =>
              onSelectServico(selectedServico === item.label ? "" : item.label),
          }))
        : paretoServicos.slice(0, 10).map((item) => ({
            key: item.label,
            label: item.label,
            subBadge: item.subcategoria,
            qtdUnidades: item.qtdUnidades,
            qtdLinhas: item.qtdLinhas,
            valorTotalAnualizado: item.valorTotalAnualizado,
            pctTotal: item.pctTotal,
            pctAcumulado: item.pctAcumulado,
            isSelected: selectedServico === item.label,
            onClick: () =>
              onSelectServico(selectedServico === item.label ? "" : item.label),
            drillDownHref: `/unidades?servico=${encodeURIComponent(item.label)}`,
          }));

  const maxVal = rows.reduce(
    (max, r) => Math.max(max, r.valorTotalAnualizado),
    0
  );

  const highlightCount =
    view === "grupo" ? Math.min(3, rows.length) : Math.min(5, rows.length);
  const highlightPct =
    highlightCount > 0 ? rows[highlightCount - 1]?.pctAcumulado ?? 0 : 0;

  return (
    <section
      className={`${className} surface-card rounded-xl p-5 flex flex-col gap-3.5`.trim()}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">
            Concentração de Gastos (Curva de Pareto)
          </h2>
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            {rows.length > 0 ? (
              <>
                Top {highlightCount} concentram{" "}
                <strong
                  className="tabular-nums"
                  style={{ color: "var(--text-primary)" }}
                >
                  {formatPercentBR(highlightPct)}
                </strong>{" "}
                do orçamento anualizado · Clique para filtrar
              </>
            ) : (
              "Ranking proporcional por participação no orçamento anualizado"
            )}
          </p>
        </div>

        <div
          className="inline-flex rounded-lg p-0.5 text-[11px] font-medium"
          style={{
            backgroundColor: "var(--bg-inset)",
            border: "1px solid var(--border-hairline)",
          }}
          role="tablist"
          aria-label="Agrupamento de Pareto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "grupo"}
            onClick={() => setView("grupo")}
            className="rounded-md px-2 py-1 transition-colors"
            style={
              view === "grupo"
                ? {
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontWeight: 600,
                  }
                : { color: "var(--text-muted)" }
            }
          >
            Por Grupo ({paretoGrupos.length || 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "objeto"}
            onClick={() => setView("objeto")}
            className="rounded-md px-2 py-1 transition-colors"
            style={
              view === "objeto"
                ? {
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontWeight: 600,
                  }
                : { color: "var(--text-muted)" }
            }
          >
            Por Objeto
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "servico"}
            onClick={() => setView("servico")}
            className="rounded-md px-2 py-1 transition-colors"
            style={
              view === "servico"
                ? {
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontWeight: 600,
                  }
                : { color: "var(--text-muted)" }
            }
          >
            Por Serviço
          </button>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <div
          className="py-12 text-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          Calculando concentração de gastos...
        </div>
      ) : rows.length === 0 ? (
        <div
          className="py-12 flex flex-col items-center justify-center gap-2 text-center"
          style={{ color: "var(--text-muted)" }}
        >
          <Layers className="h-7 w-7 opacity-40" />
          <p className="text-xs font-medium">
            Sem linhas no recorte para exibir o Pareto.
          </p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[370px] overflow-y-auto pr-0.5">
          {rows.map((row, idx) => {
            const barWidth =
              maxVal > 0
                ? Math.max(2, (row.valorTotalAnualizado / maxVal) * 100)
                : 0;
            const isTopPareto = row.pctAcumulado <= 82;

            return (
              <div
                key={row.key}
                className="group rounded-lg px-3 py-2.5 transition-colors"
                style={
                  row.isSelected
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
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={row.onClick}
                    className="flex-1 min-w-0 text-left focus:outline-none"
                    title={row.label}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="mono inline-flex h-4.5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold tabular-nums"
                        style={{
                          backgroundColor: "var(--bg-card)",
                          border: "1px solid var(--border-hairline)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span className="truncate text-xs font-semibold">
                        {row.label}
                      </span>
                    </div>

                    <div
                      className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-[11px] tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {row.subBadge ? (
                        <span
                          className="rounded px-1.5 py-0.2 text-[10px] font-medium"
                          style={{
                            backgroundColor: "var(--bg-card)",
                            border: "1px solid var(--border-hairline)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {row.subBadge}
                        </span>
                      ) : null}
                      <span>
                        {row.qtdUnidades} unid. · {row.qtdLinhas}{" "}
                        {row.qtdLinhas === 1 ? "linha" : "linhas"}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-start gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={row.onClick}
                      className="text-right tabular-nums focus:outline-none"
                      title={`Valor anualizado exato: ${formatCurrencyBRL(row.valorTotalAnualizado)}`}
                    >
                      <div className="text-xs font-bold">
                        <span className="hidden sm:inline">
                          {formatCurrencyBRL(row.valorTotalAnualizado)}
                        </span>
                        <span className="sm:hidden">
                          {formatCompactBRL(row.valorTotalAnualizado)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-end gap-1.5">
                        <span
                          className="mono text-[11px] font-semibold"
                          style={{ color: "var(--brand-text)" }}
                        >
                          {formatPercentBR(row.pctTotal)}
                        </span>
                        <span
                          className="rounded-full px-1.5 py-0.2 text-[10px] font-semibold"
                          style={
                            isTopPareto
                              ? {
                                  backgroundColor: "var(--brand-soft)",
                                  color: "var(--brand-text)",
                                }
                              : {
                                  backgroundColor: "var(--bg-card)",
                                  color: "var(--text-muted)",
                                }
                          }
                          title="Percentual acumulado (curva de Pareto)"
                        >
                          acum. {formatPercentBR(row.pctAcumulado)}
                        </span>
                      </div>
                    </button>

                    {row.drillDownHref ? (
                      <Link
                        href={row.drillDownHref}
                        title="Abrir unidades com este serviço no Plano de Trabalho"
                        aria-label={`Abrir ${row.label} no Plano de Trabalho`}
                        className="mt-0.5 rounded-md p-1 transition-opacity hover:opacity-80"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                  </div>
                </div>

                {/* Proportional Bar */}
                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: "var(--tick-empty)" }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${barWidth}%`,
                      backgroundColor:
                        row.isSelected || isTopPareto
                          ? "var(--brand)"
                          : "var(--text-muted)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
