"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  FileSpreadsheet,
  History,
  Layers,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { formatCurrencyBRL } from "@/lib/format";
import { useSessionUser } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  LinhaFormModal,
  type LinhaFormMode,
} from "@/components/unidade/LinhaFormModal";
import { UnitAuditSection } from "@/components/unidade/UnitAuditSection";
import { UnitEditModal } from "@/components/unidade/UnitEditModal";
import { UnitHeader } from "@/components/unidade/UnitHeader";
import { UnitHistorySection } from "@/components/unidade/UnitHistorySection";
import { UnitLinesSection } from "@/components/unidade/UnitLinesSection";
import { UnitRevisionsSection } from "@/components/unidade/UnitRevisionsSection";
import type {
  LinhaPdtRecord,
  UnidadeDetailResponse,
} from "@/components/unidade/types";

export default function UnidadeDetailPage() {
  const params = useParams<{ id: string }>();
  const unidadeId = typeof params?.id === "string" ? params.id : "";
  const user = useSessionUser();

  const [data, setData] = useState<UnidadeDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modais de Unidade
  const [editUnitOpen, setEditUnitOpen] = useState(false);
  const [unitArchiveModalOpen, setUnitArchiveModalOpen] = useState(false);
  const [unitArchiveLoading, setUnitArchiveLoading] = useState(false);
  const [unitArchiveError, setUnitArchiveError] = useState<string | null>(null);

  // Modais de Linha
  const [linhaModal, setLinhaModal] = useState<{
    open: boolean;
    mode: LinhaFormMode;
    linha: LinhaPdtRecord | null;
  }>({
    open: false,
    mode: "create",
    linha: null,
  });

  const [archiveLinhaTarget, setArchiveLinhaTarget] =
    useState<LinhaPdtRecord | null>(null);
  const [archiveLinhaLoading, setArchiveLinhaLoading] = useState(false);
  const [archiveLinhaError, setArchiveLinhaError] = useState<string | null>(
    null
  );

  const loadUnitDetails = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!unidadeId) return;
      const silent = options?.silent ?? false;

      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setNotFound(false);

      try {
        const response = await fetch(`/api/unidades/${unidadeId}`, {
          cache: "no-store",
        });

        const payload = (await response
          .json()
          .catch(() => ({}))) as Partial<UnidadeDetailResponse> & {
          error?: string;
        };

        if (response.status === 404) {
          setNotFound(true);
          setData(null);
          return;
        }

        if (!response.ok || !payload.unidade) {
          throw new Error(
            payload.error ||
              "Não foi possível carregar os detalhes da unidade."
          );
        }

        setData({
          unidade: payload.unidade,
          linhas: Array.isArray(payload.linhas) ? payload.linhas : [],
          historicos: Array.isArray(payload.historicos)
            ? payload.historicos
            : [],
          revisoes: Array.isArray(payload.revisoes) ? payload.revisoes : [],
          auditLogs: Array.isArray(payload.auditLogs) ? payload.auditLogs : [],
        });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Erro de conexão ao consultar os detalhes da unidade."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [unidadeId]
  );

  useEffect(() => {
    void loadUnitDetails();
  }, [loadUnitDetails]);

  async function handleConfirmUnitArchiveToggle() {
    if (!data || unitArchiveLoading) return;
    setUnitArchiveLoading(true);
    setUnitArchiveError(null);

    const isCurrentlyActive = data.unidade.ativa;
    try {
      const response = await fetch(`/api/unidades/${data.unidade.id}`, {
        method: isCurrentlyActive ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: isCurrentlyActive
          ? JSON.stringify({})
          : JSON.stringify({ ativa: true }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setUnitArchiveError(
          payload.error ||
            (isCurrentlyActive
              ? "Não foi possível arquivar a unidade."
              : "Não foi possível reativar a unidade.")
        );
        return;
      }

      setUnitArchiveModalOpen(false);
      await loadUnitDetails({ silent: true });
    } catch {
      setUnitArchiveError("Erro de conexão ao atualizar o status da unidade.");
    } finally {
      setUnitArchiveLoading(false);
    }
  }

  async function handleConfirmArchiveLinha() {
    if (!archiveLinhaTarget || archiveLinhaLoading) return;
    setArchiveLinhaLoading(true);
    setArchiveLinhaError(null);

    try {
      const response = await fetch(`/api/linhas/${archiveLinhaTarget.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setArchiveLinhaError(
          payload.error || "Não foi possível arquivar a linha do PDT."
        );
        return;
      }

      setArchiveLinhaTarget(null);
      await loadUnitDetails({ silent: true });
    } catch {
      setArchiveLinhaError("Erro de conexão ao arquivar a linha do PDT.");
    } finally {
      setArchiveLinhaLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs">
          <div className="h-6 w-40 animate-pulse rounded bg-slate-200" />
          <div className="h-8 w-3/4 max-w-lg animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-2/3 max-w-md animate-pulse rounded bg-slate-200" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs"
            />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 sm:p-10 text-center shadow-xs space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Building2 className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">
            Unidade não encontrada
          </h1>
          <p className="text-sm text-slate-600">
            O identificador solicitado não corresponde a nenhuma unidade
            cadastrada no sistema.
          </p>
        </div>
        <Link
          href="/unidades"
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para Plano de Trabalho</span>
        </Link>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 space-y-4 text-rose-900">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
          <div className="space-y-1">
            <h1 className="text-base font-bold">
              Erro ao carregar detalhes da unidade
            </h1>
            <p className="text-sm text-rose-800">{error}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadUnitDetails()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Tentar novamente</span>
          </button>
          <Link
            href="/unidades"
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { unidade, linhas, historicos, revisoes, auditLogs } = data;

  return (
    <div className="space-y-6">
      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadUnitDetails({ silent: true })}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Atualizar</span>
          </button>
        </div>
      ) : null}

      {/* Cabeçalho da Unidade e Cards Financeiros */}
      <UnitHeader
        unidade={unidade}
        user={user}
        onEditUnit={() => setEditUnitOpen(true)}
        onToggleArchiveUnit={() => {
          setUnitArchiveError(null);
          setUnitArchiveModalOpen(true);
        }}
      />

      {/* Navegação rápida entre os blocos */}
      <nav
        aria-label="Atalhos das seções da unidade"
        className="flex items-center justify-between gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-xs"
      >
        <div className="flex items-center gap-1.5 sm:gap-2">
          <a
            href="#servicos"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900"
          >
            <Layers className="h-3.5 w-3.5 text-blue-700" />
            <span>Serviços Atuais ({linhas.length})</span>
          </a>
          <a
            href="#revisoes"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-blue-700" />
            <span>Revisões ({revisoes.length})</span>
          </a>
          <a
            href="#historico"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900"
          >
            <History className="h-3.5 w-3.5 text-blue-700" />
            <span>Histórico ({historicos.length})</span>
          </a>
          <a
            href="#auditoria"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-700" />
            <span>Auditoria ({auditLogs.length})</span>
          </a>
        </div>

        {refreshing ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-slate-500 pr-1">
            <RefreshCw className="h-3 w-3 animate-spin" />
            <span>Atualizando...</span>
          </span>
        ) : null}
      </nav>

      {/* Bloco 1: Serviços / Linhas Atuais */}
      <UnitLinesSection
        linhas={linhas}
        unidadeAtiva={unidade.ativa && unidade.archivedAt === null}
        user={user}
        onCreateLinha={() =>
          setLinhaModal({ open: true, mode: "create", linha: null })
        }
        onEditLinhaFull={(linha) =>
          setLinhaModal({ open: true, mode: "edit_full", linha })
        }
        onEditLinhaContract={(linha) =>
          setLinhaModal({ open: true, mode: "edit_contract", linha })
        }
        onArchiveLinha={(linha) => {
          setArchiveLinhaError(null);
          setArchiveLinhaTarget(linha);
        }}
      />

      {/* Bloco 2: Revisões e Comparativo */}
      <UnitRevisionsSection
        revisoes={revisoes}
        unidadeId={unidade.id}
        contratoGestao={unidade.contratoGestao}
      />

      {/* Bloco 3: Histórico de Versões */}
      <UnitHistorySection historicos={historicos} />

      {/* Bloco 4: Log de Auditoria */}
      <UnitAuditSection auditLogs={auditLogs} />

      {/* Modal Editar Unidade */}
      <UnitEditModal
        open={editUnitOpen}
        unidade={unidade}
        onClose={() => setEditUnitOpen(false)}
        onSaved={() => loadUnitDetails({ silent: true })}
      />

      {/* Modal Arquivar / Reativar Unidade */}
      <ConfirmModal
        open={unitArchiveModalOpen}
        title={unidade.ativa ? "Arquivar Unidade" : "Reativar Unidade"}
        variant={unidade.ativa ? "danger" : "primary"}
        confirmLabel={
          unidade.ativa ? "Arquivar Unidade" : "Reativar Unidade"
        }
        description={
          unidade.ativa ? (
            <span>
              Deseja realmente arquivar a unidade{" "}
              <strong className="text-slate-900">{unidade.nome}</strong>? Ela
              ficará marcada como inativa e deixará de aparecer nas listagens
              padrão até ser reativada.
            </span>
          ) : (
            <span>
              Deseja reativar a unidade{" "}
              <strong className="text-slate-900">{unidade.nome}</strong> para
              que volte a operar normalmente no Plano de Trabalho?
            </span>
          )
        }
        loading={unitArchiveLoading}
        error={unitArchiveError}
        onCancel={() => {
          if (!unitArchiveLoading) setUnitArchiveModalOpen(false);
        }}
        onConfirm={handleConfirmUnitArchiveToggle}
      />

      {/* Modal Criar / Editar Linha do PDT / Atualizar Contratação */}
      <LinhaFormModal
        open={linhaModal.open}
        mode={linhaModal.mode}
        unidadeId={unidade.id}
        linha={linhaModal.linha}
        onClose={() => setLinhaModal((prev) => ({ ...prev, open: false }))}
        onSaved={() => loadUnitDetails({ silent: true })}
      />

      {/* Modal Arquivar Linha do PDT */}
      <ConfirmModal
        open={archiveLinhaTarget !== null}
        title="Arquivar Linha do PDT"
        variant="danger"
        confirmLabel="Arquivar Linha"
        description={
          archiveLinhaTarget ? (
            <div className="space-y-2">
              <p>
                Confirma o arquivamento da linha{" "}
                <strong className="text-slate-900">
                  {archiveLinhaTarget.codigoLinha
                    ? `[${archiveLinhaTarget.codigoLinha}] `
                    : ""}
                  {archiveLinhaTarget.descricao}
                </strong>
                ?
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Valor atual:{" "}
                <strong>
                  {formatCurrencyBRL(archiveLinhaTarget.valorAtual)}
                </strong>
                . Esta ação removerá a linha dos totais vigentes e ficará
                registrada no log de auditoria.
              </p>
            </div>
          ) : null
        }
        loading={archiveLinhaLoading}
        error={archiveLinhaError}
        onCancel={() => {
          if (!archiveLinhaLoading) setArchiveLinhaTarget(null);
        }}
        onConfirm={handleConfirmArchiveLinha}
      />
    </div>
  );
}
