"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ChevronDown, Search, Trash2, UserCheck, X } from "lucide-react";
import { normalizeSearchPT } from "@/components/cadastro-unidades/types";
import { formatCurrencyBRL } from "@/lib/format";
import {
  tiposOrdem,
  TIPO_FISCAL_LABELS,
  validarListaFiscaisContrato,
  type ModoAlocacao,
} from "@/lib/contratos/constants";
import type { DetalheProcesso } from "@/lib/contratos/consultas";

const PERCENT_TWO_FMT = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
import {
  SeletorFiscaisContrato,
  type FiscalSelecionadoDraft,
} from "./SeletorFiscaisContrato";
import {
  botao,
  botaoSecundario,
  CaixaErro,
  Campo,
  ConstrutorLotes,
  criarLoteVazio,
  criarSelecaoVazia,
  CusteioBadge,
  dataLocal,
  DateField,
  Escolha,
  ForaDoPlanoBadge,
  FormAcao,
  formatQuantityBR,
  getString,
  IdentificacaoInstrumento,
  inputClass,
  instrumento,
  ModoAlocacaoToggle,
  OUTRO_KEY,
  parseOptionalMoney,
  parseQuantity,
  round2,
  salvarAcao,
  SEDE_EMSERH_KEY,
  SedeEmserhBadge,
  SeletorItemUnidade,
  SeletorUnidadesLote,
  serializarLotesPayload,
  toIsoDateString,
  toNumberOrNull,
  validarLotesDraft,
  validarSelecaoItem,
  type CatalogoContratacao,
  type ItemSelecaoState,
  type LoteDraft,
  type LoteUnidadeDraft,
} from "./FormFields";

