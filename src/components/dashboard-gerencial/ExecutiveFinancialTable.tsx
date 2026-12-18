"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Search,
  Table2,
  X,
} from "lucide-react";
import { formatCurrencyBRL, formatDateBR, roundCurrency } from "@/lib/format";
import {
  formatPercentBR,
  shortenUnitCategory,
  type DashboardGerencialKpis,
  type MatrizContratoRow,
  type MatrizUnidadeRow,
} from "./types";

interface ExecutiveFinancialTableProps {
  matrizContratos: MatrizContratoRow[];
  matrizUnidades: MatrizUnidadeRow[];
  kpis: DashboardGerencialKpis | null;
  loading?: boolean;
}

type TableView = "contratos" | "unidades";
type SortDir = "asc" | "desc";
type SortField =
  | "label"
  | "qtd"
  | "vigencia"
  | "regularMensal"
  | "regularAnual"
  | "investimento"
  | "totalAnualizado"
  | "pctTotal";

function formatVigenciaPill(dias: number): string {
  if (dias < 0) return "bg-rose-100 text-rose-800 border-rose-200";
  if (dias <= 90) return "bg-amber-100 text-amber-800 border-amber-200";
  if (dias <= 365) return "bg-sky-50 text-sky-700 border-sky-200";
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
}

function SortIcon({
  field,
  activeField,
  dir,
}: {
  field: SortField;
  activeField: SortField;
  dir: SortDir;
}) {
  if (field !== activeField) {
    return <ArrowUpDown className="h-3 w-3 text-slate-400" />;
  }
  return dir === "asc" ? (
    <ArrowUp className="h-3 w-3 text-blue-700" />
  ) : (
    <ArrowDown className="h-3 w-3 text-blue-700" />
  );
}

