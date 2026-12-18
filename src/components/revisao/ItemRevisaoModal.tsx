"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Info, Lock, Plus, Search, Trash2, X } from "lucide-react";
import {
  CUSTEIO_LABELS,
  ORIGEM_ITEM_LABELS,
  formatCurrencyBRL,
  formatQuantityBR,
  parseCurrencyBRL,
  roundCurrency,
} from "@/lib/format";
import {
  ALTERACAO_SOLICITADA_OPCOES,
  CUSTEIOS,
  type Custeio,
  type OrigemItemRevisao,
  formatAlteracoesSolicitadas,
  hasAlterarNomenclatura,
  hasExclusaoAlteracao,
  parseAlteracoesSolicitadas,
  requiresJustificativaTecnica,
  requiresMemoriaCalculo,
} from "@/types/constants";
import {
  type ItemRevisaoDetalhe,
  type LinhaPdtOption,
  type UnidadeDoContrato,
  formatCurrencyInputBR,
  formatDeltaBRL,
} from "./types";

export interface ItemRevisaoModalProps {
  open: boolean;
  revisaoId: string;
  unidadesDoContrato: UnidadeDoContrato[];
  itemToEdit?: ItemRevisaoDetalhe | null;
  defaultUnidadeId?: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

function parseQuantityInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let normalized = trimmed.replace(/[\s\u00A0]/g, "");
  if (normalized.includes(",")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return Math.round((parsed + Number.EPSILON) * 10000) / 10000;
}

export function ItemRevisaoModal({
  open,
  revisaoId,
  unidadesDoContrato,
  itemToEdit = null,
  defaultUnidadeId,
  onClose,
  onSaved,
}: ItemRevisaoModalProps) {
  const isEditing = Boolean(itemToEdit);

  const [unidadeId, setUnidadeId] = useState("");
  const [origemItem, setOrigemItem] = useState<OrigemItemRevisao>("LINHA_ATUAL");
  const [linhaPdtId, setLinhaPdtId] = useState("");
  const [linhaSearch, setLinhaSearch] = useState("");
  const [codigoItem, setCodigoItem] = useState("");
  const [area, setArea] = useState("DEPGI");
  const [custeio, setCusteio] = useState<Custeio>("REGULAR");
  const [descricao, setDescricao] = useState("");
  const [quantidadeText, setQuantidadeText] = useState("");
  const [valorUnitarioText, setValorUnitarioText] = useState("");
  const [valorVigenteText, setValorVigenteText] = useState("");
  const [valorPropostoText, setValorPropostoText] = useState("");
  const [alteracoes, setAlteracoes] = useState<string[]>(["Reajustar valor"]);
  const [novaNomenclatura, setNovaNomenclatura] = useState("");
  const [justificativaTecnica, setJustificativaTecnica] = useState("");
  const [memoriaCalculo, setMemoriaCalculo] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unitOptions = useMemo(() => {
    const map = new Map<string, UnidadeDoContrato>();
    for (const u of unidadesDoContrato) {
      map.set(u.id, u);
    }
    if (itemToEdit && !map.has(itemToEdit.unidadeId)) {
      map.set(itemToEdit.unidadeId, {
        id: itemToEdit.unidade.id,
        nome: itemToEdit.unidade.nome,
        categoria: itemToEdit.unidade.categoria,
        contratoGestao: itemToEdit.unidade.contratoGestao,
        aditivoAtual: itemToEdit.unidade.aditivoAtual,
        vigenciaContratoGestao: itemToEdit.unidade.vigenciaContratoGestao ?? "",
        linhas: [],
        fatosRelevantes: [],
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR")
    );
  }, [unidadesDoContrato, itemToEdit]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setLinhaSearch("");

    if (itemToEdit) {
      setUnidadeId(itemToEdit.unidadeId);
      setOrigemItem(itemToEdit.origemItem);
      setLinhaPdtId(itemToEdit.linhaPdtId ?? "");
      setCodigoItem(itemToEdit.codigoItem ?? "");
      setArea(itemToEdit.area || "DEPGI");
      setCusteio(itemToEdit.custeio);
      setDescricao(itemToEdit.descricao);
      setQuantidadeText(
        itemToEdit.quantidade !== null && itemToEdit.quantidade !== undefined
          ? formatQuantityBR(itemToEdit.quantidade, "")
          : ""
      );
      setValorUnitarioText(formatCurrencyInputBR(itemToEdit.valorUnitario));
      setValorVigenteText(
        itemToEdit.origemItem === "SUGESTAO_INCLUSAO"
          ? ""
          : formatCurrencyInputBR(itemToEdit.valorVigente)
      );
      setValorPropostoText(formatCurrencyInputBR(itemToEdit.valorProposto));
      const parsedAlt = parseAlteracoesSolicitadas(itemToEdit.alteracaoSolicitada);
      setAlteracoes(
        parsedAlt.length > 0
          ? parsedAlt
          : [itemToEdit.origemItem === "SUGESTAO_INCLUSAO" ? "Incluir" : "Reajustar valor"]
      );
      setNovaNomenclatura(itemToEdit.novaNomenclatura ?? "");
      setJustificativaTecnica(itemToEdit.justificativaTecnica ?? "");
      setMemoriaCalculo(itemToEdit.memoriaCalculo ?? "");
    } else {
      const initialUnidade =
        defaultUnidadeId &&
        unidadesDoContrato.some((u) => u.id === defaultUnidadeId)
          ? defaultUnidadeId
          : unidadesDoContrato.length === 1
            ? unidadesDoContrato[0].id
            : "";
      setUnidadeId(initialUnidade);
      setOrigemItem("SUGESTAO_INCLUSAO");
      setLinhaPdtId("");
      setCodigoItem("");
      setArea("DEPGI");
      setCusteio("REGULAR");
      setDescricao("");
      setQuantidadeText("");
      setValorUnitarioText("");
      setValorVigenteText("");
      setValorPropostoText("");
      setAlteracoes(["Incluir"]);
      setNovaNomenclatura("");
      setJustificativaTecnica("");
      setMemoriaCalculo("");
    }
  }, [open, itemToEdit, defaultUnidadeId, unidadesDoContrato]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  const selectedUnidade = useMemo(
    () => unitOptions.find((u) => u.id === unidadeId) ?? null,
    [unitOptions, unidadeId]
  );

  const filteredLinhas = useMemo(() => {
    const linhas = selectedUnidade?.linhas ?? [];
    const term = linhaSearch.trim().toLowerCase();
    if (!term) return linhas;
    return linhas.filter((l) => {
      const code = (l.codigoLinha ?? "").toLowerCase();
      const desc = l.descricao.toLowerCase();
      const supplier = (l.fornecedorNome ?? "").toLowerCase();
      return code.includes(term) || desc.includes(term) || supplier.includes(term);
    });
  }, [selectedUnidade, linhaSearch]);

  const selectedLinha: LinhaPdtOption | null = useMemo(() => {
    if (!linhaPdtId || !selectedUnidade) return null;
    return selectedUnidade.linhas.find((l) => l.id === linhaPdtId) ?? null;
  }, [linhaPdtId, selectedUnidade]);

  const parsedQuantidade = useMemo(
    () => parseQuantityInput(quantidadeText),
    [quantidadeText]
  );
  const parsedValorUnitario = useMemo(
    () => parseCurrencyBRL(valorUnitarioText),
    [valorUnitarioText]
  );

  const hasBothQtyAndUnit =
    quantidadeText.trim() !== "" &&
    valorUnitarioText.trim() !== "" &&
    parsedQuantidade !== null &&
    parsedQuantidade > 0 &&
    parsedValorUnitario !== null &&
    parsedValorUnitario >= 0;

  const calculatedTotalFromQtyUnit = hasBothQtyAndUnit
    ? roundCurrency(parsedQuantidade * parsedValorUnitario)
    : null;

  function syncPropostoFromQtyUnit(nextQtyText: string, nextUnitText: string) {
    if (origemItem !== "LINHA_ATUAL") return;
    const qty = parseQuantityInput(nextQtyText);
    const unit = parseCurrencyBRL(nextUnitText);
    if (
      nextQtyText.trim() !== "" &&
      nextUnitText.trim() !== "" &&
      qty !== null &&
      qty > 0 &&
      unit !== null &&
      unit >= 0
    ) {
      setValorPropostoText(formatCurrencyInputBR(roundCurrency(qty * unit)));
    }
  }

  function handleSelectLinha(newLinhaId: string) {
    setLinhaPdtId(newLinhaId);
    const linha = selectedUnidade?.linhas.find((l) => l.id === newLinhaId);
    if (!linha) {
      setValorVigenteText("");
      return;
    }

    setCodigoItem(linha.codigoLinha ?? "");
    setArea(linha.area?.trim() || "DEPGI");
    setCusteio(linha.custeio);
    setDescricao(linha.descricao);
    const formattedAtual = formatCurrencyInputBR(linha.valorAtual);
    setValorVigenteText(formattedAtual);
    if (linha.quantidade != null && linha.valorUnitario != null) {
      setQuantidadeText(formatQuantityBR(linha.quantidade, ""));
      setValorUnitarioText(formatCurrencyInputBR(linha.valorUnitario));
      setValorPropostoText(
        formatCurrencyInputBR(roundCurrency(linha.quantidade * linha.valorUnitario))
      );
    } else if (!isEditing || !valorPropostoText.trim()) {
      setValorPropostoText(formattedAtual);
    }
  }

  const linkedLinhaObservacao =
    selectedLinha?.observacao?.trim() ||
    itemToEdit?.linhaPdt?.observacao?.trim() ||
    "";

  function applySideEffectsForAlteracoes(nextList: string[]) {
    if (hasExclusaoAlteracao(nextList)) {
      setQuantidadeText("");
      setValorUnitarioText("");
      setValorPropostoText("0,00");
    } else if (
      nextList.length === 1 &&
      nextList[0].toLowerCase() === "manter" &&
      origemItem === "LINHA_ATUAL" &&
      valorVigenteText.trim() &&
      !hasBothQtyAndUnit
    ) {
      setValorPropostoText(valorVigenteText);
    }
  }

  function handleAlteracaoChange(index: number, nextValue: string) {
    setAlteracoes((prev) => {
      const next = [...prev];
      next[index] = nextValue;
      const deduped = parseAlteracoesSolicitadas(next);
      const finalList = deduped.length > 0 ? deduped : [nextValue];
      applySideEffectsForAlteracoes(finalList);
      return finalList;
    });
  }

  function handleAddAlteracao() {
    const used = new Set(alteracoes);
    const nextOption = ALTERACAO_SOLICITADA_OPCOES.find((op) => !used.has(op));
    if (!nextOption) return;
    const nextList = [...alteracoes, nextOption];
    setAlteracoes(nextList);
    applySideEffectsForAlteracoes(nextList);
  }

  function handleRemoveAlteracao(index: number) {
    if (alteracoes.length <= 1) return;
    const nextList = alteracoes.filter((_, idx) => idx !== index);
    setAlteracoes(nextList);
    applySideEffectsForAlteracoes(nextList);
  }

  const parsedVigentePreview =
    origemItem === "SUGESTAO_INCLUSAO"
      ? null
      : selectedLinha
        ? roundCurrency(selectedLinha.valorAtual)
        : parseCurrencyBRL(valorVigenteText);

  const parsedPropostoPreview =
    origemItem === "SUGESTAO_INCLUSAO" || hasBothQtyAndUnit
      ? calculatedTotalFromQtyUnit
      : parseCurrencyBRL(valorPropostoText);

  const deltaPreview =
    parsedPropostoPreview !== null
      ? roundCurrency(parsedPropostoPreview - (parsedVigentePreview ?? 0))
      : null;

  const precisaJustificativa = requiresJustificativaTecnica(alteracoes);
  const precisaMemoria = requiresMemoriaCalculo(alteracoes);
  const isAlterarNomenclatura = hasAlterarNomenclatura(alteracoes);
  const isExclusao = hasExclusaoAlteracao(alteracoes);
  const canAddMoreAlteracoes = ALTERACAO_SOLICITADA_OPCOES.some(
    (op) => !alteracoes.includes(op)
  );

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!unidadeId) {
      setError("Selecione a unidade de saúde.");
      return;
    }
    if (origemItem === "LINHA_ATUAL" && !isEditing && !linhaPdtId) {
      setError(
        "Selecione uma linha vigente do PDT ou altere a origem para Sugestão de Inclusão."
      );
      return;
    }
    if (descricao.trim().length < 2) {
      setError("Informe a descrição do item (mínimo 2 caracteres).");
      return;
    }

    const cleanedAlteracoes = parseAlteracoesSolicitadas(alteracoes);
    if (cleanedAlteracoes.length === 0) {
      setError("Selecione ao menos uma alteração solicitada.");
      return;
    }

    if (hasAlterarNomenclatura(cleanedAlteracoes) && novaNomenclatura.trim().length < 2) {
      setError("Informe a nova nomenclatura (mínimo 2 caracteres).");
      return;
    }

    let finalQuantidade: number | null = null;
    let finalValorUnitario: number | null = null;
    let finalValorProposto: number | null = null;

    if (origemItem === "SUGESTAO_INCLUSAO") {
      if (!quantidadeText.trim() || parsedQuantidade === null || parsedQuantidade <= 0) {
        setError(
          "Para sugestão de inclusão, informe a Quantidade (número maior que zero)."
        );
        return;
      }
      if (
        !valorUnitarioText.trim() ||
        parsedValorUnitario === null ||
        parsedValorUnitario < 0
      ) {
        setError(
          "Para sugestão de inclusão, informe o Valor Unitário (R$) maior ou igual a zero."
        );
        return;
      }
      finalQuantidade = parsedQuantidade;
      finalValorUnitario = parsedValorUnitario;
      finalValorProposto = roundCurrency(parsedQuantidade * parsedValorUnitario);
    } else {
      if (quantidadeText.trim()) {
        if (parsedQuantidade === null || parsedQuantidade <= 0) {
          setError("Quantidade inválida. Informe um número maior que zero.");
          return;
        }
        finalQuantidade = parsedQuantidade;
      }
      if (valorUnitarioText.trim()) {
        if (parsedValorUnitario === null || parsedValorUnitario < 0) {
          setError("Valor unitário inválido. Informe um valor maior ou igual a zero.");
          return;
        }
        finalValorUnitario = parsedValorUnitario;
      }

      if (finalQuantidade !== null && finalValorUnitario !== null) {
        finalValorProposto = roundCurrency(finalQuantidade * finalValorUnitario);
      } else {
        const trimmedProposto = valorPropostoText.trim();
        const parsedProposto = trimmedProposto
          ? parseCurrencyBRL(trimmedProposto)
          : null;
        if (trimmedProposto && parsedProposto === null) {
          setError(
            "Valor proposto inválido. Use o formato brasileiro, ex.: 12.345,67."
          );
          return;
        }
        if (parsedProposto !== null && parsedProposto < 0) {
          setError("Valor proposto não pode ser negativo.");
          return;
        }
        finalValorProposto = parsedProposto;
      }
    }

    if (requiresJustificativaTecnica(cleanedAlteracoes) && !justificativaTecnica.trim()) {
      setError(
        "Justificativa técnica é obrigatória para: Reajustar valor, Incluir, Reduzir escopo ou Excluir."
      );
      return;
    }

    if (requiresMemoriaCalculo(cleanedAlteracoes) && !memoriaCalculo.trim()) {
      setError(
        "Memória de cálculo é obrigatória para: Reajustar valor, Incluir ou Reduzir escopo."
      );
      return;
    }

    const finalValorVigente =
      origemItem === "SUGESTAO_INCLUSAO"
        ? null
        : selectedLinha
          ? roundCurrency(selectedLinha.valorAtual)
          : parsedVigentePreview;

    setLoading(true);
    try {
      const payload = {
        unidadeId,
        origemItem,
        linhaPdtId: origemItem === "LINHA_ATUAL" ? linhaPdtId || null : null,
        codigoItem: codigoItem.trim() ? codigoItem.trim() : null,
        area: area.trim() || "DEPGI",
        custeio: isEditing && itemToEdit ? itemToEdit.custeio : custeio,
        descricao: isEditing && itemToEdit ? itemToEdit.descricao : descricao.trim(),
        novaNomenclatura: hasAlterarNomenclatura(cleanedAlteracoes)
          ? novaNomenclatura.trim()
          : null,
        quantidade: finalQuantidade,
        valorUnitario: finalValorUnitario,
        valorVigente: finalValorVigente,
        valorProposto: finalValorProposto,
        alteracoesSolicitadas: cleanedAlteracoes,
        alteracaoSolicitada: formatAlteracoesSolicitadas(cleanedAlteracoes),
        justificativaTecnica: justificativaTecnica.trim()
          ? justificativaTecnica.trim()
          : null,
        memoriaCalculo: memoriaCalculo.trim() ? memoriaCalculo.trim() : null,
        sinalizacoes: [],
      };

      const url = isEditing
        ? `/api/revisoes/${revisaoId}/itens/${itemToEdit!.id}`
        : `/api/revisoes/${revisaoId}/itens`;
      const method = isEditing ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const resJson = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(resJson.error || "Não foi possível salvar o item da revisão.");
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar item.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-revisao-modal-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="item-revisao-modal-title" className="text-base font-bold text-slate-900">
              {isEditing ? "Editar Item da Revisão" : "Adicionar Item à Revisão"}
            </h2>
            <p className="text-xs text-slate-500">
              {isEditing
                ? "Atualize os dados e valores propostos para este item da revisão."
                : "Proponha uma nova inclusão de item para a unidade selecionada."}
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Unidade e Origem */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
            <div className="space-y-1">
              <label
                htmlFor="item-unidade"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Unidade <span className="text-rose-600">*</span>
              </label>
              <select
                id="item-unidade"
                value={unidadeId}
                onChange={(e) => {
                  setUnidadeId(e.target.value);
                  setLinhaPdtId("");
                  setLinhaSearch("");
                  setValorVigenteText("");
                }}
                disabled={loading || isEditing}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
              >
                <option value="">Selecione a unidade...</option>
                {unitOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <span className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                Origem do Item
              </span>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    origemItem === "SUGESTAO_INCLUSAO"
                      ? "border-teal-200 bg-teal-50 text-teal-800"
                      : "border-blue-200 bg-blue-50 text-blue-800"
                  }`}
                >
                  {ORIGEM_ITEM_LABELS[origemItem]}
                </span>
                {isEditing ? (
                  <span className="text-[11px] text-slate-500">
                    Vínculo fixo do item
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Inclusão de novo item
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Seletor de Linha Atual */}
          {origemItem === "LINHA_ATUAL" ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label
                  htmlFor="item-linha-select"
                  className="text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Selecionar Linha Vigente do PDT{" "}
                  {!isEditing ? <span className="text-rose-600">*</span> : null}
                </label>
                {!isEditing ? (
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={linhaSearch}
                      onChange={(e) => setLinhaSearch(e.target.value)}
                      placeholder="Filtrar linha por código/descrição..."
                      className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                ) : null}
              </div>

              <select
                id="item-linha-select"
                value={linhaPdtId}
                onChange={(e) => handleSelectLinha(e.target.value)}
                disabled={loading || isEditing || !selectedUnidade}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
              >
                <option value="">
                  {selectedUnidade
                    ? filteredLinhas.length > 0
                      ? `Selecione entre ${filteredLinhas.length} linha(s) vigente(s)...`
                      : "Nenhuma linha encontrada para este filtro"
                    : "Selecione uma unidade primeiro"}
                </option>
                {itemToEdit?.linhaPdtId &&
                itemToEdit.unidadeId === unidadeId &&
                !filteredLinhas.some((l) => l.id === itemToEdit.linhaPdtId) ? (
                  <option value={itemToEdit.linhaPdtId}>
                    {itemToEdit.linhaPdt?.descricao ?? itemToEdit.descricao}
                  </option>
                ) : null}
                {filteredLinhas.map((linha) => (
                  <option key={linha.id} value={linha.id}>
                    {linha.descricao}
                  </option>
                ))}
              </select>

              {selectedLinha ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  {selectedLinha.codigoLinha ? (
                    <span>
                      <strong className="text-slate-800">Código:</strong>{" "}
                      {selectedLinha.codigoLinha}
                    </span>
                  ) : null}
                  <span>
                    <strong className="text-slate-800">Custeio:</strong>{" "}
                    {CUSTEIO_LABELS[selectedLinha.custeio]}
                  </span>
                  <span>
                    <strong className="text-slate-800">Valor Atual:</strong>{" "}
                    {formatCurrencyBRL(selectedLinha.valorAtual)}
                  </span>
                  {selectedLinha.fornecedorNome ? (
                    <span>
                      <strong className="text-slate-800">Fornecedor:</strong>{" "}
                      {selectedLinha.fornecedorNome}
                    </span>
                  ) : null}
                  {selectedLinha.processoSeiContratacao ? (
                    <span>
                      <strong className="text-slate-800">SEI Contratação:</strong>{" "}
                      {selectedLinha.processoSeiContratacao}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {linkedLinhaObservacao ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                  <Info className="h-3.5 w-3.5 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <span className="font-semibold">Observação da linha vigente: </span>
                    <span>{linkedLinhaObservacao}</span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Identificação do Item */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label
                htmlFor="item-codigo"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Código / Item
              </label>
              <input
                id="item-codigo"
                type="text"
                value={codigoItem}
                onChange={(e) => setCodigoItem(e.target.value)}
                placeholder="Ex.: 1.2"
                disabled={loading}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="item-area"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Área <span className="text-rose-600">*</span>
              </label>
              <input
                id="item-area"
                type="text"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="DEPGI"
                disabled={loading}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="item-custeio"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Custeio <span className="text-rose-600">*</span>
              </label>
              <select
                id="item-custeio"
                value={custeio}
                onChange={(e) => setCusteio(e.target.value as Custeio)}
                disabled={loading || isEditing}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
              >
                {CUSTEIOS.map((c) => (
                  <option key={c} value={c}>
                    {CUSTEIO_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="item-descricao"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Descrição do Serviço / Item <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="item-descricao"
              rows={2}
              required
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              disabled={loading || isEditing}
              readOnly={isEditing}
              placeholder="Descrição completa da linha do Plano de Trabalho..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
            />
          </div>

          {/* Alteração Solicitada: fixa em "Incluir" ao adicionar item; lista editável no modo edição */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                Alteração Solicitada <span className="text-rose-600">*</span>
              </span>
              {isEditing && canAddMoreAlteracoes ? (
                <button
                  type="button"
                  onClick={handleAddAlteracao}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar outra alteração
                </button>
              ) : null}
            </div>

            {!isEditing ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 cursor-not-allowed">
                <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>Incluir</span>
              </div>
            ) : (
              <div className="space-y-2">
                {alteracoes.map((alt, index) => {
                  const otherSelected = new Set(
                    alteracoes.filter((_, idx) => idx !== index)
                  );
                  const availableOptions = ALTERACAO_SOLICITADA_OPCOES.filter(
                    (op) => op === alt || !otherSelected.has(op)
                  );
                  const isLegacyValue =
                    alt.trim() !== "" &&
                    !(ALTERACAO_SOLICITADA_OPCOES as readonly string[]).includes(alt);

                  return (
                    <div key={index} className="flex items-center gap-2">
                      <select
                        aria-label={`Alteração solicitada ${index + 1}`}
                        value={alt}
                        onChange={(e) => handleAlteracaoChange(index, e.target.value)}
                        disabled={loading}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                      >
                        {isLegacyValue ? <option value={alt}>{alt}</option> : null}
                        {availableOptions.map((op) => (
                          <option key={op} value={op}>
                            {op}
                          </option>
                        ))}
                      </select>
                      {alteracoes.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveAlteracao(index)}
                          disabled={loading}
                          aria-label={`Remover alteração ${alt}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Remover</span>
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            {isAlterarNomenclatura ? (
              <div className="space-y-1 rounded-lg border border-blue-200 bg-blue-50/40 p-3">
                <label
                  htmlFor="item-nova-nomenclatura"
                  className="block text-xs font-semibold uppercase tracking-wide text-blue-900"
                >
                  Nova Nomenclatura <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="item-nova-nomenclatura"
                  rows={2}
                  required
                  value={novaNomenclatura}
                  onChange={(e) => setNovaNomenclatura(e.target.value)}
                  disabled={loading}
                  placeholder="Informe a nova nomenclatura proposta para o serviço/item..."
                  className="w-full rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>
            ) : null}

            {isExclusao ? (
              <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Itens marcados como &ldquo;Excluir&rdquo;, quando aprovados na conclusão, arquivam a linha vigente correspondente no PDT.
                </span>
              </div>
            ) : null}
          </div>

          {/* Quantidade, Valor Unitário e Valores Vigente / Proposto */}
          {origemItem === "SUGESTAO_INCLUSAO" ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="item-quantidade"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Quantidade <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="item-quantidade"
                    type="text"
                    inputMode="decimal"
                    value={quantidadeText}
                    onChange={(e) => setQuantidadeText(e.target.value)}
                    placeholder="Ex.: 1"
                    disabled={loading}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="item-valor-unitario"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Valor Unitário (R$) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="item-valor-unitario"
                    type="text"
                    inputMode="decimal"
                    value={valorUnitarioText}
                    onChange={(e) => setValorUnitarioText(e.target.value)}
                    placeholder="0,00"
                    disabled={loading}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="item-valor-total-proposto"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Valor Total Proposto (R$)
                  </label>
                  <input
                    id="item-valor-total-proposto"
                    type="text"
                    readOnly
                    disabled
                    value={
                      calculatedTotalFromQtyUnit !== null
                        ? formatCurrencyBRL(calculatedTotalFromQtyUnit)
                        : "—"
                    }
                    className="w-full rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-sm font-bold text-slate-900 tabular-nums cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
                <div className="space-y-1">
                  <label
                    htmlFor="item-valor-vigente"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Valor Vigente (R$)
                  </label>
                  <input
                    id="item-valor-vigente"
                    type="text"
                    readOnly
                    disabled
                    value="—"
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Δ Solicitada (Proposto − Vigente)
                  </div>
                  <div
                    className={`text-sm font-bold tabular-nums ${
                      deltaPreview === null
                        ? "text-slate-400"
                        : deltaPreview > 0
                          ? "text-amber-700"
                          : deltaPreview < 0
                            ? "text-emerald-700"
                            : "text-slate-700"
                    }`}
                  >
                    {formatDeltaBRL(deltaPreview)}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="item-quantidade"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Quantidade <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  <input
                    id="item-quantidade"
                    type="text"
                    inputMode="decimal"
                    value={quantidadeText}
                    onChange={(e) => {
                      const next = e.target.value;
                      setQuantidadeText(next);
                      syncPropostoFromQtyUnit(next, valorUnitarioText);
                    }}
                    placeholder="Ex.: 2"
                    disabled={loading}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="item-valor-unitario"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Valor Unitário (R$){" "}
                    <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  <input
                    id="item-valor-unitario"
                    type="text"
                    inputMode="decimal"
                    value={valorUnitarioText}
                    onChange={(e) => {
                      const next = e.target.value;
                      setValorUnitarioText(next);
                      syncPropostoFromQtyUnit(quantidadeText, next);
                    }}
                    placeholder="0,00"
                    disabled={loading}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start">
                <div className="space-y-1">
                  <label
                    htmlFor="item-valor-vigente"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Valor Vigente (R$)
                  </label>
                  <input
                    id="item-valor-vigente"
                    type="text"
                    readOnly
                    disabled
                    value={
                      parsedVigentePreview !== null
                        ? formatCurrencyInputBR(parsedVigentePreview)
                        : "—"
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600 tabular-nums cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="item-valor-proposto"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Valor Proposto (R$)
                  </label>
                  <input
                    id="item-valor-proposto"
                    type="text"
                    inputMode="decimal"
                    readOnly={hasBothQtyAndUnit}
                    disabled={loading || hasBothQtyAndUnit}
                    value={
                      hasBothQtyAndUnit && calculatedTotalFromQtyUnit !== null
                        ? formatCurrencyInputBR(calculatedTotalFromQtyUnit)
                        : valorPropostoText
                    }
                    onChange={(e) => setValorPropostoText(e.target.value)}
                    placeholder="0,00"
                    className={`w-full rounded-lg border px-3 py-2 text-sm tabular-nums ${
                      hasBothQtyAndUnit
                        ? "border-blue-200 bg-blue-50/70 font-semibold text-slate-800 cursor-not-allowed"
                        : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                    }`}
                  />
                  {hasBothQtyAndUnit ? (
                    <p className="text-[11px] text-blue-700">
                      Calculado automaticamente (Qtd × Valor Unitário)
                    </p>
                  ) : null}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 sm:mt-5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Δ Solicitada (Proposto − Vigente)
                  </div>
                  <div
                    className={`text-sm font-bold tabular-nums ${
                      deltaPreview === null
                        ? "text-slate-400"
                        : deltaPreview > 0
                          ? "text-amber-700"
                          : deltaPreview < 0
                            ? "text-emerald-700"
                            : "text-slate-700"
                    }`}
                  >
                    {formatDeltaBRL(deltaPreview)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Justificativa e Memória */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label
                htmlFor="item-justificativa"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Justificativa Técnica{" "}
                {precisaJustificativa ? (
                  <>
                    <span className="text-rose-600">*</span>{" "}
                    <span className="font-medium normal-case text-rose-600">
                      (obrigatória)
                    </span>
                  </>
                ) : (
                  <span className="font-normal normal-case text-slate-400">
                    (opcional)
                  </span>
                )}
              </label>
              <textarea
                id="item-justificativa"
                rows={3}
                value={justificativaTecnica}
                onChange={(e) => setJustificativaTecnica(e.target.value)}
                disabled={loading}
                placeholder={
                  precisaJustificativa
                    ? "Obrigatória: informe a motivação técnica ou assistencial..."
                    : "Motivação técnica ou assistencial para a alteração..."
                }
                className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 ${
                  precisaJustificativa && !justificativaTecnica.trim()
                    ? "border-rose-300 bg-rose-50/20"
                    : "border-slate-300 bg-white"
                }`}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="item-memoria"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Memória de Cálculo{" "}
                {precisaMemoria ? (
                  <>
                    <span className="text-rose-600">*</span>{" "}
                    <span className="font-medium normal-case text-rose-600">
                      (obrigatória)
                    </span>
                  </>
                ) : (
                  <span className="font-normal normal-case text-slate-400">
                    (opcional)
                  </span>
                )}
              </label>
              <textarea
                id="item-memoria"
                rows={3}
                value={memoriaCalculo}
                onChange={(e) => setMemoriaCalculo(e.target.value)}
                disabled={loading}
                placeholder={
                  precisaMemoria
                    ? "Obrigatória: detalhe quantitativos, valores unitários ou base de cálculo..."
                    : "Detalhamento de quantitativos, valores unitários, reajuste..."
                }
                className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 ${
                  precisaMemoria && !memoriaCalculo.trim()
                    ? "border-rose-300 bg-rose-50/20"
                    : "border-slate-300 bg-white"
                }`}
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
              {loading
                ? "Salvando..."
                : isEditing
                  ? "Salvar Item"
                  : "Adicionar Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
