"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Clock,
  Info,
  MessageSquarePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { formatDateTimeBR } from "@/lib/format";
import type { SessionUser } from "@/types/domain";
import { ConfirmModal } from "@/components/ConfirmModal";
import { StatusBadge } from "@/components/StatusBadge";
import type { FatoRelevanteUnidadeRecord } from "./types";

export interface UnitFatosRelevantesSectionProps {
  unidadeId: string;
  unidadeAtiva: boolean;
  fatosRelevantes: FatoRelevanteUnidadeRecord[];
  user: SessionUser | null;
  createModalOpen: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  onChanged: () => Promise<void> | void;
}

export function UnitFatosRelevantesSection({
  unidadeId,
  unidadeAtiva,
  fatosRelevantes,
  user,
  createModalOpen,
  onOpenCreateModal,
  onCloseCreateModal,
  onChanged,
}: UnitFatosRelevantesSectionProps) {
  const [editingFato, setEditingFato] =
    useState<FatoRelevanteUnidadeRecord | null>(null);
  const [descricao, setDescricao] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] =
    useState<FatoRelevanteUnidadeRecord | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isFormModalOpen = createModalOpen || editingFato !== null;

  useEffect(() => {
    if (!isFormModalOpen) return;
    if (editingFato) {
      setDescricao(editingFato.descricao);
    } else {
      setDescricao("");
    }
    setFormError(null);
  }, [isFormModalOpen, editingFato]);

  useEffect(() => {
    if (!isFormModalOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) {
        setEditingFato(null);
        onCloseCreateModal();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFormModalOpen, saving, onCloseCreateModal]);

  function handleCloseFormModal() {
    if (saving) return;
    setEditingFato(null);
    onCloseCreateModal();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const trimmed = descricao.trim();
    if (trimmed.length < 3) {
      setFormError(
        "A descrição do fato relevante deve ter pelo menos 3 caracteres."
      );
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const endpoint = editingFato
        ? `/api/unidades/${unidadeId}/fatos-relevantes/${editingFato.id}`
        : `/api/unidades/${unidadeId}/fatos-relevantes`;
      const method = editingFato ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ descricao: trimmed }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setFormError(
          payload.error || "Não foi possível salvar o fato relevante."
        );
        return;
      }

      setEditingFato(null);
      onCloseCreateModal();
      await onChanged();
    } catch {
      setFormError("Erro de conexão ao salvar o fato relevante.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleteLoading) return;
    setDeleteLoading(true);
    setDeleteError(null);

    try {
      const response = await fetch(
        `/api/unidades/${unidadeId}/fatos-relevantes/${deleteTarget.id}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setDeleteError(
          payload.error || "Não foi possível excluir o fato relevante."
        );
        return;
      }

      setDeleteTarget(null);
      await onChanged();
    } catch {
      setDeleteError("Erro de conexão ao excluir o fato relevante.");
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <section
      id="fatos-relevantes"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Cabeçalho da Seção */}
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Fatos Relevantes da Unidade
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
              {fatosRelevantes.length}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Registro cronológico de eventos, alertas e decisões operacionais da
            unidade.
          </p>
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => {
              setEditingFato(null);
              onOpenCreateModal();
            }}
            disabled={!unidadeAtiva}
            title={
              unidadeAtiva
                ? "Registrar novo fato relevante na unidade"
                : "Reative a unidade para registrar fatos relevantes"
            }
            className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto rounded-lg bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Fato Relevante</span>
          </button>
        ) : null}
      </div>

      {/* Nota explicativa */}
      <div className="border-b border-slate-100 bg-blue-50/60 px-4 py-3 sm:px-5 flex items-start gap-2.5 text-xs text-blue-900">
        <Info className="h-4 w-4 shrink-0 text-blue-700 mt-0.5" />
        <p>
          <strong>Visibilidade em Revisões:</strong> todas as anotações
          registradas aqui aparecem automaticamente como contexto para a equipe
          ao iniciar ou abrir revisões do PDT desta unidade.
        </p>
      </div>

      {/* Lista cronológica */}
      {fatosRelevantes.length === 0 ? (
        <div className="p-8 text-center space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <MessageSquarePlus className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-slate-700">
            Nenhum fato relevante registrado para esta unidade até o momento.
          </p>
          <p className="text-xs text-slate-500">
            Use &ldquo;Novo Fato Relevante&rdquo; para anotar informações que
            devem ser consideradas nas próximas revisões.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {fatosRelevantes.map((fato) => {
            const canManageFato = Boolean(
              user && (user.id === fato.userId || user.role === "ANALISTA")
            );
            const wasEdited =
              fato.updatedAt &&
              fato.createdAt &&
              new Date(fato.updatedAt).getTime() -
                new Date(fato.createdAt).getTime() >
                1000;

            return (
              <li
                key={fato.id}
                className="p-4 sm:px-5 hover:bg-slate-50/60 transition-colors space-y-2"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-600 tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {formatDateTimeBR(fato.createdAt)}
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="font-semibold text-slate-900">
                      {fato.userName}
                    </span>
                    <StatusBadge kind="role" value={fato.userRole} size="sm" />
                    {wasEdited ? (
                      <span className="text-[11px] text-slate-400">
                        (editado em {formatDateTimeBR(fato.updatedAt)})
                      </span>
                    ) : null}
                  </div>

                  {canManageFato ? (
                    <div className="flex items-center gap-1.5 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => {
                          onCloseCreateModal();
                          setEditingFato(fato);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        title="Editar fato relevante"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(fato);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                        title="Excluir fato relevante"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Excluir</span>
                      </button>
                    </div>
                  ) : null}
                </div>

                <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {fato.descricao}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal Criar / Editar Fato Relevante */}
      {isFormModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fato-relevante-modal-title"
          onClick={handleCloseFormModal}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-blue-700" />
                <h3
                  id="fato-relevante-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {editingFato
                    ? "Editar Fato Relevante"
                    : "Novo Fato Relevante da Unidade"}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseFormModal}
                disabled={saving}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2.5 text-xs text-blue-900">
                Este registro aparecerá automaticamente sempre que uma nova
                revisão do PDT for iniciada ou aberta para esta unidade.
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="fato-relevante-descricao"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Descrição do Fato Relevante{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="fato-relevante-descricao"
                  rows={4}
                  required
                  minLength={3}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  disabled={saving}
                  placeholder="Descreva o fato relevante, decisão técnica, alteração operacional ou observação importante para futuras revisões..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                />
                <p className="text-[11px] text-slate-500">
                  Mínimo de 3 caracteres.
                </p>
              </div>

              {formError ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {formError}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleCloseFormModal}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {saving
                    ? "Salvando..."
                    : editingFato
                      ? "Salvar Alterações"
                      : "Registrar Fato Relevante"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Confirmar Exclusão */}
      <ConfirmModal
        open={deleteTarget !== null}
        title="Excluir Fato Relevante"
        variant="danger"
        confirmLabel="Excluir Fato"
        description={
          deleteTarget ? (
            <div className="space-y-2">
              <p>
                Confirma a exclusão deste fato relevante registrado por{" "}
                <strong className="text-slate-900">
                  {deleteTarget.userName}
                </strong>
                ?
              </p>
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700 whitespace-pre-wrap">
                {deleteTarget.descricao}
              </p>
            </div>
          ) : null
        }
        loading={deleteLoading}
        error={deleteError}
        onCancel={() => {
          if (!deleteLoading) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