export function ExecutiveFinancialTable({
  matrizContratos,
  matrizUnidades,
  kpis,
  loading = false,
}: ExecutiveFinancialTableProps) {
  const [view, setView] = useState<TableView>("contratos");
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [sortField, setSortField] = useState<SortField>("totalAnualizado");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortField(field);
      setSortDir(field === "label" || field === "vigencia" ? "asc" : "desc");
    }
  }

  function handleSwitchView(nextView: TableView) {
    setView(nextView);
    setShowAll(false);
  }

  const normalizedQuery = search.trim().toLowerCase();

  const sortedContratos = useMemo(() => {
    const filtered = normalizedQuery
      ? matrizContratos.filter(
          (row) =>
            row.contratoGestao.toLowerCase().includes(normalizedQuery) ||
            row.aditivoAtual.toLowerCase().includes(normalizedQuery)
        )
      : matrizContratos;

    return [...filtered].sort((a, b) => {
      const mult = sortDir === "asc" ? 1 : -1;
      switch (sortField) {
        case "label":
          return (
            a.contratoGestao.localeCompare(b.contratoGestao, "pt-BR", {
              numeric: true,
            }) * mult
          );
        case "qtd":
          return (a.qtdUnidades - b.qtdUnidades) * mult;
        case "vigencia":
          return (a.diasRestantes - b.diasRestantes) * mult;
        case "regularMensal":
          return (a.valorRegularMensal - b.valorRegularMensal) * mult;
        case "regularAnual":
          return (a.valorRegularAnual - b.valorRegularAnual) * mult;
        case "investimento":
          return (a.valorInvestimento - b.valorInvestimento) * mult;
        case "pctTotal":
          return (a.pctTotal - b.pctTotal) * mult;
        case "totalAnualizado":
        default:
          return (a.valorTotalAnualizado - b.valorTotalAnualizado) * mult;
      }
    });
  }, [matrizContratos, normalizedQuery, sortField, sortDir]);

  const sortedUnidades = useMemo(() => {
    const filtered = normalizedQuery
      ? matrizUnidades.filter(
          (row) =>
            row.nome.toLowerCase().includes(normalizedQuery) ||
            row.categoria.toLowerCase().includes(normalizedQuery) ||
            row.contratoGestao.toLowerCase().includes(normalizedQuery)
        )
      : matrizUnidades;

    return [...filtered].sort((a, b) => {
      const mult = sortDir === "asc" ? 1 : -1;
      switch (sortField) {
        case "label":
          return a.nome.localeCompare(b.nome, "pt-BR") * mult;
        case "qtd":
          return (a.qtdLinhas - b.qtdLinhas) * mult;
        case "vigencia":
          return (
            (new Date(a.vigenciaContratoGestao).getTime() -
              new Date(b.vigenciaContratoGestao).getTime()) *
            mult
          );
        case "regularMensal":
          return (a.valorRegularMensal - b.valorRegularMensal) * mult;
        case "regularAnual":
          return (a.valorRegularAnual - b.valorRegularAnual) * mult;
        case "investimento":
          return (a.valorInvestimento - b.valorInvestimento) * mult;
        case "pctTotal":
          return (a.pctTotal - b.pctTotal) * mult;
        case "totalAnualizado":
        default:
          return (a.valorTotalAnualizado - b.valorTotalAnualizado) * mult;
      }
    });
  }, [matrizUnidades, normalizedQuery, sortField, sortDir]);

  const totalMatchingRows =
    view === "contratos" ? sortedContratos.length : sortedUnidades.length;
  const visibleContratos = showAll
    ? sortedContratos
    : sortedContratos.slice(0, 10);
  const visibleUnidades = showAll
    ? sortedUnidades
    : sortedUnidades.slice(0, 10);

  // Totals for footer: when local search is active, show filtered table subtotal; otherwise exact Hero Card total (100% reconciliation)
  const footerTotals = useMemo(() => {
    if (!normalizedQuery && kpis) {
      return {
        label:
          view === "contratos"
            ? `Total Geral (${matrizContratos.length} ${matrizContratos.length === 1 ? "contrato" : "contratos"})`
            : `Total Geral (${matrizUnidades.length} ${matrizUnidades.length === 1 ? "unidade" : "unidades"})`,
        qtd: view === "contratos" ? kpis.totalUnidades : kpis.totalLinhas,
        regularMensal: kpis.valorRegularMensal,
        regularAnual: kpis.valorRegularAnual,
        investimento: kpis.valorInvestimento,
        totalAnualizado: kpis.valorTotalAnualizado,
        pct: kpis.valorTotalAnualizado > 0 ? 100 : 0,
      };
    }

    if (view === "contratos") {
      const regM = roundCurrency(
        sortedContratos.reduce((s, r) => s + r.valorRegularMensal, 0)
      );
      const regA = roundCurrency(regM * 12);
      const inv = roundCurrency(
        sortedContratos.reduce((s, r) => s + r.valorInvestimento, 0)
      );
      const total = roundCurrency(regA + inv);
      const heroTotal = kpis?.valorTotalAnualizado ?? 0;
      return {
        label: `Subtotal da busca (${sortedContratos.length} de ${matrizContratos.length})`,
        qtd: sortedContratos.reduce((s, r) => s + r.qtdUnidades, 0),
        regularMensal: regM,
        regularAnual: regA,
        investimento: inv,
        totalAnualizado: total,
        pct: heroTotal > 0 ? Math.round((total / heroTotal) * 1000) / 10 : 0,
      };
    }

    const regM = roundCurrency(
      sortedUnidades.reduce((s, r) => s + r.valorRegularMensal, 0)
    );
    const regA = roundCurrency(regM * 12);
    const inv = roundCurrency(
      sortedUnidades.reduce((s, r) => s + r.valorInvestimento, 0)
    );
    const total = roundCurrency(regA + inv);
    const heroTotal = kpis?.valorTotalAnualizado ?? 0;
    return {
      label: `Subtotal da busca (${sortedUnidades.length} de ${matrizUnidades.length})`,
      qtd: sortedUnidades.reduce((s, r) => s + r.qtdLinhas, 0),
      regularMensal: regM,
      regularAnual: regA,
      investimento: inv,
      totalAnualizado: total,
      pct: heroTotal > 0 ? Math.round((total / heroTotal) * 1000) / 10 : 0,
    };
  }, [
    normalizedQuery,
    kpis,
    view,
    matrizContratos.length,
    matrizUnidades.length,
    sortedContratos,
    sortedUnidades,
  ]);

  const thButtonClass =
    "inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[11px] transition-colors hover:opacity-80";

  return (
    <section className="lg:col-span-12 surface-card rounded-xl overflow-hidden">
      {/* Header */}
      <div
        className="p-4 sm:p-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
        style={{ borderBottom: "1px solid var(--border-hairline)" }}
      >
        <div>
          <h2 className="text-sm font-semibold">
            Matriz Executiva Financeira
          </h2>
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            Fechamento auditável (Mensal, Anual ×12, Investimento e Total) reconciliado com o consolidado geral
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Toggle Por Contrato <-> Por Unidade */}
          <div
            className="inline-flex rounded-lg p-0.5 text-xs font-medium"
            style={{
              backgroundColor: "var(--bg-inset)",
              border: "1px solid var(--border-hairline)",
            }}
            role="tablist"
            aria-label="Visão da matriz executiva"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "contratos"}
              onClick={() => handleSwitchView("contratos")}
              className="rounded-md px-3 py-1.5 transition-colors"
              style={
                view === "contratos"
                  ? {
                      backgroundColor: "var(--bg-card)",
                      color: "var(--text-primary)",
                      fontWeight: 600,
                    }
                  : { color: "var(--text-muted)" }
              }
            >
              Por Contrato de Gestão ({matrizContratos.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "unidades"}
              onClick={() => handleSwitchView("unidades")}
              className="rounded-md px-3 py-1.5 transition-colors"
              style={
                view === "unidades"
                  ? {
                      backgroundColor: "var(--bg-card)",
                      color: "var(--text-primary)",
                      fontWeight: 600,
                    }
                  : { color: "var(--text-muted)" }
              }
            >
              Por Unidade ({matrizUnidades.length})
            </button>
          </div>

          {/* Local Search */}
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                view === "contratos"
                  ? "Buscar contrato..."
                  : "Buscar unidade ou tipo..."
              }
              className="w-full rounded-lg pl-8 pr-7 py-1.5 text-xs focus:outline-none"
              style={{
                backgroundColor: "var(--bg-inset)",
                border: "1px solid var(--border-hairline)",
                color: "var(--text-primary)",
              }}
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-2"
                style={{ color: "var(--text-muted)" }}
                aria-label="Limpar busca na tabela"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {/* Top 10 / Mostrar todos */}
          {totalMatchingRows > 10 ? (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--bg-inset)",
                border: "1px solid var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              {showAll ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Mostrar Top 10</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Mostrar todos ({totalMatchingRows})</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        {loading && totalMatchingRows === 0 ? (
          <div
            className="py-12 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            Carregando matriz executiva...
          </div>
        ) : totalMatchingRows === 0 ? (
          <div
            className="py-12 flex flex-col items-center justify-center gap-2 text-center"
            style={{ color: "var(--text-muted)" }}
          >
            <Table2 className="h-7 w-7 opacity-40" />
            <p className="text-xs font-medium">
              Nenhum registro encontrado para os critérios selecionados.
            </p>
          </div>
        ) : (
          <table className="min-w-full border-collapse text-xs">
            <thead>
              <tr
                style={{
                  backgroundColor: "var(--bg-inset)",
                  borderBottom: "1px solid var(--border-hairline)",
                  color: "var(--text-muted)",
                }}
              >
                <th className="py-2.5 pl-4 pr-3 text-left">
                  <button
                    type="button"
                    onClick={() => handleSort("label")}
                    className={thButtonClass}
                  >
                    <span>
                      {view === "contratos" ? "Contrato de Gestão" : "Unidade"}
                    </span>
                    <SortIcon field="label" activeField={sortField} dir={sortDir} />
                  </button>
                </th>

                {view === "unidades" ? (
                  <th className="py-2.5 px-3 text-left font-semibold uppercase tracking-wide text-[11px] text-slate-600">
                    Contrato
                  </th>
                ) : null}

                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("qtd")}
                    className={`${thButtonClass} justify-end`}
                  >
                    <span>{view === "contratos" ? "Unid." : "Linhas"}</span>
                    <SortIcon field="qtd" activeField={sortField} dir={sortDir} />
                  </button>
                </th>

                <th className="py-2.5 px-3 text-left">
                  <button
                    type="button"
                    onClick={() => handleSort("vigencia")}
                    className={thButtonClass}
                  >
                    <span>
                      {view === "contratos" ? "Próx. Vigência" : "Vigência"}
                    </span>
                    <SortIcon
                      field="vigencia"
                      activeField={sortField}
                      dir={sortDir}
                    />
                  </button>
                </th>

                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("regularMensal")}
                    className={`${thButtonClass} justify-end`}
                  >
                    <span>Regular (Mês)</span>
                    <SortIcon
                      field="regularMensal"
                      activeField={sortField}
                      dir={sortDir}
                    />
                  </button>
                </th>

                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("regularAnual")}
                    className={`${thButtonClass} justify-end`}
                  >
                    <span>Regular (×12)</span>
                    <SortIcon
                      field="regularAnual"
                      activeField={sortField}
                      dir={sortDir}
                    />
                  </button>
                </th>

                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("investimento")}
                    className={`${thButtonClass} justify-end`}
                  >
                    <span>Investimento</span>
                    <SortIcon
                      field="investimento"
                      activeField={sortField}
                      dir={sortDir}
                    />
                  </button>
                </th>

                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("totalAnualizado")}
                    className={`${thButtonClass} justify-end`}
                  >
                    <span>Total Anualizado</span>
                    <SortIcon
                      field="totalAnualizado"
                      activeField={sortField}
                      dir={sortDir}
                    />
                  </button>
                </th>

                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("pctTotal")}
                    className={`${thButtonClass} justify-end`}
                  >
                    <span>%</span>
                    <SortIcon
                      field="pctTotal"
                      activeField={sortField}
                      dir={sortDir}
                    />
                  </button>
                </th>

                <th className="py-2.5 pl-2 pr-4 text-right font-semibold uppercase tracking-wide text-[11px] text-slate-500">
                  Ação
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 tabular-nums">
              {view === "contratos"
                ? visibleContratos.map((row) => (
                    <tr
                      key={row.contratoGestao}
                      className="hover:bg-slate-50/90 transition-colors"
                    >
                      <td className="py-2.5 pl-4 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                        <div>CT {row.contratoGestao}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          Aditivo {row.aditivoAtual} · {row.qtdLinhas}{" "}
                          {row.qtdLinhas === 1 ? "linha" : "linhas"}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right font-medium text-slate-700">
                        {row.qtdUnidades}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-700">
                            {formatDateBR(row.proximaVigencia)}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-1.5 py-0.2 text-[10px] font-semibold ${formatVigenciaPill(row.diasRestantes)}`}
                          >
                            {row.diasRestantes < 0
                              ? `${Math.abs(row.diasRestantes)}d atrás`
                              : `${row.diasRestantes}d`}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                        {formatCurrencyBRL(row.valorRegularMensal)}
                      </td>

                      <td className="py-2.5 px-3 text-right text-slate-800 whitespace-nowrap">
                        {formatCurrencyBRL(row.valorRegularAnual)}
                      </td>

                      <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                        {formatCurrencyBRL(row.valorInvestimento)}
                      </td>

                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatCurrencyBRL(row.valorTotalAnualizado)}
                      </td>

                      <td className="py-2.5 px-3 text-right font-semibold text-blue-700 whitespace-nowrap">
                        {formatPercentBR(row.pctTotal)}
                      </td>

                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <Link
                          href={`/unidades?contratoGestao=${encodeURIComponent(row.contratoGestao)}`}
                          prefetch={false}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                          title={`Abrir unidades do contrato ${row.contratoGestao}`}
                        >
                          <span>Planos</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))
                : visibleUnidades.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/90 transition-colors"
                    >
                      <td className="py-2.5 pl-4 pr-3 max-w-[300px]">
                        <Link
                          href={`/unidades/${row.id}`}
                          prefetch={false}
                          className="font-semibold text-slate-900 hover:text-blue-700 hover:underline line-clamp-1"
                          title={row.nome}
                        >
                          {row.nome}
                        </Link>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {shortenUnitCategory(row.categoria)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                        <div className="font-medium">{row.contratoGestao}</div>
                        <div className="text-[10px] text-slate-500">
                          Adit. {row.aditivoAtual}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right font-medium text-slate-700">
                        {row.qtdLinhas}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                        {formatDateBR(row.vigenciaContratoGestao)}
                      </td>

                      <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                        {formatCurrencyBRL(row.valorRegularMensal)}
                      </td>

                      <td className="py-2.5 px-3 text-right text-slate-800 whitespace-nowrap">
                        {formatCurrencyBRL(row.valorRegularAnual)}
                      </td>

                      <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                        {formatCurrencyBRL(row.valorInvestimento)}
                      </td>

                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatCurrencyBRL(row.valorTotalAnualizado)}
                      </td>

                      <td className="py-2.5 px-3 text-right font-semibold text-blue-700 whitespace-nowrap">
                        {formatPercentBR(row.pctTotal)}
                      </td>

                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <Link
                          href={`/unidades/${row.id}`}
                          prefetch={false}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                          title={`Abrir detalhe de ${row.nome}`}
                        >
                          <span>Abrir</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
            </tbody>

            {/* Fixed Total Geral Footer Row */}
            <tfoot>
              <tr
                className="font-bold tabular-nums"
                style={{
                  backgroundColor: "var(--bg-inset)",
                  borderTop: "2px solid var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                <td
                  colSpan={view === "unidades" ? 2 : 1}
                  className="py-3 pl-4 pr-3 text-left"
                >
                  <div>{footerTotals.label}</div>
                  {!showAll && totalMatchingRows > 10 ? (
                    <div
                      className="text-[10px] font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Exibindo 10 de {totalMatchingRows} linhas · Total considera todo o recorte
                    </div>
                  ) : null}
                </td>

                <td className="py-3 px-3 text-right">{footerTotals.qtd}</td>
                <td className="py-3 px-3" style={{ color: "var(--text-muted)" }}>—</td>

                <td className="py-3 px-3 text-right whitespace-nowrap">
                  {formatCurrencyBRL(footerTotals.regularMensal)}
                </td>

                <td className="py-3 px-3 text-right whitespace-nowrap">
                  {formatCurrencyBRL(footerTotals.regularAnual)}
                </td>

                <td className="py-3 px-3 text-right whitespace-nowrap">
                  {formatCurrencyBRL(footerTotals.investimento)}
                </td>

                <td
                  className="py-3 px-3 text-right whitespace-nowrap"
                  style={{ color: "var(--brand-text)" }}
                >
                  {formatCurrencyBRL(footerTotals.totalAnualizado)}
                </td>

                <td
                  className="py-3 px-3 text-right whitespace-nowrap"
                  style={{ color: "var(--brand-text)" }}
                >
                  {formatPercentBR(footerTotals.pct)}
                </td>

                <td
                  className="py-3 pl-2 pr-4 text-right"
                  style={{ color: "var(--text-muted)" }}
                >
                  —
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </section>
  );
}
