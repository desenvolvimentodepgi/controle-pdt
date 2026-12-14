"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileEdit,
  FilePlus2,
  FileSpreadsheet,
  Filter,
  GitCompare,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  STATUS_REVISAO_LABELS,
  formatCurrencyBRL,
  formatDateBR,
} from "@/lib/format";
import { STATUS_REVISAO, type StatusRevisao } from "@/types/domain";
import { canStartRevision, isRevisaoSetor } from "@/lib/permissions";
import { useSessionUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { type RevisaoListaItem, formatDeltaBRL } from "@/components/revisao/types";
import type { RevisoesListData } from "@/lib/data/revisoes";

const KPI_CARDS: Array<{
  status: StatusRevisao;
  label: string;
  icon: typeof FileEdit;
  iconClass: string;
  activeRing: string;
}> = [
  {
    status: "EM_ELABORACAO",
    label: "Em Elaboração",
    icon: FileEdit,
    iconClass: "bg-slate-100 text-slate-700",
    activeRing: "border-slate-500 ring-2 ring-slate-300/70",
  },
  {
    status: "DEVOLVIDA_SETOR",
    label: "Devolvida ao Setor",
    icon: RotateCcw,
    iconClass: "bg-orange-50 text-orange-700",
    activeRing: "border-orange-500 ring-2 ring-orange-200",
  },
  {
    status: "AGUARDANDO_RESPOSTA",
    label: "Aguardando Resposta",
    icon: Clock,
    iconClass: "bg-amber-50 text-amber-700",
    activeRing: "border-amber-500 ring-2 ring-amber-200",
  },
  {
    status: "EM_COMPARACAO",
    label: "Em Comparação",
    icon: GitCompare,
    iconClass: "bg-sky-50 text-sky-700",
    activeRing: "border-sky-500 ring-2 ring-sky-200",
  },
  {
    status: "CONCLUIDA",
    label: "Concluída",
    icon: CheckCircle2,
    iconClass: "bg-emerald-50 text-emerald-700",
    activeRing: "border-emerald-500 ring-2 ring-emerald-200",
  },
];

function countByStatus(list: RevisaoListaItem[]): Record<StatusRevisao, number> {
  const counts: Record<StatusRevisao, number> = {
    EM_ELABORACAO: 0,
    DEVOLVIDA_SETOR: 0,
    AGUARDANDO_RESPOSTA: 0,
    EM_COMPARACAO: 0,
    CONCLUIDA: 0,
  };
  for (const rev of list) {
    if (rev.statusRevisao in counts) {
      counts[rev.statusRevisao] += 1;
    }
  }
  return counts;
}

function formatUnidadesPreview(unidades: Array<{ id: string; nome: string }>): string {
  if (unidades.length === 0) return "Nenhuma unidade vinculada ainda";
  if (unidades.length <= 2) return unidades.map((u) => u.nome).join(", ");
  return `${unidades[0].nome}, ${unidades[1].nome} +${unidades.length - 2}`;
}

export interface RevisoesListClientProps {
  initialData: RevisoesListData;
  initialKpiSource?: RevisaoListaItem[];
  initialFilters?: {
    status?: string;
    contratoGestao?: string;
    q?: string;
  };
}

export function RevisoesListClient({
  initialData,
  initialKpiSource,
  initialFilters,
}: RevisoesListClientProps) {
  const user = useSessionUser();
  const allowStartRevision = canStartRevision(user);
  const setorView = isRevisaoSetor(user);

  const visibleKpiCards = setorView
    ? KPI_CARDS.filter(
        (card) =>
          card.status === "EM_ELABORACAO" || card.status === "DEVOLVIDA_SETOR"
      )
    : KPI_CARDS;
  const visibleStatusOptions = setorView
    ? (["EM_ELABORACAO", "DEVOLVIDA_SETOR"] as const)
    : STATUS_REVISAO;

  const initialStatus = initialFilters?.status ?? "";
  const initialContrato = initialFilters?.contratoGestao ?? "";
  const initialQuery = initialFilters?.q ?? "";

  const [revisoes, setRevisoes] = useState<RevisaoListaItem[]>(initialData.revisoes);
  const [kpiCounts, setKpiCounts] = useState<Record<StatusRevisao, number>>(() =>
    countByStatus(initialKpiSource ?? initialData.revisoes)
  );
  const [contratosDisponiveis, setContratosDisponiveis] = useState<string[]>(
    initialData.contratosDisponiveis
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [contratoFilter, setContratoFilter] = useState(initialContrato);

  const lastLoadedKeyRef = useRef(
    JSON.stringify({
      q: initialQuery.trim(),
      status: initialStatus,
      contrato: initialContrato,
    })
  );

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedQuery) return;
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedQuery]);

  const loadRevisoes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const baseParams = new URLSearchParams();
      if (debouncedQuery) baseParams.set("q", debouncedQuery);
      if (contratoFilter) baseParams.set("contratoGestao", contratoFilter);

      const listParams = new URLSearchParams(baseParams);
      if (statusFilter) listParams.set("status", statusFilter);

      const listUrl = `/api/revisoes${
        listParams.toString() ? `?${listParams.toString()}` : ""
      }`;

      if (!statusFilter) {
        const res = await fetch(listUrl, { cache: "no-store" });
        const payload = (await res.json().catch(() => ({}))) as Partial<RevisoesListData> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(payload.error || "Não foi possível carregar as revisões.");
        }
        const rows = Array.isArray(payload.revisoes) ? payload.revisoes : [];
        setRevisoes(rows);
        setKpiCounts(countByStatus(rows));
        if (Array.isArray(payload.contratosDisponiveis)) {
          setContratosDisponiveis(payload.contratosDisponiveis);
        }
      } else {
        const kpiUrl = `/api/revisoes${
          baseParams.toString() ? `?${baseParams.toString()}` : ""
        }`;
        const [listRes, kpiRes] = await Promise.all([
          fetch(listUrl, { cache: "no-store" }),
          fetch(kpiUrl, { cache: "no-store" }),
        ]);

        const listPayload = (await listRes.json().catch(() => ({}))) as Partial<RevisoesListData> & {
          error?: string;
        };
        if (!listRes.ok) {
          throw new Error(listPayload.error || "Não foi possível carregar as revisões.");
        }
        const rows = Array.isArray(listPayload.revisoes) ? listPayload.revisoes : [];
        setRevisoes(rows);
        if (Array.isArray(listPayload.contratosDisponiveis)) {
          setContratosDisponiveis(listPayload.contratosDisponiveis);
        }

        if (kpiRes.ok) {
          const kpiPayload = (await kpiRes.json().catch(() => ({}))) as Partial<RevisoesListData>;
          const allRows = Array.isArray(kpiPayload.revisoes) ? kpiPayload.revisoes : [];
          setKpiCounts(countByStatus(allRows));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar revisões.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, statusFilter, contratoFilter]);

  useEffect(() => {
    const currentKey = JSON.stringify({
      q: debouncedQuery,
      status: statusFilter,
      contrato: contratoFilter,
    });
    if (lastLoadedKeyRef.current === currentKey) {
      return;
    }
    lastLoadedKeyRef.current = currentKey;
    void loadRevisoes();
  }, [debouncedQuery, statusFilter, contratoFilter, loadRevisoes]);

  const hasActiveFilters =
    Boolean(debouncedQuery) ||
    Boolean(statusFilter) ||
    Boolean(contratoFilter);

  function resetFilters() {
    setSearchInput("");
    setDebouncedQuery("");
    setStatusFilter("");
    setContratoFilter("");
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Revisões de PDT
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Acompanhamento completo das revisões por Contrato de Gestão, envio, retorno e aplicação ao Plano de Trabalho.
          </p>
        </div>

        {allowStartRevision ? (
          <Link
            href="/revisoes/nova"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 transition-colors shrink-0"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>+ Nova Revisão</span>
          </Link>
        ) : null}
      </div>

      {/* Cards KPI por Etapa */}
      <section
        aria-label="Contagem por etapa da revisão"
        className={`grid gap-3 ${
          setorView
            ? "grid-cols-1 sm:grid-cols-2"
            : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
        }`}
      >
        {visibleKpiCards.map((card) => {
          const Icon = card.icon;
          const isSelected = statusFilter === card.status;
          const count = kpiCounts[card.status] ?? 0;

          return (
            <button
              key={card.status}
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === card.status ? "" : card.status))
              }
              className={`text-left rounded-xl border bg-white p-3.5 sm:p-4 shadow-xs transition-all hover:border-slate-300 ${
                isSelected ? card.activeRing : "border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {card.label}
                </span>
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.iconClass}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {loading ? "—" : count}
                </span>
                {isSelected ? (
                  <span className="text-[11px] font-semibold text-blue-700">
                    Filtrado
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </section>

      {/* Filtros */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar por título, processo SEI, contrato, aditivo ou unidade..."
              aria-label="Buscar revisões"
              className="w-full rounded-lg border border-slate-300 bg-slate-50/70 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filtrar por status"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="">Todos os status</option>
              {visibleStatusOptions.map((status) => (
                <option key={status} value={status}>
                  {STATUS_REVISAO_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={contratoFilter}
              onChange={(e) => setContratoFilter(e.target.value)}
              aria-label="Filtrar por contrato de gestão"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="">Todos contratos</option>
              {contratosDisponiveis.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                <Filter className="h-3.5 w-3.5" />
                Limpar filtros
              </button>
            ) : (
              <span>Clique nos cartões acima para filtrar rapidamente por etapa.</span>
            )}
          </div>
          <div className="font-medium text-slate-700 tabular-nums">
            {loading
              ? "Carregando..."
              : `${revisoes.length} ${
                  revisoes.length === 1 ? "revisão listada" : "revisões listadas"
                }`}
          </div>
        </div>
      </section>

      {/* Erro */}
      {error ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadRevisoes()}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Recarregar
          </button>
        </div>
      ) : null}

      {/* Conteúdo */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
          Carregando revisões de PDT...
        </div>
      ) : revisoes.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800">
              Nenhuma revisão encontrada
            </p>
            <p className="text-xs text-slate-500">
              {hasActiveFilters
                ? "Tente limpar ou ajustar os filtros aplicados."
                : "Crie uma nova revisão para iniciar o acompanhamento das alterações do PDT."}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Limpar filtros
              </button>
            ) : null}
            {allowStartRevision ? (
              <Link
                href="/revisoes/nova"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                + Nova Revisão
              </Link>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          {/* Tabela Desktop */}
          <div className="hidden lg:block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50/90 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3.5">
                      Título / Processo SEI
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Contrato &amp; Aditivo Alvo
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Unidades / Itens
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Datas
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Totais (Vigente → Proposto → Aprovado)
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Ação
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {revisoes.map((rev) => {
                    const hasRetorno =
                      rev.statusRevisao === "EM_COMPARACAO" ||
                      rev.statusRevisao === "CONCLUIDA" ||
                      rev.totais.aguardandoCount < rev.totalItens;

                    return (
                      <tr
                        key={rev.id}
                        className="hover:bg-slate-50/80 transition-colors align-top"
                      >
                        <td className="px-4 py-3.5">
                          <Link
                            href={`/revisoes/${rev.id}`}
                            className="font-bold text-slate-900 hover:text-blue-700 hover:underline"
                          >
                            {rev.tituloReferencia}
                          </Link>
                          <div className="mt-0.5 text-xs text-slate-600">
                            SEI {rev.processoSei}
                          </div>
                          {rev.criadoPor ? (
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              Criado por {rev.criadoPor.name}
                            </div>
                          ) : null}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-800">
                            {rev.contratoGestao}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            Alvo: {rev.aditivoAlvo}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 max-w-[230px]">
                          <div className="text-xs font-semibold text-slate-800 tabular-nums">
                            {rev.unidadesCount}{" "}
                            {rev.unidadesCount === 1 ? "unidade" : "unidades"} ·{" "}
                            {rev.totalItens}{" "}
                            {rev.totalItens === 1 ? "item" : "itens"}
                          </div>
                          <div
                            className="mt-0.5 text-xs text-slate-500 truncate"
                            title={rev.unidades.map((u) => u.nome).join(", ")}
                          >
                            {formatUnidadesPreview(rev.unidades)}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-600 space-y-0.5 tabular-nums">
                          <div>
                            <span className="text-slate-400">Data de recebimento (SEI):</span>{" "}
                            <span className="font-medium text-slate-800">
                              {formatDateBR(rev.dataChegada)}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">Prazo de Resposta (SEI):</span>{" "}
                            <span className="font-medium text-slate-800">
                              {formatDateBR(rev.prazoRespostaSei)}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">Retorno da GTIC:</span>{" "}
                            <span className="font-medium text-slate-800">
                              {formatDateBR(rev.dataEnvio)}
                            </span>
                          </div>
                          {rev.dataEnvioCorrecao ? (
                            <div>
                              <span className="text-slate-400">Envio para Correção:</span>{" "}
                              <span className="font-medium text-slate-800">
                                {formatDateBR(rev.dataEnvioCorrecao)}
                              </span>
                            </div>
                          ) : null}
                          {rev.dataRetornoCorrecao ? (
                            <div>
                              <span className="text-slate-400">Retorno da Correção:</span>{" "}
                              <span className="font-medium text-slate-800">
                                {formatDateBR(rev.dataRetornoCorrecao)}
                              </span>
                            </div>
                          ) : null}
                          <div>
                            <span className="text-slate-400">Envio para GCG:</span>{" "}
                            <span className="font-medium text-slate-800">
                              {formatDateBR(rev.dataEnvioGcg)}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">Retorno Contrato Assinado:</span>{" "}
                            <span className="font-medium text-slate-800">
                              {formatDateBR(rev.dataRetorno)}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap text-xs tabular-nums space-y-0.5">
                          <div className="text-slate-600">
                            Vigente:{" "}
                            <span className="font-semibold text-slate-800">
                              {formatCurrencyBRL(rev.totais.totalVigente)}
                            </span>
                          </div>
                          <div className="text-slate-600">
                            Proposto:{" "}
                            <span className="font-bold text-slate-900">
                              {formatCurrencyBRL(rev.totais.totalProposto)}
                            </span>{" "}
                            <span
                              className={
                                rev.totais.diferencaSolicitada > 0
                                  ? "text-amber-700 font-semibold"
                                  : rev.totais.diferencaSolicitada < 0
                                    ? "text-emerald-700 font-semibold"
                                    : "text-slate-400"
                              }
                            >
                              ({formatDeltaBRL(rev.totais.diferencaSolicitada)})
                            </span>
                          </div>
                          <div className="text-slate-600">
                            Aprovado:{" "}
                            <span className="font-bold text-emerald-800">
                              {hasRetorno && rev.totalItens > 0
                                ? formatCurrencyBRL(rev.totais.totalAprovado)
                                : "—"}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <StatusBadge
                            kind="statusRevisao"
                            value={rev.statusRevisao}
                            size="md"
                          />
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <Link
                            href={`/revisoes/${rev.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                          >
                            <span>Abrir</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cards Mobile / Tablet */}
          <div className="lg:hidden space-y-3">
            {revisoes.map((rev) => {
              const hasRetorno =
                rev.statusRevisao === "EM_COMPARACAO" ||
                rev.statusRevisao === "CONCLUIDA" ||
                rev.totais.aguardandoCount < rev.totalItens;

              return (
                <div
                  key={rev.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/revisoes/${rev.id}`}
                        className="text-sm font-bold text-slate-900 hover:text-blue-700"
                      >
                        {rev.tituloReferencia}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        SEI {rev.processoSei} · {rev.contratoGestao} ({rev.aditivoAlvo})
                      </p>
                    </div>
                    <StatusBadge kind="statusRevisao" value={rev.statusRevisao} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-600 tabular-nums">
                      {rev.unidadesCount}{" "}
                      {rev.unidadesCount === 1 ? "unidade" : "unidades"} ·{" "}
                      {rev.totalItens} {rev.totalItens === 1 ? "item" : "itens"}
                    </span>
                  </div>

                  {rev.unidades.length > 0 ? (
                    <p className="text-xs text-slate-500 truncate">
                      {formatUnidadesPreview(rev.unidades)}
                    </p>
                  ) : null}

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs tabular-nums">
                    <div>
                      <div className="text-[11px] text-slate-500">Vigente</div>
                      <div className="font-semibold text-slate-800">
                        {formatCurrencyBRL(rev.totais.totalVigente)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Proposto</div>
                      <div className="font-bold text-slate-900">
                        {formatCurrencyBRL(rev.totais.totalProposto)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Aprovado</div>
                      <div className="font-bold text-emerald-800">
                        {hasRetorno && rev.totalItens > 0
                          ? formatCurrencyBRL(rev.totais.totalAprovado)
                          : "—"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-500 tabular-nums">
                      <span>Data de recebimento (SEI): {formatDateBR(rev.dataChegada)}</span>
                      <span>Prazo de Resposta (SEI): {formatDateBR(rev.prazoRespostaSei)}</span>
                      <span>Retorno da GTIC: {formatDateBR(rev.dataEnvio)}</span>
                      {rev.dataEnvioCorrecao ? (
                        <span>Envio para Correção: {formatDateBR(rev.dataEnvioCorrecao)}</span>
                      ) : null}
                      {rev.dataRetornoCorrecao ? (
                        <span>Retorno da Correção: {formatDateBR(rev.dataRetornoCorrecao)}</span>
                      ) : null}
                      <span>Envio para GCG: {formatDateBR(rev.dataEnvioGcg)}</span>
                      <span>Retorno Contrato Assinado: {formatDateBR(rev.dataRetorno)}</span>
                    </div>
                    <Link
                      href={`/revisoes/${rev.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <span>Abrir</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
