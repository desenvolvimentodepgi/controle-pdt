"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Download,
  Filter,
  Layers,
  Search,
  X,
} from "lucide-react";
import { formatCurrencyBRL, formatQuantityBR } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatCompactBRL,
  formatPercentBR,
  type ParetoGrupoItem,
  type ParetoLinhaDetalhe,
  type ParetoObjetoItem,
  type ParetoServicoItem,
} from "./types";

interface ParetoConcentrationCardProps {
  paretoGrupos: ParetoGrupoItem[];
  paretoObjetos: ParetoObjetoItem[];
  paretoServicos: ParetoServicoItem[];
  paretoLinhas: ParetoLinhaDetalhe[];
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
  onFilter: () => void;
  drillDownHref?: string;
  linhas: ParetoLinhaDetalhe[];
}

const PERCENT_ONE_FMT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const DETAIL_PAGE_STEP = 50;

export function ParetoConcentrationCard({
  paretoGrupos,
  paretoObjetos,
  paretoServicos,
  paretoLinhas,
  selectedSubcategoria,
  selectedServico,
  loading = false,
  onSelectSubcategoria,
  onSelectServico,
  className = "lg:col-span-6",
}: ParetoConcentrationCardProps) {
  const [view, setView] = useState<ParetoView>("grupo");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [unitSearch, setUnitSearch] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(DETAIL_PAGE_STEP);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const linhasPorChave = useMemo(() => {
    const map = new Map<string, ParetoLinhaDetalhe[]>();
    for (const l of paretoLinhas) {
      const key =
        view === "grupo"
          ? l.subcategoria
          : view === "objeto"
            ? l.categoriaObjeto
            : l.descricao;
      const list = map.get(key);
      if (list) list.push(l);
      else map.set(key, [l]);
    }
    return map;
  }, [paretoLinhas, view]);

  const rows: DisplayRow[] = useMemo(() => {
    if (view === "grupo") {
      return paretoGrupos.map((item) => ({
        key: `grupo:${item.subcategoria}`,
        label: item.subcategoria,
        qtdUnidades: item.qtdUnidades,
        qtdLinhas: item.qtdLinhas,
        valorTotalAnualizado: item.valorTotalAnualizado,
        pctTotal: item.pctTotal,
        pctAcumulado: item.pctAcumulado,
        isSelected: selectedSubcategoria === item.subcategoria,
        onFilter: () =>
          onSelectSubcategoria(
            selectedSubcategoria === item.subcategoria
              ? ""
              : item.subcategoria
          ),
        linhas: linhasPorChave.get(item.subcategoria) ?? [],
      }));
    }
    if (view === "objeto") {
      return paretoObjetos.slice(0, 10).map((item) => ({
        key: `objeto:${item.label}`,
        label: item.label,
        subBadge: item.subcategoria,
        qtdUnidades: item.qtdUnidades,
        qtdLinhas: item.qtdLinhas,
        valorTotalAnualizado: item.valorTotalAnualizado,
        pctTotal: item.pctTotal,
        pctAcumulado: item.pctAcumulado,
        isSelected: selectedServico === item.label,
        onFilter: () =>
          onSelectServico(selectedServico === item.label ? "" : item.label),
        linhas: linhasPorChave.get(item.label) ?? [],
      }));
    }
    return paretoServicos.slice(0, 10).map((item) => ({
      key: `servico:${item.label}`,
      label: item.label,
      subBadge: item.subcategoria,
      qtdUnidades: item.qtdUnidades,
      qtdLinhas: item.qtdLinhas,
      valorTotalAnualizado: item.valorTotalAnualizado,
      pctTotal: item.pctTotal,
      pctAcumulado: item.pctAcumulado,
      isSelected: selectedServico === item.label,
      onFilter: () =>
        onSelectServico(selectedServico === item.label ? "" : item.label),
      drillDownHref: `/unidades?servico=${encodeURIComponent(item.label)}`,
      linhas: linhasPorChave.get(item.label) ?? [],
    }));
  }, [
    view,
    paretoGrupos,
    paretoObjetos,
    paretoServicos,
    linhasPorChave,
    selectedSubcategoria,
    selectedServico,
    onSelectSubcategoria,
    onSelectServico,
  ]);

  const maxVal = useMemo(
    () => rows.reduce((max, r) => Math.max(max, r.valorTotalAnualizado), 0),
    [rows]
  );

  const highlightCount =
    view === "grupo" ? Math.min(3, rows.length) : Math.min(5, rows.length);
  const highlightPct =
    highlightCount > 0 ? rows[highlightCount - 1]?.pctAcumulado ?? 0 : 0;

  function handleChangeView(nextView: ParetoView) {
    setView(nextView);
    setExpandedKey(null);
    setUnitSearch("");
    setVisibleLimit(DETAIL_PAGE_STEP);
  }

  function handleToggleExpand(key: string) {
    setExpandedKey((prev) => (prev === key ? null : key));
    setUnitSearch("");
    setVisibleLimit(DETAIL_PAGE_STEP);
  }

  async function handleExportPdf(row: DisplayRow, linhasToExport: ParetoLinhaDetalhe[]) {
    if (exportingKey) return;
    setExportingKey(row.key);
    try {
      const { generateParetoDetalhePdf } = await import("@/lib/pdf-pareto");
      const modoAgrupamento =
        view === "grupo"
          ? "Por Grupo"
          : view === "objeto"
            ? "Por Objeto"
            : "Por Serviço";
      await generateParetoDetalhePdf({
        titulo: row.label,
        modoAgrupamento,
        subcategoria: row.subBadge,
        linhas: linhasToExport,
        valorTotalAnualizado: row.valorTotalAnualizado,
        pctTotal: row.pctTotal,
      });
    } finally {
      setExportingKey(null);
    }
  }

  const normalizedSearch = unitSearch.trim().toLowerCase();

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
                do orçamento anualizado · Clique na linha para expandir as unidades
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
            onClick={() => handleChangeView("grupo")}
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
            onClick={() => handleChangeView("objeto")}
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
            onClick={() => handleChangeView("servico")}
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
        <div
          className={`space-y-2 pr-0.5 ${
            expandedKey ? "" : "max-h-[420px] overflow-y-auto"
          }`}
        >
          {rows.map((row, idx) => {
            const barWidth =
              maxVal > 0
                ? Math.max(2, (row.valorTotalAnualizado / maxVal) * 100)
                : 0;
            const isTopPareto = row.pctAcumulado <= 82;
            const isExpanded = expandedKey === row.key;
            const filteredLinhas =
              isExpanded && normalizedSearch
                ? row.linhas.filter(
                    (l) =>
                      l.unidadeNome.toLowerCase().includes(normalizedSearch) ||
                      l.descricao.toLowerCase().includes(normalizedSearch) ||
                      l.statusContratoLabel.toLowerCase().includes(normalizedSearch) ||
                      l.tipoContratoLabel.toLowerCase().includes(normalizedSearch)
                  )
                : row.linhas;

            return (
              <div
                key={row.key}
                className="group rounded-lg transition-colors"
                style={
                  row.isSelected || isExpanded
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
                <div className="px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleExpand(row.key)}
                      aria-expanded={isExpanded}
                      className="flex-1 min-w-0 text-left focus:outline-none"
                      title={`Clique para ${isExpanded ? "recolher" : "expandir"} unidades de ${row.label}`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </span>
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
                        className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-11 text-[11px] tabular-nums"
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
                        onClick={() => handleToggleExpand(row.key)}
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

                      {/* Dedicated Dashboard Filter Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          row.onFilter();
                        }}
                        title={
                          row.isSelected
                            ? "Remover filtro do dashboard"
                            : "Filtrar dashboard por este item"
                        }
                        aria-label={
                          row.isSelected
                            ? `Remover filtro ${row.label}`
                            : `Filtrar dashboard por ${row.label}`
                        }
                        className="mt-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold transition-colors"
                        style={
                          row.isSelected
                            ? {
                                backgroundColor: "var(--brand)",
                                color: "#ffffff",
                                border: "1px solid var(--brand)",
                              }
                            : {
                                backgroundColor: "var(--bg-card)",
                                color: "var(--text-secondary)",
                                border: "1px solid var(--border-hairline)",
                              }
                        }
                      >
                        <Filter className="h-3 w-3" />
                        <span className="hidden md:inline">
                          {row.isSelected ? "Filtrado" : "Filtrar"}
                        </span>
                      </button>

                      {row.drillDownHref ? (
                        <Link
                          href={row.drillDownHref}
                          prefetch={false}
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

                {/* Expanded Units Breakdown */}
                {isExpanded && (
                  <div
                    className="border-t px-3 py-3 space-y-2.5 rounded-b-lg"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-hairline)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="font-semibold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          Unidades com esta linha ({filteredLinhas.length}
                          {normalizedSearch ? ` de ${row.linhas.length}` : ""})
                        </span>
                        {row.linhas.length > 6 && (
                          <div className="relative">
                            <Search
                              className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2"
                              style={{ color: "var(--text-muted)" }}
                            />
                            <input
                              type="search"
                              value={unitSearch}
                              onChange={(e) => {
                                setUnitSearch(e.target.value);
                                setVisibleLimit(DETAIL_PAGE_STEP);
                              }}
                              placeholder="Filtrar unidade..."
                              aria-label="Filtrar unidades expandidas"
                              className="rounded-md py-1 pl-6 pr-6 text-xs focus:outline-none"
                              style={{
                                backgroundColor: "var(--bg-inset)",
                                border: "1px solid var(--border-hairline)",
                                color: "var(--text-primary)",
                              }}
                            />
                            {unitSearch && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUnitSearch("");
                                  setVisibleLimit(DETAIL_PAGE_STEP);
                                }}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2"
                                style={{ color: "var(--text-muted)" }}
                                aria-label="Limpar busca"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={exportingKey === row.key || filteredLinhas.length === 0}
                        onClick={() => void handleExportPdf(row, filteredLinhas)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--brand)",
                          color: "#ffffff",
                        }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {exportingKey === row.key ? "Gerando PDF..." : "Exportar PDF"}
                        </span>
                      </button>
                    </div>

                    {filteredLinhas.length === 0 ? (
                      <p
                        className="py-4 text-center text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Nenhuma unidade encontrada para o filtro informado.
                      </p>
                    ) : (
                      <div
                        className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-lg"
                        style={{ border: "1px solid var(--border-hairline)" }}
                      >
                        <table className="w-full text-left text-xs border-collapse">
                          <thead
                            className="sticky top-0 z-10 text-[11px] font-semibold uppercase tracking-wide"
                            style={{
                              backgroundColor: "var(--bg-inset)",
                              color: "var(--text-secondary)",
                              borderBottom: "1px solid var(--border-hairline)",
                            }}
                          >
                            <tr>
                              <th className="px-3 py-2">Unidade</th>
                              <th className="px-2.5 py-2 whitespace-nowrap">Custeio</th>
                              <th className="px-2.5 py-2 whitespace-nowrap text-right">
                                Quantidade
                              </th>
                              <th className="px-2.5 py-2 whitespace-nowrap text-right">
                                Valor (Unitário)
                              </th>
                              <th className="px-2.5 py-2 whitespace-nowrap text-right">
                                Valor Total (PDT)
                              </th>
                              <th className="px-2.5 py-2 whitespace-nowrap text-right">
                                Valor Total Contratado
                              </th>
                              <th className="px-2.5 py-2 whitespace-nowrap">Status</th>
                              <th className="px-2.5 py-2 whitespace-nowrap">
                                Tipo de Contrato
                              </th>
                              <th className="px-3 py-2 whitespace-nowrap text-right">
                                Ação
                              </th>
                            </tr>
                          </thead>
                          <tbody
                            className="divide-y"
                            style={{ borderColor: "var(--border-hairline)" }}
                          >
                            {filteredLinhas.slice(0, visibleLimit).map((linha) => {
                              const isInvest = linha.custeio === "INVESTIMENTO";
                              return (
                                <tr
                                  key={linha.linhaId}
                                  className="transition-colors hover:opacity-95 align-middle"
                                  style={{
                                    borderBottom: "1px solid var(--border-hairline)",
                                  }}
                                >
                                  <td className="px-3 py-2">
                                    <div
                                      className="font-semibold"
                                      style={{ color: "var(--text-primary)" }}
                                    >
                                      {linha.unidadeNome}
                                    </div>
                                    {view !== "servico" && (
                                      <div
                                        className="mt-0.5 text-[11px] line-clamp-1"
                                        style={{ color: "var(--text-muted)" }}
                                        title={linha.descricao}
                                      >
                                        {linha.descricao}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-2.5 py-2 whitespace-nowrap">
                                    <StatusBadge
                                      kind="custeio"
                                      value={linha.custeio}
                                      size="sm"
                                    />
                                  </td>
                                  <td className="px-2.5 py-2 whitespace-nowrap text-right tabular-nums">
                                    {formatQuantityBR(linha.quantidade)}
                                  </td>
                                  <td className="px-2.5 py-2 whitespace-nowrap text-right tabular-nums">
                                    {formatCurrencyBRL(linha.valorUnitario)}
                                  </td>
                                  <td className="px-2.5 py-2 whitespace-nowrap text-right tabular-nums">
                                    <div
                                      className="font-bold"
                                      style={{ color: "var(--text-primary)" }}
                                    >
                                      {formatCurrencyBRL(linha.valorTotal)}
                                    </div>
                                    <div
                                      className="text-[10px]"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {isInvest ? "Investimento" : "Mensal"}
                                    </div>
                                  </td>
                                  <td className="px-2.5 py-2 whitespace-nowrap text-right tabular-nums">
                                    {linha.valorTotalContratado !== null ? (
                                      <div>
                                        <div
                                          className="font-bold"
                                          style={{ color: "var(--text-primary)" }}
                                        >
                                          {formatCurrencyBRL(linha.valorTotalContratado)}
                                        </div>
                                        {linha.diferencaContratado !== null && (
                                          <div
                                            className={`text-[10px] font-semibold ${
                                              linha.diferencaContratado > 0
                                                ? "text-rose-600"
                                                : linha.diferencaContratado < 0
                                                  ? "text-emerald-600"
                                                  : "text-slate-500"
                                            }`}
                                            title="Diferença em relação ao Valor Total (PDT)"
                                          >
                                            {linha.diferencaContratado > 0 ? "+" : ""}
                                            {formatCurrencyBRL(linha.diferencaContratado)}
                                            {linha.percentualDiferenca !== null
                                              ? ` (${linha.percentualDiferenca > 0 ? "+" : ""}${PERCENT_ONE_FMT.format(linha.percentualDiferenca)}%)`
                                              : ""}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <span style={{ color: "var(--text-muted)" }}>—</span>
                                    )}
                                  </td>
                                  <td className="px-2.5 py-2 whitespace-nowrap">
                                    <StatusBadge
                                      kind="statusContrato"
                                      value={linha.statusContratoKey}
                                      size="sm"
                                    />
                                  </td>
                                  <td className="px-2.5 py-2 whitespace-nowrap">
                                    <StatusBadge
                                      kind="tipoContrato"
                                      value={linha.tipoContratoKey}
                                      size="sm"
                                    />
                                  </td>
                                  <td className="px-3 py-2 whitespace-nowrap text-right">
                                    <Link
                                      href={`/unidades/${linha.unidadeId}`}
                                      prefetch={false}
                                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-opacity hover:opacity-85"
                                      style={{
                                        backgroundColor: "var(--brand-soft)",
                                        color: "var(--brand-text)",
                                        border: "1px solid var(--brand-border)",
                                      }}
                                    >
                                      <span>Detalhar</span>
                                      <ArrowUpRight className="h-3 w-3" />
                                    </Link>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        {filteredLinhas.length > visibleLimit ? (
                          <div
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                            style={{
                              backgroundColor: "var(--bg-inset)",
                              borderTop: "1px solid var(--border-hairline)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <span>
                              Exibindo {visibleLimit} de {filteredLinhas.length} registros
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleLimit((prev) => prev + DETAIL_PAGE_STEP)
                              }
                              className="rounded-md px-2.5 py-1 font-semibold transition-opacity hover:opacity-85"
                              style={{
                                backgroundColor: "var(--brand-soft)",
                                color: "var(--brand-text)",
                                border: "1px solid var(--brand-border)",
                              }}
                            >
                              Mostrar mais (
                              {Math.min(
                                DETAIL_PAGE_STEP,
                                filteredLinhas.length - visibleLimit
                              )}{" "}
                              de {filteredLinhas.length - visibleLimit} restantes)
                            </button>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
