"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Lock, X } from "lucide-react";
import {
  CUSTEIO_LABELS,
  STATUS_CONTRATO_LABELS,
  TIPO_CONTRATO_LABELS,
  formatCurrencyBRL,
  parseCurrencyBRL,
} from "@/lib/format";
import {
  CUSTEIOS,
  STATUS_CONTRATO,
  TIPO_CONTRATO,
  type Custeio,
} from "@/types/constants";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDecimalInputBR, type LinhaPdtRecord } from "./types";

export type LinhaFormMode = "create" | "edit_full" | "edit_contract";

export interface LinhaFormModalProps {
  open: boolean;
  mode: LinhaFormMode;
  unidadeId: string;
  linha: LinhaPdtRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function LinhaFormModal({
  open,
  mode,
  unidadeId,
  linha,
  onClose,
  onSaved,
}: LinhaFormModalProps) {
  const isContractOnly = mode === "edit_contract";
  const isCreate = mode === "create";

  const [codigoLinha, setCodigoLinha] = useState("");
  const [area, setArea] = useState("");
  const [descricao, setDescricao] = useState("");
  const [custeio, setCusteio] = useState<Custeio>("REGULAR");
  const [valorInput, setValorInput] = useState("");

  // 5 campos de contratação
  const [statusContratoAtual, setStatusContratoAtual] = useState("NAO_CONTRATADO");
  const [tipoContratoAtual, setTipoContratoAtual] = useState("NAO_CONTRATADO");
  const [processoSeiContratacao, setProcessoSeiContratacao] = useState("");
  const [fornecedorNome, setFornecedorNome] = useState("");
  const [observacao, setObservacao] = useState("");
  const [motivoInclusao, setMotivoInclusao] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    if (linha) {
      setCodigoLinha(linha.codigoLinha ?? "");
      setArea(linha.area ?? "");
      setDescricao(linha.descricao);
      setCusteio(
        linha.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR"
      );
      setValorInput(formatDecimalInputBR(linha.valorAtual));
      const normalizedStatus =
        !linha.statusContratoAtual || linha.statusContratoAtual === "N_A"
          ? "NAO_CONTRATADO"
          : linha.statusContratoAtual;
      const normalizedTipo =
        !linha.tipoContratoAtual || linha.tipoContratoAtual === "N_A"
          ? "NAO_CONTRATADO"
          : linha.tipoContratoAtual === "DISPENSA_LICITACAO"
            ? "EMERGENCIAL"
            : linha.tipoContratoAtual;
      setStatusContratoAtual(normalizedStatus);
      setTipoContratoAtual(normalizedTipo);
      setProcessoSeiContratacao(linha.processoSeiContratacao ?? "");
      setFornecedorNome(linha.fornecedorNome ?? "");
      setObservacao(linha.observacao ?? "");
      setMotivoInclusao("");
    } else {
      setCodigoLinha("");
      setArea("");
      setDescricao("");
      setCusteio("REGULAR");
      setValorInput("");
      setStatusContratoAtual("NAO_CONTRATADO");
      setTipoContratoAtual("NAO_CONTRATADO");
      setProcessoSeiContratacao("");
      setFornecedorNome("");
      setObservacao("");
      setMotivoInclusao("");
    }
    setError(null);
  }, [open, linha, mode]);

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
  if (!isCreate && !linha) return null;

  const modalTitle = isContractOnly
    ? "Atualizar Contratação da Linha"
    : isCreate
      ? "Nova Linha de Despesa"
      : "Editar Linha do PDT";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setError(null);

    if (isContractOnly && linha) {
      setSaving(true);
      try {
        // Perfil REVISOR envia EXCLUSIVAMENTE os 5 campos contratuais
        const contractPayload = {
          statusContratoAtual: statusContratoAtual || "NAO_CONTRATADO",
          tipoContratoAtual: tipoContratoAtual || "NAO_CONTRATADO",
          processoSeiContratacao: emptyToNull(processoSeiContratacao),
          fornecedorNome: emptyToNull(fornecedorNome),
          observacao: emptyToNull(observacao),
        };

        const response = await fetch(`/api/linhas/${linha.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(contractPayload),
        });

        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };

        if (!response.ok) {
          setError(
            payload.error || "Não foi possível atualizar os dados contratuais."
          );
          return;
        }

        await onSaved();
        onClose();
      } catch {
        setError("Erro de conexão ao atualizar a contratação.");
      } finally {
        setSaving(false);
      }
      return;
    }

    const trimmedDescricao = descricao.trim();
    if (trimmedDescricao.length < 2) {
      setError("Informe a descrição do serviço com pelo menos 2 caracteres.");
      return;
    }

    const parsedValor = parseCurrencyBRL(valorInput);
    if (parsedValor === null || parsedValor < 0) {
      setError("Informe um valor monetário válido maior ou igual a zero.");
      return;
    }

    const trimmedMotivoInclusao = motivoInclusao.trim();
    if (isCreate && trimmedMotivoInclusao.length < 5) {
      setError(
        "Informe o Motivo de Inclusão com pelo menos 5 caracteres."
      );
      return;
    }

    const fullPayload = {
      codigoLinha: emptyToNull(codigoLinha),
      area: emptyToNull(area),
      descricao: trimmedDescricao,
      custeio,
      valorAtual: parsedValor,
      statusContratoAtual: statusContratoAtual || "NAO_CONTRATADO",
      tipoContratoAtual: tipoContratoAtual || "NAO_CONTRATADO",
      processoSeiContratacao: emptyToNull(processoSeiContratacao),
      fornecedorNome: emptyToNull(fornecedorNome),
      observacao: emptyToNull(observacao),
      ...(isCreate ? { motivoInclusao: trimmedMotivoInclusao } : {}),
    };

    setSaving(true);
    try {
      const endpoint = isCreate
        ? `/api/unidades/${unidadeId}/linhas`
        : `/api/linhas/${linha!.id}`;
      const method = isCreate ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fullPayload),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error || "Não foi possível salvar a linha do PDT.");
        return;
      }

      await onSaved();
      onClose();
    } catch {
      setError("Erro de conexão ao salvar a linha do PDT.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="linha-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <h2
            id="linha-modal-title"
            className="text-base font-semibold text-slate-900"
          >
            {modalTitle}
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

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          {isContractOnly && linha ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  Dados do PDT (somente leitura)
                </span>
                <StatusBadge kind="custeio" value={linha.custeio} size="sm" />
              </div>

              <div className="text-sm font-semibold text-slate-900">
                {linha.codigoLinha ? (
                  <span className="mr-1.5 font-mono text-xs text-slate-600">
                    [{linha.codigoLinha}]
                  </span>
                ) : null}
                {linha.descricao}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                <span>
                  Área:{" "}
                  <strong className="text-slate-800">
                    {linha.area || "—"}
                  </strong>
                </span>
                <span>
                  Valor Atual:{" "}
                  <strong className="text-slate-900 tabular-nums">
                    {formatCurrencyBRL(linha.valorAtual)}
                  </strong>
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="linha-codigo"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Código
                  </label>
                  <input
                    id="linha-codigo"
                    type="text"
                    value={codigoLinha}
                    onChange={(e) => setCodigoLinha(e.target.value)}
                    disabled={saving}
                    placeholder="Ex.: 1.1"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="linha-area"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Área
                  </label>
                  <input
                    id="linha-area"
                    type="text"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    disabled={saving}
                    placeholder="Ex.: DEPGI"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="linha-custeio"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Custeio <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="linha-custeio"
                    value={custeio}
                    onChange={(e) => setCusteio(e.target.value as Custeio)}
                    disabled={saving}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                  >
                    {CUSTEIOS.map((c) => (
                      <option key={c} value={c}>
                        {CUSTEIO_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="linha-descricao"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Descrição do Serviço / Item{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="linha-descricao"
                  rows={2}
                  required
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  disabled={saving}
                  placeholder="Descreva o serviço ou item do Plano de Trabalho..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                />
              </div>

              <div className="space-y-1.5 sm:max-w-xs">
                <label
                  htmlFor="linha-valor"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Valor Atual (R$) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="linha-valor"
                  type="text"
                  inputMode="decimal"
                  required
                  value={valorInput}
                  onChange={(e) => setValorInput(e.target.value)}
                  disabled={saving}
                  placeholder="Ex.: 9.019,87"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                />
              </div>
            </div>
          )}

          {/* Campos de Contratação */}
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Dados de Contratação
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="linha-status-contrato"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Status do Contrato
                </label>
                <select
                  id="linha-status-contrato"
                  value={statusContratoAtual}
                  onChange={(e) => setStatusContratoAtual(e.target.value)}
                  disabled={saving}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                >
                  {STATUS_CONTRATO.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_CONTRATO_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="linha-tipo-contrato"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Tipo de Contrato
                </label>
                <select
                  id="linha-tipo-contrato"
                  value={tipoContratoAtual}
                  onChange={(e) => setTipoContratoAtual(e.target.value)}
                  disabled={saving}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                >
                  {TIPO_CONTRATO.map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {TIPO_CONTRATO_LABELS[tipo]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="linha-processo-sei"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Processo SEI Contratação
                </label>
                <input
                  id="linha-processo-sei"
                  type="text"
                  value={processoSeiContratacao}
                  onChange={(e) => setProcessoSeiContratacao(e.target.value)}
                  disabled={saving}
                  placeholder="Ex.: 00000-00000000/2026-00"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="linha-fornecedor"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Fornecedor
                </label>
                <input
                  id="linha-fornecedor"
                  type="text"
                  value={fornecedorNome}
                  onChange={(e) => setFornecedorNome(e.target.value)}
                  disabled={saving}
                  placeholder="Razão social ou nome do fornecedor"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="linha-observacao"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Observação
              </label>
              <textarea
                id="linha-observacao"
                rows={3}
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                disabled={saving}
                placeholder="Observações sobre execução contratual, vigência, pendências..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
              />
            </div>

            {isCreate ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <div className="flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                  <p>
                    <strong>Inclusão fora da Revisão padrão:</strong> esta nova
                    linha de despesa será inserida diretamente no Plano de
                    Trabalho vigente fora do fluxo de Revisão padrão e ficará
                    registrada com justificativa no log de auditoria.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="linha-motivo-inclusao"
                    className="block text-xs font-semibold uppercase tracking-wide text-amber-950"
                  >
                    Motivo de Inclusão <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    id="linha-motivo-inclusao"
                    rows={2}
                    required
                    minLength={5}
                    value={motivoInclusao}
                    onChange={(e) => setMotivoInclusao(e.target.value)}
                    disabled={saving}
                    placeholder="Justifique o motivo da inclusão direta fora da revisão padrão (mínimo 5 caracteres)..."
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                  />
                  <p className="text-[11px] text-amber-900/80">
                    Obrigatório (mínimo 5 caracteres). Será gravado no histórico
                    de auditoria da unidade.
                  </p>
                </div>
              </div>
            ) : null}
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
              {saving
                ? "Salvando..."
                : isContractOnly
                  ? "Salvar Contratação"
                  : isCreate
                    ? "Adicionar Linha de Despesa"
                    : "Salvar Linha"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
