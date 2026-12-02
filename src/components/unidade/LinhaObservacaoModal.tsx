"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MessageSquareText, X } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import type { LinhaPdtRecord } from "./types";

export interface LinhaObservacaoModalProps {
  open: boolean;
  linha: LinhaPdtRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function LinhaObservacaoModal({
  open,
  linha,
  onClose,
  onSaved,
}: LinhaObservacaoModalProps) {
  const [observacao, setObservacao] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !linha) return;
    setObservacao(linha.observacao ?? "");
    setError(null);
  }, [open, linha]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, saving, onClose]);

  if (!open || !linha) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!linha || saving) return;

    setSaving(true);
    setError(null);
    const trimmed = observacao.trim();

    try {
      const response = await fetch(`/api/linhas/${linha.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          observacao: trimmed.length > 0 ? trimmed : null,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setError(
          payload.error || "Não foi possível salvar a observação da linha."
        );
        return;
      }

      await onSaved();
      onClose();
    } catch {
      setError("Erro de conexão ao salvar a observação da linha.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="linha-observacao-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-blue-700" />
            <h2
              id="linha-observacao-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              {linha.observacao ? "Editar Observação da Linha" : "Adicionar Observação à Linha"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {linha.codigoLinha ? (
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                  {linha.codigoLinha}
                </span>
              ) : null}
              <StatusBadge kind="custeio" value={linha.custeio} size="sm" />
              {linha.area ? (
                <span className="text-[11px] font-medium text-slate-500">
                  {linha.area}
                </span>
              ) : null}
            </div>
            <p className="text-xs font-semibold text-slate-900 leading-snug">
              {linha.descricao}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="linha-observacao-rapida"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Observação
            </label>
            <textarea
              id="linha-observacao-rapida"
              rows={4}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              disabled={saving}
              placeholder="Registre observações operacionais, contratuais, pendências ou notas de acompanhamento..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
            />
            <p className="text-[11px] text-slate-500">
              Deixe em branco para remover a observação atual. A alteração fica
              registrada no log de auditoria.
            </p>
          </div>

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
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
              {saving ? "Salvando..." : "Salvar Observação"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
