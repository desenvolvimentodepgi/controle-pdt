"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { formatDateInputISO } from "@/lib/format";
import { UNIDADE_CATEGORIAS, type UnidadeCategoria } from "@/types/domain";
import type { UnidadeDetail } from "./types";

export interface UnitEditModalProps {
  open: boolean;
  unidade: UnidadeDetail;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function UnitEditModal({
  open,
  unidade,
  onClose,
  onSaved,
}: UnitEditModalProps) {
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState<UnidadeCategoria>(
    UNIDADE_CATEGORIAS[0]
  );
  const [contratoGestao, setContratoGestao] = useState("");
  const [aditivoAtual, setAditivoAtual] = useState("");
  const [vigenciaContratoGestao, setVigenciaContratoGestao] = useState("");
  const [ativa, setAtiva] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNome(unidade.nome);
    const knownCategories: readonly string[] = UNIDADE_CATEGORIAS;
    setCategoria(
      knownCategories.includes(unidade.categoria)
        ? (unidade.categoria as UnidadeCategoria)
        : UNIDADE_CATEGORIAS[0]
    );
    setContratoGestao(unidade.contratoGestao);
    setAditivoAtual(unidade.aditivoAtual);
    setVigenciaContratoGestao(
      formatDateInputISO(unidade.vigenciaContratoGestao)
    );
    setAtiva(unidade.ativa && unidade.archivedAt === null);
    setError(null);
  }, [open, unidade]);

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

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    if (
      !nome.trim() ||
      !categoria ||
      !contratoGestao.trim() ||
      !aditivoAtual.trim() ||
      !vigenciaContratoGestao
    ) {
      setError("Preencha todos os campos obrigatórios da unidade.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/unidades/${unidade.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim(),
          categoria,
          contratoGestao: contratoGestao.trim(),
          aditivoAtual: aditivoAtual.trim(),
          vigenciaContratoGestao,
          ativa,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error || "Não foi possível atualizar a unidade.");
        return;
      }

      await onSaved();
      onClose();
    } catch {
      setError("Erro de conexão ao salvar os dados da unidade.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="editar-unidade-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2
            id="editar-unidade-title"
            className="text-base font-semibold text-slate-900"
          >
            Editar Dados da Unidade
          </h2>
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
          <div className="space-y-1.5">
            <label
              htmlFor="edit-unidade-nome"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Nome da Unidade <span className="text-rose-600">*</span>
            </label>
            <input
              id="edit-unidade-nome"
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              disabled={saving}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-unidade-categoria"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Tipo da Unidade <span className="text-rose-600">*</span>
            </label>
            <select
              id="edit-unidade-categoria"
              required
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as UnidadeCategoria)}
              disabled={saving}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
            >
              {UNIDADE_CATEGORIAS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-unidade-contrato"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Contrato de Gestão <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-unidade-contrato"
                type="text"
                required
                value={contratoGestao}
                onChange={(e) => setContratoGestao(e.target.value)}
                disabled={saving}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-unidade-aditivo"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Aditivo Atual <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-unidade-aditivo"
                type="text"
                required
                value={aditivoAtual}
                onChange={(e) => setAditivoAtual(e.target.value)}
                disabled={saving}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-unidade-vigencia"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Vigência do Contrato de Gestão{" "}
              <span className="text-rose-600">*</span>
            </label>
            <input
              id="edit-unidade-vigencia"
              type="date"
              required
              value={vigenciaContratoGestao}
              onChange={(e) => setVigenciaContratoGestao(e.target.value)}
              disabled={saving}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
              Ativo <span className="text-rose-600">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Status ativo da unidade">
              <button
                type="button"
                role="radio"
                aria-checked={ativa}
                disabled={saving}
                onClick={() => setAtiva(true)}
                className={`rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-50 ${
                  ativa
                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <div className="text-sm font-semibold">Sim — Ativa</div>
                <div className="text-[11px] opacity-80">
                  Visível em todo o sistema
                </div>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={!ativa}
                disabled={saving}
                onClick={() => setAtiva(false)}
                className={`rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-50 ${
                  !ativa
                    ? "border-amber-600 bg-amber-50 text-amber-950 ring-1 ring-amber-600/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <div className="text-sm font-semibold">Não — Inativa</div>
                <div className="text-[11px] opacity-80">
                  Oculta nas demais páginas
                </div>
              </button>
            </div>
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
              {saving ? "Salvando..." : "Salvar Alterações"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
