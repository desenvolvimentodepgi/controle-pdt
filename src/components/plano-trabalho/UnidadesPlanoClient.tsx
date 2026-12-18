"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  FileText,
  Filter,
  Layers,
  RefreshCw,
  Search,
  Settings2,
  X,
} from "lucide-react";
import {
  STATUS_REVISAO_LABELS,
  formatCurrencyBRL,
  formatDateBR,
  roundCurrency,
} from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { STATUS_REVISAO, UNIDADE_CATEGORIAS } from "@/types/constants";
import { useSessionUser } from "@/components/AppShell";
import { RoleGuard } from "@/components/RoleGuard";
import { StatusBadge } from "@/components/StatusBadge";
import { ServiceFilterCombobox } from "@/components/plano-trabalho/ServiceFilterCombobox";
import { UnitItemsPanel } from "@/components/plano-trabalho/UnitItemsPanel";
import { useMediaQuery } from "@/hooks/useIsDesktop";
import type {
  PlanoUnidadeItem,
  UnidadesApiResponse,
} from "@/components/plano-trabalho/types";

export interface InitialUnidadesFilters {
  q: string;
  servico: string;
  custeio: string;
  categoria: string;
  contratoGestao: string;
  statusRevisao: string;
}

interface UnidadesPlanoClientProps {
  initialData: UnidadesApiResponse;
  initialFilters: InitialUnidadesFilters;
}

type SortField =
  | "nome"
  | "categoria"
  | "contrato"
  | "totalLinhas"
  | "valorTotalAnualizado"
  | "statusRevisao";
type SortDir = "asc" | "desc";

function buildUnidadesQueryString(filters: InitialUnidadesFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.servico) params.set("servico", filters.servico);
  if (filters.custeio) params.set("custeio", filters.custeio);
  if (filters.categoria) params.set("categoria", filters.categoria);
  if (filters.contratoGestao) {
    params.set("contratoGestao", filters.contratoGestao);
  }
  if (filters.statusRevisao) params.set("statusRevisao", filters.statusRevisao);
  return params.toString();
}

function mergeCategorias(disponiveis?: string[]): string[] {
  if (!Array.isArray(disponiveis) || disponiveis.length === 0) {
    return [...UNIDADE_CATEGORIAS];
  }
  return Array.from(new Set([...UNIDADE_CATEGORIAS, ...disponiveis]));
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
    return <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />;
  }
  return dir === "asc" ? (
    <ArrowUp className="h-3.5 w-3.5 shrink-0 text-blue-700" />
  ) : (
    <ArrowDown className="h-3.5 w-3.5 shrink-0 text-blue-700" />
  );
}

