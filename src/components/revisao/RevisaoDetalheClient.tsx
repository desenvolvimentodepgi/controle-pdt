"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  ExternalLink,
  FileDown,
  Filter,
  GitCompare,
  Info,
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
  formatDateTimeBR,
} from "@/lib/format";
import {
  canConcludeRevision,
  canEditOpenRevision,
  canEditRevisionHeader,
  canPostLockCorrectOrReturn,
  canPostLockReturnToSector,
  canRegisterReturn,
  canSendToGcg,
  canSubmitRevision,
  isRevisaoSetor,
} from "@/lib/permissions";
import { computeRevisaoSla } from "@/lib/sla-revisao";
import { RESULTADO_RETORNO } from "@/types/constants";
import { useSessionUser } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import { StatusBadge } from "@/components/StatusBadge";
import { AuditLogTimeline } from "@/components/revisao/AuditLogTimeline";
import { ComparativoItensSection } from "@/components/revisao/ComparativoItensSection";
import { RevisaoStepper } from "@/components/revisao/RevisaoStepper";
import type { RevisaoHeaderModalProps } from "@/components/revisao/RevisaoHeaderModal";
import type { ItemRevisaoModalProps } from "@/components/revisao/ItemRevisaoModal";
import {
  type ConclusaoResumo,
  type ItemRevisaoDetalhe,
  type RevisaoDetalheResponse,
  type UnidadeImpactadaOption,
  computeTotalsForItems,
  formatDeltaBRL,
} from "@/components/revisao/types";

const RevisaoHeaderModal = dynamic<RevisaoHeaderModalProps>(
  () => import("@/components/revisao/RevisaoHeaderModal").then((m) => m.RevisaoHeaderModal),
  { ssr: false }
);
const ItemRevisaoModal = dynamic<ItemRevisaoModalProps>(
  () => import("@/components/revisao/ItemRevisaoModal").then((m) => m.ItemRevisaoModal),
  { ssr: false }
);
const EnviarRevisaoModal = dynamic(
  () => import("@/components/revisao/WorkflowModals").then((m) => m.EnviarRevisaoModal),
  { ssr: false }
);
const EnviarGcgModal = dynamic(
  () => import("@/components/revisao/WorkflowModals").then((m) => m.EnviarGcgModal),
  { ssr: false }
);
const IniciarComparacaoModal = dynamic(
  () => import("@/components/revisao/WorkflowModals").then((m) => m.IniciarComparacaoModal),
  { ssr: false }
);
const ConcluirRevisaoModal = dynamic(
  () => import("@/components/revisao/WorkflowModals").then((m) => m.ConcluirRevisaoModal),
  { ssr: false }
);
const CorrigirPosLockModal = dynamic(
  () => import("@/components/revisao/WorkflowModals").then((m) => m.CorrigirPosLockModal),
  { ssr: false }
);
const DevolverSetorModal = dynamic(
  () => import("@/components/revisao/WorkflowModals").then((m) => m.DevolverSetorModal),
  { ssr: false }
);

