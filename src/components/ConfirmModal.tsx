"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, X } from "lucide-react";

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger" | "warning";
  requireMotivo?: boolean;
  motivoLabel?: string;
  motivoPlaceholder?: string;
  minMotivoLength?: number;
  loading?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (motivo?: string) => void | Promise<void>;
}

const CONFIRM_BUTTON_CLASSES: Record<"primary" | "danger" | "warning", string> = {
  primary: "bg-blue-700 hover:bg-blue-800 text-white focus-visible:ring-blue-600",
  danger: "bg-rose-600 hover:bg-rose-700 text-white focus-visible:ring-rose-600",
  warning: "bg-amber-600 hover:bg-amber-700 text-white focus-visible:ring-amber-600",
};

const ICON_BG_CLASSES: Record<"primary" | "danger" | "warning", string> = {
  primary: "bg-blue-50 text-blue-700",
  danger: "bg-rose-50 text-rose-600",
  warning: "bg-amber-50 text-amber-600",
};

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "primary",
  requireMotivo = false,
  motivoLabel = "Motivo / Justificativa obrigatória",
  motivoPlaceholder = "Descreva o motivo desta ação (mínimo 5 caracteres)...",
  minMotivoLength = 5,
  loading = false,
  error = null,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  const [motivo, setMotivo] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMotivo("");
      setLocalError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading) {
        onCancel();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const trimmedMotivo = motivo.trim();
  const isMotivoInvalid = requireMotivo && trimmedMotivo.length < minMotivoLength;

  async function handleConfirm() {
    if (requireMotivo && trimmedMotivo.length < minMotivoLength) {
      setLocalError(
        `Informe um motivo com pelo menos ${minMotivoLength} caracteres.`
      );
      return;
    }
    setLocalError(null);
    await onConfirm(requireMotivo ? trimmedMotivo : undefined);
  }

  const displayedError = error ?? localError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ICON_BG_CLASSES[variant]}`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2
              id="confirm-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {description ? (
            <div className="text-sm leading-relaxed text-slate-600">
              {description}
            </div>
          ) : null}

          {requireMotivo ? (
            <div className="space-y-1.5">
              <label
                htmlFor="confirm-modal-motivo"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                {motivoLabel} <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="confirm-modal-motivo"
                rows={3}
                value={motivo}
                onChange={(e) => {
                  setMotivo(e.target.value);
                  if (localError) setLocalError(null);
                }}
                disabled={loading}
                placeholder={motivoPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-50"
              />
              <p className="text-xs text-slate-500">
                Esta justificativa será registrada no histórico de auditoria.
              </p>
            </div>
          ) : null}

          {displayedError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {displayedError}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 rounded-b-xl">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || isMotivoInvalid}
            className={`rounded-lg px-4 py-2 text-sm font-semibold shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${CONFIRM_BUTTON_CLASSES[variant]}`}
          >
            {loading ? "Processando..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmModal;
