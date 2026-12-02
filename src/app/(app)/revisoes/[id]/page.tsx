"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileDown,
  Filter,
  GitCompare,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  RESULTADO_RETORNO_LABELS,
  formatCurrencyBRL,
  formatDateBR,
} from "@/lib/format";
import { generateRevisaoPdf } from "@/lib/pdf-revisao";
import {
  canConcludeRevision,
  canEditOpenRevision,
  canPostLockCorrectOrReturn,
  canRegisterReturn,
  canSubmitRevision,
} from "@/lib/permissions";
import { RESULTADO_RETORNO } from "@/types/domain";
import { useSessionUser } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import { StatusBadge } from "@/components/StatusBadge";
import { AuditLogTimeline } from "@/components/revisao/AuditLogTimeline";
import { ComparativoItensSection } from "@/components/revisao/ComparativoItensSection";
import { ItemRevisaoModal } from "@/components/revisao/ItemRevisaoModal";
import { RevisaoHeaderModal } from "@/components/revisao/RevisaoHeaderModal";
import { RevisaoStepper } from "@/components/revisao/RevisaoStepper";
import {
  ConcluirRevisaoModal,
  CorrigirPosLockModal,
  EnviarRevisaoModal,
  IniciarComparacaoModal,
} from "@/components/revisao/WorkflowModals";
import {
  type ConclusaoResumo,
  type ItemRevisaoDetalhe,
  type RevisaoDetalheResponse,
  type UnidadeImpactadaOption,
  computeTotalsForItems,
  formatDeltaBRL,
} from "@/components/revisao/types";

