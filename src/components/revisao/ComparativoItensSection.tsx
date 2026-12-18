"use client";

import { memo, useEffect, useRef, useState } from "react";
import { useMediaQuery } from "@/hooks/useIsDesktop";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  Info,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  RESULTADO_RETORNO_LABELS,
  formatCurrencyBRL,
  formatQuantityBR,
  parseCurrencyBRL,
  roundCurrency,
} from "@/lib/format";
import {
  RESULTADO_RETORNO,
  type ResultadoRetorno,
  type StatusRevisao,
  hasExclusaoAlteracao,
  parseAlteracoesSolicitadas,
} from "@/types/constants";
import { StatusBadge } from "@/components/StatusBadge";
import {
  type ItemRevisaoDetalhe,
  computeDeltaAprovadoVsProposto,
  computeDeltaAprovadoVsVigente,
  formatCurrencyInputBR,
  formatDeltaBRL,
  getEffectiveApprovedValue,
} from "./types";

export interface ComparativoItensSectionProps {
  revisaoId: string;
  statusRevisao: StatusRevisao;
  itens: ItemRevisaoDetalhe[];
  canEditOpen: boolean;
  canRegisterReturn: boolean;
  canPostLockCorrect: boolean;
  onEditItem: (item: ItemRevisaoDetalhe) => void;
  onRemoveItem: (item: ItemRevisaoDetalhe) => void;
  onCorrectItem: (item: ItemRevisaoDetalhe) => void;
  onReturnSaved: (updatedItem: ItemRevisaoDetalhe) => void;
}

interface ItemRowProps {
  revisaoId: string;
  statusRevisao: StatusRevisao;
  item: ItemRevisaoDetalhe;
  canEditOpen: boolean;
  canRegisterReturn: boolean;
  canPostLockCorrect: boolean;
  onEditItem: (item: ItemRevisaoDetalhe) => void;
  onRemoveItem: (item: ItemRevisaoDetalhe) => void;
  onCorrectItem: (item: ItemRevisaoDetalhe) => void;
  onReturnSaved: (updatedItem: ItemRevisaoDetalhe) => void;
  mode: "desktop" | "mobile";
}

function getDeltaSolicitadaColor(delta: number | null): string {
  if (delta === null || delta === 0) return "text-slate-500";
  return delta > 0 ? "text-amber-700" : "text-emerald-700";
}

function getDeltaAprovadoColor(delta: number | null): string {
  if (delta === null) return "text-slate-400";
  if (delta === 0) return "text-emerald-700";
  return delta < 0 ? "text-rose-700" : "text-blue-700";
}

