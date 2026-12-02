"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Filter,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  formatUnitCategoryLabel,
  type DashboardFilterOptions,
  type DashboardGerencialFilters,
} from "./types";

interface DashboardFilterBarProps {
  filters: DashboardGerencialFilters;
  options: DashboardFilterOptions | null;
  loading?: boolean;
  onChange: (next: Partial<DashboardGerencialFilters>) => void;
  onClearAll: () => void;
}

const CUSTEIO_OPTIONS = [
  { value: "", label: "Todos os custeios" },
  { value: "REGULAR", label: "Regular (Mensal)" },
  { value: "INVESTIMENTO", label: "Investimento (Único)" },
];

export function DashboardFilterBar({
  filters,
  options,
  loading = false,
  onChange,
  onClearAll,
}: DashboardFilterBarProps) {
  const [serviceOpen, setServiceOpen] = useState(false);
  const [serviceQuery, setServiceQuery] = useState("");
  const serviceBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!serviceOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        serviceBoxRef.current &&
        !serviceBoxRef.current.contains(event.target as Node)
      ) {
        setServiceOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [serviceOpen]);

  const filteredServices = useMemo(() => {
    const list = options?.servicos ?? [];
    const q = serviceQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subcategoria.toLowerCase().includes(q) ||
        item.categoriaObjeto.toLowerCase().includes(q)
    );
  }, [options?.servicos, serviceQuery]);

  const activeChips = useMemo(() => {
    const chips: Array<{
      key: keyof DashboardGerencialFilters;
      label: string;
      valueLabel: string;
    }> = [];

    if (filters.categoria) {
      chips.push({
        key: "categoria",
        label: "Tipo",
        valueLabel: formatUnitCategoryLabel(filters.categoria),
      });
    }
    if (filters.contratoGestao) {
      chips.push({
        key: "contratoGestao",
        label: "Contrato",
        valueLabel: filters.contratoGestao,
      });
    }
    if (filters.custeio) {
      chips.push({
        key: "custeio",
        label: "Custeio",
        valueLabel:
          filters.custeio === "INVESTIMENTO" ? "Investimento" : "Regular",
      });
    }
    if (filters.subcategoria) {
      chips.push({
        key: "subcategoria",
        label: "Grupo",
        valueLabel: filters.subcategoria,
      });
    }
    if (filters.statusContrato) {
      const match = options?.statusContratos.find(
        (s) => s.value === filters.statusContrato
      );
      chips.push({
        key: "statusContrato",
        label: "Status",
        valueLabel: match?.label ?? filters.statusContrato,
      });
    }
    if (filters.tipoContrato) {
      const match = options?.tiposContrato.find(
        (t) => t.value === filters.tipoContrato
      );
      chips.push({
        key: "tipoContrato",
        label: "Tipo Contrato",
        valueLabel: match?.label ?? filters.tipoContrato,
      });
    }
    if (filters.servico) {
      chips.push({
        key: "servico",
        label: "Serviço / Objeto",
        valueLabel: filters.servico,
      });
    }

    return chips;
  }, [filters, options?.statusContratos, options?.tiposContrato]);

  const selectClass =
    "w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 transition-colors";

  return (
    <section
      aria-label="Filtros do Dashboard Gerencial"
      className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Filter className="h-3.5 w-3.5 text-blue-700" />
          <span>Filtros Analíticos</span>
        </div>

        {activeChips.length > 0 ? (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Limpar filtros ({activeChips.length})</span>
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        {/* Tipo da Unidade */}
        <div className="space-y-1">
          <label
            htmlFor="dash-filter-categoria"
            className="block text-[11px] font-medium text-slate-500"
          >
            Tipo da Unidade
          </label>
          <select
            id="dash-filter-categoria"
            value={filters.categoria}
            onChange={(e) => onChange({ categoria: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
          >
            <option value="">Todos os tipos</option>
            {(options?.categorias ?? []).map((cat) => (
              <option key={cat} value={cat}>
                {formatUnitCategoryLabel(cat)}
              </option>
            ))}
          </select>
        </div>

        {/* Contrato de Gestão */}
        <div className="space-y-1">
          <label
            htmlFor="dash-filter-contrato"
            className="block text-[11px] font-medium text-slate-500"
          >
            Contrato de Gestão
          </label>
          <select
            id="dash-filter-contrato"
            value={filters.contratoGestao}
            onChange={(e) => onChange({ contratoGestao: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
          >
            <option value="">Todos os contratos</option>
            {(options?.contratos ?? []).map((ct) => (
              <option key={ct} value={ct}>
                {ct}
              </option>
            ))}
          </select>
        </div>

        {/* Custeio */}
        <div className="space-y-1">
          <label
            htmlFor="dash-filter-custeio"
            className="block text-[11px] font-medium text-slate-500"
          >
            Custeio
          </label>
          <select
            id="dash-filter-custeio"
            value={filters.custeio}
            onChange={(e) => onChange({ custeio: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
          >
            {CUSTEIO_OPTIONS.map((opt) => (
              <option key={opt.value || "all"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Grupo / Subcategoria */}
        <div className="space-y-1">
          <label
            htmlFor="dash-filter-subcategoria"
            className="block text-[11px] font-medium text-slate-500"
          >
            Grupo / Subcategoria
          </label>
          <select
            id="dash-filter-subcategoria"
            value={filters.subcategoria}
            onChange={(e) => onChange({ subcategoria: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
          >
            <option value="">Todos os grupos</option>
            {(options?.subcategorias ?? []).map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        {/* Status Contratual */}
        <div className="space-y-1">
          <label
            htmlFor="dash-filter-status"
            className="block text-[11px] font-medium text-slate-500"
          >
            Status Contratual
          </label>
          <select
            id="dash-filter-status"
            value={filters.statusContrato}
            onChange={(e) => onChange({ statusContrato: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
          >
            <option value="">Todos os status</option>
            {(options?.statusContratos ?? []).map((st) => (
              <option key={st.value} value={st.value}>
                {st.label}
              </option>
            ))}
          </select>
        </div>

        {/* Serviço (searchable combobox) */}
        <div className="space-y-1 relative" ref={serviceBoxRef}>
          <span className="block text-[11px] font-medium text-slate-500">
            Serviço / Objeto
          </span>
          <button
            type="button"
            onClick={() => setServiceOpen((prev) => !prev)}
            disabled={loading && !options}
            className={`${selectClass} flex items-center justify-between gap-1.5 text-left`}
            title={filters.servico || "Todos os serviços"}
          >
            <span className="truncate">
              {filters.servico || "Todos os serviços"}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </button>

          {serviceOpen ? (
            <div className="absolute right-0 z-30 mt-1 w-full sm:w-80 rounded-xl border border-slate-200 bg-white shadow-lg">
              <div className="border-b border-slate-100 p-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={serviceQuery}
                    onChange={(e) => setServiceQuery(e.target.value)}
                    placeholder="Buscar serviço ou grupo..."
                    autoFocus
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                  {serviceQuery ? (
                    <button
                      type="button"
                      onClick={() => setServiceQuery("")}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                      aria-label="Limpar busca de serviço"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto p-1">
                <button
                  type="button"
                  onClick={() => {
                    onChange({ servico: "" });
                    setServiceOpen(false);
                    setServiceQuery("");
                  }}
                  className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                    !filters.servico
                      ? "bg-blue-50 font-semibold text-blue-700"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Todos os serviços
                </button>

                {filteredServices.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-slate-500">
                    Nenhum serviço encontrado.
                  </div>
                ) : (
                  filteredServices.map((item) => {
                    const active = filters.servico === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => {
                          onChange({ servico: item.value });
                          setServiceOpen(false);
                          setServiceQuery("");
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                          active
                            ? "bg-blue-50 text-blue-800"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <div className="text-xs font-medium leading-snug line-clamp-2">
                          {item.label}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {item.subcategoria}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Active filter chips */}
      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/80 px-2.5 py-0.5 text-[11px] font-medium text-blue-800 max-w-full"
            >
              <span className="text-blue-600">{chip.label}:</span>
              <span className="truncate max-w-[220px] font-semibold">
                {chip.valueLabel}
              </span>
              <button
                type="button"
                onClick={() => onChange({ [chip.key]: "" })}
                className="rounded-full p-0.5 text-blue-600 hover:bg-blue-200/70 hover:text-blue-900"
                aria-label={`Remover filtro ${chip.label}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}