type CommonProps = { endpoint: string; salvar: () => void; cancelar: () => void };
type Disputa = DetalheProcesso["disputas"][number];
type DisputaItem = Disputa["itens"][number];
type Contrato = DetalheProcesso["contratos"][number];
type Cobertura = Contrato["coberturas"][number];

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function calcularProximoCodigo(disputas: { codigo: string }[]): number {
  let maxNum = 0;
  for (const d of disputas) {
    const trimmed = d.codigo.trim();
    if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      if (n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
}

function selecaoInicialDeItem(item?: DisputaItem): ItemSelecaoState {
  if (!item) return criarSelecaoVazia();
  const custeio: "REGULAR" | "INVESTIMENTO" =
    item.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR";
  if (item.sedeEmserh) {
    return {
      unidadeKey: SEDE_EMSERH_KEY,
      linhaKey: "",
      descricaoCustom: item.objeto,
      custeio,
    };
  }
  if (item.foraDoPlano) {
    return {
      unidadeKey: item.unidadeId ?? "",
      linhaKey: OUTRO_KEY,
      descricaoCustom: item.objeto,
      custeio,
    };
  }
  return {
    unidadeKey: item.unidadeId ?? item.linha?.unidadeId ?? "",
    linhaKey: item.linhaId ?? "",
    descricaoCustom: "",
    custeio,
  };
}

export function FormDisputa({
  endpoint,
  salvar,
  onItemAdded,
  cancelar,
  catalogo,
  disputasExistentes,
  disputa,
  agrupamento,
  quantidadeLotes,
}: CommonProps & {
  onItemAdded?: () => void;
  catalogo: CatalogoContratacao;
  disputasExistentes: Disputa[];
  disputa?: Disputa;
  agrupamento?: string;
  quantidadeLotes?: number | null;
}) {
  const editando = !!disputa;
  const primeiroItem = disputa?.itens[0];
  const itensExtrasLegados = disputa && disputa.itens.length > 1 ? disputa.itens.slice(1) : [];

  const [codigoManual, setCodigoManual] = useState(disputa?.codigo ?? "");
  const [loteNumeroRaw, setLoteNumeroRaw] = useState<string>(
    disputa?.loteNumero ? String(disputa.loteNumero) : "",
  );
  const [ultimoCodigoSalvo, setUltimoCodigoSalvo] = useState(0);
  const [selecao, setSelecao] = useState<ItemSelecaoState>(() => selecaoInicialDeItem(primeiroItem));
  const [quantidadeRaw, setQuantidadeRaw] = useState(() => {
    const q = toNumberOrNull(primeiroItem?.quantidade);
    return q !== null ? String(q) : "1";
  });
  const [valorMapaRaw, setValorMapaRaw] = useState(() => {
    const v = toNumberOrNull(primeiroItem?.valorMapaApuracao);
    return v !== null ? String(v) : "";
  });
  const [valorLicitadoRaw, setValorLicitadoRaw] = useState(() => {
    const v = toNumberOrNull(primeiroItem?.valorLicitado);
    return v !== null ? String(v) : "";
  });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmacao, setConfirmacao] = useState("");

  const proximoSequencial = Math.max(calcularProximoCodigo(disputasExistentes), ultimoCodigoSalvo + 1);
  const codigoExibido = editando ? codigoManual : String(proximoSequencial);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    setConfirmacao("");

    const valid = validarSelecaoItem(selecao, catalogo);
    if (!valid.ok) {
      setErro(valid.erro);
      return;
    }

    let quantidade: number;
    let valorMapaApuracao: number | null;
    let valorLicitado: number | null;
    try {
      quantidade = parseQuantity(quantidadeRaw);
      valorMapaApuracao = parseOptionalMoney(valorMapaRaw);
      valorLicitado = parseOptionalMoney(valorLicitadoRaw);
    } catch (error) {
      setErro((error as Error).message);
      return;
    }

    const itemPayload = {
      sedeEmserh: valid.resolved.sedeEmserh,
      unidadeId: valid.resolved.unidadeId,
      linhaId: valid.resolved.linhaId,
      foraDoPlano: valid.resolved.foraDoPlano,
      objeto: valid.resolved.descricao,
      custeio: valid.resolved.custeio,
      quantidade,
      valorMapaApuracao,
      valorLicitado,
    };

    const extrasPayload = itensExtrasLegados.map((item) => ({
      sedeEmserh: item.sedeEmserh,
      unidadeId: item.unidadeId,
      linhaId: item.linhaId,
      foraDoPlano: item.foraDoPlano,
      objeto: item.objeto,
      custeio: (item.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR") as
        | "REGULAR"
        | "INVESTIMENTO",
      quantidade: toNumberOrNull(item.quantidade) ?? 1,
      valorMapaApuracao: toNumberOrNull(item.valorMapaApuracao),
      valorLicitado: toNumberOrNull(item.valorLicitado),
    }));

    setBusy(true);
    try {
      const loteNumero =
        agrupamento === "POR_LOTE" && loteNumeroRaw
          ? Number(loteNumeroRaw)
          : agrupamento === "POR_LOTE"
            ? null
            : undefined;
      if (editando && disputa) {
        const codigoTrim = codigoManual.trim() || disputa.codigo;
        await salvarAcao(endpoint, {
          acao: "editarDisputa",
          disputaId: disputa.id,
          codigo: codigoTrim,
          ...(loteNumero !== undefined ? { loteNumero } : {}),
          itens: [itemPayload, ...extrasPayload],
        });
        salvar();
      } else {
        const codigoAtual = String(proximoSequencial);
        await salvarAcao(endpoint, {
          acao: "incluirDisputa",
          codigo: codigoAtual,
          ...(loteNumero !== undefined ? { loteNumero } : {}),
          itens: [itemPayload],
        });
        setUltimoCodigoSalvo(proximoSequencial);
        setSelecao(criarSelecaoVazia());
        setQuantidadeRaw("1");
        setValorMapaRaw("");
        setValorLicitadoRaw("");
        setConfirmacao(`Item ${codigoAtual} adicionado com sucesso.`);
        onItemAdded?.();
      }
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4"
    >
      <fieldset disabled={busy} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Código do item
            <input
              type="text"
              className={inputClass + (!editando ? " bg-slate-100 font-semibold text-slate-700" : "")}
              value={codigoExibido}
              readOnly={!editando}
              onChange={(e) => editando && setCodigoManual(e.target.value)}
              required
            />
            {!editando && (
              <span className="text-xs font-normal text-slate-500">Numeração sequencial automática</span>
            )}
          </label>
          {agrupamento === "POR_LOTE" && (
            <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
              Lote (opcional)
              <select
                className={inputClass}
                value={loteNumeroRaw}
                onChange={(e) => setLoteNumeroRaw(e.target.value)}
              >
                <option value="">Definir depois</option>
                {Array.from({ length: Math.max(1, quantidadeLotes ?? 2) }, (_, i) => i + 1).map(
                  (num) => (
                    <option key={num} value={String(num)}>
                      Lote {num}
                    </option>
                  ),
                )}
              </select>
            </label>
          )}
        </div>

        <SeletorItemUnidade catalogo={catalogo} value={selecao} onChange={setSelecao} />

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Quantidade *
            <input
              type="number"
              className={inputClass}
              min={0.0001}
              step={0.0001}
              required
              value={quantidadeRaw}
              onChange={(e) => setQuantidadeRaw(e.target.value)}
            />
          </label>

          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor do Mapa de Apuração (R$)
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={valorMapaRaw}
              onChange={(e) => setValorMapaRaw(e.target.value)}
              placeholder="Preenchimento posterior"
            />
            <span className="text-xs font-normal text-slate-500">Opcional — pode ser informado depois</span>
          </label>

          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor Licitado (R$)
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={valorLicitadoRaw}
              onChange={(e) => setValorLicitadoRaw(e.target.value)}
              placeholder="Preenchimento posterior"
            />
            <span className="text-xs font-normal text-slate-500">Opcional — pode ser informado depois</span>
          </label>
        </div>
      </fieldset>

      {confirmacao && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">
          {confirmacao}
        </p>
      )}
      <CaixaErro erro={erro} />

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={botao} disabled={busy}>
          {busy ? "Salvando…" : editando ? "Salvar alterações" : "Adicionar Item"}
        </button>
        <button type="button" className={botaoSecundario} onClick={cancelar} disabled={busy}>
          {editando ? "Cancelar" : "Finalizar"}
        </button>
      </div>
    </form>
  );
}

export function FormConfigurarLotes({
  endpoint,
  salvar,
  cancelar,
  disputas,
  quantidadeLotesInicial,
}: CommonProps & {
  disputas: Disputa[];
  quantidadeLotesInicial: number | null;
}) {
  const maxLoteEmUso = disputas.reduce((acc, d) => Math.max(acc, d.loteNumero ?? 0), 0);
  const [quantidadeLotes, setQuantidadeLotes] = useState<number>(() =>
    Math.max(quantidadeLotesInicial ?? 2, maxLoteEmUso, 1),
  );
  const [alocacoes, setAlocacoes] = useState<Record<string, number | null>>(() => {
    const map: Record<string, number | null> = {};
    for (const d of disputas) {
      map[d.id] = d.loteNumero ?? null;
    }
    return map;
  });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  const lotesNumeros = useMemo(
    () => Array.from({ length: Math.max(1, quantidadeLotes) }, (_, idx) => idx + 1),
    [quantidadeLotes],
  );

  function handleChangeQtdLotes(nextRaw: string) {
    const parsed = Number(nextRaw);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) return;
    setQuantidadeLotes(parsed);
    setAlocacoes((prev) => {
      const next = { ...prev };
      for (const d of disputas) {
        const atual = next[d.id];
        const trava = d.tentativas[0]?.resultado !== "PENDENTE";
        if (!trava && atual !== null && atual > parsed) {
          next[d.id] = null;
        }
      }
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    setBusy(true);
    try {
      await salvarAcao(endpoint, {
        acao: "configurarLotes",
        quantidadeLotes,
        alocacoes: disputas.map((d) => ({
          disputaId: d.id,
          loteNumero: alocacoes[d.id] ?? null,
        })),
      });
      salvar();
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4"
    >
      <fieldset disabled={busy} className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-950">Configurar Lotes da Licitação</h3>
            <p className="text-xs text-slate-600">
              Informe quantos lotes existem e selecione quais itens compõem cada lote.
            </p>
          </div>
          <label className="grid content-start gap-1 text-xs font-semibold text-slate-800">
            Quantidade de lotes *
            <input
              type="number"
              min={1}
              max={100}
              step={1}
              required
              value={quantidadeLotes}
              onChange={(e) => handleChangeQtdLotes(e.target.value)}
              className={`${inputClass} w-32`}
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          {lotesNumeros.map((num) => {
            const count = disputas.filter((d) => alocacoes[d.id] === num).length;
            return (
              <span
                key={num}
                className="rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 font-semibold text-indigo-900"
              >
                Lote {num}: {count} {count === 1 ? "item" : "itens"}
              </span>
            );
          })}
          {disputas.some((d) => !alocacoes[d.id]) && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-900">
              Sem lote: {disputas.filter((d) => !alocacoes[d.id]).length}
            </span>
          )}
        </div>

        {disputas.length === 0 ? (
          <p className="text-xs text-slate-600">
            Adicione itens ao processo para distribuí-los nos lotes.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {disputas.map((d) => {
              const primeiro = d.itens[0];
              const unidadeNome =
                primeiro?.sedeEmserh
                  ? "Sede EMSERH"
                  : (primeiro?.unidade?.nome ?? primeiro?.linha?.unidade.nome ?? null);
              const resultado = d.tentativas[0]?.resultado ?? "PENDENTE";
              const bloqueado = resultado !== "PENDENTE";
              const atual = alocacoes[d.id] ?? null;

              return (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 font-semibold text-white">
                        Item {d.codigo}
                      </span>
                      {unidadeNome && (
                        <span className="font-semibold text-slate-800">{unidadeNome}</span>
                      )}
                      {bloqueado && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Resultado já registrado (bloqueado)
                        </span>
                      )}
                    </div>
                    <p className="truncate text-slate-700">{primeiro?.objeto ?? d.objeto}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {lotesNumeros.map((num) => {
                      const active = atual === num;
                      return (
                        <button
                          key={num}
                          type="button"
                          disabled={bloqueado}
                          onClick={() =>
                            setAlocacoes((prev) => ({
                              ...prev,
                              [d.id]: active ? null : num,
                            }))
                          }
                          className={
                            "rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 " +
                            (active
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50")
                          }
                        >
                          Lote {num}
                        </button>
                      );
                    })}
                    {atual !== null && !bloqueado && (
                      <button
                        type="button"
                        onClick={() => setAlocacoes((prev) => ({ ...prev, [d.id]: null }))}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </fieldset>

      <CaixaErro erro={erro} />

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={botao} disabled={busy}>
          {busy ? "Salvando lotes…" : "Salvar configuração de lotes"}
        </button>
        <button type="button" className={botaoSecundario} onClick={cancelar} disabled={busy}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function FormValoresItem({
  endpoint,
  salvar,
  cancelar,
  item,
}: CommonProps & { item: DisputaItem }) {
  const qtdInicial = toNumberOrNull(item.quantidade) ?? 1;
  const mapaInicial = toNumberOrNull(item.valorMapaApuracao);
  const licitadoInicial = toNumberOrNull(item.valorLicitado);
  const unitInicial =
    toNumberOrNull(item.valorUnitarioLicitado) ??
    (licitadoInicial !== null && qtdInicial > 0 ? round2(licitadoInicial / qtdInicial) : null);

  const [qtdRaw, setQtdRaw] = useState(String(qtdInicial));
  const [mapaRaw, setMapaRaw] = useState(mapaInicial !== null ? String(mapaInicial) : "");
  const [unitRaw, setUnitRaw] = useState(unitInicial !== null ? String(unitInicial) : "");
  const [licitadoRaw, setLicitadoRaw] = useState(
    licitadoInicial !== null ? String(licitadoInicial) : "",
  );
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const isInvest = item.custeio === "INVESTIMENTO";

  function handleQtdChange(val: string) {
    setQtdRaw(val);
    const q = Number(val.trim().replace(",", "."));
    const u = Number(unitRaw.trim().replace(",", "."));
    if (val.trim() && Number.isFinite(q) && q > 0 && unitRaw.trim() && Number.isFinite(u) && u >= 0) {
      setLicitadoRaw(String(round2(q * u)));
    }
  }

  function handleUnitChange(val: string) {
    setUnitRaw(val);
    if (!val.trim()) {
      setLicitadoRaw("");
      return;
    }
    const q = Number(qtdRaw.trim().replace(",", "."));
    const u = Number(val.trim().replace(",", "."));
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u >= 0) {
      setLicitadoRaw(String(round2(q * u)));
    }
  }

  function handleLicitadoChange(val: string) {
    setLicitadoRaw(val);
    if (!val.trim()) {
      setUnitRaw("");
      return;
    }
    const q = Number(qtdRaw.trim().replace(",", "."));
    const t = Number(val.trim().replace(",", "."));
    if (Number.isFinite(q) && q > 0 && Number.isFinite(t) && t >= 0) {
      setUnitRaw(String(round2(t / q)));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    let quantidade: number;
    let valorMapaApuracao: number | null;
    let valorUnitarioLicitado: number | null;
    let valorLicitado: number | null;
    try {
      quantidade = parseQuantity(qtdRaw);
      valorMapaApuracao = parseOptionalMoney(mapaRaw);
      valorUnitarioLicitado = parseOptionalMoney(unitRaw);
      valorLicitado = parseOptionalMoney(licitadoRaw);
    } catch (error) {
      setErro((error as Error).message);
      return;
    }

    setBusy(true);
    try {
      await salvarAcao(endpoint, {
        acao: "atualizarValoresItem",
        itemId: item.id,
        quantidade,
        valorMapaApuracao,
        valorUnitarioLicitado,
        valorLicitado,
      });
      salvar();
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4"
    >
      <fieldset disabled={busy} className="space-y-3">
        <p className="text-xs font-medium text-slate-700">
          Alterar quantidade e valores do item: <strong>{item.objeto}</strong>
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Quantidade *
            <input
              type="number"
              className={inputClass}
              min={0.0001}
              step={0.0001}
              required
              value={qtdRaw}
              onChange={(e) => handleQtdChange(e.target.value)}
            />
          </label>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor do Mapa de Apuração (R$)
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={mapaRaw}
              onChange={(e) => setMapaRaw(e.target.value)}
              placeholder="Deixe vazio para limpar"
            />
          </label>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor Unitário Licitado (R$)
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={unitRaw}
              onChange={(e) => handleUnitChange(e.target.value)}
              placeholder="Calculado / opcional"
            />
          </label>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            {isInvest ? "Valor Licitado Total (R$)" : "Valor Licitado Mensal (R$)"}
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={licitadoRaw}
              onChange={(e) => handleLicitadoChange(e.target.value)}
              placeholder="Deixe vazio para limpar"
            />
          </label>
        </div>
      </fieldset>
      <CaixaErro erro={erro} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={botao} disabled={busy}>
          {busy ? "Salvando…" : "Salvar alterações"}
        </button>
        <button type="button" className={botaoSecundario} onClick={cancelar} disabled={busy}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function FormEditarContrato({
  endpoint,
  salvar,
  cancelar,
  contrato,
  objetoProcesso,
  catalogo,
}: CommonProps & {
  contrato: Contrato;
  objetoProcesso: string;
  catalogo?: CatalogoContratacao;
}) {
  const [fiscais, setFiscais] = useState<FiscalSelecionadoDraft[]>(() =>
    (contrato.fiscais ?? []).map((f) => ({
      fiscalId: f.fiscalId,
      tipo: f.tipo,
      nomeCompleto: f.nomeCompleto,
      matricula: f.matricula,
      cargo: f.cargo,
      unidadeNome: f.unidadeNome,
    })),
  );

  return (
    <FormAcao
      endpoint={endpoint}
      onSaved={salvar}
      cancelar={cancelar}
      label="Salvar alterações"
      montar={(form) => {
        if (fiscais.length > 0 || (contrato.fiscais ?? []).length > 0) {
          const erroFiscais = validarListaFiscaisContrato(fiscais);
          if (erroFiscais) throw new Error(erroFiscais);
        }
        return {
          acao: "editarContrato",
          contratoId: contrato.id,
          objeto: getString(form, "objeto") || null,
          seiKitContrato: getString(form, "seiKitContrato") || null,
          ...(fiscais.length > 0
            ? {
                fiscais: fiscais.map((f) => ({
                  fiscalId: f.fiscalId,
                  tipo: f.tipo,
                })),
              }
            : {}),
        };
      }}
    >
      <p className="text-xs font-semibold text-slate-700">
        Editar dados do Contrato {contrato.numero} · {contrato.fornecedor}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Campo
            name="objeto"
            label="Objeto do contrato"
            required={false}
            defaultValue={contrato.objeto ?? objetoProcesso}
            placeholder="Descrição do objeto do contrato"
          />
        </div>
        <Campo
          name="seiKitContrato"
          label="Processo SEI (Kit Contrato)"
          required={false}
          defaultValue={contrato.seiKitContrato ?? ""}
          placeholder="Número do Processo SEI (opcional)"
        />
      </div>

      {catalogo ? (
        <SeletorFiscaisContrato
          fiscaisDisponiveis={catalogo.fiscais}
          value={fiscais}
          onChange={setFiscais}
        />
      ) : (
        <p role="status" className="text-xs text-slate-600">
          Carregando cadastro de fiscais…
        </p>
      )}
    </FormAcao>
  );
}

export function FormValorCobertura({
  endpoint,
  salvar,
  cancelar,
  contratoId,
  cobertura,
}: CommonProps & { contratoId: string; cobertura: Cobertura }) {
  const qtd = toNumberOrNull(cobertura.quantidade) ?? 1;
  const totalInicial =
    toNumberOrNull(cobertura.valorContrato) ??
    (toNumberOrNull(cobertura.valorUnitario) !== null ? round2(qtd * Number(cobertura.valorUnitario)) : null);
  const unitInicial =
    toNumberOrNull(cobertura.valorUnitario) ??
    (totalInicial !== null && qtd > 0 ? round2(totalInicial / qtd) : null);

  const [unitRaw, setUnitRaw] = useState(unitInicial !== null ? String(unitInicial) : "");
  const [totalRaw, setTotalRaw] = useState(totalInicial !== null ? String(totalInicial) : "");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  const isInvest = cobertura.custeio === "INVESTIMENTO";

  function handleUnitChange(val: string) {
    setUnitRaw(val);
    if (!val.trim()) {
      setTotalRaw("");
      return;
    }
    const u = Number(val.trim().replace(",", "."));
    if (Number.isFinite(u) && u >= 0 && qtd > 0) {
      setTotalRaw(String(round2(u * qtd)));
    }
  }

  function handleTotalChange(val: string) {
    setTotalRaw(val);
    if (!val.trim()) {
      setUnitRaw("");
      return;
    }
    const t = Number(val.trim().replace(",", "."));
    if (Number.isFinite(t) && t >= 0 && qtd > 0) {
      setUnitRaw(String(round2(t / qtd)));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    let valorUnitario: number | null;
    let valorContrato: number | null;
    try {
      valorUnitario = parseOptionalMoney(unitRaw);
      valorContrato = parseOptionalMoney(totalRaw);
    } catch (error) {
      setErro((error as Error).message);
      return;
    }

    setBusy(true);
    try {
      await salvarAcao(endpoint, {
        acao: "atualizarValorCobertura",
        contratoId,
        coberturaId: cobertura.id,
        valorUnitario,
        valorContrato,
      });
      salvar();
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4"
    >
      <fieldset disabled={busy} className="space-y-3">
        <p className="text-xs font-medium text-slate-700">
          Valores contratuais para:{" "}
          <strong>{cobertura.descricaoObjeto || cobertura.linha?.descricao || cobertura.item?.objeto}</strong>{" "}
          (Qtd contratada: <strong>{formatQuantityBR(qtd)}</strong>)
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor unitário (R$)
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={unitRaw}
              onChange={(e) => handleUnitChange(e.target.value)}
              placeholder="Deixe vazio para limpar"
            />
          </label>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            {isInvest ? "Valor Total do item (R$)" : "Valor Mensal do item (R$)"}
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={totalRaw}
              onChange={(e) => handleTotalChange(e.target.value)}
              placeholder="Deixe vazio para limpar"
            />
          </label>
        </div>
      </fieldset>
      <CaixaErro erro={erro} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={botao} disabled={busy}>
          {busy ? "Salvando…" : "Salvar valores"}
        </button>
        <button type="button" className={botaoSecundario} onClick={cancelar} disabled={busy}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

type ItemAssinavel = DisputaItem & {
  tentativaId: string;
  codigo: string;
  loteNumero?: number | null;
};

type CustoAssinaturaState = {
  qtd: string;
  unitario: string;
  total: string;
};

export function FormAssinatura({
  endpoint,
  salvar,
  cancelar,
  itens,
  objetoPadrao,
  catalogo,
}: CommonProps & {
  itens: ItemAssinavel[];
  objetoPadrao?: string;
  catalogo?: CatalogoContratacao;
}) {
  const [modoAlocacao, setModoAlocacao] = useState<ModoAlocacao>("POR_UNIDADE");
  const [lotes, setLotes] = useState<LoteDraft[]>(() => [criarLoteVazio(1)]);
  const [selecionados, selecionar] = useState<string[]>(() => itens.map((i) => i.id));
  const [fiscais, setFiscais] = useState<FiscalSelecionadoDraft[]>([]);
  const [custos, setCustos] = useState<Record<string, CustoAssinaturaState>>(() => {
    const initial: Record<string, CustoAssinaturaState> = {};
    for (const item of itens) {
      const q = toNumberOrNull(item.quantidade) ?? 1;
      const lic = toNumberOrNull(item.valorLicitado);
      const unit =
        toNumberOrNull(item.valorUnitarioLicitado) ??
        (lic !== null && q > 0 ? round2(lic / q) : null);
      initial[item.id] = {
        qtd: String(q),
        unitario: unit !== null ? String(unit) : "",
        total: lic !== null ? String(lic) : "",
      };
    }
    return initial;
  });

  const valorGlobalCalculado = useMemo(() => {
    let soma = 0;
    let temAlgumValor = false;
    if (modoAlocacao === "POR_LOTE") {
      for (const lote of lotes) {
        for (const it of lote.itens) {
          const t = toNumberOrNull(it.valorContrato);
          if (t !== null) {
            temAlgumValor = true;
            soma += it.custeio === "INVESTIMENTO" ? t : t * 12;
          }
        }
      }
    } else {
      for (const item of itens) {
        if (!selecionados.includes(item.id)) continue;
        const st = custos[item.id];
        if (!st) continue;
        const total = toNumberOrNull(st.total.replace(",", "."));
        const unit = toNumberOrNull(st.unitario.replace(",", "."));
        const q = toNumberOrNull(st.qtd.replace(",", "."));
        const valorLinha =
          total !== null
            ? total
            : unit !== null && q !== null && q > 0
              ? round2(unit * q)
              : null;
        if (valorLinha !== null) {
          temAlgumValor = true;
          soma += item.custeio === "INVESTIMENTO" ? valorLinha : valorLinha * 12;
        }
      }
    }
    return temAlgumValor ? round2(soma) : null;
  }, [modoAlocacao, lotes, itens, selecionados, custos]);

  const [valorGlobalRaw, setValorGlobalRaw] = useState<string>(() =>
    valorGlobalCalculado !== null ? String(valorGlobalCalculado) : "",
  );
  const [valorGlobalEditadoManual, setValorGlobalEditadoManual] = useState(false);

  useEffect(() => {
    if (!valorGlobalEditadoManual) {
      setValorGlobalRaw(valorGlobalCalculado !== null ? String(valorGlobalCalculado) : "");
    }
  }, [valorGlobalCalculado, valorGlobalEditadoManual]);

  function handleValorGlobalChange(val: string) {
    setValorGlobalRaw(val);
    setValorGlobalEditadoManual(true);
  }

  function handleRecalcularValorGlobal() {
    setValorGlobalEditadoManual(false);
    setValorGlobalRaw(valorGlobalCalculado !== null ? String(valorGlobalCalculado) : "");
  }

  function updateItemQtd(itemId: string, nextQtd: string) {
    setCustos((prev) => {
      const current = prev[itemId] ?? { qtd: "1", unitario: "", total: "" };
      const q = Number(nextQtd.trim().replace(",", "."));
      const u = Number(current.unitario.trim().replace(",", "."));
      let nextTotal = current.total;
      if (nextQtd.trim() && Number.isFinite(q) && q > 0 && current.unitario.trim() && Number.isFinite(u) && u >= 0) {
        nextTotal = String(round2(q * u));
      }
      return { ...prev, [itemId]: { ...current, qtd: nextQtd, total: nextTotal } };
    });
  }

  function updateItemUnit(itemId: string, nextUnit: string) {
    setCustos((prev) => {
      const current = prev[itemId] ?? { qtd: "1", unitario: "", total: "" };
      if (!nextUnit.trim()) {
        return { ...prev, [itemId]: { ...current, unitario: "", total: "" } };
      }
      const q = Number(current.qtd.trim().replace(",", "."));
      const u = Number(nextUnit.trim().replace(",", "."));
      const nextTotal =
        Number.isFinite(q) && q > 0 && Number.isFinite(u) && u >= 0
          ? String(round2(q * u))
          : current.total;
      return { ...prev, [itemId]: { ...current, unitario: nextUnit, total: nextTotal } };
    });
  }

  function updateItemTotal(itemId: string, nextTotal: string) {
    setCustos((prev) => {
      const current = prev[itemId] ?? { qtd: "1", unitario: "", total: "" };
      if (!nextTotal.trim()) {
        return { ...prev, [itemId]: { ...current, unitario: "", total: "" } };
      }
      const q = Number(current.qtd.trim().replace(",", "."));
      const t = Number(nextTotal.trim().replace(",", "."));
      const nextUnit =
        Number.isFinite(q) && q > 0 && Number.isFinite(t) && t >= 0
          ? String(round2(t / q))
          : current.unitario;
      return { ...prev, [itemId]: { ...current, unitario: nextUnit, total: nextTotal } };
    });
  }

  return (
    <FormAcao
      endpoint={endpoint}
      onSaved={salvar}
      cancelar={cancelar}
      label="Registrar contrato assinado"
      montar={(form) => {
        const erroFiscais = validarListaFiscaisContrato(fiscais);
        if (erroFiscais) throw new Error(erroFiscais);
        const fiscaisPayload = fiscais.map((f) => ({
          fiscalId: f.fiscalId,
          tipo: f.tipo,
        }));

        if (modoAlocacao === "POR_LOTE") {
          const erroLotes = validarLotesDraft(lotes);
          if (erroLotes) throw new Error(erroLotes);
          return {
            acao: "assinar",
            ...instrumento(form),
            modoAlocacao: "POR_LOTE",
            lotes: serializarLotesPayload(lotes),
            fiscais: fiscaisPayload,
          };
        }
        if (!selecionados.length) throw new Error("Selecione os itens abrangidos pelo contrato.");
        return {
          acao: "assinar",
          ...instrumento(form),
          modoAlocacao: "POR_UNIDADE",
          fiscais: fiscaisPayload,
          coberturas: itens
            .filter((item) => selecionados.includes(item.id))
            .map((item) => {
              const st = custos[item.id] ?? { qtd: "1", unitario: "", total: "" };
              const quantidade = parseQuantity(st.qtd);
              let valorUnitario = parseOptionalMoney(st.unitario);
              let valorContrato = parseOptionalMoney(st.total);
              if (valorContrato === null && valorUnitario !== null) {
                valorContrato = round2(quantidade * valorUnitario);
              } else if (valorUnitario === null && valorContrato !== null && quantidade > 0) {
                valorUnitario = round2(valorContrato / quantidade);
              }
              return {
                itemId: item.id,
                tentativaId: item.tentativaId,
                quantidade,
                valorUnitario,
                valorContrato,
                base: item.custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL",
              };
            }),
        };
      }}
    >
      <IdentificacaoInstrumento
        incluirObjeto={true}
        objetoObrigatorio={false}
        defaultObjeto={objetoPadrao}
        incluirSeiKitContrato={true}
        incluirAssinatura={true}
        assinaturaObrigatoria={false}
        incluirAditivo={true}
        incluirValorGlobal={true}
        valorGlobalValue={valorGlobalRaw}
        onValorGlobalChange={handleValorGlobalChange}
        valorGlobalSugerido={valorGlobalCalculado}
        onRecalcularValorGlobal={valorGlobalEditadoManual ? handleRecalcularValorGlobal : undefined}
      />

      {catalogo ? (
        <SeletorFiscaisContrato
          fiscaisDisponiveis={catalogo.fiscais}
          value={fiscais}
          onChange={setFiscais}
        />
      ) : (
        <p role="status" className="text-sm text-slate-600">
          Carregando cadastro de fiscais…
        </p>
      )}

      <ModoAlocacaoToggle value={modoAlocacao} onChange={setModoAlocacao} />

      {modoAlocacao === "POR_LOTE" ? (
        catalogo ? (
          <ConstrutorLotes catalogo={catalogo} lotes={lotes} onChange={setLotes} />
        ) : (
          <p role="status" className="text-sm text-slate-600">
            Carregando unidades e itens do PDT…
          </p>
        )
      ) : (
      <div className="grid gap-2">
        <p className="text-sm font-semibold text-slate-900">Itens disponíveis para contratação</p>
        {itens.map((item) => {
          const marcado = selecionados.includes(item.id);
          const st = custos[item.id] ?? { qtd: "1", unitario: "", total: "" };
          const valorPdt = toNumberOrNull(item.valorPdt) ?? item.linha?.valorAtual ?? null;
          const valorSugerido = toNumberOrNull(item.valorLicitado);
          const nomeUnidade = item.unidade?.nome ?? item.linha?.unidade.nome ?? null;
          const isInvest = item.custeio === "INVESTIMENTO";

          return (
            <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={marcado}
                  className="mt-1"
                  onChange={() =>
                    selecionar((rows) =>
                      marcado ? rows.filter((id) => id !== item.id) : [...rows, item.id],
                    )
                  }
                />
                <span className="space-y-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <strong>Item {item.codigo}</strong>
                    {item.loteNumero && (
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-900">
                        Lote {item.loteNumero}
                      </span>
                    )}
                    {item.sedeEmserh ? (
                      <SedeEmserhBadge />
                    ) : (
                      nomeUnidade && <span className="font-medium text-slate-700">· {nomeUnidade}</span>
                    )}
                    {item.foraDoPlano && <ForaDoPlanoBadge />}
                    <CusteioBadge custeio={item.custeio} />
                  </span>
                  <span className="block text-slate-800">{item.objeto}</span>
                  <span className="block text-xs text-slate-600">
                    Qtd prevista: {formatQuantityBR(item.quantidade)}
                    {valorPdt !== null ? ` · Valor PDT: ${formatCurrencyBRL(valorPdt)}` : ""}
                    {valorSugerido !== null ? ` · Valor Licitado: ${formatCurrencyBRL(valorSugerido)}` : ""}
                  </span>
                </span>
              </label>

              {marcado && (
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                    Quantidade *
                    <input
                      type="number"
                      className={inputClass}
                      min={0.0001}
                      step={0.0001}
                      required
                      value={st.qtd}
                      onChange={(e) => updateItemQtd(item.id, e.target.value)}
                    />
                  </label>
                  <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                    Valor unitário (R$) — opcional
                    <input
                      type="number"
                      className={inputClass}
                      min={0}
                      step={0.01}
                      value={st.unitario}
                      onChange={(e) => updateItemUnit(item.id, e.target.value)}
                      placeholder="Preenchimento posterior"
                    />
                  </label>
                  <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                    {isInvest ? "Valor Total (R$) — opcional" : "Valor Mensal (R$) — opcional"}
                    <input
                      type="number"
                      className={inputClass}
                      min={0}
                      step={0.01}
                      value={st.total}
                      onChange={(e) => updateItemTotal(item.id, e.target.value)}
                      placeholder="Preenchimento posterior"
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}
    </FormAcao>
  );
}

export function FormOrdem({
  endpoint,
  salvar,
  cancelar,
  contrato,
  catalogo,
}: CommonProps & { contrato: Contrato; catalogo?: CatalogoContratacao }) {
  const isPorLote = contrato.modoAlocacao === "POR_LOTE";
  const [fiscalIdsSelecionados, setFiscalIdsSelecionados] = useState<string[]>([]);
  const [buscaFiscal, setBuscaFiscal] = useState("");
  const [fiscalDropdownOpen, setFiscalDropdownOpen] = useState(false);
  const fiscalComboboxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        fiscalComboboxRef.current &&
        !fiscalComboboxRef.current.contains(event.target as Node)
      ) {
        setFiscalDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const todosFiscaisMap = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        nomeCompleto: string;
        matricula: string;
        cargo: string;
        unidadeNome: string;
        tipoNoContrato?: string;
      }
    >();
    for (const f of catalogo?.fiscais ?? []) {
      map.set(f.id, {
        id: f.id,
        nomeCompleto: f.nomeCompleto,
        matricula: f.matricula,
        cargo: f.cargo,
        unidadeNome: f.unidadeNome,
      });
    }
    for (const cf of contrato.fiscais ?? []) {
      map.set(cf.fiscalId, {
        id: cf.fiscalId,
        nomeCompleto: cf.nomeCompleto,
        matricula: cf.matricula,
        cargo: cf.cargo,
        unidadeNome: cf.unidadeNome,
        tipoNoContrato: cf.tipo,
      });
    }
    return map;
  }, [catalogo?.fiscais, contrato.fiscais]);

  const fiscaisDisponiveisBusca = useMemo(() => {
    const q = normalizeSearchPT(buscaFiscal);
    const selecionadosSet = new Set(fiscalIdsSelecionados);
    return [...todosFiscaisMap.values()]
      .filter((f) => !selecionadosSet.has(f.id))
      .filter((f) => {
        if (!q) return true;
        return (
          normalizeSearchPT(f.nomeCompleto).includes(q) ||
          normalizeSearchPT(f.matricula).includes(q) ||
          normalizeSearchPT(f.cargo).includes(q) ||
          normalizeSearchPT(f.unidadeNome).includes(q)
        );
      })
      .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"));
  }, [todosFiscaisMap, buscaFiscal, fiscalIdsSelecionados]);

  function toggleFiscalOrdem(fiscalId: string) {
    setFiscalIdsSelecionados((prev) =>
      prev.includes(fiscalId) ? prev.filter((id) => id !== fiscalId) : [...prev, fiscalId],
    );
  }
  const lotesComSaldo = useMemo(
    () => contrato.lotes.filter((l) => l.coberturas.some((c) => c.saldoContratual > 0)),
    [contrato.lotes],
  );
  const [loteId, setLoteId] = useState<string>(() => {
    if (!isPorLote) return "";
    return lotesComSaldo[0]?.id ?? contrato.lotes[0]?.id ?? "";
  });
  const loteAtual = useMemo(
    () => (isPorLote ? contrato.lotes.find((l) => l.id === loteId) ?? null : null),
    [isPorLote, contrato.lotes, loteId],
  );

  const [buscaUnidadeDestino, setBuscaUnidadeDestino] = useState("");
  const [loteUnidadeId, setLoteUnidadeId] = useState("");
  const [justificativaTetoPdt, setJustificativaTetoPdt] = useState("");

  const disponiveis = useMemo(() => {
    if (isPorLote) {
      return loteAtual ? loteAtual.coberturas.filter((cob) => cob.saldoContratual > 0) : [];
    }
    return contrato.coberturas.filter((cob) => cob.saldoContratual > 0);
  }, [isPorLote, loteAtual, contrato.coberturas]);

  const [marcados, setMarcados] = useState<string[]>(() =>
    isPorLote
      ? (loteAtual ? loteAtual.coberturas.filter((c) => c.saldoContratual > 0).map((c) => c.id) : [])
      : contrato.coberturas.filter((c) => c.saldoContratual > 0).map((c) => c.id),
  );
  const [quantidades, setQuantidades] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    const base = isPorLote
      ? (loteAtual ? loteAtual.coberturas.filter((c) => c.saldoContratual > 0) : [])
      : contrato.coberturas.filter((c) => c.saldoContratual > 0);
    for (const cob of base) {
      initial[cob.id] = isPorLote ? "" : String(cob.saldoContratual);
    }
    return initial;
  });

  function handleTrocarLote(nextLoteId: string) {
    setLoteId(nextLoteId);
    setLoteUnidadeId("");
    setBuscaUnidadeDestino("");
    setJustificativaTetoPdt("");
    const nextLote = contrato.lotes.find((l) => l.id === nextLoteId);
    const nextDisp = nextLote ? nextLote.coberturas.filter((c) => c.saldoContratual > 0) : [];
    setMarcados(nextDisp.map((c) => c.id));
    const nextQtds: Record<string, string> = {};
    for (const cob of nextDisp) {
      nextQtds[cob.id] = "";
    }
    setQuantidades(nextQtds);
  }

  function toggleItem(id: string) {
    setMarcados((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  const unidadesFiltradasLote = useMemo(() => {
    if (!loteAtual) return [];
    const q = normalizeSearchPT(buscaUnidadeDestino);
    if (!q) return loteAtual.unidades;
    return loteAtual.unidades.filter((u) =>
      normalizeSearchPT([u.unidadeNome, u.descricaoObjeto].filter(Boolean).join(" ")).includes(q),
    );
  }, [loteAtual, buscaUnidadeDestino]);

  const unidadeDestinoAtual = useMemo(
    () => (loteAtual ? loteAtual.unidades.find((u) => u.id === loteUnidadeId) ?? null : null),
    [loteAtual, loteUnidadeId],
  );

  const analiseTeto = useMemo(() => {
    if (!isPorLote || !unidadeDestinoAtual) return null;
    let ordemRegular = 0;
    let ordemInvest = 0;
    for (const cob of disponiveis) {
      if (!marcados.includes(cob.id)) continue;
      const qNum = Number((quantidades[cob.id] ?? "").trim().replace(",", "."));
      const uVal = toNumberOrNull(cob.valorUnitario);
      if (!Number.isFinite(qNum) || qNum <= 0 || uVal === null) continue;
      const parcela = round2(qNum * uVal);
      if (cob.custeio === "INVESTIMENTO") {
        ordemInvest = round2(ordemInvest + parcela);
      } else {
        ordemRegular = round2(ordemRegular + parcela);
      }
    }
    const comprometidoMensal = round2(unidadeDestinoAtual.valorComprometidoMensal + ordemRegular);
    const comprometidoPontual = round2(unidadeDestinoAtual.valorComprometidoPontual + ordemInvest);
    const valorPdt = unidadeDestinoAtual.valorPdt;
    const totalReferencia =
      ordemInvest > 0 && ordemRegular === 0 && unidadeDestinoAtual.valorComprometidoMensal === 0
        ? comprometidoPontual
        : comprometidoMensal;
    const excedente =
      valorPdt !== null ? round2(totalReferencia - valorPdt) : null;
    return {
      ordemRegular,
      ordemInvest,
      comprometidoMensal,
      comprometidoPontual,
      totalReferencia,
      valorPdt,
      excedente,
      ultrapassou: excedente !== null && excedente > 0,
    };
  }, [isPorLote, unidadeDestinoAtual, disponiveis, marcados, quantidades]);

  return (
    <FormAcao
      endpoint={endpoint}
      onSaved={salvar}
      cancelar={cancelar}
      label="Cadastrar ordem"
      montar={(form) => {
        if (fiscalIdsSelecionados.length < 1) {
          throw new Error("Selecione pelo menos 1 fiscal responsável pela ordem.");
        }
        if (isPorLote) {
          if (!loteId) throw new Error("Selecione o lote da ordem.");
          if (!loteUnidadeId) throw new Error("Selecione a unidade destinatária da ordem.");
        }
        if (!marcados.length) throw new Error("Selecione ao menos um item abrangido pela ordem.");
        const itensPayload = disponiveis
          .filter((cob) => marcados.includes(cob.id))
          .map((cob) => {
            const raw = quantidades[cob.id] ?? "";
            const quantidade = parseQuantity(raw);
            if (quantidade > cob.saldoContratual + 1e-6) {
              const desc = cob.descricaoObjeto || cob.linha?.descricao || cob.item?.objeto || "item";
              throw new Error(
                `A quantidade solicitada (${formatQuantityBR(quantidade)}) excede o saldo disponível (${formatQuantityBR(cob.saldoContratual)}) para "${desc}".`,
              );
            }
            return { coberturaId: cob.id, quantidade };
          });
        return {
          acao: "ordinacao",
          contratoId: contrato.id,
          ...(isPorLote
            ? {
                loteId,
                loteUnidadeId,
                ...(justificativaTetoPdt.trim()
                  ? { justificativaTetoPdt: justificativaTetoPdt.trim() }
                  : {}),
              }
            : {}),
          tipo: getString(form, "tipo"),
          numero: getString(form, "numero"),
          inicio: getString(form, "inicio"),
          itens: itensPayload,
          fiscalIds: fiscalIdsSelecionados,
        };
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Escolha name="tipo" label="Tipo de ordem" options={tiposOrdem} />
        <Campo name="numero" label="Número da ordem" />
        <DateField name="inicio" label="Data de início" prefill />
      </div>

      {/* Fiscal responsável pela ordem (pelo menos 1) */}
      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <UserCheck className="h-4 w-4 text-slate-700" />
              <span>Fiscal responsável pela ordem *</span>
            </p>
            <p className="text-xs text-slate-600">
              Selecione pelo menos 1 fiscal responsável pelo acompanhamento desta ordem.
            </p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              fiscalIdsSelecionados.length >= 1
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            {fiscalIdsSelecionados.length}{" "}
            {fiscalIdsSelecionados.length === 1 ? "selecionado" : "selecionados"}
          </span>
        </div>

        {(contrato.fiscais ?? []).length > 0 && (
          <div className="space-y-1">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Fiscais vinculados ao contrato (clique para selecionar)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {contrato.fiscais.map((cf) => {
                const ativo = fiscalIdsSelecionados.includes(cf.fiscalId);
                return (
                  <button
                    key={cf.fiscalId}
                    type="button"
                    onClick={() => toggleFiscalOrdem(cf.fiscalId)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      ativo
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    <span>{cf.nomeCompleto}</span>
                    <span
                      className={`rounded px-1.5 py-0.2 text-[10px] ${
                        ativo ? "bg-blue-500 text-white" : "bg-white text-slate-600"
                      }`}
                    >
                      {TIPO_FISCAL_LABELS[cf.tipo] ?? cf.tipo}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Busca dinâmica de qualquer fiscal cadastrado (expande ao clicar) */}
        <div className="relative" ref={fiscalComboboxRef}>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={buscaFiscal}
            onFocus={() => setFiscalDropdownOpen(true)}
            onClick={() => setFiscalDropdownOpen(true)}
            onChange={(e) => {
              setBuscaFiscal(e.target.value);
              setFiscalDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setFiscalDropdownOpen(false);
            }}
            placeholder="Pesquisar outro fiscal cadastrado (nome, matrícula, cargo ou unidade)..."
            className={`${inputClass} pl-8 pr-12`}
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {buscaFiscal && (
              <button
                type="button"
                onClick={() => setBuscaFiscal("")}
                className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                aria-label="Limpar busca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFiscalDropdownOpen((o) => !o)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-700"
              aria-label="Abrir lista de fiscais"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform ${fiscalDropdownOpen ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          {fiscalDropdownOpen && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white shadow-lg">
              {fiscaisDisponiveisBusca.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-500">
                  {catalogo
                    ? "Nenhum fiscal adicional disponível encontrado."
                    : "Carregando cadastro de fiscais…"}
                </p>
              ) : (
                fiscaisDisponiveisBusca.slice(0, 40).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      toggleFiscalOrdem(f.id);
                      setBuscaFiscal("");
                      setFiscalDropdownOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-blue-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{f.nomeCompleto}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        Mat. {f.matricula} · {f.cargo} · {f.unidadeNome}
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold text-blue-700">Adicionar</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {fiscalIdsSelecionados.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/70 text-xs">
            {fiscalIdsSelecionados.map((fid) => {
              const info = todosFiscaisMap.get(fid);
              if (!info) return null;
              return (
                <li key={fid} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <strong className="text-slate-900">{info.nomeCompleto}</strong>
                    <span className="ml-2 font-mono text-[11px] text-slate-600">
                      Mat. {info.matricula}
                    </span>
                    <span className="ml-2 text-slate-600">
                      · {info.cargo} · {info.unidadeNome}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFiscalOrdem(fid)}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remover</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {isPorLote && (
        <div className="space-y-3 rounded-lg border border-violet-200 bg-white p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
              Lote *
              <select
                className={inputClass}
                value={loteId}
                onChange={(e) => handleTrocarLote(e.target.value)}
                required
              >
                {contrato.lotes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.codigo}
                    {l.descricao ? ` · ${l.descricao}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
              Buscar unidade destinatária
              <input
                type="search"
                className={inputClass}
                value={buscaUnidadeDestino}
                onChange={(e) => setBuscaUnidadeDestino(e.target.value)}
                placeholder="Filtrar unidades vinculadas ao lote…"
              />
            </label>
          </div>

          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Unidade destinatária *
            <select
              className={inputClass}
              value={loteUnidadeId}
              onChange={(e) => setLoteUnidadeId(e.target.value)}
              required
            >
              <option value="">Selecione a unidade que receberá esta ordem…</option>
              {unidadesFiltradasLote.map((u) => {
                const tetoText =
                  u.valorPdt !== null ? `Teto PDT: ${formatCurrencyBRL(u.valorPdt)}` : "Sem teto PDT";
                const compText =
                  u.valorComprometidoMensal > 0
                    ? ` · Já em ordens: ${formatCurrencyBRL(u.valorComprometidoMensal)}/mês`
                    : u.valorComprometidoPontual > 0
                      ? ` · Já em ordens: ${formatCurrencyBRL(u.valorComprometidoPontual)}`
                      : "";
                return (
                  <option key={u.id} value={u.id}>
                    {u.unidadeNome ?? "Unidade"} — {tetoText}
                    {compText}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
      )}

      <div className="grid gap-2">
        <p className="text-sm font-semibold text-slate-900">
          {isPorLote
            ? `Itens do ${loteAtual?.codigo ?? "Lote"} com saldo disponível`
            : "Itens com saldo contratual disponível (ordens parciais permitidas)"}
        </p>
        {disponiveis.map((cob) => {
          const checked = marcados.includes(cob.id);
          const unidadeNome = cob.sedeEmserh
            ? "Sede EMSERH"
            : cob.unidade?.nome ?? cob.linha?.unidade.nome ?? null;
          const desc = cob.descricaoObjeto || cob.linha?.descricao || cob.item?.objeto || "Item contratual";
          const qtdContratada = toNumberOrNull(cob.quantidade) ?? 0;
          const unitVal = toNumberOrNull(cob.valorUnitario);
          const qtdRaw = quantidades[cob.id] ?? "";
          const qtdNum = Number(qtdRaw.trim().replace(",", "."));
          const qtdValida = Number.isFinite(qtdNum) && qtdNum > 0;
          const valorCalculado = qtdValida && unitVal !== null ? round2(qtdNum * unitVal) : null;
          const excedeu = qtdValida && qtdNum > cob.saldoContratual + 1e-6;
          const isInvest = cob.custeio === "INVESTIMENTO";

          return (
            <div key={cob.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5">
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={checked}
                  className="mt-1"
                  onChange={() => toggleItem(cob.id)}
                />
                <span className="space-y-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    {!isPorLote &&
                      (cob.sedeEmserh ? (
                        <SedeEmserhBadge />
                      ) : (
                        unidadeNome && <strong className="text-slate-900">{unidadeNome}</strong>
                      ))}
                    {cob.foraDoPlano && <ForaDoPlanoBadge />}
                    <CusteioBadge custeio={cob.custeio} />
                  </span>
                  <span className="block text-slate-800">
                    {cob.linha?.codigoLinha ? `${cob.linha.codigoLinha} · ` : ""}
                    {desc}
                  </span>
                  <span className="block text-xs text-slate-600">
                    Contratado: <strong>{formatQuantityBR(qtdContratada)}</strong> · Já solicitado:{" "}
                    <strong>{formatQuantityBR(cob.quantidadeOrdenada)}</strong> ·{" "}
                    {isPorLote ? "Saldo do Lote: " : "Saldo disponível: "}
                    <strong className="text-emerald-800">{formatQuantityBR(cob.saldoContratual)}</strong>
                  </span>
                </span>
              </label>

              {checked && (
                <div className="grid gap-3 border-t border-slate-100 pt-2.5 sm:grid-cols-3">
                  <label className="grid content-start gap-1 text-xs font-medium text-slate-800">
                    Quantidade desta ordem *
                    <input
                      type="number"
                      className={inputClass + (excedeu ? " border-red-400 bg-red-50" : "")}
                      min={0.0001}
                      max={cob.saldoContratual}
                      step={0.0001}
                      required
                      value={qtdRaw}
                      placeholder={`Máx. ${formatQuantityBR(cob.saldoContratual)}`}
                      onChange={(e) =>
                        setQuantidades((prev) => ({ ...prev, [cob.id]: e.target.value }))
                      }
                    />
                    {excedeu && (
                      <span className="text-[11px] font-semibold text-red-700">
                        Máximo disponível: {formatQuantityBR(cob.saldoContratual)}
                      </span>
                    )}
                  </label>

                  <div className="grid content-start gap-1 text-xs">
                    <span className="font-medium text-slate-600">Valor unitário</span>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">
                      {unitVal !== null ? formatCurrencyBRL(unitVal) : "Não informado"}
                    </div>
                  </div>

                  <div className="grid content-start gap-1 text-xs">
                    <span className="font-medium text-slate-600">
                      {isInvest ? "Valor total da ordem" : "Valor mensal da ordem"}
                    </span>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">
                      {valorCalculado !== null ? formatCurrencyBRL(valorCalculado) : "—"}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Validação do Teto PDT da Unidade (POR_LOTE — alerta visual sem bloqueio) */}
      {isPorLote && analiseTeto && analiseTeto.valorPdt !== null && (
        <div
          role={analiseTeto.ultrapassou ? "alert" : "status"}
          className={
            "space-y-2.5 rounded-lg border p-3 text-xs " +
            (analiseTeto.ultrapassou
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-emerald-200 bg-emerald-50 text-emerald-950")
          }
        >
          {analiseTeto.ultrapassou ? (
            <>
              <p className="font-semibold text-rose-900">
                Atenção: o valor total ({formatCurrencyBRL(analiseTeto.totalReferencia)}) ultrapassa o teto
                do PDT desta unidade ({formatCurrencyBRL(analiseTeto.valorPdt)}) em{" "}
                <strong>{formatCurrencyBRL(analiseTeto.excedente ?? 0)}</strong>.
              </p>
              <p className="text-amber-900">
                O salvamento continua permitido. Caso deseje, registre uma justificativa abaixo para
                acompanhamento gerencial.
              </p>
              <label className="grid gap-1 text-xs font-medium text-slate-900">
                Justificativa (ex.: revisão de PDT em andamento)
                <textarea
                  className={inputClass}
                  rows={2}
                  value={justificativaTetoPdt}
                  onChange={(e) => setJustificativaTetoPdt(e.target.value)}
                  placeholder="Informe o motivo ou número do processo de revisão do PDT (opcional)"
                  maxLength={1500}
                />
              </label>
            </>
          ) : (
            <p className="font-semibold text-emerald-900">
              Dentro do teto do PDT: {formatCurrencyBRL(analiseTeto.totalReferencia)} /{" "}
              {formatCurrencyBRL(analiseTeto.valorPdt)} — restante{" "}
              <strong>{formatCurrencyBRL(Math.max(0, round2(analiseTeto.valorPdt - analiseTeto.totalReferencia)))}</strong>
            </p>
          )}
        </div>
      )}
    </FormAcao>
  );
}

export function FormUnidadesLote({
  endpoint,
  salvar,
  cancelar,
  contratoId,
  lote,
  catalogo,
}: CommonProps & {
  contratoId: string;
  lote: Contrato["lotes"][number];
  catalogo: CatalogoContratacao;
}) {
  const [unidades, setUnidades] = useState<LoteUnidadeDraft[]>(() =>
    lote.unidades.map((u) => ({
      key: u.id,
      sedeEmserh: u.sedeEmserh,
      unidadeId: u.unidadeId,
      unidadeNome: u.unidadeNome ?? (u.sedeEmserh ? "Sede EMSERH" : "Unidade"),
      linhaId: u.linhaId,
      codigoLinha: null,
      foraDoPlano: u.foraDoPlano,
      descricaoObjeto: u.descricaoObjeto ?? "",
      valorPdt: u.valorPdt,
      locked: u.ordensCount > 0,
    })),
  );

  return (
    <FormAcao
      endpoint={endpoint}
      onSaved={salvar}
      cancelar={cancelar}
      label="Salvar unidades do lote"
      montar={() => {
        if (!unidades.length) {
          throw new Error("Mantenha ao menos uma unidade vinculada ao lote.");
        }
        return {
          acao: "atualizarUnidadesLote",
          contratoId,
          loteId: lote.id,
          unidades: unidades.map((u) => ({
            sedeEmserh: u.sedeEmserh,
            unidadeId: u.unidadeId,
            linhaId: u.linhaId,
            foraDoPlano: u.foraDoPlano,
            descricaoObjeto: u.descricaoObjeto || undefined,
          })),
        };
      }}
    >
      <p className="text-xs font-semibold text-slate-700">
        Gerenciar unidades vinculadas ao <strong>{lote.codigo}</strong>
        {lote.descricao ? ` (${lote.descricao})` : ""}
      </p>
      <SeletorUnidadesLote catalogo={catalogo} unidades={unidades} onChange={setUnidades} />
    </FormAcao>
  );
}

export function FormAditivo({
  endpoint,
  salvar,
  cancelar,
  contrato,
}: CommonProps & { contrato: Contrato }) {
  const prazoBloqueado = contrato.aditivosPrazoCount >= 5;
  const qtdBloqueada = contrato.jaTeveAditivoQuantidade;
  const fimAtualISO = toIsoDateString(contrato.fimVigencia);
  const valorGlobalAtual = toNumberOrNull(contrato.valorGlobal) ?? 0;

  const [numero, setNumero] = useState(`${contrato.aditivos.length + 1}º Aditivo`);
  const [aditivoPrazo, setAditivoPrazo] = useState(false);
  const [aditivoQuantidade, setAditivoQuantidade] = useState(false);
  const [aditivoValor, setAditivoValor] = useState(false);
  const [novoFimVigencia, setNovoFimVigencia] = useState("");
  const [motivoValor, setMotivoValor] = useState("");
  const [observacao, setObservacao] = useState("");

  const [novasQtds, setNovasQtds] = useState<Record<string, string>>({});
  const [novosUnitarios, setNovosUnitarios] = useState<Record<string, string>>({});
  const [novoValorGlobalRaw, setNovoValorGlobalRaw] = useState("");
  const [editouGlobal, setEditouGlobal] = useState(false);

  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  const precisaValorGlobal = aditivoQuantidade || aditivoValor;

  const resumoCalculado = useMemo(() => {
    let somaAnteriorItens = 0;
    let somaNovaItens = 0;
    let deltaItens = 0;

    for (const cob of contrato.coberturas) {
      const qtdAtual = toNumberOrNull(cob.quantidade) ?? 0;
      const unitAtual = toNumberOrNull(cob.valorUnitario) ?? 0;
      const totalAtual = toNumberOrNull(cob.valorContrato) ?? round2(qtdAtual * unitAtual);

      const qRaw = aditivoQuantidade ? (novasQtds[cob.id] ?? "").trim() : "";
      const qParsed = qRaw ? Number(qRaw.replace(",", ".")) : NaN;
      const qtdFinal = Number.isFinite(qParsed) && qParsed > 0 ? qParsed : qtdAtual;

      const uRaw = aditivoValor ? (novosUnitarios[cob.id] ?? "").trim() : "";
      const uParsed = uRaw ? Number(uRaw.replace(",", ".")) : NaN;
      const unitFinal = Number.isFinite(uParsed) && uParsed > 0 ? uParsed : unitAtual;

      const totalFinal =
        (aditivoQuantidade && qRaw) || (aditivoValor && uRaw)
          ? round2(qtdFinal * unitFinal)
          : totalAtual;

      somaAnteriorItens = round2(somaAnteriorItens + totalAtual);
      somaNovaItens = round2(somaNovaItens + totalFinal);
      deltaItens = round2(deltaItens + (totalFinal - totalAtual));
    }

    const sugerido = Math.max(0, round2(valorGlobalAtual + deltaItens));
    return { somaAnteriorItens, somaNovaItens, deltaItens, sugerido };
  }, [contrato.coberturas, aditivoQuantidade, aditivoValor, novasQtds, novosUnitarios, valorGlobalAtual]);

  const valorGlobalInput = editouGlobal ? novoValorGlobalRaw : String(resumoCalculado.sugerido);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");

    if (!aditivoPrazo && !aditivoQuantidade && !aditivoValor) {
      setErro("Selecione ao menos um tipo de aditivo (Prazo, Quantidade ou Valor).");
      return;
    }

    if (aditivoPrazo) {
      if (prazoBloqueado) {
        setErro("Limite máximo de 5 aditivos de prazo atingido.");
        return;
      }
      if (!novoFimVigencia) {
        setErro("Informe a nova data de fim da vigência.");
        return;
      }
      if (fimAtualISO && novoFimVigencia <= fimAtualISO) {
        setErro("A nova data de fim da vigência deve ser posterior ao fim de vigência atual.");
        return;
      }
    }

    if (aditivoQuantidade && qtdBloqueada) {
      setErro("O aditivo de quantidade pode ocorrer apenas uma única vez por contrato.");
      return;
    }

    if (aditivoValor && motivoValor.trim().length < 3) {
      setErro("Informe o motivo alegado pela empresa (mínimo de 3 caracteres).");
      return;
    }

    const itensPayload: {
      coberturaId: string;
      novaQuantidade?: number;
      novoValorUnitario?: number;
    }[] = [];

    let countQtdAlterada = 0;
    let countValorAlterado = 0;

    try {
      for (const cob of contrato.coberturas) {
        const qtdAtual = toNumberOrNull(cob.quantidade) ?? 0;
        const maxQtd = round4(qtdAtual * 1.25);
        const desc = cob.descricaoObjeto || cob.linha?.descricao || cob.item?.objeto || "item";

        let novaQuantidade: number | undefined;
        let novoValorUnitario: number | undefined;

        if (aditivoQuantidade) {
          const qRaw = (novasQtds[cob.id] ?? "").trim();
          if (qRaw) {
            const parsedQ = parseQuantity(qRaw);
            if (parsedQ <= qtdAtual) {
              throw new Error(
                `Para "${desc}", a nova quantidade (${formatQuantityBR(parsedQ)}) deve ser maior que a atual (${formatQuantityBR(qtdAtual)}).`,
              );
            }
            if (parsedQ > maxQtd + 1e-6) {
              throw new Error(
                `Para "${desc}", o acréscimo excede o limite de 25% (máximo ${formatQuantityBR(maxQtd)}).`,
              );
            }
            novaQuantidade = parsedQ;
            countQtdAlterada++;
          }
        }

        if (aditivoValor) {
          const uRaw = (novosUnitarios[cob.id] ?? "").trim();
          if (uRaw) {
            const parsedU = parseOptionalMoney(uRaw);
            if (parsedU === null || parsedU <= 0) {
              throw new Error(`Informe um novo valor unitário maior que zero para "${desc}".`);
            }
            novoValorUnitario = parsedU;
            countValorAlterado++;
          }
        }

        if (novaQuantidade !== undefined || novoValorUnitario !== undefined) {
          itensPayload.push({
            coberturaId: cob.id,
            ...(novaQuantidade !== undefined ? { novaQuantidade } : {}),
            ...(novoValorUnitario !== undefined ? { novoValorUnitario } : {}),
          });
        }
      }

      if (aditivoQuantidade && countQtdAlterada === 0) {
        throw new Error("Informe a nova quantidade para ao menos um item no aditivo de quantidade.");
      }
      if (aditivoValor && countValorAlterado === 0) {
        throw new Error("Informe o novo valor unitário para ao menos um item no aditivo de valor.");
      }

      let novoValorGlobal: number | undefined;
      if (precisaValorGlobal) {
        const parsedGlobal = parseOptionalMoney(valorGlobalInput);
        if (parsedGlobal === null) {
          throw new Error("Informe o novo valor global do contrato.");
        }
        novoValorGlobal = parsedGlobal;
      }

      setBusy(true);
      await salvarAcao(endpoint, {
        acao: "aditivo",
        contratoId: contrato.id,
        numero: numero.trim() || undefined,
        aditivoPrazo,
        aditivoQuantidade,
        aditivoValor,
        ...(aditivoPrazo ? { novoFimVigencia } : {}),
        ...(precisaValorGlobal ? { novoValorGlobal } : {}),
        ...(aditivoValor ? { motivoValor: motivoValor.trim() } : {}),
        ...(observacao.trim() ? { observacao: observacao.trim() } : {}),
        itens: itensPayload,
      });
      salvar();
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-blue-200 bg-slate-50 p-3 sm:p-4"
    >
      <fieldset disabled={busy} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Registrar Aditivo — Contrato {contrato.numero}
            </h4>
            <p className="text-xs text-slate-600">
              Você pode selecionar um ou combinar múltiplos tipos de aditivo no mesmo termo.
            </p>
          </div>
        </div>

        {/* Seleção de tipos (combináveis) */}
        <div className="grid gap-3 sm:grid-cols-3">
          <label
            className={
              "flex items-start gap-2.5 rounded-lg border p-3 text-sm " +
              (prazoBloqueado
                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500"
                : aditivoPrazo
                  ? "border-blue-400 bg-blue-50/70 text-slate-900"
                  : "border-slate-200 bg-white text-slate-800 hover:border-slate-300")
            }
          >
            <input
              type="checkbox"
              className="mt-1"
              checked={aditivoPrazo}
              disabled={prazoBloqueado}
              onChange={(e) => setAditivoPrazo(e.target.checked)}
            />
            <span>
              <strong className="block">Aditivo de Prazo</strong>
              <span className="block text-xs text-slate-600">
                {prazoBloqueado
                  ? "Limite de 5 aditivos de prazo atingido"
                  : `Utilizados: ${contrato.aditivosPrazoCount} de 5`}
              </span>
            </span>
          </label>

          <label
            className={
              "flex items-start gap-2.5 rounded-lg border p-3 text-sm " +
              (qtdBloqueada
                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500"
                : aditivoQuantidade
                  ? "border-blue-400 bg-blue-50/70 text-slate-900"
                  : "border-slate-200 bg-white text-slate-800 hover:border-slate-300")
            }
          >
            <input
              type="checkbox"
              className="mt-1"
              checked={aditivoQuantidade}
              disabled={qtdBloqueada}
              onChange={(e) => setAditivoQuantidade(e.target.checked)}
            />
            <span>
              <strong className="block">Aditivo de Quantidade (máx. 25%)</strong>
              <span className="block text-xs text-slate-600">
                {qtdBloqueada ? "Já utilizado (permitido apenas 1x)" : "Permitido 1 vez por contrato"}
              </span>
            </span>
          </label>

          <label
            className={
              "flex items-start gap-2.5 rounded-lg border p-3 text-sm " +
              (aditivoValor
                ? "border-blue-400 bg-blue-50/70 text-slate-900"
                : "border-slate-200 bg-white text-slate-800 hover:border-slate-300")
            }
          >
            <input
              type="checkbox"
              className="mt-1"
              checked={aditivoValor}
              onChange={(e) => setAditivoValor(e.target.checked)}
            />
            <span>
              <strong className="block">Aditivo de Valor</strong>
              <span className="block text-xs text-slate-600">
                Reajuste / solicitação da empresa
              </span>
            </span>
          </label>
        </div>

        {/* Campos comuns */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Número do aditivo
            <input
              type="text"
              className={inputClass}
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              placeholder="Ex: 1º Aditivo"
              maxLength={120}
            />
          </label>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Observação (opcional)
            <input
              type="text"
              className={inputClass}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Informações complementares do termo"
              maxLength={1500}
            />
          </label>
        </div>

        {/* Seção Prazo */}
        {aditivoPrazo && (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
            <p className="text-sm font-semibold text-slate-900">Prorrogação de Prazo</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid content-start gap-1 text-sm">
                <span className="font-medium text-slate-700">Fim da vigência atual</span>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-800">
                  {dataLocal(contrato.fimVigencia)}
                </div>
              </div>
              <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                Novo fim da vigência *
                <input
                  type="date"
                  className={inputClass}
                  value={novoFimVigencia}
                  min={fimAtualISO || undefined}
                  required
                  onChange={(e) => setNovoFimVigencia(e.target.value)}
                />
              </label>
            </div>
          </div>
        )}

        {/* Seção Motivo de Valor */}
        {aditivoValor && (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
            <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
              Motivo alegado pela empresa (Aditivo de Valor) *
              <textarea
                className={inputClass}
                rows={2}
                required
                value={motivoValor}
                onChange={(e) => setMotivoValor(e.target.value)}
                placeholder="Descreva a justificativa apresentada pela empresa (ex.: reajuste IPCA, reequilíbrio econômico-financeiro)"
                maxLength={1500}
              />
            </label>
          </div>
        )}

        {/* Itens para Aditivo de Quantidade e/ou Valor */}
        {(aditivoQuantidade || aditivoValor) && (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Alterações por item do contrato
              </p>
              <p className="text-xs text-slate-600">
                Preencha apenas os itens que sofrerão alteração neste aditivo.
              </p>
            </div>

            <div className="space-y-2.5">
              {contrato.coberturas.map((cob) => {
                const desc =
                  cob.descricaoObjeto || cob.linha?.descricao || cob.item?.objeto || "Item contratual";
                const unidadeNome = cob.sedeEmserh
                  ? "Sede EMSERH"
                  : cob.unidade?.nome ?? cob.linha?.unidade.nome ?? null;
                const qtdAtual = toNumberOrNull(cob.quantidade) ?? 0;
                const maxQtd = round4(qtdAtual * 1.25);
                const unitAtual = toNumberOrNull(cob.valorUnitario);
                const isInvest = cob.custeio === "INVESTIMENTO";

                const qRaw = (novasQtds[cob.id] ?? "").trim();
                const qParsed = qRaw ? Number(qRaw.replace(",", ".")) : NaN;
                const qValida = Number.isFinite(qParsed) && qParsed > 0;
                const pctAcrescimo =
                  aditivoQuantidade && qValida && qtdAtual > 0
                    ? ((qParsed - qtdAtual) / qtdAtual) * 100
                    : null;
                const qtdFinal = aditivoQuantidade && qValida ? qParsed : qtdAtual;
                const novoSaldo = round4(qtdFinal - cob.quantidadeOrdenada);

                const uRaw = (novosUnitarios[cob.id] ?? "").trim();
                const uParsed = uRaw ? Number(uRaw.replace(",", ".")) : NaN;
                const uValido = Number.isFinite(uParsed) && uParsed > 0;
                const unitFinal = aditivoValor && uValido ? uParsed : unitAtual;

                const valorFinalCalculado =
                  unitFinal !== null ? round2(qtdFinal * unitFinal) : null;

                return (
                  <div
                    key={cob.id}
                    className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {cob.sedeEmserh ? (
                        <SedeEmserhBadge />
                      ) : (
                        unidadeNome && <strong className="text-slate-900">{unidadeNome}</strong>
                      )}
                      {cob.foraDoPlano && <ForaDoPlanoBadge />}
                      <CusteioBadge custeio={cob.custeio} />
                    </div>
                    <p className="text-sm font-medium text-slate-900">{desc}</p>
                    <p className="text-xs text-slate-600">
                      Qtd atual: <strong>{formatQuantityBR(qtdAtual)}</strong> · Já solicitado em ordens:{" "}
                      <strong>{formatQuantityBR(cob.quantidadeOrdenada)}</strong> · Valor unitário atual:{" "}
                      <strong>{unitAtual !== null ? formatCurrencyBRL(unitAtual) : "Não informado"}</strong>
                    </p>

                    <div className="grid gap-3 sm:grid-cols-3">
                      {aditivoQuantidade && (
                        <label className="grid content-start gap-1 text-xs font-medium text-slate-800">
                          Nova quantidade (máx. {formatQuantityBR(maxQtd)})
                          <input
                            type="number"
                            className={inputClass}
                            min={qtdAtual}
                            max={maxQtd}
                            step={0.0001}
                            value={novasQtds[cob.id] ?? ""}
                            onChange={(e) =>
                              setNovasQtds((prev) => ({ ...prev, [cob.id]: e.target.value }))
                            }
                            placeholder={`Atual: ${formatQuantityBR(qtdAtual)}`}
                          />
                          {pctAcrescimo !== null && (
                            <span
                              className={
                                "inline-flex w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold " +
                                (pctAcrescimo > 0 && pctAcrescimo <= 25.0001
                                  ? "bg-emerald-100 text-emerald-900"
                                  : "bg-red-100 text-red-900")
                              }
                            >
                              {pctAcrescimo >= 0 ? "+" : ""}
                              {PERCENT_TWO_FMT.format(pctAcrescimo)}%
                              {pctAcrescimo > 25.0001 ? " (excede 25%)" : ""}
                            </span>
                          )}
                          {aditivoQuantidade && qValida && (
                            <span className="text-[11px] text-slate-700">
                              Novo saldo contratual:{" "}
                              <strong className="text-emerald-800">{formatQuantityBR(novoSaldo)}</strong>
                            </span>
                          )}
                        </label>
                      )}

                      {aditivoValor && (
                        <label className="grid content-start gap-1 text-xs font-medium text-slate-800">
                          Novo valor unitário (R$)
                          <input
                            type="number"
                            className={inputClass}
                            min={0.01}
                            step={0.01}
                            value={novosUnitarios[cob.id] ?? ""}
                            onChange={(e) =>
                              setNovosUnitarios((prev) => ({ ...prev, [cob.id]: e.target.value }))
                            }
                            placeholder={
                              unitAtual !== null ? `Atual: ${unitAtual}` : "Informe o valor unitário"
                            }
                          />
                        </label>
                      )}

                      <div className="grid content-start gap-1 text-xs">
                        <span className="font-medium text-slate-600">
                          {isInvest ? "Novo valor total (previsto)" : "Novo valor mensal (previsto)"}
                        </span>
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900">
                          {valorFinalCalculado !== null ? formatCurrencyBRL(valorFinalCalculado) : "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Novo Valor Global */}
            <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
              <div className="grid content-start gap-1 text-xs text-slate-700">
                <span className="font-medium text-slate-600">Valor Global atual</span>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">
                  {formatCurrencyBRL(valorGlobalAtual)}
                </div>
                <span className="text-[11px] text-slate-500">
                  Sugestão com base na variação dos itens: {formatCurrencyBRL(resumoCalculado.sugerido)}
                </span>
              </div>

              <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                Novo Valor Global do Contrato (R$) *
                <input
                  type="number"
                  className={inputClass}
                  min={0}
                  step={0.01}
                  required
                  value={valorGlobalInput}
                  onChange={(e) => {
                    setEditouGlobal(true);
                    setNovoValorGlobalRaw(e.target.value);
                  }}
                />
                {editouGlobal && (
                  <button
                    type="button"
                    className="w-fit text-xs font-semibold text-blue-700 hover:underline"
                    onClick={() => {
                      setEditouGlobal(false);
                      setNovoValorGlobalRaw("");
                    }}
                  >
                    Restaurar valor sugerido ({formatCurrencyBRL(resumoCalculado.sugerido)})
                  </button>
                )}
              </label>
            </div>
          </div>
        )}
      </fieldset>

      <CaixaErro erro={erro} />

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={botao} disabled={busy}>
          {busy ? "Registrando aditivo…" : "Confirmar aditivo"}
        </button>
        <button type="button" className={botaoSecundario} onClick={cancelar} disabled={busy}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