const ComparativoItemController = memo(function ComparativoItemController({
  revisaoId,
  statusRevisao,
  item,
  canEditOpen,
  canRegisterReturn,
  canPostLockCorrect,
  onEditItem,
  onRemoveItem,
  onCorrectItem,
  onReturnSaved,
  mode,
}: ItemRowProps) {
  const isComparisonMode = statusRevisao === "EM_COMPARACAO" && canRegisterReturn;
  const isComparisonOrConcluded =
    statusRevisao === "EM_COMPARACAO" || statusRevisao === "CONCLUIDA";
  const showPostLockCorrect =
    canPostLockCorrect && statusRevisao !== "CONCLUIDA";
  const showActionsColumn =
    canEditOpen || isComparisonOrConcluded || showPostLockCorrect;

  const alteracoesList = parseAlteracoesSolicitadas(item.alteracaoSolicitada);
  const isExclusao = hasExclusaoAlteracao(alteracoesList);
  const negatedValue =
    item.origemItem === "LINHA_ATUAL" ? roundCurrency(item.valorVigente ?? 0) : 0;
  const integralDefaultValue = isExclusao
    ? 0
    : roundCurrency(item.valorProposto ?? item.valorVigente ?? 0);

  const [expanded, setExpanded] = useState(false);
  const [draftResultado, setDraftResultado] = useState<ResultadoRetorno>(
    item.resultadoRetorno
  );
  const [draftValorAprovadoText, setDraftValorAprovadoText] = useState(
    item.resultadoRetorno === "NEGADO"
      ? formatCurrencyInputBR(negatedValue)
      : item.resultadoRetorno === "APROVADO_INTEGRAL" && isExclusao
        ? "0,00"
        : formatCurrencyInputBR(item.valorAprovado)
  );
  const [draftNota, setDraftNota] = useState(item.notaQuestionamento ?? "");
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const valorInputRef = useRef<HTMLInputElement | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setDraftResultado(item.resultadoRetorno);
    setDraftValorAprovadoText(
      item.resultadoRetorno === "NEGADO"
        ? formatCurrencyInputBR(negatedValue)
        : item.resultadoRetorno === "APROVADO_INTEGRAL" && isExclusao
          ? "0,00"
          : formatCurrencyInputBR(item.valorAprovado)
    );
    setDraftNota(item.notaQuestionamento ?? "");
    setRowError(null);
  }, [
    item.id,
    item.updatedAt,
    item.resultadoRetorno,
    item.valorAprovado,
    item.notaQuestionamento,
    negatedValue,
    isExclusao,
  ]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const hasExtraInfo = Boolean(
    item.justificativaTecnica || item.memoriaCalculo || item.linhaPdt?.fornecedorNome
  );
  const hasQtyUnit = item.quantidade != null && item.valorUnitario != null;

  function showSavedToast() {
    setJustSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setJustSaved(false), 2800);
  }

  async function saveReturnPayload(params: {
    resultadoRetorno: ResultadoRetorno;
    valorAprovado: number | null;
    notaQuestionamento: string | null;
  }) {
    setSaving(true);
    setRowError(null);
    setJustSaved(false);
    try {
      const response = await fetch(
        `/api/revisoes/${revisaoId}/itens/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          // Em EM_COMPARACAO a API aceita exclusivamente estes 3 campos.
          body: JSON.stringify({
            resultadoRetorno: params.resultadoRetorno,
            valorAprovado: params.valorAprovado,
            notaQuestionamento: params.notaQuestionamento,
          }),
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        item?: ItemRevisaoDetalhe;
        error?: string;
      };
      if (!response.ok || !payload.item) {
        throw new Error(payload.error || "Falha ao salvar retorno do item.");
      }

      onReturnSaved(payload.item);
      showSavedToast();
    } catch (err) {
      setRowError(
        err instanceof Error ? err.message : "Erro ao registrar retorno."
      );
    } finally {
      setSaving(false);
    }
  }

  function handleQuickIntegral() {
    setDraftResultado("APROVADO_INTEGRAL");
    setDraftValorAprovadoText(formatCurrencyInputBR(integralDefaultValue));
    void saveReturnPayload({
      resultadoRetorno: "APROVADO_INTEGRAL",
      valorAprovado: integralDefaultValue,
      notaQuestionamento: draftNota.trim() ? draftNota.trim() : null,
    });
  }

  function handleQuickNegado() {
    const valorNegado =
      item.origemItem === "LINHA_ATUAL"
        ? roundCurrency(item.valorVigente ?? 0)
        : 0;
    setDraftResultado("NEGADO");
    setDraftValorAprovadoText(formatCurrencyInputBR(valorNegado));
    void saveReturnPayload({
      resultadoRetorno: "NEGADO",
      valorAprovado: valorNegado,
      notaQuestionamento: draftNota.trim() ? draftNota.trim() : null,
    });
  }

  function handleQuickParcial() {
    setDraftResultado("APROVADO_PARCIAL");
    setRowError(null);
    if (!draftValorAprovadoText.trim() || draftResultado === "NEGADO") {
      setDraftValorAprovadoText(
        formatCurrencyInputBR(item.valorAprovado ?? item.valorProposto ?? item.valorVigente)
      );
    }
    setTimeout(() => {
      valorInputRef.current?.focus();
      valorInputRef.current?.select();
    }, 20);
  }

  function handleSelectResultadoChange(next: ResultadoRetorno) {
    setDraftResultado(next);
    setRowError(null);
    if (next === "APROVADO_INTEGRAL") {
      setDraftValorAprovadoText(formatCurrencyInputBR(integralDefaultValue));
    } else if (next === "NEGADO") {
      setDraftValorAprovadoText(formatCurrencyInputBR(negatedValue));
    } else if (next === "AGUARDANDO") {
      setDraftValorAprovadoText("");
    } else if (next === "APROVADO_PARCIAL" && !draftValorAprovadoText.trim()) {
      setDraftValorAprovadoText(
        formatCurrencyInputBR(item.valorAprovado ?? item.valorProposto ?? item.valorVigente)
      );
    }
  }

  function handleSaveManual() {
    setRowError(null);
    let resolvedValor: number | null = null;

    if (draftResultado === "NEGADO") {
      resolvedValor = negatedValue;
    } else if (draftResultado === "AGUARDANDO") {
      resolvedValor = null;
    } else {
      const trimmed = draftValorAprovadoText.trim();
      if (!trimmed) {
        if (draftResultado === "APROVADO_PARCIAL") {
          setRowError("Informe o valor aprovado para aprovação parcial.");
          return;
        }
        resolvedValor = integralDefaultValue;
      } else {
        const parsed = parseCurrencyBRL(trimmed);
        if (parsed === null || parsed < 0) {
          setRowError("Valor aprovado inválido.");
          return;
        }
        resolvedValor = parsed;
      }
    }

    void saveReturnPayload({
      resultadoRetorno: draftResultado,
      valorAprovado: resolvedValor,
      notaQuestionamento: draftNota.trim() ? draftNota.trim() : null,
    });
  }

  const draftValorParsed =
    draftResultado === "NEGADO"
      ? negatedValue
      : draftResultado === "AGUARDANDO"
        ? null
        : draftValorAprovadoText.trim()
          ? parseCurrencyBRL(draftValorAprovadoText)
          : draftResultado === "APROVADO_INTEGRAL"
            ? integralDefaultValue
            : null;

  const isDirty = (() => {
    if (draftResultado !== item.resultadoRetorno) return true;
    const savedNota = (item.notaQuestionamento ?? "").trim();
    if (draftNota.trim() !== savedNota) return true;
    if (draftResultado === "AGUARDANDO" && item.resultadoRetorno === "AGUARDANDO") {
      return false;
    }
    if (draftResultado === "NEGADO" && item.resultadoRetorno === "NEGADO") {
      return false;
    }
    const currentSavedVal = item.valorAprovado ?? null;
    return draftValorParsed !== currentSavedVal;
  })();

  const liveDeltaAprovadoVsProposto = isComparisonMode
    ? draftValorParsed !== null
      ? roundCurrency(draftValorParsed - (item.valorProposto ?? 0))
      : null
    : computeDeltaAprovadoVsProposto(item);

  const liveDeltaAprovadoVsVigente = isComparisonMode
    ? draftValorParsed !== null
      ? roundCurrency(draftValorParsed - (item.valorVigente ?? 0))
      : null
    : computeDeltaAprovadoVsVigente(item);

  const readOnlyApprovedValue = getEffectiveApprovedValue(item);
  const activeResultadoForDisplay = isComparisonMode
    ? draftResultado
    : item.resultadoRetorno;
  const isNegadoLinhaAtual =
    activeResultadoForDisplay === "NEGADO" && item.origemItem === "LINHA_ATUAL";

  // ==================== DESKTOP ROW ====================
  if (mode === "desktop") {
    return (
      <tr
        className={`transition-colors align-top ${
          item.precisaCorrecao
            ? "bg-orange-50/40 hover:bg-orange-50/70"
            : "hover:bg-slate-50/70"
        }`}
      >
        {/* Unidade e Item */}
        <td className="px-4 py-3.5 min-w-[260px] max-w-[380px]">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
              {item.unidade.nome}
            </span>
            {item.codigoItem ? (
              <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-blue-800">
                #{item.codigoItem}
              </span>
            ) : null}
            <StatusBadge kind="custeio" value={item.custeio} />
            <StatusBadge kind="origemItem" value={item.origemItem} />
            {item.precisaCorrecao ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-orange-300 bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                <RotateCcw className="h-3 w-3" />
                Correção solicitada
              </span>
            ) : null}
          </div>

          <div className="text-sm font-semibold text-slate-900 leading-snug">
            {item.descricao}
          </div>
          {item.novaNomenclatura?.trim() ? (
            <div className="mt-1 rounded-md border border-blue-200 bg-blue-50/60 px-2 py-1 text-xs text-blue-950">
              <span className="font-semibold">Nova nomenclatura: </span>
              <span>{item.novaNomenclatura.trim()}</span>
            </div>
          ) : null}

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            {alteracoesList.map((alt) => (
              <span
                key={alt}
                className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800"
              >
                {alt}
              </span>
            ))}
            <span className="text-[11px] text-slate-500">Área: {item.area}</span>
          </div>

          {item.precisaCorrecao ? (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-2 text-xs text-orange-950">
              <RotateCcw className="h-3.5 w-3.5 shrink-0 text-orange-700 mt-0.5" />
              <div>
                <span className="font-bold">Motivo da devolução: </span>
                <span>
                  {item.motivoDevolucao?.trim() ||
                    "Correção solicitada para este item."}
                </span>
              </div>
            </div>
          ) : null}

          {item.linhaPdt?.observacao?.trim() ? (
            <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
              <Info className="h-3.5 w-3.5 shrink-0 text-slate-500 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-800">
                  Obs. da linha PDT:{" "}
                </span>
                <span>{item.linhaPdt.observacao.trim()}</span>
              </div>
            </div>
          ) : null}

          {hasExtraInfo ? (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
              >
                <FileText className="h-3 w-3" />
                <span>{expanded ? "Ocultar justificativa/memória" : "Ver justificativa/memória"}</span>
                {expanded ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
              {expanded ? (
                <div className="mt-2 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
                  {item.justificativaTecnica ? (
                    <div>
                      <span className="font-semibold text-slate-900">Justificativa: </span>
                      {item.justificativaTecnica}
                    </div>
                  ) : null}
                  {item.memoriaCalculo ? (
                    <div>
                      <span className="font-semibold text-slate-900">Memória de cálculo: </span>
                      {item.memoriaCalculo}
                    </div>
                  ) : null}
                  {item.linhaPdt?.fornecedorNome ? (
                    <div>
                      <span className="font-semibold text-slate-900">Fornecedor atual: </span>
                      {item.linhaPdt.fornecedorNome}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </td>

        {/* Valor Vigente */}
        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
          <div className="text-sm font-medium text-slate-800">
            {formatCurrencyBRL(item.valorVigente)}
          </div>
          {item.origemItem === "SUGESTAO_INCLUSAO" && item.valorVigente === null ? (
            <div className="text-[11px] text-slate-400">Nova inclusão</div>
          ) : null}
        </td>

        {/* Valor Proposto (Delta) */}
        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
          <div className="text-sm font-bold text-slate-900">
            {formatCurrencyBRL(item.valorProposto)}
          </div>
          {hasQtyUnit ? (
            <div className="text-[11px] text-slate-500">
              {formatQuantityBR(item.quantidade)} × {formatCurrencyBRL(item.valorUnitario)}
            </div>
          ) : null}
          <div
            className={`text-xs font-semibold ${getDeltaSolicitadaColor(
              item.diferencaSolicitada
            )}`}
          >
            Δ {formatDeltaBRL(item.diferencaSolicitada)}
          </div>
        </td>

        {/* Colunas de Comparação */}
        {isComparisonOrConcluded ? (
          <>
            {/* Resultado Retorno */}
            <td className="px-4 py-3.5 min-w-[220px]">
              {isComparisonMode ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={handleQuickIntegral}
                      disabled={saving}
                      title="Aprovar pelo valor proposto"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        draftResultado === "APROVADO_INTEGRAL"
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Integral
                    </button>
                    <button
                      type="button"
                      onClick={handleQuickParcial}
                      disabled={saving}
                      title="Aprovar parcialmente e informar valor"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        draftResultado === "APROVADO_PARCIAL"
                          ? "border-amber-600 bg-amber-600 text-white"
                          : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      Parcial
                    </button>
                    <button
                      type="button"
                      onClick={handleQuickNegado}
                      disabled={saving}
                      title={
                        item.origemItem === "LINHA_ATUAL"
                          ? "Negar alteração (mantém valor vigente)"
                          : "Negar inclusão (valor aprovado R$ 0,00)"
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        draftResultado === "NEGADO"
                          ? "border-rose-600 bg-rose-600 text-white"
                          : "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"
                      }`}
                    >
                      <XCircle className="h-3 w-3" />
                      Negado
                    </button>
                  </div>

                  <select
                    value={draftResultado}
                    onChange={(e) =>
                      handleSelectResultadoChange(e.target.value as ResultadoRetorno)
                    }
                    disabled={saving}
                    aria-label={`Resultado do retorno para ${item.descricao}`}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  >
                    {RESULTADO_RETORNO.map((res) => (
                      <option key={res} value={res}>
                        {RESULTADO_RETORNO_LABELS[res]}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <StatusBadge kind="resultadoRetorno" value={item.resultadoRetorno} size="md" />
              )}
            </td>

            {/* Valor Aprovado & Deltas */}
            <td className="px-4 py-3.5 min-w-[165px] text-right tabular-nums">
              {isComparisonMode ? (
                <div className="space-y-1">
                  <input
                    ref={valorInputRef}
                    type="text"
                    inputMode="decimal"
                    value={
                      draftResultado === "NEGADO"
                        ? formatCurrencyInputBR(negatedValue)
                        : draftResultado === "AGUARDANDO"
                          ? ""
                          : draftValorAprovadoText
                    }
                    onChange={(e) => setDraftValorAprovadoText(e.target.value)}
                    disabled={
                      saving ||
                      draftResultado === "NEGADO" ||
                      draftResultado === "AGUARDANDO"
                    }
                    placeholder={
                      draftResultado === "AGUARDANDO" ? "Aguardando" : "0,00"
                    }
                    aria-label={`Valor aprovado para ${item.descricao}`}
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-right text-xs font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                      draftResultado === "APROVADO_PARCIAL"
                        ? "border-amber-400 bg-amber-50/40 text-slate-900 focus:border-amber-600 focus:ring-amber-600/20"
                        : "border-slate-300 bg-white text-slate-900 focus:border-blue-700 focus:ring-blue-700/20 disabled:bg-slate-100 disabled:text-slate-500"
                    }`}
                  />
                  {isNegadoLinhaAtual ? (
                    <>
                      <div className="text-[11px] font-medium text-slate-600">
                        Mantido vigente
                      </div>
                      <div className="text-[11px] font-semibold text-emerald-700">
                        Δ vs. vigente: {formatDeltaBRL(liveDeltaAprovadoVsVigente)}
                      </div>
                    </>
                  ) : (
                    <div
                      className={`text-[11px] font-semibold ${getDeltaAprovadoColor(
                        liveDeltaAprovadoVsProposto
                      )}`}
                    >
                      Δ Solic.: {formatDeltaBRL(liveDeltaAprovadoVsProposto)}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {formatCurrencyBRL(readOnlyApprovedValue)}
                  </div>
                  {isNegadoLinhaAtual ? (
                    <>
                      <div className="text-[11px] font-medium text-slate-600">
                        Mantido vigente
                      </div>
                      <div className="text-xs font-semibold text-emerald-700">
                        Δ vs. vigente: {formatDeltaBRL(liveDeltaAprovadoVsVigente)}
                      </div>
                    </>
                  ) : (
                    <div
                      className={`text-xs font-semibold ${getDeltaAprovadoColor(
                        liveDeltaAprovadoVsProposto
                      )}`}
                    >
                      Δ Solic.: {formatDeltaBRL(liveDeltaAprovadoVsProposto)}
                    </div>
                  )}
                </div>
              )}
            </td>

            {/* Nota de Questionamento */}
            <td className="px-4 py-3.5 min-w-[200px]">
              {isComparisonMode ? (
                <div className="space-y-1.5">
                  <textarea
                    rows={2}
                    value={draftNota}
                    onChange={(e) => setDraftNota(e.target.value)}
                    disabled={saving}
                    placeholder="Observação ou questionamento do retorno..."
                    aria-label={`Nota de questionamento para ${item.descricao}`}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                  {rowError ? (
                    <p className="text-[11px] font-medium text-rose-700">{rowError}</p>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-slate-700 whitespace-pre-line">
                  {item.notaQuestionamento?.trim() || (
                    <span className="text-slate-400">—</span>
                  )}
                </p>
              )}
            </td>
          </>
        ) : null}

        {/* Ações */}
        {showActionsColumn ? (
          <td className="px-4 py-3.5 text-right whitespace-nowrap">
            <div className="flex flex-col items-end gap-1.5">
              {canEditOpen ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onEditItem(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remover
                  </button>
                </div>
              ) : null}

              {isComparisonMode ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveManual}
                    disabled={saving}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      isDirty
                        ? "bg-blue-700 text-white hover:bg-blue-800 shadow-xs"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Salvando..." : "Salvar"}
                  </button>
                </div>
              ) : null}

              {justSaved ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <Check className="h-3 w-3" />
                  Salvo
                </span>
              ) : null}

              {showPostLockCorrect ? (
                <button
                  type="button"
                  onClick={() => onCorrectItem(item)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <ShieldAlert className="h-3 w-3" />
                  Corrigir
                </button>
              ) : null}
            </div>
          </td>
        ) : null}
      </tr>
    );
  }

  // ==================== MOBILE CARD ====================
  return (
    <div
      className={`rounded-xl border p-4 shadow-xs space-y-3 ${
        item.precisaCorrecao
          ? "border-orange-300 bg-orange-50/30"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
            {item.unidade.nome}
          </span>
          {item.codigoItem ? (
            <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-blue-800">
              #{item.codigoItem}
            </span>
          ) : null}
          <StatusBadge kind="custeio" value={item.custeio} />
          <StatusBadge kind="origemItem" value={item.origemItem} />
          {item.precisaCorrecao ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-orange-300 bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
              <RotateCcw className="h-3 w-3" />
              Correção solicitada
            </span>
          ) : null}
        </div>
        {isComparisonOrConcluded ? (
          <StatusBadge kind="resultadoRetorno" value={item.resultadoRetorno} />
        ) : null}
      </div>

      <div>
        <h3 className="text-sm font-bold text-slate-900 leading-snug">
          {item.descricao}
        </h3>
        {item.novaNomenclatura?.trim() ? (
          <div className="mt-1 rounded-md border border-blue-200 bg-blue-50/60 px-2 py-1 text-xs text-blue-950">
            <span className="font-semibold">Nova nomenclatura: </span>
            <span>{item.novaNomenclatura.trim()}</span>
          </div>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          {alteracoesList.map((alt) => (
            <span
              key={alt}
              className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800"
            >
              {alt}
            </span>
          ))}
          <span className="text-[11px] text-slate-500">Área: {item.area}</span>
        </div>

        {item.precisaCorrecao ? (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-2 text-xs text-orange-950">
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-orange-700 mt-0.5" />
            <div>
              <span className="font-bold">Motivo da devolução: </span>
              <span>
                {item.motivoDevolucao?.trim() ||
                  "Correção solicitada para este item."}
              </span>
            </div>
          </div>
        ) : null}

        {item.linhaPdt?.observacao?.trim() ? (
          <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
            <Info className="h-3.5 w-3.5 shrink-0 text-slate-500 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-800">
                Obs. da linha PDT:{" "}
              </span>
              <span>{item.linhaPdt.observacao.trim()}</span>
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs tabular-nums">
        <div>
          <div className="text-slate-500">Valor Vigente</div>
          <div className="font-semibold text-slate-900">
            {formatCurrencyBRL(item.valorVigente)}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Valor Proposto</div>
          <div className="font-bold text-slate-900">
            {formatCurrencyBRL(item.valorProposto)}
          </div>
          {hasQtyUnit ? (
            <div className="text-[11px] text-slate-500">
              {formatQuantityBR(item.quantidade)} × {formatCurrencyBRL(item.valorUnitario)}
            </div>
          ) : null}
          <div
            className={`text-[11px] font-semibold ${getDeltaSolicitadaColor(
              item.diferencaSolicitada
            )}`}
          >
            Δ {formatDeltaBRL(item.diferencaSolicitada)}
          </div>
        </div>
      </div>

      {hasExtraInfo ? (
        <div>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{expanded ? "Ocultar detalhes técnicos" : "Ver justificativa e memória"}</span>
          </button>
          {expanded ? (
            <div className="mt-2 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
              {item.justificativaTecnica ? (
                <div>
                  <span className="font-semibold text-slate-900">Justificativa: </span>
                  {item.justificativaTecnica}
                </div>
              ) : null}
              {item.memoriaCalculo ? (
                <div>
                  <span className="font-semibold text-slate-900">Memória: </span>
                  {item.memoriaCalculo}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {isComparisonMode ? (
        <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Registrar Retorno
            </span>
            {justSaved ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                <Check className="h-3 w-3" />
                Salvo
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={handleQuickIntegral}
              disabled={saving}
              className={`rounded-md border py-1.5 text-xs font-semibold ${
                draftResultado === "APROVADO_INTEGRAL"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-emerald-300 bg-white text-emerald-800"
              }`}
            >
              Integral
            </button>
            <button
              type="button"
              onClick={handleQuickParcial}
              disabled={saving}
              className={`rounded-md border py-1.5 text-xs font-semibold ${
                draftResultado === "APROVADO_PARCIAL"
                  ? "border-amber-600 bg-amber-600 text-white"
                  : "border-amber-300 bg-white text-amber-800"
              }`}
            >
              Parcial
            </button>
            <button
              type="button"
              onClick={handleQuickNegado}
              disabled={saving}
              className={`rounded-md border py-1.5 text-xs font-semibold ${
                draftResultado === "NEGADO"
                  ? "border-rose-600 bg-rose-600 text-white"
                  : "border-rose-300 bg-white text-rose-800"
              }`}
            >
              Negado
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={draftResultado}
              onChange={(e) =>
                handleSelectResultadoChange(e.target.value as ResultadoRetorno)
              }
              disabled={saving}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900"
            >
              {RESULTADO_RETORNO.map((res) => (
                <option key={res} value={res}>
                  {RESULTADO_RETORNO_LABELS[res]}
                </option>
              ))}
            </select>

            <input
              ref={valorInputRef}
              type="text"
              inputMode="decimal"
              value={
                draftResultado === "NEGADO"
                  ? formatCurrencyInputBR(negatedValue)
                  : draftResultado === "AGUARDANDO"
                    ? ""
                    : draftValorAprovadoText
              }
              onChange={(e) => setDraftValorAprovadoText(e.target.value)}
              disabled={
                saving ||
                draftResultado === "NEGADO" ||
                draftResultado === "AGUARDANDO"
              }
              placeholder="Valor aprovado (R$)"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-right text-xs font-semibold tabular-nums disabled:bg-slate-100"
            />
          </div>

          {isNegadoLinhaAtual ? (
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs tabular-nums">
              <span className="font-medium text-slate-600">Mantido vigente</span>
              <span className="font-semibold text-emerald-700">
                Δ vs. vigente: {formatDeltaBRL(liveDeltaAprovadoVsVigente)}
              </span>
            </div>
          ) : (
            <div
              className={`text-xs font-semibold tabular-nums ${getDeltaAprovadoColor(
                liveDeltaAprovadoVsProposto
              )}`}
            >
              Δ Aprovado vs. Solicitado: {formatDeltaBRL(liveDeltaAprovadoVsProposto)}
            </div>
          )}

          <textarea
            rows={2}
            value={draftNota}
            onChange={(e) => setDraftNota(e.target.value)}
            disabled={saving}
            placeholder="Nota de questionamento / observação do retorno..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />

          {rowError ? (
            <div className="text-xs font-medium text-rose-700">{rowError}</div>
          ) : null}

          <button
            type="button"
            onClick={handleSaveManual}
            disabled={saving}
            className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
              isDirty
                ? "bg-blue-700 text-white"
                : "border border-slate-300 bg-white text-slate-700"
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Salvando..." : "Salvar Retorno do Item"}
          </button>
        </div>
      ) : isComparisonOrConcluded ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1 text-xs">
          <div className="flex items-center justify-between tabular-nums">
            <span className="text-slate-500">Valor Aprovado:</span>
            <span className="font-bold text-slate-900">
              {formatCurrencyBRL(readOnlyApprovedValue)}
            </span>
          </div>
          {isNegadoLinhaAtual ? (
            <>
              <div className="text-[11px] font-medium text-slate-600 text-right">
                Mantido vigente
              </div>
              <div className="flex items-center justify-between tabular-nums">
                <span className="text-slate-500">Δ vs. vigente:</span>
                <span className="font-semibold text-emerald-700">
                  {formatDeltaBRL(liveDeltaAprovadoVsVigente)}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-slate-500">Δ vs. Solicitado:</span>
              <span
                className={`font-semibold ${getDeltaAprovadoColor(
                  liveDeltaAprovadoVsProposto
                )}`}
              >
                {formatDeltaBRL(liveDeltaAprovadoVsProposto)}
              </span>
            </div>
          )}
          {item.notaQuestionamento ? (
            <div className="pt-1 text-slate-700 border-t border-slate-200 mt-1">
              <strong className="text-slate-900">Nota:</strong> {item.notaQuestionamento}
            </div>
          ) : null}
        </div>
      ) : null}

      {canEditOpen || showPostLockCorrect ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
          {canEditOpen ? (
            <>
              <button
                type="button"
                onClick={() => onEditItem(item)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Editar
              </button>
              <button
                type="button"
                onClick={() => onRemoveItem(item)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover
              </button>
            </>
          ) : null}
          {showPostLockCorrect ? (
            <button
              type="button"
              onClick={() => onCorrectItem(item)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Corrigir
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});

export function ComparativoItensSection({
  revisaoId,
  statusRevisao,
  itens,
  canEditOpen,
  canRegisterReturn,
  canPostLockCorrect,
  onEditItem,
  onRemoveItem,
  onCorrectItem,
  onReturnSaved,
}: ComparativoItensSectionProps) {
  const isDesktop = useMediaQuery("(min-width: 1024px)", true);
  const isComparisonOrConcluded =
    statusRevisao === "EM_COMPARACAO" || statusRevisao === "CONCLUIDA";
  const showPostLockCorrect =
    canPostLockCorrect && statusRevisao !== "CONCLUIDA";

  if (itens.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-2">
        <p className="text-sm font-semibold text-slate-800">
          Nenhum item encontrado para os filtros aplicados
        </p>
        <p className="text-xs text-slate-500">
          {canEditOpen
            ? "Adicione itens à revisão usando o botão “+ Adicionar Item” ou ajuste os filtros."
            : "Ajuste o filtro de unidade ou busca para visualizar os itens."}
        </p>
      </div>
    );
  }

  return isDesktop ? (
      /* Tabela Desktop */
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50/90 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  Unidade e Item
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Vigente
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Proposto (Δ)
                </th>
                {isComparisonOrConcluded ? (
                  <>
                    <th scope="col" className="px-4 py-3.5">
                      Resultado Retorno
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Valor Aprovado
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Nota de Questionamento
                    </th>
                  </>
                ) : null}
                {(canEditOpen || isComparisonOrConcluded || showPostLockCorrect) ? (
                  <th scope="col" className="px-4 py-3.5 text-right">
                    Ações
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {itens.map((item) => (
                <ComparativoItemController
                  key={item.id}
                  revisaoId={revisaoId}
                  statusRevisao={statusRevisao}
                  item={item}
                  canEditOpen={canEditOpen}
                  canRegisterReturn={canRegisterReturn}
                  canPostLockCorrect={canPostLockCorrect}
                  onEditItem={onEditItem}
                  onRemoveItem={onRemoveItem}
                  onCorrectItem={onCorrectItem}
                  onReturnSaved={onReturnSaved}
                  mode="desktop"
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
  ) : (
      /* Cards Mobile / Tablet */
      <div className="space-y-3">
        {itens.map((item) => (
          <ComparativoItemController
            key={item.id}
            revisaoId={revisaoId}
            statusRevisao={statusRevisao}
            item={item}
            canEditOpen={canEditOpen}
            canRegisterReturn={canRegisterReturn}
            canPostLockCorrect={canPostLockCorrect}
            onEditItem={onEditItem}
            onRemoveItem={onRemoveItem}
            onCorrectItem={onCorrectItem}
            onReturnSaved={onReturnSaved}
            mode="mobile"
          />
        ))}
      </div>
  );
}