function normalizeText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export default function RevisaoDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const user = useSessionUser();

  const [data, setData] = useState<RevisaoDetalheResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [conclusaoBanner, setConclusaoBanner] = useState<ConclusaoResumo | null>(null);

  // Filtros internos da revisão
  const [unidadeFilter, setUnidadeFilter] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [resultadoFilter, setResultadoFilter] = useState("");

  // Modais de edição aberta
  const [headerModalOpen, setHeaderModalOpen] = useState(false);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemToEdit, setItemToEdit] = useState<ItemRevisaoDetalhe | null>(null);
  const [itemToRemove, setItemToRemove] = useState<ItemRevisaoDetalhe | null>(null);
  const [removeLoading, setRemoveLoading] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  // Modais de workflow
  const [enviarOpen, setEnviarOpen] = useState(false);
  const [iniciarCompOpen, setIniciarCompOpen] = useState(false);
  const [concluirOpen, setConcluirOpen] = useState(false);

  // Modais pós-travamento (Analista)
  const [corrigirOpen, setCorrigirOpen] = useState(false);
  const [corrigirInitialTab, setCorrigirInitialTab] = useState<"cabecalho" | "item">(
    "cabecalho"
  );
  const [corrigirInitialItem, setCorrigirInitialItem] =
    useState<ItemRevisaoDetalhe | null>(null);

  const [devolverOpen, setDevolverOpen] = useState(false);
  const [devolverLoading, setDevolverLoading] = useState(false);
  const [devolverError, setDevolverError] = useState<string | null>(null);

  // Arquivamento da revisão
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const fetchRevisao = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const response = await fetch(`/api/revisoes/${id}`, { cache: "no-store" });
        const payload = (await response.json().catch(() => ({}))) as Partial<RevisaoDetalheResponse> & {
          error?: string;
        };
        if (!response.ok || !payload.revisao) {
          throw new Error(payload.error || "Não foi possível carregar os dados da revisão.");
        }
        setData({
          revisao: payload.revisao,
          itens: Array.isArray(payload.itens) ? payload.itens : [],
          unidadesDoContrato: Array.isArray(payload.unidadesDoContrato)
            ? payload.unidadesDoContrato
            : [],
          totais: payload.totais ?? computeTotalsForItems(payload.itens ?? []),
          auditLogs: Array.isArray(payload.auditLogs) ? payload.auditLogs : [],
        });
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Erro ao carregar revisão.");
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [id]
  );

  useEffect(() => {
    void fetchRevisao(false);
  }, [fetchRevisao]);

  const revisao = data?.revisao ?? null;
  const allItens = useMemo(() => data?.itens ?? [], [data?.itens]);
  const unidadesDoContrato = useMemo(
    () => data?.unidadesDoContrato ?? [],
    [data?.unidadesDoContrato]
  );
  const auditLogs = useMemo(() => data?.auditLogs ?? [], [data?.auditLogs]);

  // Unidades presentes na revisão (itens + contrato) para o filtro e links
  const unidadesNaRevisao = useMemo(() => {
    const map = new Map<string, { id: string; nome: string; count: number }>();
    for (const u of unidadesDoContrato) {
      map.set(u.id, { id: u.id, nome: u.nome, count: 0 });
    }
    for (const item of allItens) {
      const existing = map.get(item.unidadeId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.unidadeId, {
          id: item.unidadeId,
          nome: item.unidade.nome,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR")
    );
  }, [unidadesDoContrato, allItens]);

  const unidadesComItens = useMemo(
    () => unidadesNaRevisao.filter((u) => u.count > 0),
    [unidadesNaRevisao]
  );

  // Itens escopados pela unidade selecionada (para cards de totais por unidade ou consolidado)
  const itensEscopoUnidade = useMemo(() => {
    if (!unidadeFilter) return allItens;
    return allItens.filter((item) => item.unidadeId === unidadeFilter);
  }, [allItens, unidadeFilter]);

  // Totais exibidos nos cards comparativos (consolidado ou filtrado por unidade)
  const activeTotais = useMemo(
    () => computeTotalsForItems(itensEscopoUnidade),
    [itensEscopoUnidade]
  );

  // Totais globais (para trava do botão Concluir que exige 0 AGUARDANDO no processo inteiro)
  const globalTotais = useMemo(
    () => computeTotalsForItems(allItens),
    [allItens]
  );

  // Itens exibidos na tabela (após unidade + busca + filtro resultado)
  const filteredItens = useMemo(() => {
    const term = normalizeText(itemSearch);
    return itensEscopoUnidade.filter((item) => {
      if (resultadoFilter && item.resultadoRetorno !== resultadoFilter) {
        return false;
      }
      if (!term) return true;
      const fields = [
        item.unidade.nome,
        item.codigoItem,
        item.area,
        item.descricao,
        item.alteracaoSolicitada,
        item.justificativaTecnica,
        item.memoriaCalculo,
        item.notaQuestionamento,
      ];
      return fields.some((f) => normalizeText(f).includes(term));
    });
  }, [itensEscopoUnidade, itemSearch, resultadoFilter]);

  const latestReturnMotivo = useMemo(() => {
    const found = auditLogs.find((log) => log.action === "RETURN_TO_SECTOR" && log.motivo);
    return found?.motivo ?? null;
  }, [auditLogs]);

  const allowEditOpen = revisao
    ? canEditOpenRevision(user, revisao.statusRevisao)
    : false;
  const allowSubmit = revisao
    ? canSubmitRevision(user, revisao.statusRevisao)
    : false;
  const allowRegisterReturn = revisao
    ? canRegisterReturn(user, revisao.statusRevisao)
    : false;
  const allowConclude = revisao
    ? canConcludeRevision(user, revisao.statusRevisao) &&
      revisao.statusRevisao === "EM_COMPARACAO"
    : false;
  const allowPostLock = revisao
    ? canPostLockCorrectOrReturn(user, revisao.statusRevisao) &&
      revisao.statusRevisao !== "CONCLUIDA"
    : false;
  const allowArchive = revisao
    ? revisao.statusRevisao === "EM_ELABORACAO" || user?.role === "ANALISTA"
    : false;

  const hasUnitFilter = Boolean(unidadeFilter && unidadeFilter !== "TODAS");

  const unidadesImpactadas = useMemo<UnidadeImpactadaOption[]>(() => {
    const contratoById = new Map(unidadesDoContrato.map((u) => [u.id, u]));
    const map = new Map<string, UnidadeImpactadaOption>();
    for (const item of allItens) {
      if (!map.has(item.unidadeId)) {
        const unitInfo = contratoById.get(item.unidadeId);
        map.set(item.unidadeId, {
          id: item.unidadeId,
          nome: unitInfo?.nome ?? item.unidade.nome,
          aditivoAtual: unitInfo?.aditivoAtual ?? item.unidade.aditivoAtual,
          vigenciaContratoGestao:
            unitInfo?.vigenciaContratoGestao ?? item.unidade.vigenciaContratoGestao,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR")
    );
  }, [allItens, unidadesDoContrato]);

  const itensParaPdf = useMemo(() => {
    const unitById = new Map(unidadesDoContrato.map((u) => [u.id, u]));
    return allItens.map((item) => {
      const unitInfo = unitById.get(item.unidadeId);
      return {
        ...item,
        unidade: {
          ...item.unidade,
          aditivoAtual: item.unidade.aditivoAtual || unitInfo?.aditivoAtual,
          vigenciaContratoGestao:
            item.unidade.vigenciaContratoGestao ?? unitInfo?.vigenciaContratoGestao,
        },
      };
    });
  }, [allItens, unidadesDoContrato]);

  function handleGeneratePdf() {
    if (!revisao) return;
    generateRevisaoPdf({
      revisao,
      itens: itensParaPdf,
      unidadeFiltroId: hasUnitFilter ? unidadeFilter : undefined,
    });
  }

  async function handleRemoveItemConfirm() {
    if (!itemToRemove || !revisao) return;
    setRemoveLoading(true);
    setRemoveError(null);
    try {
      const response = await fetch(
        `/api/revisoes/${revisao.id}/itens/${itemToRemove.id}`,
        { method: "DELETE" }
      );
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível remover o item.");
      }
      setItemToRemove(null);
      setActionBanner("Item removido da revisão.");
      await fetchRevisao(true);
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : "Erro ao remover item.");
    } finally {
      setRemoveLoading(false);
    }
  }

  async function handleDevolverConfirm(motivo?: string) {
    if (!revisao || !motivo) return;
    setDevolverLoading(true);
    setDevolverError(null);
    try {
      const response = await fetch(`/api/revisoes/${revisao.id}/devolver`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motivo }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível devolver a revisão.");
      }
      setDevolverOpen(false);
      setActionBanner("Revisão devolvida ao setor para ajustes.");
      await fetchRevisao(true);
    } catch (err) {
      setDevolverError(
        err instanceof Error ? err.message : "Erro ao devolver revisão."
      );
    } finally {
      setDevolverLoading(false);
    }
  }

  async function handleArchiveConfirm() {
    if (!revisao) return;
    setArchiveLoading(true);
    setArchiveError(null);
    try {
      const response = await fetch(`/api/revisoes/${revisao.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível arquivar a revisão.");
      }
      router.push("/revisoes");
    } catch (err) {
      setArchiveError(
        err instanceof Error ? err.message : "Erro ao arquivar revisão."
      );
      setArchiveLoading(false);
    }
  }

  function handleItemReturnSaved(updatedItem: ItemRevisaoDetalhe) {
    setData((prev) => {
      if (!prev) return prev;
      const nextItens = prev.itens.map((it) =>
        it.id === updatedItem.id ? updatedItem : it
      );
      return {
        ...prev,
        itens: nextItens,
        totais: computeTotalsForItems(nextItens),
      };
    });
    void fetchRevisao(true);
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
          Carregando workspace da revisão...
        </div>
      </div>
    );
  }

  if (error || !revisao) {
    return (
      <div className="space-y-4">
        <Link
          href="/revisoes"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para Revisões
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{error || "Revisão não encontrada."}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchRevisao(false)}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const hasRetornosRegistrados =
    revisao.statusRevisao === "EM_COMPARACAO" ||
    revisao.statusRevisao === "CONCLUIDA" ||
    activeTotais.aguardandoCount < activeTotais.totalItens;

  const decidedCount = activeTotais.totalItens - activeTotais.aguardandoCount;
  const deltaAprovadoVsVigente =
    activeTotais.totalAprovado - activeTotais.totalVigente;
  const deltaAprovadoVsProposto =
    activeTotais.totalAprovado - activeTotais.totalProposto;

  const selectedUnidadeLabel = unidadeFilter
    ? unidadesNaRevisao.find((u) => u.id === unidadeFilter)?.nome ?? "Unidade"
    : "Visão consolidada de todo o processo";

  const hasItemFilters = Boolean(unidadeFilter || itemSearch || resultadoFilter);

  return (
    <div className="space-y-6">
      {/* Navegação superior e ações de governança */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/revisoes"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para Revisões
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchRevisao(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </button>

          {allowArchive ? (
            <button
              type="button"
              onClick={() => {
                setArchiveError(null);
                setArchiveOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            >
              <Archive className="h-3.5 w-3.5" />
              Arquivar
            </button>
          ) : null}
        </div>
      </div>

      {/* Feedback rápido de ação */}
      {actionBanner ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-medium text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{actionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="Dispensar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Stepper de Status */}
      <RevisaoStepper
        status={revisao.statusRevisao}
        motivoDevolucao={latestReturnMotivo}
      />

      {/* Cabeçalho da Revisão */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                kind="statusRevisao"
                value={revisao.statusRevisao}
                size="md"
              />
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                Aditivo Alvo: <strong>{revisao.aditivoAlvo}</strong>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {revisao.tituloReferencia}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600">
              <span>
                <strong className="text-slate-800">Processo SEI:</strong>{" "}
                {revisao.processoSei}
              </span>
              <span>
                <strong className="text-slate-800">Contrato de Gestão:</strong>{" "}
                {revisao.contratoGestao}
              </span>
              {revisao.criadoPor ? (
                <span>
                  <strong className="text-slate-800">Responsável:</strong>{" "}
                  {revisao.criadoPor.name}
                </span>
              ) : null}
            </div>
          </div>

          {/* Ações Principais por Status */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGeneratePdf}
              title={
                hasUnitFilter
                  ? "Exportar PDF da revisão filtrado para a unidade selecionada"
                  : "Exportar PDF completo da revisão em formato A4 paisagem"
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileDown className="h-4 w-4 text-blue-700" />
              <span>{hasUnitFilter ? "Gerar PDF (Unidade)" : "Gerar PDF"}</span>
            </button>

            {allowEditOpen ? (
              <>
                <button
                  type="button"
                  onClick={() => setHeaderModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-4 w-4" />
                  Editar Cabeçalho
                </button>
                {allowSubmit ? (
                  <button
                    type="button"
                    onClick={() => setEnviarOpen(true)}
                    disabled={allItens.length === 0}
                    title={
                      allItens.length === 0
                        ? "Adicione pelo menos um item antes de finalizar o envio"
                        : "Finalizar envio e travar a solicitação"
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Finalizar Envio (Travar Solicitação)
                  </button>
                ) : null}
              </>
            ) : null}

            {revisao.statusRevisao === "AGUARDANDO_RESPOSTA" &&
            allowRegisterReturn ? (
              <button
                type="button"
                onClick={() => setIniciarCompOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-800"
              >
                <GitCompare className="h-4 w-4" />
                Registrar Retorno (Iniciar Comparação)
              </button>
            ) : null}

            {allowConclude ? (
              <button
                type="button"
                onClick={() => setConcluirOpen(true)}
                disabled={
                  globalTotais.totalItens === 0 || globalTotais.aguardandoCount > 0
                }
                title={
                  globalTotais.aguardandoCount > 0
                    ? `Ainda existem ${globalTotais.aguardandoCount} item(ns) aguardando retorno.`
                    : "Concluir revisão e aplicar alterações aprovadas ao PDT"
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  Concluir e Aplicar ao PDT
                  {globalTotais.aguardandoCount > 0
                    ? ` (${globalTotais.aguardandoCount} aguardando)`
                    : ""}
                </span>
              </button>
            ) : null}

            {/* Governança Exclusiva ANALISTA pós-travamento */}
            {allowPostLock ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCorrigirInitialTab("cabecalho");
                    setCorrigirInitialItem(null);
                    setCorrigirOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <ShieldAlert className="h-4 w-4" />
                  Corrigir
                </button>

                {revisao.statusRevisao !== "CONCLUIDA" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDevolverError(null);
                      setDevolverOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-orange-900 hover:bg-orange-100"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Devolver para o setor
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        {/* Datas e Observação Geral */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-slate-100 pt-4 text-xs">
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <Calendar className="h-3.5 w-3.5" />
              <span>Chegada</span>
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatDateBR(revisao.dataChegada)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <Calendar className="h-3.5 w-3.5" />
              <span>Criação</span>
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatDateBR(revisao.dataCriacao)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              <span>Envio (Trava)</span>
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatDateBR(revisao.dataEnvio)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <GitCompare className="h-3.5 w-3.5" />
              <span>Retorno Oficial</span>
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatDateBR(revisao.dataRetorno)}
            </div>
          </div>
        </div>

        {revisao.observacaoGeral ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs sm:text-sm text-slate-700">
            <span className="font-semibold text-slate-900">Observação Geral: </span>
            {revisao.observacaoGeral}
          </div>
        ) : null}
      </section>

      {/* Banners Informativos por Status */}
      {revisao.statusRevisao === "AGUARDANDO_RESPOSTA" ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 text-xs sm:text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <Clock className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
            <div>
              <p className="font-bold">
                Solicitação finalizada e travada em {formatDateBR(revisao.dataEnvio)}.
              </p>
              <p className="text-amber-900/90 mt-0.5">
                Os itens solicitados não podem mais ser alterados por edição comum enquanto aguardam retorno oficial. Quando o parecer chegar, clique em &ldquo;Registrar Retorno (Iniciar Comparação)&rdquo;.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {revisao.statusRevisao === "EM_COMPARACAO" ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3.5 text-xs sm:text-sm text-sky-950">
          <div className="flex items-start gap-2.5">
            <GitCompare className="h-5 w-5 shrink-0 text-sky-700 mt-0.5" />
            <div>
              <p className="font-bold">
                Etapa de Comparação (Solicitado × Aprovado) — Retorno registrado em{" "}
                {formatDateBR(revisao.dataRetorno)}.
              </p>
              <p className="text-sky-900/90 mt-0.5">
                {globalTotais.aguardandoCount > 0
                  ? `Defina o resultado do retorno para os ${globalTotais.aguardandoCount} item(ns) ainda aguardando para liberar o botão "Concluir e Aplicar ao PDT".`
                  : "Todos os itens já possuem retorno definido! Você já pode concluir a revisão e aplicar os resultados aprovados ao PDT."}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {revisao.statusRevisao === "CONCLUIDA" ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 sm:p-5 space-y-3 text-emerald-950">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm sm:text-base font-bold">
                Revisão concluída e aplicada ao Plano de Trabalho em{" "}
                {formatDateBR(revisao.dataRetorno)}.
              </p>
              {conclusaoBanner ? (
                <p className="text-xs sm:text-sm text-emerald-900">
                  Resumo da aplicação: <strong>{conclusaoBanner.atualizadas}</strong>{" "}
                  atualizada(s), <strong>{conclusaoBanner.incluidas}</strong> incluída(s),{" "}
                  <strong>{conclusaoBanner.excluidas}</strong> arquivada(s)/excluída(s),{" "}
                  <strong>{conclusaoBanner.negadas}</strong> negada(s). Backup gerado:{" "}
                  <code className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs">
                    {conclusaoBanner.backupFile}
                  </code>
                  .
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-emerald-900">
                  Modo leitura consolidado do comparativo final. As alterações aprovadas já estão refletidas nas unidades vinculadas.
                </p>
              )}
            </div>
          </div>

          {unidadesComItens.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pl-7">
              <span className="text-xs font-semibold text-emerald-900">
                Unidades atualizadas:
              </span>
              {unidadesComItens.map((u) => (
                <Link
                  key={u.id}
                  href={`/unidades/${u.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/70 transition-colors"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>{u.nome}</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Cards de Totais Comparativos */}
      <section aria-label="Totais comparativos" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
            Totais Comparativos — {selectedUnidadeLabel}
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {activeTotais.totalItens}{" "}
            {activeTotais.totalItens === 1 ? "item" : "itens"} em{" "}
            {activeTotais.unidadesCount}{" "}
            {activeTotais.unidadesCount === 1 ? "unidade" : "unidades"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Card 1: Total Vigente */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Vigente (Atual)
            </div>
            <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              {formatCurrencyBRL(activeTotais.totalVigente)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Soma dos valores vigentes dos itens listados
            </p>
          </div>

          {/* Card 2: Total Proposto */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Proposto
            </div>
            <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              {formatCurrencyBRL(activeTotais.totalProposto)}
            </div>
            <div className="mt-1 text-xs tabular-nums">
              <span className="text-slate-500">Δ Solicitada: </span>
              <span
                className={`font-bold ${
                  activeTotais.diferencaSolicitada > 0
                    ? "text-amber-700"
                    : activeTotais.diferencaSolicitada < 0
                      ? "text-emerald-700"
                      : "text-slate-700"
                }`}
              >
                {formatDeltaBRL(activeTotais.diferencaSolicitada)}
              </span>
            </div>
          </div>

          {/* Card 3: Total Aprovado + Deltas */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Aprovado
            </div>
            <div className="mt-2 text-xl sm:text-2xl font-bold text-emerald-800 tabular-nums">
              {hasRetornosRegistrados && activeTotais.totalItens > 0
                ? formatCurrencyBRL(activeTotais.totalAprovado)
                : "—"}
            </div>
            {hasRetornosRegistrados && activeTotais.totalItens > 0 ? (
              <div className="mt-1 space-y-0.5 text-[11px] sm:text-xs tabular-nums">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-500">Δ Aprov. × Vigente:</span>
                  <span
                    className={`font-semibold ${
                      deltaAprovadoVsVigente > 0
                        ? "text-amber-700"
                        : deltaAprovadoVsVigente < 0
                          ? "text-emerald-700"
                          : "text-slate-700"
                    }`}
                  >
                    {formatDeltaBRL(deltaAprovadoVsVigente)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-500">Δ Aprov. × Proposto:</span>
                  <span
                    className={`font-semibold ${
                      deltaAprovadoVsProposto === 0
                        ? "text-emerald-700"
                        : deltaAprovadoVsProposto < 0
                          ? "text-rose-700"
                          : "text-blue-700"
                    }`}
                  >
                    {formatDeltaBRL(deltaAprovadoVsProposto)}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                Aguardando análise de retorno
              </p>
            )}
          </div>

          {/* Card 4: Progresso dos Retornos */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Status dos Itens
            </div>
            <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              {decidedCount}/{activeTotais.totalItens}
              <span className="ml-1.5 text-xs font-medium text-slate-500">
                analisados
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
              <span>
                Integral: <strong>{activeTotais.aprovadosIntegralCount}</strong>
              </span>
              <span>
                Parcial: <strong>{activeTotais.aprovadosParcialCount}</strong>
              </span>
              <span>
                Negado: <strong>{activeTotais.negadosCount}</strong>
              </span>
              <span>
                Aguard.: <strong>{activeTotais.aguardandoCount}</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Barra de Filtros e Ação de Itens */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Itens da Revisão ({filteredItens.length}
              {filteredItens.length !== allItens.length
                ? ` de ${allItens.length}`
                : ""}
              )
            </h2>
            <p className="text-xs text-slate-500">
              Filtre por unidade ou pesquise por descrição, código, alteração ou nota de questionamento.
            </p>
          </div>

          {allowEditOpen ? (
            <button
              type="button"
              onClick={() => {
                setItemToEdit(null);
                setItemModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-800 shrink-0"
            >
              <Plus className="h-4 w-4" />
              + Adicionar Item
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <select
              value={unidadeFilter}
              onChange={(e) => setUnidadeFilter(e.target.value)}
              aria-label="Filtrar por unidade"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="">
                Todas as unidades ({allItens.length} itens)
              </option>
              {unidadesNaRevisao.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome} ({u.count} {u.count === 1 ? "item" : "itens"})
                </option>
              ))}
            </select>
          </div>

          <div
            className={
              revisao.statusRevisao === "EM_COMPARACAO" ||
              revisao.statusRevisao === "CONCLUIDA"
                ? "md:col-span-5 relative"
                : "md:col-span-8 relative"
            }
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Buscar item por código, descrição, alteração, justificativa..."
              aria-label="Buscar item da revisão"
              className="w-full rounded-lg border border-slate-300 bg-slate-50/70 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
            {itemSearch ? (
              <button
                type="button"
                onClick={() => setItemSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                aria-label="Limpar busca de item"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          {revisao.statusRevisao === "EM_COMPARACAO" ||
          revisao.statusRevisao === "CONCLUIDA" ? (
            <div className="md:col-span-3">
              <select
                value={resultadoFilter}
                onChange={(e) => setResultadoFilter(e.target.value)}
                aria-label="Filtrar por resultado do retorno"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              >
                <option value="">Todos resultados</option>
                {RESULTADO_RETORNO.map((res) => (
                  <option key={res} value={res}>
                    {RESULTADO_RETORNO_LABELS[res]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {hasItemFilters ? (
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setUnidadeFilter("");
                setItemSearch("");
                setResultadoFilter("");
              }}
              className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
            >
              <Filter className="h-3.5 w-3.5" />
              Limpar filtros da tabela
            </button>
          </div>
        ) : null}
      </section>

      {/* Tabela / Cards Comparativos de Itens */}
      <ComparativoItensSection
        revisaoId={revisao.id}
        statusRevisao={revisao.statusRevisao}
        itens={filteredItens}
        canEditOpen={allowEditOpen}
        canRegisterReturn={allowRegisterReturn}
        canPostLockCorrect={allowPostLock}
        onEditItem={(item) => {
          setItemToEdit(item);
          setItemModalOpen(true);
        }}
        onRemoveItem={(item) => {
          setRemoveError(null);
          setItemToRemove(item);
        }}
        onCorrectItem={(item) => {
          setCorrigirInitialTab("item");
          setCorrigirInitialItem(item);
          setCorrigirOpen(true);
        }}
        onReturnSaved={handleItemReturnSaved}
      />

      {/* Timeline de Auditoria */}
      <AuditLogTimeline logs={auditLogs} />

      {/* Modais de Edição Aberta */}
      <RevisaoHeaderModal
        open={headerModalOpen}
        revisao={revisao}
        onClose={() => setHeaderModalOpen(false)}
        onSaved={async () => {
          setActionBanner("Cabeçalho da revisão atualizado com sucesso.");
          await fetchRevisao(true);
        }}
      />

      <ItemRevisaoModal
        open={itemModalOpen}
        revisaoId={revisao.id}
        unidadesDoContrato={unidadesDoContrato}
        itemToEdit={itemToEdit}
        defaultUnidadeId={
          hasUnitFilter
            ? unidadeFilter
            : unidadesImpactadas.length === 1
              ? unidadesImpactadas[0].id
              : undefined
        }
        onClose={() => {
          setItemModalOpen(false);
          setItemToEdit(null);
        }}
        onSaved={async () => {
          setActionBanner(
            itemToEdit
              ? "Item da revisão atualizado."
              : "Novo item adicionado à revisão."
          );
          await fetchRevisao(true);
        }}
      />

      <ConfirmModal
        open={Boolean(itemToRemove)}
        title="Remover item da revisão"
        description={
          itemToRemove ? (
            <span>
              Deseja remover o item{" "}
              <strong className="text-slate-900">{itemToRemove.descricao}</strong> (
              {itemToRemove.unidade.nome}) desta revisão? A ação ficará registrada no histórico de auditoria.
            </span>
          ) : null
        }
        confirmLabel="Remover item"
        variant="danger"
        loading={removeLoading}
        error={removeError}
        onCancel={() => {
          if (!removeLoading) setItemToRemove(null);
        }}
        onConfirm={handleRemoveItemConfirm}
      />

      {/* Modais de Fluxo */}
      <EnviarRevisaoModal
        open={enviarOpen}
        revisao={revisao}
        totalItens={globalTotais.totalItens}
        unidadesCount={globalTotais.unidadesCount}
        onClose={() => setEnviarOpen(false)}
        onSuccess={async () => {
          setActionBanner(
            "Solicitação finalizada e travada. Status alterado para Aguardando Resposta."
          );
          await fetchRevisao(true);
        }}
      />

      <IniciarComparacaoModal
        open={iniciarCompOpen}
        revisao={revisao}
        onClose={() => setIniciarCompOpen(false)}
        onSuccess={async () => {
          setActionBanner(
            "Retorno oficial registrado. Revisão liberada para comparação item a item."
          );
          await fetchRevisao(true);
        }}
      />

      <ConcluirRevisaoModal
        open={concluirOpen}
        revisao={revisao}
        itens={allItens}
        unidadesImpactadas={unidadesImpactadas}
        onClose={() => setConcluirOpen(false)}
        onConfirm={async ({ atualizarAditivoUnidades, novaVigencia }) => {
          const response = await fetch(`/api/revisoes/${revisao.id}/concluir`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ atualizarAditivoUnidades, novaVigencia }),
          });
          const payload = (await response.json().catch(() => ({}))) as {
            resumo?: ConclusaoResumo;
            error?: string;
          };
          if (!response.ok || !payload.resumo) {
            throw new Error(payload.error || "Não foi possível concluir a revisão.");
          }
          setConclusaoBanner(payload.resumo);
          setActionBanner(
            "Revisão concluída e aplicada ao Plano de Trabalho com sucesso!"
          );
          await fetchRevisao(true);
          return payload.resumo;
        }}
      />

      {/* Modais Exclusivos Analista Pós-Finalização */}
      <CorrigirPosLockModal
        open={corrigirOpen && allowPostLock}
        revisao={revisao}
        itens={allItens}
        unidadesDoContrato={unidadesDoContrato}
        initialTab={corrigirInitialTab}
        initialItem={corrigirInitialItem}
        onClose={() => setCorrigirOpen(false)}
        onCorrected={async () => {
          setActionBanner("Correção pós-finalização registrada na auditoria.");
          await fetchRevisao(true);
        }}
      />

      <ConfirmModal
        open={devolverOpen}
        title="Devolver revisão para o setor"
        description={
          <span>
            A revisão voltará para o status{" "}
            <strong className="text-slate-900">Devolvida ao Setor</strong>, permitindo que a equipe edite cabeçalho e itens antes de reenviar.
          </span>
        }
        confirmLabel="Devolver para o setor"
        variant="warning"
        requireMotivo
        motivoLabel="Motivo da devolução"
        motivoPlaceholder="Informe o motivo da devolução para o setor (mínimo 5 caracteres)..."
        loading={devolverLoading}
        error={devolverError}
        onCancel={() => {
          if (!devolverLoading) setDevolverOpen(false);
        }}
        onConfirm={handleDevolverConfirm}
      />

      <ConfirmModal
        open={archiveOpen}
        title="Arquivar revisão"
        description={
          <span>
            Deseja arquivar a revisão{" "}
            <strong className="text-slate-900">{revisao.tituloReferencia}</strong>? Ela deixará de aparecer nas listagens ativas, preservando os registros no banco.
          </span>
        }
        confirmLabel="Arquivar revisão"
        variant="danger"
        loading={archiveLoading}
        error={archiveError}
        onCancel={() => {
          if (!archiveLoading) setArchiveOpen(false);
        }}
        onConfirm={handleArchiveConfirm}
      />
    </div>
  );
}
