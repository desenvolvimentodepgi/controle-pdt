"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  FileText,
  Filter,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { formatCurrencyBRL, formatDateBR, normalizeSearchText } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { UNIDADE_CATEGORIAS } from "@/types/constants";
import { useSessionUser } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import { useMediaQuery } from "@/hooks/useIsDesktop";

const UnidadeFormModal = dynamic(
  () =>
    import("@/components/cadastro-unidades/UnidadeFormModal").then(
      (mod) => mod.UnidadeFormModal
    ),
  { ssr: false }
);
import {
  isUnidadeAtiva,
  type CadastroUnidadeItem,
  type CadastroUnidadesResponse,
} from "@/components/cadastro-unidades/types";

type StatusFilter = "TODAS" | "ATIVAS" | "INATIVAS";

interface CadastroUnidadesClientProps {
  initialData: CadastroUnidadesResponse | null;
}

export function CadastroUnidadesClient({
  initialData,
}: CadastroUnidadesClientProps) {
  const user = useSessionUser();
  const isAllowed = canManageUnit(user);

  const [unidades, setUnidades] = useState<CadastroUnidadeItem[]>(
    () => initialData?.unidades ?? []
  );
  const [contratosDisponiveis, setContratosDisponiveis] = useState<string[]>(
    () => initialData?.contratosGestaoDisponiveis ?? []
  );
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isDesktop = useMediaQuery("(min-width: 1024px)", true);

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [tipoFilter, setTipoFilter] = useState("TODOS");

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearchQuery("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("TODAS");
  const [contratoFilter, setContratoFilter] = useState("TODOS");

  // Modal criar/editar
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingUnidade, setEditingUnidade] =
    useState<CadastroUnidadeItem | null>(null);

  // Modal confirmação de toggle Ativo (Sim / Não)
  const [toggleTarget, setToggleTarget] = useState<CadastroUnidadeItem | null>(
    null
  );
  const [toggleLoading, setToggleLoading] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const loadUnidades = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!isAllowed) return;
      const silent = options?.silent ?? false;

      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const response = await fetch("/api/unidades?incluirInativas=true&resumo=1", {
          cache: "no-store",
        });

        const payload = (await response
          .json()
          .catch(() => ({}))) as Partial<CadastroUnidadesResponse> & {
          error?: string;
        };

        if (!response.ok) {
          throw new Error(
            payload.error || "Não foi possível carregar o cadastro de unidades."
          );
        }

        const list = Array.isArray(payload.unidades) ? payload.unidades : [];
        setUnidades(list);

        if (Array.isArray(payload.contratosGestaoDisponiveis)) {
          setContratosDisponiveis(payload.contratosGestaoDisponiveis);
        } else {
          const uniqueContracts = Array.from(
            new Set(list.map((u) => u.contratoGestao).filter(Boolean))
          ).sort((a, b) => a.localeCompare(b, "pt-BR"));
          setContratosDisponiveis(uniqueContracts);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Erro de conexão ao carregar as unidades."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAllowed]
  );

  const stats = useMemo(() => {
    let ativas = 0;
    let inativas = 0;
    let totalLinhas = 0;
    const contratosSet = new Set<string>();

    for (const u of unidades) {
      if (isUnidadeAtiva(u)) {
        ativas += 1;
      } else {
        inativas += 1;
      }
      totalLinhas += u.totalLinhas || 0;
      if (u.contratoGestao) {
        contratosSet.add(u.contratoGestao);
      }
    }

    return {
      total: unidades.length,
      ativas,
      inativas,
      totalLinhas,
      totalContratos: contratosSet.size,
    };
  }, [unidades]);

  const filteredUnidades = useMemo(() => {
    const q = normalizeSearchText(debouncedSearchQuery);

    return unidades.filter((u) => {
      const ativa = isUnidadeAtiva(u);

      if (statusFilter === "ATIVAS" && !ativa) return false;
      if (statusFilter === "INATIVAS" && ativa) return false;

      if (tipoFilter !== "TODOS" && u.categoria !== tipoFilter) {
        return false;
      }

      if (contratoFilter !== "TODOS" && u.contratoGestao !== contratoFilter) {
        return false;
      }

      if (q) {
        const matches =
          normalizeSearchText(u.nome).includes(q) ||
          normalizeSearchText(u.contratoGestao).includes(q) ||
          normalizeSearchText(u.aditivoAtual).includes(q) ||
          normalizeSearchText(u.categoria).includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [unidades, debouncedSearchQuery, tipoFilter, statusFilter, contratoFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    tipoFilter !== "TODOS" ||
    statusFilter !== "TODAS" ||
    contratoFilter !== "TODOS";

  function clearFilters() {
    setSearchQuery("");
    setTipoFilter("TODOS");
    setStatusFilter("TODAS");
    setContratoFilter("TODOS");
  }

  function openCreateModal() {
    setEditingUnidade(null);
    setFormModalOpen(true);
  }

  function openEditModal(unidade: CadastroUnidadeItem) {
    setEditingUnidade(unidade);
    setFormModalOpen(true);
  }

  function requestToggleAtivo(unidade: CadastroUnidadeItem) {
    setToggleError(null);
    setToggleTarget(unidade);
  }

  async function handleConfirmToggleAtivo() {
    if (!toggleTarget || toggleLoading) return;

    const currentlyActive = isUnidadeAtiva(toggleTarget);
    const nextAtiva = !currentlyActive;

    setToggleLoading(true);
    setToggleError(null);

    try {
      const response = await fetch(`/api/unidades/${toggleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativa: nextAtiva }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setToggleError(
          payload.error ||
            (nextAtiva
              ? "Não foi possível ativar a unidade."
              : "Não foi possível inativar a unidade.")
        );
        return;
      }

      const targetName = toggleTarget.nome;
      setToggleTarget(null);
      setFeedback(
        nextAtiva
          ? `Unidade "${targetName}" marcada como Ativa (Sim) e visível em todo o sistema.`
          : `Unidade "${targetName}" marcada como Inativa (Não) e oculta nas demais páginas.`
      );
      await loadUnidades({ silent: true });
    } catch {
      setToggleError("Erro de conexão ao alterar o status da unidade.");
    } finally {
      setToggleLoading(false);
    }
  }

  // Controle de acesso: somente ANALISTA e DIRETOR
  if (!isAllowed) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <div className="rounded-2xl border border-rose-200 bg-white p-6 sm:p-8 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-rose-600">
              Erro 403 — Acesso Restrito
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              Acesso Restrito ao Cadastro de Unidades
            </h1>
            <p className="text-sm text-slate-600">
              O gerenciamento cadastral de unidades de saúde (criação, edição e
              ativação/inativação) é permitido apenas para usuários com perfil{" "}
              <strong>Analista</strong> ou{" "}
              <strong>Diretor</strong>.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              Voltar ao Painel Inicial
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-700">
              <Building2 className="h-3 w-3" />
              Módulo Cadastral
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Cadastro de Unidades
          </h1>
          <p className="text-sm text-slate-600">
            Cadastre, edite e controle a visibilidade (Ativo: Sim / Não) de
            todas as unidades de saúde vinculadas aos Planos de Trabalho.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadUnidades({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Unidade</span>
          </button>
        </div>
      </div>

      {/* Feedback de sucesso */}
      {feedback ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span className="font-medium">{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* KPIs de resumo */}
      <section
        aria-label="Resumo do cadastro de unidades"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Cadastradas
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? "—" : stats.total}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {loading
              ? "Carregando base..."
              : `${stats.totalLinhas} linhas de PDT vinculadas`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Unidades Ativas
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {loading ? "—" : stats.ativas}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Ativo = Sim (visíveis em todo o sistema)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Unidades Inativas
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <EyeOff className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? "—" : stats.inativas}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Ativo = Não (ocultas nas demais páginas)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Contratos de Gestão
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <FileText className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? "—" : stats.totalContratos}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Contratos distintos cadastrados
          </p>
        </div>
      </section>

      {/* Barra de Filtros */}
      <section
        aria-label="Filtros do cadastro de unidades"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
          {/* Busca */}
          <div className="xl:col-span-4 space-y-1">
            <label
              htmlFor="filtro-cadastro-busca"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Buscar Unidade, Contrato ou Aditivo
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="filtro-cadastro-busca"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Digite nome, contrato ou aditivo..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                  aria-label="Limpar busca"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {/* Tipo da Unidade */}
          <div className="xl:col-span-3 space-y-1">
            <label
              htmlFor="filtro-cadastro-tipo"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Tipo da Unidade
            </label>
            <select
              id="filtro-cadastro-tipo"
              value={tipoFilter}
              onChange={(e) => setTipoFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="TODOS">Todos os tipos (7)</option>
              {UNIDADE_CATEGORIAS.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>
          </div>

          {/* Status (Ativo) */}
          <div className="xl:col-span-2 space-y-1">
            <label
              htmlFor="filtro-cadastro-status"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Status (Ativo)
            </label>
            <select
              id="filtro-cadastro-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="TODAS">Todas</option>
              <option value="ATIVAS">Ativas (Sim)</option>
              <option value="INATIVAS">Inativas (Não)</option>
            </select>
          </div>

          {/* Contrato */}
          <div className="xl:col-span-3 space-y-1">
            <label
              htmlFor="filtro-cadastro-contrato"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Contrato de Gestão
            </label>
            <select
              id="filtro-cadastro-contrato"
              value={contratoFilter}
              onChange={(e) => setContratoFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="TODOS">Todos os contratos</option>
              {contratosDisponiveis.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <div className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Exibindo{" "}
              <strong className="font-semibold text-slate-900 tabular-nums">
                {filteredUnidades.length}
              </strong>{" "}
              de{" "}
              <strong className="font-semibold text-slate-900 tabular-nums">
                {unidades.length}
              </strong>{" "}
              unidades cadastradas
            </span>
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800 hover:underline"
            >
              <X className="h-3.5 w-3.5" />
              <span>Limpar filtros</span>
            </button>
          ) : null}
        </div>
      </section>

      {/* Conteúdo Principal: Erro / Loading / Vazio / Tabela + Cards */}
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-7 w-7 text-rose-600" />
          <div className="text-sm font-semibold text-rose-900">{error}</div>
          <button
            type="button"
            onClick={() => void loadUnidades()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 animate-pulse rounded-lg bg-slate-100"
            />
          ))}
        </div>
      ) : filteredUnidades.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs space-y-3">
          <Building2 className="mx-auto h-9 w-9 text-slate-300" />
          <div className="text-base font-semibold text-slate-900">
            Nenhuma unidade encontrada
          </div>
          <p className="mx-auto max-w-md text-sm text-slate-500">
            {hasActiveFilters
              ? "Nenhuma unidade corresponde aos filtros selecionados. Limpe os filtros ou ajuste sua busca."
              : "Ainda não há unidades cadastradas no sistema."}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Limpar filtros
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              <span>Cadastrar primeira unidade</span>
            </button>
          )}
        </div>
      ) : (
        isDesktop ? (
          /* Tabela Desktop */
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Unidade
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Tipo da Unidade
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Contrato / Aditivo
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Vigência
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      PDT / Anualizado
                    </th>
                    <th scope="col" className="px-4 py-3 text-center">
                      Ativo
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUnidades.map((u) => {
                    const ativa = isUnidadeAtiva(u);
                    return (
                      <tr
                        key={u.id}
                        className={`transition-colors ${
                          ativa
                            ? "hover:bg-slate-50/80"
                            : "bg-slate-50/70 text-slate-500 hover:bg-slate-100/70"
                        }`}
                      >
                        <td className="px-4 py-3.5 max-w-[280px]">
                          <div className="font-semibold text-slate-900 leading-snug break-words">
                            {u.nome}
                          </div>
                          {!ativa && u.archivedAt ? (
                            <div className="mt-0.5 text-[11px] text-amber-700">
                              Inativada em {formatDateBR(u.archivedAt)}
                            </div>
                          ) : null}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {u.categoria}
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-900">
                            {u.contratoGestao}
                          </div>
                          <div className="text-xs text-slate-500">
                            {u.aditivoAtual}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap tabular-nums text-slate-700">
                          {formatDateBR(u.vigenciaContratoGestao)}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="font-semibold text-slate-900 tabular-nums">
                            {formatCurrencyBRL(u.valorTotalAnualizado)}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {u.totalLinhas}{" "}
                            {u.totalLinhas === 1 ? "linha" : "linhas"}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap text-center">
                          <button
                            type="button"
                            onClick={() => requestToggleAtivo(u)}
                            title={
                              ativa
                                ? "Clique para marcar como Inativa (Não)"
                                : "Clique para marcar como Ativa (Sim)"
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                              ativa
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                ativa ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                            <span>{ativa ? "Sim" : "Não"}</span>
                          </button>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Editar</span>
                            </button>
                            <Link
                              href={`/unidades/${u.id}`}
                              prefetch={false}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
                            >
                              <span>Ver PDT</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Cards Mobile / Tablet */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredUnidades.map((u) => {
              const ativa = isUnidadeAtiva(u);
              return (
                <article
                  key={u.id}
                  className={`rounded-xl border p-4 shadow-xs space-y-3 ${
                    ativa
                      ? "border-slate-200 bg-white"
                      : "border-amber-200/80 bg-slate-50/80"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {u.categoria}
                      </span>
                      <h2 className="text-sm font-bold text-slate-900 leading-snug break-words">
                        {u.nome}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => requestToggleAtivo(u)}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        ativa
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          ativa ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      />
                      <span>Ativo: {ativa ? "Sim" : "Não"}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Contrato
                      </div>
                      <div className="font-semibold text-slate-800 truncate">
                        {u.contratoGestao}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Aditivo
                      </div>
                      <div className="font-medium text-slate-700 truncate">
                        {u.aditivoAtual}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Vigência
                      </div>
                      <div className="inline-flex items-center gap-1 font-medium text-slate-700 tabular-nums">
                        <Calendar className="h-3 w-3 text-slate-400" />
                        {formatDateBR(u.vigenciaContratoGestao)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        PDT / Anualizado
                      </div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(u.valorTotalAnualizado)}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                        <Layers className="h-3 w-3 text-slate-400" />
                        {u.totalLinhas}{" "}
                        {u.totalLinhas === 1 ? "linha" : "linhas"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    <Link
                      href={`/unidades/${u.id}`}
                      prefetch={false}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <span>Ver PDT</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      {/* Modal Criar / Editar Unidade */}
      {formModalOpen ? (
        <UnidadeFormModal
          open
          unidade={editingUnidade}
          contratosSugeridos={contratosDisponiveis}
          onClose={() => setFormModalOpen(false)}
          onSaved={async (msg) => {
            setFeedback(msg);
            await loadUnidades({ silent: true });
          }}
        />
      ) : null}

      {/* Modal Confirmação Ativo Sim / Não */}
      {toggleTarget ? (
        <ConfirmModal
          open
          title={
            isUnidadeAtiva(toggleTarget)
              ? "Inativar Unidade (Ativo = Não)?"
              : "Reativar Unidade (Ativo = Sim)?"
          }
          description={
            isUnidadeAtiva(toggleTarget) ? (
              <div className="space-y-2">
                <p>
                  Deseja alterar o status da unidade{" "}
                  <strong className="text-slate-900">
                    {toggleTarget.nome}
                  </strong>{" "}
                  para <strong>Ativo = Não</strong>?
                </p>
                <p className="text-xs text-slate-500">
                  Enquanto inativa, a unidade ficará oculta no Painel Inicial,
                  no Plano de Trabalho e nas Revisões. Suas{" "}
                  <strong>{toggleTarget.totalLinhas}</strong>{" "}
                  {toggleTarget.totalLinhas === 1
                    ? "linha vinculada"
                    : "linhas vinculadas"}{" "}
                  permanecerão preservadas e a unidade poderá ser reativada a
                  qualquer momento neste módulo.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p>
                  Deseja alterar o status da unidade{" "}
                  <strong className="text-slate-900">
                    {toggleTarget.nome}
                  </strong>{" "}
                  para <strong>Ativo = Sim</strong>?
                </p>
                <p className="text-xs text-slate-500">
                  A unidade voltará a ser exibida normalmente no Painel Inicial,
                  no Plano de Trabalho e nas Revisões.
                </p>
              </div>
            )
          }
          confirmLabel={
            isUnidadeAtiva(toggleTarget)
              ? "Confirmar Inativação (Não)"
              : "Confirmar Reativação (Sim)"
          }
          variant={isUnidadeAtiva(toggleTarget) ? "warning" : "primary"}
          loading={toggleLoading}
          error={toggleError}
          onCancel={() => {
            if (!toggleLoading) {
              setToggleTarget(null);
              setToggleError(null);
            }
          }}
          onConfirm={handleConfirmToggleAtivo}
        />
      ) : null}
    </div>
  );
}
