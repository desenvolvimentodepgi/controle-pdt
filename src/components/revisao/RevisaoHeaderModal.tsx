"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { formatDateInputISO } from "@/lib/format";
import type { RevisaoCabecalho } from "./types";

export interface RevisaoHeaderModalProps {
  open: boolean;
  revisao: RevisaoCabecalho;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function RevisaoHeaderModal({
  open,
  revisao,
  onClose,
  onSaved,
}: RevisaoHeaderModalProps) {
  const [tituloReferencia, setTituloReferencia] = useState("");
  const [processoSei, setProcessoSei] = useState("");
  const [contratoGestao, setContratoGestao] = useState("");
  const [aditivoAlvo, setAditivoAlvo] = useState("");
  const [dataChegada, setDataChegada] = useState("");
  const [prazoRespostaSei, setPrazoRespostaSei] = useState("");
  const [observacaoGeral, setObservacaoGeral] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTituloReferencia(revisao.tituloReferencia);
    setProcessoSei(revisao.processoSei);
    setContratoGestao(revisao.contratoGestao);
    setAditivoAlvo(revisao.aditivoAlvo);
    setDataChegada(formatDateInputISO(revisao.dataChegada));
    setPrazoRespostaSei(formatDateInputISO(revisao.prazoRespostaSei));
    setObservacaoGeral(revisao.observacaoGeral ?? "");
    setError(null);
  }, [open, revisao]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (tituloReferencia.trim().length < 2) {
      setError("Informe o título de referência da revisão.");
      return;
    }
    if (!processoSei.trim()) {
      setError("Informe o número do Processo SEI.");
      return;
    }
    if (!contratoGestao.trim()) {
      setError("Informe o Contrato de Gestão.");
      return;
    }
    if (!aditivoAlvo.trim()) {
      setError("Informe o Aditivo Alvo.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/revisoes/${revisao.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tituloReferencia: tituloReferencia.trim(),
          processoSei: processoSei.trim(),
          contratoGestao: contratoGestao.trim(),
          aditivoAlvo: aditivoAlvo.trim(),
          dataChegada: dataChegada || null,
          prazoRespostaSei: prazoRespostaSei || null,
          observacaoGeral: observacaoGeral.trim() ? observacaoGeral.trim() : null,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível atualizar o cabeçalho da revisão.");
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar alterações.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-header-modal-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="edit-header-modal-title" className="text-base font-bold text-slate-900">
              Editar Dados da Revisão
            </h2>
            <p className="text-xs text-slate-500">
              Atualize as informações gerais do processo enquanto a revisão está aberta.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            aria-label="Fechar modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2 space-y-1">
              <label
                htmlFor="rev-titulo"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Título de Referência <span className="text-rose-600">*</span>
              </label>
              <input
                id="rev-titulo"
                type="text"
                required
                value={tituloReferencia}
                onChange={(e) => setTituloReferencia(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-sei"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Processo SEI <span className="text-rose-600">*</span>
              </label>
              <input
                id="rev-sei"
                type="text"
                required
                value={processoSei}
                onChange={(e) => setProcessoSei(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-contrato"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Contrato de Gestão <span className="text-rose-600">*</span>
              </label>
              <input
                id="rev-contrato"
                type="text"
                required
                value={contratoGestao}
                onChange={(e) => setContratoGestao(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-aditivo"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Aditivo Alvo <span className="text-rose-600">*</span>
              </label>
              <input
                id="rev-aditivo"
                type="text"
                required
                value={aditivoAlvo}
                onChange={(e) => setAditivoAlvo(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-chegada"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Data de Recebimento (SEI) (opcional)
              </label>
              <input
                id="rev-chegada"
                type="date"
                value={dataChegada}
                onChange={(e) => setDataChegada(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-prazo-sei"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Prazo de Resposta (SEI) (opcional)
              </label>
              <input
                id="rev-prazo-sei"
                type="date"
                value={prazoRespostaSei}
                onChange={(e) => setPrazoRespostaSei(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label
                htmlFor="rev-obs"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Observação Geral
              </label>
              <textarea
                id="rev-obs"
                rows={3}
                value={observacaoGeral}
                onChange={(e) => setObservacaoGeral(e.target.value)}
                disabled={loading}
                placeholder="Notas sobre o processo de revisão, escopo ou prazos..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>
          </div>

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
            >
              {loading ? "Salvando..." : "Salvar Alterações"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