export function UnidadesPlanoClient({
  initialData,
  initialFilters,
}: UnidadesPlanoClientProps) {
  const user = useSessionUser();
  const isDesktop = useMediaQuery("(min-width: 768px)", true);

  const [unidades, setUnidades] = useState<PlanoUnidadeItem[]>(
    initialData.unidades
  );
  const [categoriasDisponiveis, setCategoriasDisponiveis] = useState<string[]>(
    () => mergeCategorias(initialData.categoriasDisponiveis)
  );
  const [servicosDisponiveis, setServicosDisponiveis] = useState<string[]>(
    () => initialData.servicosDisponiveis ?? []
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtros (suporta pré-filtragem via query params do Dashboard Gerencial)
  const [searchInput, setSearchInput] = useState(initialFilters.q);
  const [debouncedQuery, setDebouncedQuery] = useState(initialFilters.q);
  const [servicoFilter, setServicoFilter] = useState(initialFilters.servico);
  const [custeioFilter, setCusteioFilter] = useState(initialFilters.custeio);
  const [categoriaFilter, setCategoriaFilter] = useState(
    initialFilters.categoria
  );
  const [contratoGestaoFilter, setContratoGestaoFilter] = useState(
    initialFilters.contratoGestao
  );
  const [statusRevisaoFilter, setStatusRevisaoFilter] = useState(
    initialFilters.statusRevisao
  );

  // Expansão inline dos itens por unidade
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [onlyMatchingService, setOnlyMatchingService] = useState(true);

  // Ordenação da tabela
  const [sortField, setSortField] = useState<SortField>("nome");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const abortRef = useRef<AbortController | null>(null);
  const lastSyncedKeyRef = useRef<string>(
    buildUnidadesQueryString(initialFilters)
  );

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortField(field);
      setSortDir(
        field === "totalLinhas" || field === "valorTotalAnualizado"
          ? "desc"
          : "asc"
      );
    }
  }

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedQuery) return;
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedQuery]);

  const activeFilters = useMemo<InitialUnidadesFilters>(
    () => ({
      q: debouncedQuery,
      servico: servicoFilter,
      custeio: custeioFilter,
      categoria: categoriaFilter,
      contratoGestao: contratoGestaoFilter,
      statusRevisao: statusRevisaoFilter,
    }),
    [
      debouncedQuery,
      servicoFilter,
      custeioFilter,
      categoriaFilter,
      contratoGestaoFilter,
      statusRevisaoFilter,
    ]
  );

  const loadUnidades = useCallback(async (filtersToLoad: InitialUnidadesFilters) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const qs = buildUnidadesQueryString(filtersToLoad);
      const url = `/api/unidades${qs ? `?${qs}` : ""}`;
      const response = await fetch(url, {
        cache: "no-store",
        signal: controller.signal,
      });
      const payload = (await response
        .json()
        .catch(() => ({}))) as Partial<UnidadesApiResponse> & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          payload.error || "Não foi possível carregar as unidades."
        );
      }

      const list = Array.isArray(payload.unidades) ? payload.unidades : [];
      setUnidades(list);

      if (
        Array.isArray(payload.categoriasDisponiveis) &&
        payload.categoriasDisponiveis.length > 0
      ) {
        setCategoriasDisponiveis(mergeCategorias(payload.categoriasDisponiveis));
      }

      if (Array.isArray(payload.servicosDisponiveis)) {
        setServicosDisponiveis(payload.servicosDisponiveis);
      }

      setExpandedIds(new Set());
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      lastSyncedKeyRef.current = "";
      setError(
        err instanceof Error ? err.message : "Erro ao consultar unidades."
      );
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const nextKey = buildUnidadesQueryString(activeFilters);
    if (nextKey === lastSyncedKeyRef.current) {
      return;
    }
    lastSyncedKeyRef.current = nextKey;
    void loadUnidades(activeFilters);
    return () => {
      abortRef.current?.abort();
    };
  }, [activeFilters, loadUnidades]);

  function handleServicoChange(next: string) {
    const trimmed = next.trim();
    if (!trimmed) {
      setServicoFilter("");
      setExpandedIds(new Set());
      setOnlyMatchingService(true);
      return;
    }
    if (!servicoFilter) {
      setOnlyMatchingService(true);
    }
    setServicoFilter(trimmed);
  }

  function toggleUnitExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const allExpanded =
    unidades.length > 0 && unidades.every((u) => expandedIds.has(u.id));

  function expandAll() {
    setExpandedIds(new Set(unidades.map((u) => u.id)));
  }

  function collapseAll() {
    setExpandedIds(new Set());
  }

  const sortedUnidades = useMemo(() => {
    const mult = sortDir === "asc" ? 1 : -1;
    return [...unidades].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "nome":
          cmp = a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
          break;
        case "categoria":
          cmp = a.categoria.localeCompare(b.categoria, "pt-BR", {
            sensitivity: "base",
          });
          break;
        case "contrato":
          cmp = a.contratoGestao.localeCompare(b.contratoGestao, "pt-BR", {
            numeric: true,
            sensitivity: "base",
          });
          break;
        case "totalLinhas":
          cmp = (Number(a.totalLinhas) || 0) - (Number(b.totalLinhas) || 0);
          break;
        case "valorTotalAnualizado":
          cmp =
            (Number(a.valorTotalAnualizado) || 0) -
            (Number(b.valorTotalAnualizado) || 0);
          break;
        case "statusRevisao": {
          const labelA = a.statusRevisaoMaisRecente
            ? STATUS_REVISAO_LABELS[
                a.statusRevisaoMaisRecente as keyof typeof STATUS_REVISAO_LABELS
              ] ?? a.statusRevisaoMaisRecente
            : "Sem revisão";
          const labelB = b.statusRevisaoMaisRecente
            ? STATUS_REVISAO_LABELS[
                b.statusRevisaoMaisRecente as keyof typeof STATUS_REVISAO_LABELS
              ] ?? b.statusRevisaoMaisRecente
            : "Sem revisão";
          cmp = labelA.localeCompare(labelB, "pt-BR", { sensitivity: "base" });
          break;
        }
      }
      if (cmp !== 0) return cmp * mult;
      return a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
    });
  }, [unidades, sortField, sortDir]);

  const servicoResumo = useMemo(() => {
    if (!servicoFilter) return null;

    let itensCount = 0;
    let regularMensal = 0;
    let investimento = 0;

    for (const u of unidades) {
      for (const l of u.linhas ?? []) {
        if (!l.matchServico) continue;
        itensCount += 1;
        if (l.custeio === "INVESTIMENTO") {
          investimento += Number(l.valorAtual) || 0;
        } else {
          regularMensal += Number(l.valorAtual) || 0;
        }
      }
    }

    const regularMensalRounded = roundCurrency(regularMensal);
    const regularAnualRounded = roundCurrency(regularMensalRounded * 12);
    const investimentoRounded = roundCurrency(investimento);
    const totalVigente = roundCurrency(
      regularMensalRounded + investimentoRounded
    );
    const totalAnualizado = roundCurrency(
      regularAnualRounded + investimentoRounded
    );

    return {
      unidadesCount: unidades.length,
      itensCount,
      regularMensal: regularMensalRounded,
      regularAnual: regularAnualRounded,
      investimento: investimentoRounded,
      totalVigente,
      totalAnualizado,
    };
  }, [servicoFilter, unidades]);

  const hasActiveFilters =
    Boolean(debouncedQuery) ||
    Boolean(servicoFilter) ||
    Boolean(custeioFilter) ||
    Boolean(categoriaFilter) ||
    Boolean(contratoGestaoFilter) ||
    Boolean(statusRevisaoFilter);

  function resetFilters() {
    setSearchInput("");
    setDebouncedQuery("");
    setServicoFilter("");
    setCusteioFilter("");
    setCategoriaFilter("");
    setContratoGestaoFilter("");
    setStatusRevisaoFilter("");
    setExpandedIds(new Set());
    setOnlyMatchingService(true);
  }

  const isDirector = user?.role === "DIRETOR";
  const servicoFilterActive = Boolean(servicoFilter);

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Plano de Trabalho — Unidades
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Consulte as unidades ativas, expanda os itens que compõem cada PDT
            ou filtre por serviço para localizar todas as unidades atendidas.
          </p>
        </div>

        <RoleGuard user={user} allow={canManageUnit}>
          <Link
            href="/cadastro-unidades"
            className={
              isDirector
                ? "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors self-start sm:self-auto"
                : "inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors self-start sm:self-auto"
            }
          >
            <Settings2 className="h-4 w-4" />
            <span>Gerenciar Unidades</span>
          </Link>
        </RoleGuard>
      </div>

      {/* Barra de Busca, Filtro por Serviço e Controles */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Filtro dedicado por Serviço */}
          <div className="md:col-span-5">
            <ServiceFilterCombobox
              services={servicosDisponiveis}
              value={servicoFilter}
              onChange={handleServicoChange}
            />
          </div>

          {/* Busca geral */}
          <div className="md:col-span-3 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar unidade, contrato ou fornecedor..."
              aria-label="Buscar unidade"
              className="w-full rounded-lg border border-slate-300 bg-slate-50/70 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                aria-label="Limpar pesquisa"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          {/* Categoria */}
          <div className="md:col-span-2">
            <select
              value={categoriaFilter}
              onChange={(e) => setCategoriaFilter(e.target.value)}
              aria-label="Filtrar por categoria"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="">Todas as categorias</option>
              {categoriasDisponiveis.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Status Revisão */}
          <div className="md:col-span-2">
            <select
              value={statusRevisaoFilter}
              onChange={(e) => setStatusRevisaoFilter(e.target.value)}
              aria-label="Filtrar por status da revisão mais recente"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="">Todas as revisões</option>
              <option value="SEM_REVISAO">Sem revisão</option>
              {STATUS_REVISAO.map((status) => (
                <option key={status} value={status}>
                  {STATUS_REVISAO_LABELS[status]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Toolbar de Ações e Resumo */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={expandAll}
                disabled={loading || unidades.length === 0 || allExpanded}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-300 disabled:hover:bg-white disabled:hover:text-slate-700"
              >
                <ChevronsDown className="h-3.5 w-3.5" />
                <span>Expandir tudo</span>
              </button>
              <button
                type="button"
                onClick={collapseAll}
                disabled={loading || expandedIds.size === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-300 disabled:hover:bg-white disabled:hover:text-slate-700"
              >
                <ChevronsUp className="h-3.5 w-3.5" />
                <span>Recolher tudo</span>
              </button>
            </div>

            <div
              role="group"
              aria-label="Filtrar por tipo de custeio"
              className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50 p-0.5 shadow-2xs"
            >
              {(
                [
                  { value: "", label: "Todos" },
                  { value: "REGULAR", label: "Regular" },
                  { value: "INVESTIMENTO", label: "Investimento" },
                ] as const
              ).map((option) => {
                const selected = custeioFilter === option.value;
                return (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCusteioFilter(option.value)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      selected
                        ? option.value === "INVESTIMENTO"
                          ? "bg-amber-600 text-white shadow-2xs"
                          : "bg-blue-700 text-white shadow-2xs"
                        : "text-slate-600 hover:bg-white hover:text-slate-900"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {contratoGestaoFilter ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-indigo-900 font-medium">
                <FileText className="h-3.5 w-3.5 text-indigo-600" />
                <span>
                  Contrato de Gestão:{" "}
                  <strong className="font-semibold">
                    {contratoGestaoFilter}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setContratoGestaoFilter("")}
                  className="rounded p-0.5 text-indigo-600 hover:bg-indigo-100 hover:text-indigo-900"
                  aria-label="Remover filtro de contrato de gestão"
                  title="Remover filtro de contrato"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ) : null}

            {servicoFilterActive ? (
              <label className="inline-flex items-center gap-2 cursor-pointer select-none rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-blue-900 font-medium">
                <input
                  type="checkbox"
                  checked={onlyMatchingService}
                  onChange={(e) => setOnlyMatchingService(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-blue-300 text-blue-700 focus:ring-blue-700"
                />
                <span>Mostrar somente itens do serviço filtrado</span>
              </label>
            ) : null}

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                <Filter className="h-3.5 w-3.5" />
                Limpar filtros
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Banner Resumo do Serviço Filtrado */}
      {servicoFilterActive && servicoResumo && !loading ? (
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm text-blue-950 shadow-2xs">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                  Serviço filtrado
                </span>
                <span className="font-bold text-slate-900 break-words">
                  {servicoFilter}
                </span>
                {custeioFilter ? (
                  <StatusBadge
                    kind="custeio"
                    value={custeioFilter}
                    label={
                      custeioFilter === "REGULAR" ? "Regular" : "Investimento"
                    }
                  />
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-blue-900 tabular-nums">
                <span>
                  <strong>{servicoResumo.unidadesCount}</strong>{" "}
                  {servicoResumo.unidadesCount === 1
                    ? "unidade possui"
                    : "unidades possuem"}{" "}
                  este serviço ({servicoResumo.itensCount}{" "}
                  {servicoResumo.itensCount === 1 ? "item" : "itens"})
                </span>
                <span className="text-blue-300">·</span>
                <span>
                  Total do serviço filtrado (Anualizado):{" "}
                  <strong className="text-slate-900">
                    {formatCurrencyBRL(servicoResumo.totalAnualizado)}
                  </strong>
                </span>
                {servicoResumo.regularMensal > 0 ? (
                  <>
                    <span className="text-blue-300">·</span>
                    <span>
                      Regular:{" "}
                      <strong>
                        {formatCurrencyBRL(servicoResumo.regularMensal)}/mês
                      </strong>{" "}
                      ({formatCurrencyBRL(servicoResumo.regularAnual)}/ano)
                    </span>
                  </>
                ) : null}
                {servicoResumo.investimento > 0 ? (
                  <>
                    <span className="text-blue-300">·</span>
                    <span>
                      Investimento:{" "}
                      <strong>
                        {formatCurrencyBRL(servicoResumo.investimento)}
                      </strong>
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleServicoChange("")}
            className="inline-flex shrink-0 items-center gap-1.5 self-start sm:self-center rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100/60 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            <span>Limpar serviço</span>
          </button>
        </section>
      ) : null}

      {/* Erro */}
      {error ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadUnidades(activeFilters)}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Recarregar
          </button>
        </div>
      ) : null}

      {/* Conteúdo vazio / carregando */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
          Carregando unidades do Plano de Trabalho...
        </div>
      ) : unidades.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Building2 className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Nenhuma unidade encontrada
          </p>
          <p className="text-xs text-slate-500">
            Ajuste os filtros ou o serviço selecionado para visualizar outras
            unidades ativas.
          </p>
        </div>
      ) : (
        isDesktop ? (
          /* Tabela Desktop com Accordion Inline */
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50/90 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === "nome"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-4 py-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("nome")}
                        className={`inline-flex items-center gap-1.5 uppercase tracking-wide transition-colors hover:text-blue-700 ${
                          sortField === "nome" ? "text-blue-700" : ""
                        }`}
                      >
                        <span>Unidade</span>
                        <SortIcon
                          field="nome"
                          activeField={sortField}
                          dir={sortDir}
                        />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === "categoria"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-4 py-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("categoria")}
                        className={`inline-flex items-center gap-1.5 uppercase tracking-wide transition-colors hover:text-blue-700 ${
                          sortField === "categoria" ? "text-blue-700" : ""
                        }`}
                      >
                        <span>Categoria</span>
                        <SortIcon
                          field="categoria"
                          activeField={sortField}
                          dir={sortDir}
                        />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === "contrato"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-4 py-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("contrato")}
                        className={`inline-flex items-center gap-1.5 text-left uppercase tracking-wide transition-colors hover:text-blue-700 ${
                          sortField === "contrato" ? "text-blue-700" : ""
                        }`}
                      >
                        <span>Contrato / Aditivo / Vigência</span>
                        <SortIcon
                          field="contrato"
                          activeField={sortField}
                          dir={sortDir}
                        />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === "totalLinhas"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-4 py-3.5 text-center"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("totalLinhas")}
                        className={`inline-flex items-center justify-center gap-1.5 uppercase tracking-wide transition-colors hover:text-blue-700 ${
                          sortField === "totalLinhas" ? "text-blue-700" : ""
                        }`}
                      >
                        <span>Itens do PDT</span>
                        <SortIcon
                          field="totalLinhas"
                          activeField={sortField}
                          dir={sortDir}
                        />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === "valorTotalAnualizado"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-4 py-3.5 text-right"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("valorTotalAnualizado")}
                        className={`inline-flex w-full items-center justify-end gap-1.5 uppercase tracking-wide transition-colors hover:text-blue-700 ${
                          sortField === "valorTotalAnualizado"
                            ? "text-blue-700"
                            : ""
                        }`}
                      >
                        <span>Valor Anualizado</span>
                        <SortIcon
                          field="valorTotalAnualizado"
                          activeField={sortField}
                          dir={sortDir}
                        />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === "statusRevisao"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-4 py-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("statusRevisao")}
                        className={`inline-flex items-center gap-1.5 uppercase tracking-wide transition-colors hover:text-blue-700 ${
                          sortField === "statusRevisao" ? "text-blue-700" : ""
                        }`}
                      >
                        <span>Última Revisão</span>
                        <SortIcon
                          field="statusRevisao"
                          activeField={sortField}
                          dir={sortDir}
                        />
                      </button>
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Ação
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {sortedUnidades.map((u) => {
                    const isExpanded = expandedIds.has(u.id);
                    const matchCount = u.linhasMatchCount ?? 0;

                    return (
                      <Fragment key={u.id}>
                        <tr
                          className={`transition-colors ${
                            isExpanded
                              ? "bg-slate-50/90"
                              : "hover:bg-slate-50/70"
                          }`}
                        >
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex items-start gap-2">
                              <button
                                type="button"
                                onClick={() => toggleUnitExpanded(u.id)}
                                aria-expanded={isExpanded}
                                aria-label={
                                  isExpanded
                                    ? `Recolher itens de ${u.nome}`
                                    : `Expandir itens de ${u.nome}`
                                }
                                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                  isExpanded
                                    ? "border-blue-300 bg-blue-50 text-blue-700"
                                    : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800"
                                }`}
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-4 w-4" />
                                ) : (
                                  <ChevronRight className="h-4 w-4" />
                                )}
                              </button>

                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900">
                                  <Link
                                    href={`/unidades/${u.id}`}
                                    prefetch={false}
                                    className="hover:text-blue-700 hover:underline"
                                  >
                                    {u.nome}
                                  </Link>
                                </div>
                                {servicoFilterActive && matchCount > 0 ? (
                                  <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                                    <span>
                                      {matchCount}{" "}
                                      {matchCount === 1
                                        ? "item do serviço"
                                        : "itens do serviço"}
                                    </span>
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top text-xs text-slate-600">
                            {u.categoria}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <div className="font-medium text-slate-800">
                              {u.contratoGestao}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {u.aditivoAtual} · Vigência{" "}
                              {formatDateBR(u.vigenciaContratoGestao)}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top text-center">
                            <button
                              type="button"
                              onClick={() => toggleUnitExpanded(u.id)}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                                isExpanded
                                  ? "border-blue-300 bg-blue-50 text-blue-800"
                                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                              }`}
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {u.totalLinhas}{" "}
                                {u.totalLinhas === 1 ? "item" : "itens"}
                              </span>
                            </button>
                          </td>

                          <td className="px-4 py-3.5 align-top text-right tabular-nums">
                            <div className="font-bold text-slate-900">
                              {formatCurrencyBRL(u.valorTotalAnualizado)}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              Reg. {formatCurrencyBRL(u.valorRegular)}/mês
                              {u.valorInvestimento > 0
                                ? ` · Inv. ${formatCurrencyBRL(u.valorInvestimento)}`
                                : ""}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <StatusBadge
                              kind="statusRevisao"
                              value={u.statusRevisaoMaisRecente}
                              fallbackLabel="Sem revisão"
                            />
                            {u.ultimaRevisaoTitulo ? (
                              <div className="mt-1 max-w-[180px] truncate text-[11px] text-slate-500">
                                {u.ultimaRevisaoTitulo}
                              </div>
                            ) : null}
                          </td>

                          <td className="px-4 py-3.5 align-top text-right">
                            <Link
                              href={`/unidades/${u.id}`}
                              prefetch={false}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors whitespace-nowrap"
                            >
                              <span>Ver Detalhes</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>

                        {isExpanded ? (
                          <tr className="bg-slate-50/70">
                            <td colSpan={7} className="px-4 pb-4 pt-2">
                              <UnitItemsPanel
                                unidade={u}
                                servicoFilterActive={servicoFilterActive}
                                onlyMatchingService={onlyMatchingService}
                              />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Cards Mobile com Seção Expansível */
          <div className="space-y-3">
            {sortedUnidades.map((u) => {
              const isExpanded = expandedIds.has(u.id);
              const matchCount = u.linhasMatchCount ?? 0;

              return (
                <div
                  key={u.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 leading-snug">
                        <Link
                          href={`/unidades/${u.id}`}
                          prefetch={false}
                          className="hover:text-blue-700 hover:underline"
                        >
                          {u.nome}
                        </Link>
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {u.categoria}
                      </p>
                      {servicoFilterActive && matchCount > 0 ? (
                        <span className="mt-1 inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                          {matchCount}{" "}
                          {matchCount === 1
                            ? "item do serviço"
                            : "itens do serviço"}
                        </span>
                      ) : null}
                    </div>
                    <StatusBadge
                      kind="statusRevisao"
                      value={u.statusRevisaoMaisRecente}
                      fallbackLabel="Sem revisão"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                    <div>
                      <div className="text-slate-500">Contrato / Aditivo</div>
                      <div className="font-semibold text-slate-800">
                        {u.contratoGestao} · {u.aditivoAtual}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Vigência</div>
                      <div className="font-semibold text-slate-800 tabular-nums">
                        {formatDateBR(u.vigenciaContratoGestao)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Regular (Mensal)</div>
                      <div className="font-semibold text-slate-800 tabular-nums">
                        {formatCurrencyBRL(u.valorRegular)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Total Anualizado</div>
                      <div className="font-bold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(u.valorTotalAnualizado)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => toggleUnitExpanded(u.id)}
                      aria-expanded={isExpanded}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        isExpanded
                          ? "border-blue-300 bg-blue-50 text-blue-800"
                          : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isExpanded
                          ? "Ocultar itens"
                          : `Ver ${u.totalLinhas} ${
                              u.totalLinhas === 1 ? "item" : "itens"
                            }`}
                      </span>
                    </button>

                    <Link
                      href={`/unidades/${u.id}`}
                      prefetch={false}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <span>Ver Detalhes</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {isExpanded ? (
                    <div className="border-t border-slate-100 pt-3">
                      <UnitItemsPanel
                        unidade={u}
                        servicoFilterActive={servicoFilterActive}
                        onlyMatchingService={onlyMatchingService}
                        compact
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
