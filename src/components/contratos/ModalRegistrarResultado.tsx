"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { formatCurrencyBRL } from "@/lib/format";
import { hojeSaoPaulo, labels, resultados } from "@/lib/contratos/constants";
import type { DetalheProcesso } from "@/lib/contratos/consultas";
import {
  botao,
  botaoSecundario,
  CaixaErro,
  CusteioBadge,
  ForaDoPlanoBadge,
  inputClass,
  parseOptionalMoney,
  parseQuantity,
  round2,
  salvarAcao,
  SedeEmserhBadge,
  toNumberOrNull,
} from "./FormFields";

type Disputa = DetalheProcesso["disputas"][number];
type DisputaItem = Disputa["itens"][number];

export interface ResultadoAlvo {
  titulo: string;
  subtitulo?: string;
  loteNumero?: number;
  tentativaIds: string[];
  itens: Array<{
    disputaCodigo: string;
    item: DisputaItem;
  }>;
}

interface LinhaValorDraft {
  qtd: string;
  unitario: string;
  total: string;
}

interface ModalRegistrarResultadoProps {
  endpoint: string;
  alvo: ResultadoAlvo;
  onSaved: () => void;
  onClose: () => void;
}

export function ModalRegistrarResultado({
  endpoint,
  alvo,
  onSaved,
  onClose,
}: ModalRegistrarResultadoProps) {
  const [resultado, setResultado] = useState<(typeof resultados)[number]>("HOMOLOGADA");
  const [data, setData] = useState(() => hojeSaoPaulo());
  const [observacao, setObservacao] = useState("");
  const [valores, setValores] = useState<Record<string, LinhaValorDraft>>(() => {
    const init: Record<string, LinhaValorDraft> = {};
    for (const { item } of alvo.itens) {
      const q = toNumberOrNull(item.quantidade) ?? 1;
      const vl = toNumberOrNull(item.valorLicitado);
      const vu =
        toNumberOrNull(item.valorUnitarioLicitado) ??
        (vl !== null && q > 0 ? round2(vl / q) : null);
      init[item.id] = {
        qtd: String(q),
        unitario: vu !== null ? String(vu) : "",
        total: vl !== null ? String(vl) : "",
      };
    }
    return init;
  });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  function updateQtd(itemId: string, nextQtd: string) {
    setValores((prev) => {
      const curr = prev[itemId] ?? { qtd: "1", unitario: "", total: "" };
      const q = Number(nextQtd.trim().replace(",", "."));
      const u = Number(curr.unitario.trim().replace(",", "."));
      let nextTotal = curr.total;
      if (
        nextQtd.trim() &&
        Number.isFinite(q) &&
        q > 0 &&
        curr.unitario.trim() &&
        Number.isFinite(u) &&
        u >= 0
      ) {
        nextTotal = String(round2(q * u));
      }
      return { ...prev, [itemId]: { ...curr, qtd: nextQtd, total: nextTotal } };
    });
  }

  function updateUnit(itemId: string, nextUnit: string) {
    setValores((prev) => {
      const curr = prev[itemId] ?? { qtd: "1", unitario: "", total: "" };
      if (!nextUnit.trim()) {
        return { ...prev, [itemId]: { ...curr, unitario: "", total: "" } };
      }
      const q = Number(curr.qtd.trim().replace(",", "."));
      const u = Number(nextUnit.trim().replace(",", "."));
      const nextTotal =
        Number.isFinite(q) && q > 0 && Number.isFinite(u) && u >= 0
          ? String(round2(q * u))
          : curr.total;
      return { ...prev, [itemId]: { ...curr, unitario: nextUnit, total: nextTotal } };
    });
  }

  function updateTotal(itemId: string, nextTotal: string) {
    setValores((prev) => {
      const curr = prev[itemId] ?? { qtd: "1", unitario: "", total: "" };
      if (!nextTotal.trim()) {
        return { ...prev, [itemId]: { ...curr, unitario: "", total: "" } };
      }
      const q = Number(curr.qtd.trim().replace(",", "."));
      const t = Number(nextTotal.trim().replace(",", "."));
      const nextUnit =
        Number.isFinite(q) && q > 0 && Number.isFinite(t) && t >= 0
          ? String(round2(t / q))
          : curr.unitario;
      return { ...prev, [itemId]: { ...curr, unitario: nextUnit, total: nextTotal } };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");

    const itensValores: Array<{
      itemId: string;
      quantidade: number;
      valorUnitarioLicitado: number | null;
      valorLicitado: number | null;
    }> = [];

    try {
      for (const { item } of alvo.itens) {
        const st = valores[item.id] ?? { qtd: "1", unitario: "", total: "" };
        const quantidade = parseQuantity(st.qtd);
        let valorUnitarioLicitado = parseOptionalMoney(st.unitario);
        let valorLicitado = parseOptionalMoney(st.total);
        if (valorLicitado === null && valorUnitarioLicitado !== null) {
          valorLicitado = round2(quantidade * valorUnitarioLicitado);
        } else if (valorUnitarioLicitado === null && valorLicitado !== null && quantidade > 0) {
          valorUnitarioLicitado = round2(valorLicitado / quantidade);
        }
        itensValores.push({
          itemId: item.id,
          quantidade,
          valorUnitarioLicitado,
          valorLicitado,
        });
      }
    } catch (error) {
      setErro((error as Error).message);
      return;
    }

    setBusy(true);
    try {
      await salvarAcao(endpoint, {
        acao: "registrarResultado",
        tentativaIds: alvo.tentativaIds,
        ...(alvo.loteNumero !== undefined ? { loteNumero: alvo.loteNumero } : {}),
        resultado,
        data,
        observacao: observacao.trim() || undefined,
        itensValores,
      });
      onSaved();
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-resultado-titulo"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="modal-resultado-titulo" className="text-lg font-bold text-slate-950">
              {alvo.titulo}
            </h2>
            {alvo.subtitulo && (
              <p className="mt-0.5 text-xs text-slate-600">{alvo.subtitulo}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Fechar pop-up"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <fieldset disabled={busy} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                  Resultado *
                  <select
                    className={inputClass}
                    value={resultado}
                    onChange={(e) => setResultado(e.target.value as (typeof resultados)[number])}
                    required
                  >
                    {resultados.map((opt) => (
                      <option key={opt} value={opt}>
                        {labels[opt] ?? opt}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                  Data do Resultado *
                  <input
                    type="date"
                    className={inputClass}
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    required
                  />
                </label>

                <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                  Observação (opcional)
                  <input
                    type="text"
                    className={inputClass}
                    value={observacao}
                    onChange={(e) => setObservacao(e.target.value)}
                    placeholder="Opcional"
                  />
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Quantidades e Valores por Linha da Licitação ({alvo.itens.length}{" "}
                    {alvo.itens.length === 1 ? "linha" : "linhas"})
                  </h3>
                  <span className="text-xs text-slate-500">
                    Informe caso ainda não tenham sido preenchidos anteriormente
                  </span>
                </div>

                <div className="space-y-2.5">
                  {alvo.itens.map(({ disputaCodigo, item }) => {
                    const st = valores[item.id] ?? { qtd: "1", unitario: "", total: "" };
                    const isInvest = item.custeio === "INVESTIMENTO";
                    const nomeUnidade = item.unidade?.nome ?? item.linha?.unidade.nome ?? null;
                    const valorPdt = toNumberOrNull(item.valorPdt) ?? item.linha?.valorAtual ?? null;
                    const valorMapa = toNumberOrNull(item.valorMapaApuracao);

                    return (
                      <div
                        key={item.id}
                        className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="rounded bg-slate-900 px-1.5 py-0.5 font-semibold text-white">
                                Item {disputaCodigo}
                              </span>
                              {item.sedeEmserh ? (
                                <SedeEmserhBadge />
                              ) : (
                                nomeUnidade && (
                                  <span className="font-semibold text-slate-900">{nomeUnidade}</span>
                                )
                              )}
                              {item.foraDoPlano && <ForaDoPlanoBadge />}
                              <CusteioBadge custeio={item.custeio} />
                            </div>
                            <p className="text-sm font-medium text-slate-800">{item.objeto}</p>
                          </div>
                          <div className="text-right text-[11px] text-slate-600">
                            {valorPdt !== null && (
                              <div>
                                PDT: <strong>{formatCurrencyBRL(valorPdt)}</strong>
                              </div>
                            )}
                            {valorMapa !== null && (
                              <div>
                                Mapa: <strong>{formatCurrencyBRL(valorMapa)}</strong>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          <label className="grid content-start gap-1 text-xs font-semibold text-slate-700">
                            Quantidade *
                            <input
                              type="number"
                              className={inputClass}
                              min={0.0001}
                              step={0.0001}
                              required
                              value={st.qtd}
                              onChange={(e) => updateQtd(item.id, e.target.value)}
                            />
                          </label>

                          <label className="grid content-start gap-1 text-xs font-semibold text-slate-700">
                            Valor Unitário (R$)
                            <input
                              type="number"
                              className={inputClass}
                              min={0}
                              step={0.01}
                              value={st.unitario}
                              onChange={(e) => updateUnit(item.id, e.target.value)}
                              placeholder="Opcional"
                            />
                          </label>

                          <label className="grid content-start gap-1 text-xs font-semibold text-slate-700">
                            {isInvest
                              ? "Valor Total — Investimento (R$)"
                              : "Valor Total — Mensal (R$)"}
                            <input
                              type="number"
                              className={inputClass}
                              min={0}
                              step={0.01}
                              value={st.total}
                              onChange={(e) => updateTotal(item.id, e.target.value)}
                              placeholder="Opcional"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </fieldset>

            <CaixaErro erro={erro} />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5">
            <button
              type="button"
              className={botaoSecundario}
              onClick={onClose}
              disabled={busy}
            >
              Cancelar
            </button>
            <button type="submit" className={botao} disabled={busy}>
              {busy ? "Salvando resultado…" : "Confirmar resultado"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
