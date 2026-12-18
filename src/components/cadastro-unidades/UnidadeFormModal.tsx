"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Building2, CheckCircle2, EyeOff, X } from "lucide-react";
import { formatDateInputISO } from "@/lib/format";
import { UNIDADE_CATEGORIAS, type UnidadeCategoria } from "@/types/constants";
import { isUnidadeAtiva, type CadastroUnidadeItem } from "./types";

export interface UnidadeFormModalProps {
  open: boolean;
  unidade: CadastroUnidadeItem | null;
  contratosSugeridos: string[];
  onClose: () => void;
  onSaved: (feedbackMessage: string) => Promise<void> | void;
}

export function UnidadeFormModal({
  open,
  unidade,
  contratosSugeridos,
  onClose,
  onSaved,
}: UnidadeFormModalProps) {
  const isEditing = unidade !== null;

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

    if (unidade) {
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
      setAtiva(isUnidadeAtiva(unidade));
    } else {
      setNome("");
      setCategoria(UNIDADE_CATEGORIAS[0]);
      setContratoGestao("");
      setAditivoAtual("");
      setVigenciaContratoGestao("");
      setAtiva(true);
    }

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

    const trimmedNome = nome.trim();
    const trimmedContrato = contratoGestao.trim();
    const trimmedAditivo = aditivoAtual.trim();

    if (
      !trimmedNome ||
      !categoria ||
      !trimmedContrato ||
      !trimmedAditivo ||
      !vigenciaContratoGestao
    ) {
      setError("Preencha todos os campos obrigatórios da unidade.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const endpoint = isEditing
        ? `/api/unidades/${unidade.id}`
        : "/api/unidades";
      const method = isEditing ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: trimmedNome,
          categoria,
          contratoGestao: trimmedContrato,
          aditivoAtual: trimmedAditivo,
          vigenciaContratoGestao,
          ativa,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setError(
          payload.error ||
            (isEditing
              ? "Não foi possível atualizar a unidade."
              : "Não foi possível cadastrar a unidade.")
        );
        return;
      }

      const message = isEditing
        ? `Unidade "${trimmedNome}" atualizada com sucesso.`
        : `Unidade "${trimmedNome}" cadastrada com sucesso.`;

      await onSaved(message);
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
      aria-labelledby="cadastro-unidade-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Building2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="cadastro-unidade-modal-title"
                className="text-base font-semibold text-slate-900 truncate"
              >
                {isEditing ? "Editar Unidade" : "Nova Unidade"}
              </h2>
              <p className="text-xs text-slate-500">
                {isEditing
                  ? "Atualize os dados cadastrais e a visibilidade da unidade."
                  : "Cadastre uma nova unidade de saúde vinculada a um contrato de gestão."}
              </p>
            </div>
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
          {/* 1. Unidade */}
          <div className="space-y-1.5">
            <label
              htmlFor="cadastro-unidade-nome"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Unidade <span className="text-rose-600">*</span>
            </label>
            <input
              id="cadastro-unidade-nome"
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              disabled={saving}
              placeholder="Ex.: HOSPITAL REGIONAL DE..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
            />
          </div>

          {/* 2. Tipo da Unidade */}
          <div className="space-y-1.5">
            <label
              htmlFor="cadastro-unidade-tipo"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Tipo da Unidade <span className="text-rose-600">*</span>
            </label>
            <select
              id="cadastro-unidade-tipo"
              required
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as UnidadeCategoria)}
              disabled={saving}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
            >
              {UNIDADE_CATEGORIAS.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Contrato & 4. Aditivo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cadastro-unidade-contrato"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Contrato <span className="text-rose-600">*</span>
              </label>
              <input
                id="cadastro-unidade-contrato"
                type="text"
                required
                list="cadastro-contratos-sugeridos"
                value={contratoGestao}
                onChange={(e) => setContratoGestao(e.target.value)}
                disabled={saving}
                placeholder="Ex.: CT 001/2024"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
              />
              <datalist id="cadastro-contratos-sugeridos">
                {contratosSugeridos.map((ct) => (
                  <option key={ct} value={ct} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cadastro-unidade-aditivo"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Aditivo <span className="text-rose-600">*</span>
              </label>
              <input
                id="cadastro-unidade-aditivo"
                type="text"
                required
                value={aditivoAtual}
                onChange={(e) => setAditivoAtual(e.target.value)}
                disabled={saving}
                placeholder="Ex.: 1º Termo Aditivo"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
              />
            </div>
          </div>

          {/* 5. Vigência */}
          <div className="space-y-1.5">
            <label
              htmlFor="cadastro-unidade-vigencia"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Vigência <span className="text-rose-600">*</span>
            </label>
            <input
              id="cadastro-unidade-vigencia"
              type="date"
              required
              value={vigenciaContratoGestao}
              onChange={(e) => setVigenciaContratoGestao(e.target.value)}
              disabled={saving}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
            />
          </div>

          {/* 6. Ativo (Sim / Não) */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
              Ativo <span className="text-rose-600">*</span>
            </span>
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              role="radiogroup"
              aria-label="Unidade ativa"
            >
              <button
                type="button"
                role="radio"
                aria-checked={ativa}
                disabled={saving}
                onClick={() => setAtiva(true)}
                className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-50 ${
                  ativa
                    ? "border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-600/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <CheckCircle2
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    ativa ? "text-emerald-600" : "text-slate-400"
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold">Sim — Ativa</div>
                  <div className="text-[11px] leading-snug opacity-80">
                    Visível em todo o sistema
                  </div>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={!ativa}
                disabled={saving}
                onClick={() => setAtiva(false)}
                className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-50 ${
                  !ativa
                    ? "border-amber-600 bg-amber-50 text-amber-950 ring-1 ring-amber-600/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <EyeOff
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    !ativa ? "text-amber-600" : "text-slate-400"
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold">Não — Inativa</div>
                  <div className="text-[11px] leading-snug opacity-80">
                    Oculta nas demais páginas
                  </div>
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
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 transition-colors disabled:opacity-50"
            >
              {saving
                ? "Salvando..."
                : isEditing
                  ? "Salvar Alterações"
                  : "Cadastrar Unidade"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
