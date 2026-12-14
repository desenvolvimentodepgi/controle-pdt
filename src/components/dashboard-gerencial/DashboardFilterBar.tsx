"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Filter,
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
}

const CUSTEIO_OPTIONS = [
  { value: "", label: "Todos os custeios" },
  { value: "REGULAR", label: "Regular (Mensal)" },
  { value: "INVESTIMENTO", label: "Investimento (Único)" },
];

function normalizeFilterText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function DashboardFilterBar({
  filters,
  options,
  loading = false,
  onChange,
}: DashboardFilterBarProps) {
  const [unidadeOpen, setUnidadeOpen] = useState(false);
  const [unidadeQuery, setUnidadeQuery] = useState("");
  const unidadeBoxRef = useRef<HTMLDivElement | null>(null);

  const [serviceOpen, setServiceOpen] = useState(false);
  const [serviceQuery, setServiceQuery] = useState("");
  const serviceBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!unidadeOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        unidadeBoxRef.current &&
        !unidadeBoxRef.current.contains(event.target as Node)
      ) {
        setUnidadeOpen(false);
        setUnidadeQuery("");
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setUnidadeOpen(false);
        setUnidadeQuery("");
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [unidadeOpen]);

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
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setServiceOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [serviceOpen]);

  const selectedUnidade = useMemo(() => {
    if (!filters.unidadeId) return null;
    return (
      options?.unidades.find((item) => item.id === filters.unidadeId) ?? null
    );
  }, [filters.unidadeId, options?.unidades]);

  const filteredUnidades = useMemo(() => {
    const list = options?.unidades ?? [];
    const q = normalizeFilterText(unidadeQuery);
    if (!q) return list;
    return list.filter(
      (item) =>
        normalizeFilterText(item.nome).includes(q) ||
        normalizeFilterText(item.categoria).includes(q) ||
        normalizeFilterText(formatUnitCategoryLabel(item.categoria)).includes(q)
    );
  }, [options?.unidades, unidadeQuery]);

  const filteredServices = useMemo(() => {
    const list = options?.servicos ?? [];
    const q = normalizeFilterText(serviceQuery);
    if (!q) return list;
    return list.filter(
      (item) =>
        normalizeFilterText(item.label).includes(q) ||
        normalizeFilterText(item.subcategoria).includes(q) ||
        normalizeFilterText(item.categoriaObjeto).includes(q)
    );
  }, [options?.servicos, serviceQuery]);

  const activeChips = useMemo(() => {
    const chips: Array<{
      key: keyof DashboardGerencialFilters;
      label: string;
      valueLabel: string;
    }> = [];

    if (filters.unidadeId) {
      chips.push({
        key: "unidadeId",
        label: "Unidade",
        valueLabel: selectedUnidade?.nome ?? filters.unidadeId,
      });
    }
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
  }, [
    filters,
    options?.statusContratos,
    options?.tiposContrato,
    selectedUnidade?.nome,
  ]);

  const selectClass =
    "w-full rounded-lg px-2.5 py-1.5 text-xs font-medium focus:outline-none disabled:opacity-60 transition-colors";
  const selectStyle = {
    backgroundColor: "var(--bg-inset)",
    border: "1px solid var(--border-hairline)",
    color: "var(--text-primary)",
  };

  return (
    <section
      aria-label="Filtros do Dashboard Gerencial"
      className="surface-card rounded-xl p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Filter className="h-3.5 w-3.5" style={{ color: "var(--brand)" }} />
          <span>Filtros Analíticos</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
        {/* Unidade (searchable/typeable combobox) */}
        <div className="space-y-1 relative" ref={unidadeBoxRef}>
          <label
            htmlFor="dash-filter-unidade"
            className="block text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            Unidade
          </label>
          <div className="relative">
            <input
              id="dash-filter-unidade"
              type="text"
              role="combobox"
              aria-expanded={unidadeOpen}
              aria-autocomplete="list"
              aria-controls="dash-filter-unidade-listbox"
              value={unidadeOpen ? unidadeQuery : (selectedUnidade?.nome ?? "")}
              onFocus={() => setUnidadeOpen(true)}
              onChange={(e) => {
                setUnidadeQuery(e.target.value);
                if (!unidadeOpen) setUnidadeOpen(true);
              }}
              placeholder="Todas as unidades (digite para buscar)..."
              disabled={loading && !options}
              title={selectedUnidade?.nome || "Todas as unidades"}
              className={`${selectClass} pr-7 truncate`}
              style={selectStyle}
            />
            {filters.unidadeId || unidadeQuery ? (
              <button
                type="button"
                onClick={() => {
                  onChange({ unidadeId: "" });
                  setUnidadeQuery("");
                  setUnidadeOpen(false);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 hover:opacity-80"
                style={{ color: "var(--text-muted)" }}
                aria-label="Limpar filtro de unidade"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setUnidadeOpen((prev) => !prev)}
                disabled={loading && !options}
                className="absolute right-2 top-1/2 -translate-y-1/2 hover:opacity-80"
                style={{ color: "var(--text-muted)" }}
                aria-label="Abrir lista de unidades"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {unidadeOpen ? (
            <div
              id="dash-filter-unidade-listbox"
              role="listbox"
              className="surface-card absolute left-0 z-30 mt-1 w-full sm:w-80 rounded-xl shadow-lg"
            >
              <div className="max-h-64 overflow-y-auto p-1">
                <button
                  type="button"
                  role="option"
                  aria-selected={!filters.unidadeId}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange({ unidadeId: "" });
                    setUnidadeOpen(false);
                    setUnidadeQuery("");
                  }}
                  className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors"
                  style={
                    !filters.unidadeId
                      ? {
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--brand-text)",
                          fontWeight: 600,
                        }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  Todas as unidades
                </button>

                {filteredUnidades.length === 0 ? (
                  <div
                    className="px-3 py-4 text-center text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Nenhuma unidade encontrada.
                  </div>
                ) : (
                  filteredUnidades.map((item) => {
                    const active = filters.unidadeId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onChange({ unidadeId: item.id });
                          setUnidadeOpen(false);
                          setUnidadeQuery("");
                        }}
                        className="w-full rounded-lg px-2.5 py-1.5 text-left transition-colors"
                        style={
                          active
                            ? {
                                backgroundColor: "var(--brand-soft)",
                                color: "var(--brand-text)",
                              }
                            : { color: "var(--text-secondary)" }
                        }
                      >
                        <div className="text-xs font-medium leading-snug line-clamp-2">
                          {item.nome}
                        </div>
                        <div
                          className="mt-0.5 text-[10px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {formatUnitCategoryLabel(item.categoria)}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Tipo da Unidade */}
        <div className="space-y-1">
          <label
            htmlFor="dash-filter-categoria"
            className="block text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            Tipo da Unidade
          </label>
          <select
            id="dash-filter-categoria"
            value={filters.categoria}
            onChange={(e) => onChange({ categoria: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
            style={selectStyle}
          >
            <option value="">Todos os tipos</option>
            {(options?.categorias ?? []).map((cat) => (
              <option key={cat} value={cat}>
                {formatUnitCategoryLabel(cat)}
              </option>
            ))}
          </select>
        </div>

        {/* Tipo de Contrato */}
        <div className="space-y-1">
          <label
            htmlFor="dash-filter-tipo-contrato"
            className="block text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            Tipo de Contrato
          </label>
          <select
            id="dash-filter-tipo-contrato"
            value={filters.tipoContrato}
            onChange={(e) => onChange({ tipoContrato: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
            style={selectStyle}
          >
            <option value="">Todos os tipos</option>
            {(options?.tiposContrato ?? []).map((tc) => (
              <option key={tc.value} value={tc.value}>
                {tc.label}
              </option>
            ))}
          </select>
        </div>

        {/* Custeio */}
        <div className="space-y-1">
          <label
            htmlFor="dash-filter-custeio"
            className="block text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            Custeio
          </label>
          <select
            id="dash-filter-custeio"
            value={filters.custeio}
            onChange={(e) => onChange({ custeio: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
            style={selectStyle}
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
            className="block text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            Grupo / Subcategoria
          </label>
          <select
            id="dash-filter-subcategoria"
            value={filters.subcategoria}
            onChange={(e) => onChange({ subcategoria: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
            style={selectStyle}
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
            className="block text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            Status Contratual
          </label>
          <select
            id="dash-filter-status"
            value={filters.statusContrato}
            onChange={(e) => onChange({ statusContrato: e.target.value })}
            disabled={loading && !options}
            className={selectClass}
            style={selectStyle}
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
          <span
            className="block text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            Serviço / Objeto
          </span>
          <button
            type="button"
            onClick={() => setServiceOpen((prev) => !prev)}
            disabled={loading && !options}
            className={`${selectClass} flex items-center justify-between gap-1.5 text-left`}
            style={selectStyle}
            title={filters.servico || "Todos os serviços"}
          >
            <span className="truncate">
              {filters.servico || "Todos os serviços"}
            </span>
            <ChevronDown
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
          </button>

          {serviceOpen ? (
            <div className="surface-card absolute right-0 z-30 mt-1 w-full sm:w-80 rounded-xl shadow-lg">
              <div
                className="p-2"
                style={{ borderBottom: "1px solid var(--border-hairline)" }}
              >
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={serviceQuery}
                    onChange={(e) => setServiceQuery(e.target.value)}
                    placeholder="Buscar serviço ou grupo..."
                    autoFocus
                    className="w-full rounded-lg pl-8 pr-7 py-1.5 text-xs focus:outline-none"
                    style={{
                      backgroundColor: "var(--bg-inset)",
                      border: "1px solid var(--border-hairline)",
                      color: "var(--text-primary)",
                    }}
                  />
                  {serviceQuery ? (
                    <button
                      type="button"
                      onClick={() => setServiceQuery("")}
                      className="absolute right-2 top-2"
                      style={{ color: "var(--text-muted)" }}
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
                  className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors"
                  style={
                    !filters.servico
                      ? {
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--brand-text)",
                          fontWeight: 600,
                        }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  Todos os serviços
                </button>

                {filteredServices.length === 0 ? (
                  <div
                    className="px-3 py-4 text-center text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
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
                        className="w-full rounded-lg px-2.5 py-1.5 text-left transition-colors"
                        style={
                          active
                            ? {
                                backgroundColor: "var(--brand-soft)",
                                color: "var(--brand-text)",
                              }
                            : { color: "var(--text-secondary)" }
                        }
                      >
                        <div className="text-xs font-medium leading-snug line-clamp-2">
                          {item.label}
                        </div>
                        <div
                          className="mt-0.5 text-[10px]"
                          style={{ color: "var(--text-muted)" }}
                        >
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
        <div
          className="flex flex-wrap items-center gap-1.5 pt-2"
          style={{ borderTop: "1px solid var(--border-hairline)" }}
        >
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium max-w-full"
              style={{
                backgroundColor: "var(--brand-soft)",
                border: "1px solid var(--brand-border)",
                color: "var(--brand-text)",
              }}
            >
              <span style={{ opacity: 0.85 }}>{chip.label}:</span>
              <span className="truncate max-w-[220px] font-semibold">
                {chip.valueLabel}
              </span>
              <button
                type="button"
                onClick={() => onChange({ [chip.key]: "" })}
                className="rounded-full p-0.5 hover:opacity-75"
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