function normalizeText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function RevisaoDetalheClient({
  id,
  initialData,
}: {
  id: string;
  initialData: RevisaoDetalheResponse | null;
}) {
  const router = useRouter();
  const user = useSessionUser();

  const [data, setData] = useState<RevisaoDetalheResponse | null>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    initialData ? null : "Revisão não encontrada."
  );
  const [generatingPdf, setGeneratingPdf] = useState<"full" | "parcial" | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [conclusaoBanner, setConclusaoBanner] = useState<ConclusaoResumo | null>(null);

  // Filtros internos da revisão
  const [unidadeFilter, setUnidadeFilter] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [debouncedItemSearch, setDebouncedItemSearch] = useState("");
  const [resultadoFilter, setResultadoFilter] = useState("");

  useEffect(() => {
    const trimmed = itemSearch.trim();
    if (trimmed === debouncedItemSearch) return;
    const timer = setTimeout(() => setDebouncedItemSearch(trimmed), 150);
    return () => clearTimeout(timer);
  }, [itemSearch, debouncedItemSearch]);

  // Modais de edição aberta
  const [headerModalOpen, setHeaderModalOpen] = useState(false);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemToEdit, setItemToEdit] = useState<ItemRevisaoDetalhe | null>(null);
  const [itemToRemove, setItemToRemove] = useState<ItemRevisaoDetalhe | null>(null);
  const [removeLoading, setRemoveLoading] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  // Modais de workflow
  const [enviarOpen, setEnviarOpen] = useState(false);
  const [enviarGcgOpen, setEnviarGcgOpen] = useState(false);
  const [iniciarCompOpen, setIniciarCompOpen] = useState(false);
  const [concluirOpen, setConcluirOpen] = useState(false);

  // Painel recolhível de Fatos Relevantes
  const [fatosExpanded, setFatosExpanded] = useState(false);

  // Modais pós-travamento (Analista)
  const [corrigirOpen, setCorrigirOpen] = useState(false);
  const [corrigirInitialTab, setCorrigirInitialTab] = useState<"cabecalho" | "item">(
    "cabecalho"
  );
  const [corrigirInitialItem, setCorrigirInitialItem] =
    useState<ItemRevisaoDetalhe | null>(null);

  const [devolverOpen, setDevolverOpen] = useState(false);

  // Arquivamento da revisão
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const fetchRevisao = useCallback(
    async (silent = false) => {
      fetchAbortRef.current?.abort();
      const controller = new AbortController();
      fetchAbortRef.current = controller;

      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const response = await fetch(`/api/revisoes/${id}`, {
          cache: "no-store",
          signal: controller.signal,
        });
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
          sla: payload.sla ?? computeRevisaoSla(payload.revisao),
          totalItensRevisao: payload.totalItensRevisao,
          itensParaCorrecaoCount: payload.itensParaCorrecaoCount,
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        if (!silent) {
          setError(err instanceof Error ? err.message : "Erro ao carregar revisão.");
        }
      } finally {
        if (!silent && fetchAbortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [id]
  );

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
    const term = normalizeText(debouncedItemSearch);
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
  }, [itensEscopoUnidade, debouncedItemSearch, resultadoFilter]);

  const latestReturnMotivo = useMemo(() => {
    const found = auditLogs.find((log) => log.action === "RETURN_TO_SECTOR" && log.motivo);
    return found?.motivo ?? null;
  }, [auditLogs]);

  const allowEditOpen = revisao
    ? canEditOpenRevision(user, revisao.statusRevisao)
    : false;
  const allowEditHeader = revisao
    ? canEditRevisionHeader(user, revisao.statusRevisao)
    : false;
  const allowSubmit = revisao
    ? canSubmitRevision(user, revisao.statusRevisao)
    : false;
  const allowSendToGcg = revisao
    ? canSendToGcg(user, revisao.statusRevisao, revisao.dataEnvioGcg)
    : false;
  const allowRegisterReturn = revisao
    ? canRegisterReturn(user, revisao.statusRevisao, revisao.dataEnvioGcg)
    : false;
  const allowConclude = revisao
    ? canConcludeRevision(user, revisao.statusRevisao) &&
      revisao.statusRevisao === "EM_COMPARACAO"
    : false;
  const allowPostLockCorrect = revisao
    ? canPostLockCorrectOrReturn(user, revisao.statusRevisao) &&
      revisao.statusRevisao !== "CONCLUIDA"
    : false;
  const allowPostLockReturn = revisao
    ? canPostLockReturnToSector(user, revisao.statusRevisao, revisao.dataEnvioGcg)
    : false;
  const setorView = isRevisaoSetor(user);
  const allowArchive = revisao
    ? revisao.statusRevisao === "EM_ELABORACAO" || user?.role === "ANALISTA"
    : false;

  const unidadesComFatos = useMemo(
    () =>
      unidadesDoContrato.filter(
        (u) => Array.isArray(u.fatosRelevantes) && u.fatosRelevantes.length > 0
      ),
    [unidadesDoContrato]
  );
  const totalFatosRelevantes = useMemo(
    () =>
      unidadesComFatos.reduce(
        (acc, u) => acc + (u.fatosRelevantes?.length ?? 0),
        0
      ),
    [unidadesComFatos]
  );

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

  const buildItensParaPdf = useCallback(() => {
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

  const itensParciaisNegadosCount = useMemo(
    () =>
      itensEscopoUnidade.filter(
        (item) =>
          item.resultadoRetorno === "APROVADO_PARCIAL" ||
          item.resultadoRetorno === "NEGADO"
      ).length,
    [itensEscopoUnidade]
  );

  async function handleGeneratePdf() {
    if (!revisao || generatingPdf) return;
    setGeneratingPdf("full");
    try {
      const { generateRevisaoPdf } = await import("@/lib/pdf-revisao");
      await generateRevisaoPdf({
        revisao,
        itens: buildItensParaPdf(),
        unidadeFiltroId: hasUnitFilter ? unidadeFilter : undefined,
      });
    } finally {
      setGeneratingPdf(null);
    }
  }

  async function handleGenerateParcialNegadoPdf() {
    if (!revisao || generatingPdf) return;
    setGeneratingPdf("parcial");
    try {
      const { generateRetornoParcialNegadoPdf } = await import("@/lib/pdf-revisao");
      await generateRetornoParcialNegadoPdf({
        revisao,
        itens: buildItensParaPdf(),
        unidadeFiltroId: hasUnitFilter ? unidadeFilter : undefined,
      });
    } finally {
      setGeneratingPdf(null);
    }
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

  const handleItemReturnSaved = useCallback((updatedItem: ItemRevisaoDetalhe) => {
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
  }, []);

  const handleEditItem = useCallback((item: ItemRevisaoDetalhe) => {
    setItemToEdit(item);
    setItemModalOpen(true);
  }, []);

  const handleRemoveItem = useCallback((item: ItemRevisaoDetalhe) => {
    setRemoveError(null);
    setItemToRemove(item);
  }, []);

  const handleCorrectItem = useCallback((item: ItemRevisaoDetalhe) => {
    setCorrigirInitialTab("item");
    setCorrigirInitialItem(item);
    setCorrigirOpen(true);
  }, []);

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
              onClick={() => void handleGeneratePdf()}
              disabled={generatingPdf !== null}
              title={
                hasUnitFilter
                  ? "Exportar PDF da revisão filtrado para a unidade selecionada"
                  : "Exportar PDF completo da revisão em formato A4 paisagem"
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileDown className="h-4 w-4 text-blue-700" />
              <span>
                {generatingPdf === "full"
                  ? "Gerando PDF..."
                  : hasUnitFilter
                    ? "Gerar PDF (Unidade)"
                    : "Gerar PDF"}
              </span>
            </button>

            {revisao.statusRevisao === "EM_COMPARACAO" ||
            revisao.statusRevisao === "CONCLUIDA" ? (
              <button
                type="button"
                onClick={() => void handleGenerateParcialNegadoPdf()}
                disabled={itensParciaisNegadosCount === 0 || generatingPdf !== null}
                title={
                  itensParciaisNegadosCount === 0
                    ? "Nenhum item com retorno parcial ou negado nesta seleção"
                    : "Exportar PDF somente com itens de retorno parcial ou negado"
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileDown className="h-4 w-4 text-amber-700" />
                <span>
                  {generatingPdf === "parcial"
                    ? "Gerando PDF..."
                    : `PDF Parcial / Negado (${itensParciaisNegadosCount})`}
                </span>
              </button>
            ) : null}

            {allowEditOpen ? (
              <>
                {allowEditHeader ? (
                  <button
                    type="button"
                    onClick={() => setHeaderModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-4 w-4" />
                    Editar Cabeçalho
                  </button>
                ) : null}
                {allowSubmit ? (
                  <button
                    type="button"
                    onClick={() => setEnviarOpen(true)}
                    disabled={allItens.length === 0}
                    title={
                      allItens.length === 0
                        ? "Adicione pelo menos um item antes de finalizar o envio"
                        : revisao.statusRevisao === "DEVOLVIDA_SETOR"
                          ? "Reenviar correção e travar a solicitação"
                          : "Finalizar envio e travar a solicitação"
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {revisao.statusRevisao === "DEVOLVIDA_SETOR"
                      ? "Reenviar Correção (Travar Solicitação)"
                      : "Finalizar Envio (Travar Solicitação)"}
                  </button>
                ) : null}
              </>
            ) : null}

            {allowSendToGcg ? (
              <button
                type="button"
                onClick={() => setEnviarGcgOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-indigo-800"
              >
                <Send className="h-4 w-4" />
                Enviar para GCG
              </button>
            ) : null}

            {revisao.statusRevisao === "AGUARDANDO_RESPOSTA" &&
            allowRegisterReturn ? (
              <button
                type="button"
                onClick={() => setIniciarCompOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-800"
              >
                <GitCompare className="h-4 w-4" />
                Retorno Contrato Assinado (Iniciar Comparação)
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
            {allowPostLockCorrect ? (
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
            ) : null}

            {allowPostLockReturn ? (
              <button
                type="button"
                onClick={() => setDevolverOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-orange-900 hover:bg-orange-100"
              >
                <RotateCcw className="h-4 w-4" />
                Devolver para o setor
              </button>
            ) : null}
          </div>
        </div>

        {/* Datas e Observação Geral */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 border-t border-slate-100 pt-4 text-xs">
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>Data de recebimento (SEI)</span>
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatDateBR(revisao.dataChegada)}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>Prazo de Resposta (SEI)</span>
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatDateBR(revisao.prazoRespostaSei)}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>Retorno da GTIC</span>
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatDateBR(revisao.dataEnvio)}
            </div>
          </div>

          {revisao.dataEnvioCorrecao ? (
            <div className="rounded-lg bg-orange-50/70 px-3 py-2 border border-orange-100">
              <div className="flex items-center gap-1 text-orange-700">
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>Envio para Correção</span>
              </div>
              <div className="mt-0.5 font-semibold text-orange-950 tabular-nums">
                {formatDateBR(revisao.dataEnvioCorrecao)}
              </div>
            </div>
          ) : null}

          {revisao.dataRetornoCorrecao ? (
            <div className="rounded-lg bg-blue-50/70 px-3 py-2 border border-blue-100">
              <div className="flex items-center gap-1 text-blue-700">
                <Send className="h-3.5 w-3.5 shrink-0" />
                <span>Retorno da Correção</span>
              </div>
              <div className="mt-0.5 font-semibold text-blue-950 tabular-nums">
                {formatDateBR(revisao.dataRetornoCorrecao)}
              </div>
            </div>
          ) : null}

          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <Send className="h-3.5 w-3.5 shrink-0" />
              <span>Envio para GCG</span>
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatDateBR(revisao.dataEnvioGcg)}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-slate-500">
              <GitCompare className="h-3.5 w-3.5 shrink-0" />
              <span>Retorno Contrato Assinado</span>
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

      {/* Painel recolhível: Fatos Relevantes das Unidades */}
      {totalFatosRelevantes > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50/40 shadow-xs">
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 ${
              fatosExpanded ? "border-b border-amber-200/80" : ""
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <Info className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-amber-950">
                  Fatos Relevantes das Unidades ({totalFatosRelevantes})
                </h2>
                <p className="text-xs text-amber-900/80">
                  Registros históricos vinculados às unidades deste Contrato de Gestão.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFatosExpanded((prev) => !prev)}
              aria-expanded={fatosExpanded}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 transition-colors"
            >
              {fatosExpanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Ocultar</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Expandir</span>
                </>
              )}
            </button>
          </div>

          {fatosExpanded ? (
            <div className="p-4 sm:p-5 space-y-3">
              {unidadesComFatos.map((u) => (
                <div
                  key={u.id}
                  className="rounded-lg border border-amber-200 bg-white p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      {u.nome}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                      {u.fatosRelevantes.length}{" "}
                      {u.fatosRelevantes.length === 1 ? "fato" : "fatos"}
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {u.fatosRelevantes.map((fato) => (
                      <li
                        key={fato.id}
                        className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800"
                      >
                        <p className="leading-relaxed">{fato.descricao}</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Por <strong>{fato.userName}</strong> em{" "}
                          {formatDateTimeBR(fato.createdAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Banners Informativos por Status */}
      {revisao.statusRevisao === "DEVOLVIDA_SETOR" ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50/80 px-4 py-3.5 text-xs sm:text-sm text-orange-950">
          <div className="flex items-start gap-2.5">
            <RotateCcw className="h-5 w-5 shrink-0 text-orange-700 mt-0.5" />
            <div>
              {setorView ? (
                <>
                  <p className="font-bold">
                    Revisão devolvida ao Setor de Revisão e Contratos para correção pontual (
                    {allItens.length} de {data?.totalItensRevisao ?? allItens.length} item(ns) exibido(s)).
                  </p>
                  <p className="text-orange-900/90 mt-0.5">
                    Apenas as linhas selecionadas para ajuste estão listadas abaixo com o respectivo motivo da devolução. Após corrigir os itens necessários, clique em &ldquo;Reenviar Correção (Travar Solicitação)&rdquo;.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold">
                    Revisão devolvida ao setor em{" "}
                    {formatDateBR(revisao.dataEnvioCorrecao)} —{" "}
                    {data?.itensParaCorrecaoCount ??
                      allItens.filter((it) => it.precisaCorrecao).length}{" "}
                    linha(s) marcada(s) para correção.
                  </p>
                  <p className="text-orange-900/90 mt-0.5">
                    As linhas que requerem ajuste estão destacadas abaixo com o motivo da devolução.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {revisao.statusRevisao === "AGUARDANDO_RESPOSTA" ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 text-xs sm:text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <Clock className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
            <div>
              <p className="font-bold">
                Solicitação finalizada e travada em {formatDateBR(revisao.dataEnvio)}
                {revisao.dataEnvioGcg
                  ? ` · Enviada para GCG em ${formatDateBR(revisao.dataEnvioGcg)}`
                  : ""}
                .
              </p>
              <p className="text-amber-900/90 mt-0.5">
                {revisao.dataEnvioGcg
                  ? 'Envio para a GCG registrado. Quando o contrato assinado retornar, clique em "Retorno Contrato Assinado (Iniciar Comparação)".'
                  : 'Os itens solicitados estão travados para edição comum. Registre o "Enviar para GCG" quando o processo for despachado para assinatura.'}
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
                  prefetch={false}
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
        canPostLockCorrect={allowPostLockCorrect}
        onEditItem={handleEditItem}
        onRemoveItem={handleRemoveItem}
        onCorrectItem={handleCorrectItem}
        onReturnSaved={handleItemReturnSaved}
      />

      {/* Timeline de Auditoria */}
      <AuditLogTimeline logs={auditLogs} />

      {/* Modais de Edição Aberta (montados apenas quando abertos) */}
      {headerModalOpen ? (
        <RevisaoHeaderModal
          open={headerModalOpen}
          revisao={revisao}
          onClose={() => setHeaderModalOpen(false)}
          onSaved={async () => {
            setActionBanner("Cabeçalho da revisão atualizado com sucesso.");
            await fetchRevisao(true);
          }}
        />
      ) : null}

      {itemModalOpen ? (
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
      ) : null}

      {itemToRemove ? (
        <ConfirmModal
          open
          title="Remover item da revisão"
          description={
            <span>
              Deseja remover o item{" "}
              <strong className="text-slate-900">{itemToRemove.descricao}</strong> (
              {itemToRemove.unidade.nome}) desta revisão? A ação ficará registrada no histórico de auditoria.
            </span>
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
      ) : null}

      {/* Modais de Fluxo */}
      {enviarOpen ? (
        <EnviarRevisaoModal
          open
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
      ) : null}

      {enviarGcgOpen ? (
        <EnviarGcgModal
          open
          revisao={revisao}
          onClose={() => setEnviarGcgOpen(false)}
          onSuccess={async () => {
            setActionBanner(
              "Envio para a GCG registrado. Botão de Retorno Contrato Assinado habilitado."
            );
            await fetchRevisao(true);
          }}
        />
      ) : null}

      {iniciarCompOpen ? (
        <IniciarComparacaoModal
          open
          revisao={revisao}
          onClose={() => setIniciarCompOpen(false)}
          onSuccess={async () => {
            setActionBanner(
              "Retorno do contrato assinado registrado. Revisão liberada para comparação item a item."
            );
            await fetchRevisao(true);
          }}
        />
      ) : null}

      {concluirOpen ? (
        <ConcluirRevisaoModal
          open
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
      ) : null}

      {/* Modais Exclusivos Analista Pós-Finalização */}
      {corrigirOpen && allowPostLockCorrect ? (
        <CorrigirPosLockModal
          open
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
      ) : null}

      {devolverOpen ? (
        <DevolverSetorModal
          open
          revisao={revisao}
          itens={allItens}
          onClose={() => setDevolverOpen(false)}
          onSuccess={async () => {
            setActionBanner(
              "Revisão devolvida ao setor com os motivos registrados por linha."
            );
            await fetchRevisao(true);
          }}
        />
      ) : null}

      {archiveOpen ? (
        <ConfirmModal
          open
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
      ) : null}
    </div>
  );
}
