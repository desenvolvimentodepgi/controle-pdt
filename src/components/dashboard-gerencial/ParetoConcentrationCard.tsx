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

  const highlightCount = view === "grupo" ? Math.min(3, rows.length) : Math.min(5, rows.length);
  const highlightPct =
    highlightCount > 0 ? rows[highlightCount - 1]?.pctAcumulado ?? 0 : 0;

  return (
    <section className={`${className} rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col gap-3.5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-900">
            Concentração de Gastos (Pareto)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {rows.length > 0 ? (
              <>
                Top {highlightCount} concentram{" "}
                <strong className="text-slate-700 tabular-nums">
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
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-[11px] font-medium"
          role="tablist"
          aria-label="Agrupamento de Pareto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "grupo"}
            onClick={() => setView("grupo")}
            className={`rounded-md px-2 py-1 transition-colors ${
              view === "grupo"
                ? "bg-white text-blue-700 shadow-2xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Por Grupo ({paretoGrupos.length || 7})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "objeto"}
            onClick={() => setView("objeto")}
            className={`rounded-md px-2 py-1 transition-colors ${
              view === "objeto"
                ? "bg-white text-blue-700 shadow-2xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Por Objeto
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "servico"}
            onClick={() => setView("servico")}
            className={`rounded-md px-2 py-1 transition-colors ${
              view === "servico"
                ? "bg-white text-blue-700 shadow-2xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Por Serviço
          </button>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">
          Calculando concentração de gastos...
        </div>
      ) : rows.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-center text-slate-500">
          <Layers className="h-7 w-7 text-slate-300" />
          <p className="text-xs font-medium">
            Sem linhas no recorte para exibir o Pareto.
          </p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[370px] overflow-y-auto pr-0.5">
          {rows.map((row, idx) => {
            const barWidth =
              maxVal > 0 ? Math.max(2, (row.valorTotalAnualizado / maxVal) * 100) : 0;
            const isTopPareto = row.pctAcumulado <= 82;

            return (
              <div
                key={row.key}
                className={`group rounded-lg border px-3 py-2 transition-colors ${
                  row.isSelected
                    ? "border-blue-300 bg-blue-50/70"
                    : "border-slate-100 bg-slate-50/50 hover:border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={row.onClick}
                    className="flex-1 min-w-0 text-left focus:outline-none"
                    title={row.label}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="inline-flex h-4.5 w-5 shrink-0 items-center justify-center rounded bg-slate-200/80 text-[10px] font-bold text-slate-700 tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="truncate text-xs font-semibold text-slate-800 group-hover:text-blue-700 transition-colors">
                        {row.label}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-[11px] text-slate-500 tabular-nums">
                      {row.subBadge ? (
                        <span className="rounded bg-slate-200/70 px-1.5 py-0.2 text-[10px] font-medium text-slate-600">
                          {row.subBadge}
                        </span>
                      ) : null}
                      <span>
                        {row.qtdUnidades}{" "}
                        {row.qtdUnidades === 1 ? "unid." : "unid."} ·{" "}
                        {row.qtdLinhas}{" "}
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
                      <div className="text-xs font-bold text-slate-900">
                        <span className="hidden sm:inline">
                          {formatCurrencyBRL(row.valorTotalAnualizado)}
                        </span>
                        <span className="sm:hidden">
                          {formatCompactBRL(row.valorTotalAnualizado)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-end gap-1.5">
                        <span className="text-[11px] font-semibold text-blue-700">
                          {formatPercentBR(row.pctTotal)}
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                            isTopPareto
                              ? "bg-blue-100/80 text-blue-800"
                              : "bg-slate-200/80 text-slate-600"
                          }`}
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
                        className="mt-0.5 rounded-md p-1 text-slate-400 hover:bg-blue-100 hover:text-blue-700 transition-colors"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                  </div>
                </div>

                {/* Proportional Bar */}
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      row.isSelected
                        ? "bg-blue-700"
                        : isTopPareto
                          ? "bg-blue-600/90"
                          : "bg-slate-400"
                    }`}
                    style={{ width: `${barWidth}%` }}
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
