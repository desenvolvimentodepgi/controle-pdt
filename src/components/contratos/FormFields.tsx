"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { formatCurrencyBRL, formatDateBR } from "@/lib/format";
import { normalizeSearchPT } from "@/components/cadastro-unidades/types";
import { custeiosItem, hojeSaoPaulo, labels } from "@/lib/contratos/domain";
import type {
  CatalogoContratacao,
  LinhaCatalogo,
  UnidadeCatalogo,
} from "@/lib/contratos/consultas";

export type { CatalogoContratacao, LinhaCatalogo, UnidadeCatalogo };

type Json = Record<string, unknown>;

export const botao =
  "rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
export const botaoSecundario =
  "rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:border-slate-500 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
export const inputClass =
  "min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-blue-600 focus:outline-2 focus:outline-blue-200";

export async function jsonApi<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const detalhes = result?.campos?.fieldErrors;
    const campos = detalhes ? Object.values(detalhes).flat().filter(Boolean).join(" ") : "";
    throw new Error([result?.error || "Não foi possível concluir a operação.", campos].filter(Boolean).join(" "));
  }
  return result as T;
}

export function salvarAcao(url: string, data: Json) {
  return jsonApi<{ id: string; contratoId?: string }>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function Painel({
  titulo,
  children,
  actions,
}: {
  titulo: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900">{titulo}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Selo({ value, rotulo }: { value: string; rotulo?: string }) {
  const cores = ["HOMOLOGADA", "AUTORIZADA", "EM_EXECUCAO"].includes(value)
    ? "bg-emerald-100 text-emerald-900"
    : value === "FRACASSADA"
      ? "bg-red-100 text-red-900"
      : value === "PARCIAL"
        ? "bg-amber-100 text-amber-900"
        : value === "ASSINADO"
          ? "bg-blue-100 text-blue-900"
          : "bg-slate-100 text-slate-800";
  return (
    <span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold " + cores}>
      {rotulo ?? labels[value] ?? value}
    </span>
  );
}

export function SedeEmserhBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-900">
      Sede EMSERH
    </span>
  );
}

export function ForaDoPlanoBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
      Fora do PDT
    </span>
  );
}

export function CusteioBadge({ custeio }: { custeio: string }) {
  const isInvest = custeio === "INVESTIMENTO";
  return (
    <span
      className={
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium " +
        (isInvest ? "bg-purple-100 text-purple-900" : "bg-sky-100 text-sky-900")
      }
    >
      {isInvest ? "Investimento" : "Regular"}
    </span>
  );
}

export function Campo({
  name,
  label,
  type = "text",
  required = true,
  defaultValue,
  min,
  step,
  placeholder,
  readOnly,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number;
  min?: number | string;
  step?: number;
  placeholder?: string;
  readOnly?: boolean;
}) {
  return (
    <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
      {label}
      <input
        className={inputClass + (readOnly ? " bg-slate-100 text-slate-700" : "")}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        min={min}
        step={step}
        placeholder={placeholder}
        readOnly={readOnly}
        maxLength={type === "text" ? 1500 : undefined}
      />
    </label>
  );
}

export function Escolha({
  name,
  label,
  options,
  defaultValue,
  value,
  onChange,
}: {
  name: string;
  label: string;
  options: readonly string[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
      {label}
      <select
        className={inputClass}
        name={name}
        required
        defaultValue={value === undefined ? defaultValue : undefined}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option] ?? option}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CaixaErro({ erro }: { erro: string }) {
  return erro ? (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
      {erro}
    </p>
  ) : null;
}

export const getString = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
export const getNumber = (form: FormData, key: string) => (getString(form, key) ? Number(getString(form, key)) : NaN);

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function toIsoDateString(value: string | Date | null | undefined): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function formatQuantityBR(value: unknown): string {
  const n = toNumberOrNull(value);
  if (n === null) return "—";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 }).format(n);
}

export function parseOptionalMoney(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error("Informe um valor monetário válido (maior ou igual a zero).");
  }
  return Math.round(n * 100) / 100;
}

export function parseQuantity(raw: string): number {
  const trimmed = raw.trim().replace(",", ".");
  const n = Number(trimmed);
  if (!trimmed || !Number.isFinite(n) || n <= 0) {
    throw new Error("Informe uma quantidade válida (maior que zero).");
  }
  return Math.round(n * 10000) / 10000;
}

export const dataLocal = (value: string | Date | null | undefined) => (value ? formatDateBR(value) : "—");
export const textoLinha = (linha: Pick<LinhaCatalogo, "codigoLinha" | "descricao" | "unidade">) =>
  [linha.unidade.nome, linha.codigoLinha, linha.descricao].filter(Boolean).join(" · ");

export function FormAcao({
  endpoint,
  montar,
  onSaved,
  label = "Salvar",
  cancelar,
  cancelarLabel = "Cancelar",
  children,
}: {
  endpoint: string;
  montar: (values: FormData) => Json;
  onSaved: (id: string, result: Awaited<ReturnType<typeof salvarAcao>>) => void;
  label?: string;
  cancelar?: () => void;
  cancelarLabel?: string;
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    setBusy(true);
    try {
      const valores = montar(new FormData(event.currentTarget));
      const data = await salvarAcao(endpoint, valores);
      onSaved(data.id, data);
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
      <fieldset disabled={busy} className="space-y-3">
        {children}
      </fieldset>
      <CaixaErro erro={erro} />
      <div className="flex flex-wrap gap-2">
        <button className={botao} disabled={busy}>
          {busy ? "Salvando…" : label}
        </button>
        {cancelar && (
          <button type="button" className={botaoSecundario} onClick={cancelar} disabled={busy}>
            {cancelarLabel}
          </button>
        )}
      </div>
    </form>
  );
}

export function DateField({
  name,
  label,
  prefill = false,
  required = true,
}: {
  name: string;
  label: string;
  prefill?: boolean;
  required?: boolean;
}) {
  return (
    <Campo
      name={name}
      label={label}
      type="date"
      required={required}
      defaultValue={prefill ? hojeSaoPaulo() : undefined}
    />
  );
}

export function IdentificacaoInstrumento({
  incluirAssinatura = true,
  assinaturaObrigatoria = false,
  incluirAditivo = true,
  incluirValorGlobal = true,
  incluirObjeto = false,
  objetoObrigatorio = false,
  defaultObjeto,
  incluirSeiKitContrato = false,
  defaultSeiKitContrato,
}: {
  incluirAssinatura?: boolean;
  assinaturaObrigatoria?: boolean;
  incluirAditivo?: boolean;
  incluirValorGlobal?: boolean;
  incluirObjeto?: boolean;
  objetoObrigatorio?: boolean;
  defaultObjeto?: string;
  incluirSeiKitContrato?: boolean;
  defaultSeiKitContrato?: string;
} = {}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {incluirObjeto && (
        <div className="sm:col-span-2 lg:col-span-3">
          <Campo
            name="objeto"
            label={objetoObrigatorio ? "Objeto do contrato *" : "Objeto do contrato"}
            required={objetoObrigatorio}
            defaultValue={defaultObjeto}
            placeholder="Descrição do objeto do contrato"
          />
        </div>
      )}
      <Campo name="numero" label="Número do contrato" />
      <Campo name="fornecedor" label="Fornecedor" />
      <Campo name="cnpj" label="CNPJ" placeholder="00.000.000/0000-00" />
      {incluirSeiKitContrato && (
        <Campo
          name="seiKitContrato"
          label="Processo SEI (Kit Contrato)"
          required={false}
          defaultValue={defaultSeiKitContrato}
          placeholder="Número do Processo SEI (opcional)"
        />
      )}
      {incluirAssinatura && (
        <DateField
          name="assinatura"
          label={assinaturaObrigatoria ? "Data de assinatura" : "Data de assinatura (opcional)"}
          required={assinaturaObrigatoria}
        />
      )}
      <DateField name="inicioVigencia" label="Início da vigência" />
      <DateField name="fimVigencia" label="Fim da vigência" />
      {incluirAditivo && (
        <Campo name="numeroAditivo" label="Número do aditivo (opcional)" required={false} placeholder="Ex: 1º Aditivo" />
      )}
      {incluirValorGlobal && (
        <Campo
          name="valorGlobal"
          label="Valor global do contrato (R$)"
          type="number"
          min={0}
          step={0.01}
        />
      )}
    </div>
  );
}

export function instrumento(form: FormData) {
  const assinatura = getString(form, "assinatura");
  const numeroAditivo = getString(form, "numeroAditivo");
  const objeto = getString(form, "objeto");
  const seiKitContrato = getString(form, "seiKitContrato");
  return {
    numero: getString(form, "numero"),
    numeroAditivo: numeroAditivo || undefined,
    ...(objeto ? { objeto } : {}),
    ...(seiKitContrato ? { seiKitContrato } : {}),
    fornecedor: getString(form, "fornecedor"),
    cnpj: getString(form, "cnpj"),
    ...(assinatura ? { assinatura } : {}),
    inicioVigencia: getString(form, "inicioVigencia"),
    fimVigencia: getString(form, "fimVigencia"),
    valorGlobal: getNumber(form, "valorGlobal"),
  };
}

export const SEDE_EMSERH_KEY = "__SEDE_EMSERH__";
export const OUTRO_KEY = "__OUTRO__";

export type ItemSelecaoState = {
  unidadeKey: string;
  linhaKey: string;
  descricaoCustom: string;
  custeio: "REGULAR" | "INVESTIMENTO";
};

export type ItemSelecionadoResolvido = {
  sedeEmserh: boolean;
  unidadeId: string | null;
  unidadeNome: string;
  linhaId: string | null;
  codigoLinha: string | null;
  foraDoPlano: boolean;
  descricao: string;
  custeio: "REGULAR" | "INVESTIMENTO";
  valorPdt: number | null;
};

export function criarSelecaoVazia(): ItemSelecaoState {
  return {
    unidadeKey: "",
    linhaKey: "",
    descricaoCustom: "",
    custeio: "REGULAR",
  };
}

export function validarSelecaoItem(
  state: ItemSelecaoState,
  catalogo: CatalogoContratacao,
): { ok: true; resolved: ItemSelecionadoResolvido } | { ok: false; erro: string } {
  if (!state.unidadeKey) {
    return { ok: false, erro: "Selecione uma unidade ou a Sede EMSERH." };
  }

  if (state.unidadeKey === SEDE_EMSERH_KEY) {
    const desc = state.descricaoCustom.trim();
    if (!desc) {
      return { ok: false, erro: "Informe a descrição do objeto para a Sede EMSERH." };
    }
    return {
      ok: true,
      resolved: {
        sedeEmserh: true,
        unidadeId: null,
        unidadeNome: "Sede EMSERH",
        linhaId: null,
        codigoLinha: null,
        foraDoPlano: false,
        descricao: desc,
        custeio: state.custeio,
        valorPdt: null,
      },
    };
  }

  const unidade = catalogo.unidades.find((u) => u.id === state.unidadeKey);
  if (!unidade) {
    return { ok: false, erro: "Unidade selecionada não encontrada." };
  }

  if (!state.linhaKey) {
    return { ok: false, erro: "Selecione um item do Plano de Trabalho ou escolha OUTRO." };
  }

  if (state.linhaKey === OUTRO_KEY) {
    const desc = state.descricaoCustom.trim();
    if (!desc) {
      return { ok: false, erro: "Informe o nome do objeto (Fora do PDT)." };
    }
    return {
      ok: true,
      resolved: {
        sedeEmserh: false,
        unidadeId: unidade.id,
        unidadeNome: unidade.nome,
        linhaId: null,
        codigoLinha: null,
        foraDoPlano: true,
        descricao: desc,
        custeio: state.custeio,
        valorPdt: null,
      },
    };
  }

  const linha = catalogo.linhas.find((l) => l.id === state.linhaKey && l.unidadeId === unidade.id);
  if (!linha) {
    return { ok: false, erro: "Item do PDT não encontrado para a unidade selecionada." };
  }

  return {
    ok: true,
    resolved: {
      sedeEmserh: false,
      unidadeId: unidade.id,
      unidadeNome: unidade.nome,
      linhaId: linha.id,
      codigoLinha: linha.codigoLinha,
      foraDoPlano: false,
      descricao: linha.descricao,
      custeio: linha.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR",
      valorPdt: linha.valorAtual,
    },
  };
}

export function SeletorItemUnidade({
  catalogo,
  value,
  onChange,
  disabledLinhaIds,
}: {
  catalogo: CatalogoContratacao;
  value: ItemSelecaoState;
  onChange: (next: ItemSelecaoState) => void;
  disabledLinhaIds?: Set<string>;
}) {
  const [buscaUnidade, setBuscaUnidade] = useState("");
  const [buscaLinha, setBuscaLinha] = useState("");

  const isSede = value.unidadeKey === SEDE_EMSERH_KEY;
  const unidadeSelecionada = useMemo(
    () => (value.unidadeKey && !isSede ? catalogo.unidades.find((u) => u.id === value.unidadeKey) ?? null : null),
    [catalogo.unidades, value.unidadeKey, isSede],
  );

  const contagemPorUnidade = useMemo(() => {
    const map = new Map<string, number>();
    for (const linha of catalogo.linhas) {
      map.set(linha.unidadeId, (map.get(linha.unidadeId) ?? 0) + 1);
    }
    return map;
  }, [catalogo.linhas]);

  const unidadesFiltradas = useMemo(() => {
    const q = normalizeSearchPT(buscaUnidade);
    if (!q) return catalogo.unidades;
    return catalogo.unidades.filter((u) => normalizeSearchPT(u.nome).includes(q));
  }, [catalogo.unidades, buscaUnidade]);

  const mostrarSedeNaLista = useMemo(() => {
    const q = normalizeSearchPT(buscaUnidade);
    if (!q) return true;
    return normalizeSearchPT("Sede EMSERH").includes(q);
  }, [buscaUnidade]);

  const linhasDaUnidade = useMemo(
    () => (unidadeSelecionada ? catalogo.linhas.filter((l) => l.unidadeId === unidadeSelecionada.id) : []),
    [catalogo.linhas, unidadeSelecionada],
  );

  const linhasFiltradas = useMemo(() => {
    const q = normalizeSearchPT(buscaLinha);
    if (!q) return linhasDaUnidade;
    return linhasDaUnidade.filter((l) =>
      normalizeSearchPT([l.codigoLinha, l.descricao].filter(Boolean).join(" ")).includes(q),
    );
  }, [linhasDaUnidade, buscaLinha]);

  const linhaSelecionada = useMemo(
    () =>
      value.linhaKey && value.linhaKey !== OUTRO_KEY
        ? linhasDaUnidade.find((l) => l.id === value.linhaKey) ?? null
        : null,
    [linhasDaUnidade, value.linhaKey],
  );

  const isOutro = value.linhaKey === OUTRO_KEY;

  function escolherUnidade(key: string) {
    setBuscaUnidade("");
    setBuscaLinha("");
    onChange({
      unidadeKey: key,
      linhaKey: "",
      descricaoCustom: "",
      custeio: "REGULAR",
    });
  }

  function escolherLinha(linhaId: string) {
    setBuscaLinha("");
    if (linhaId === OUTRO_KEY) {
      onChange({
        ...value,
        linhaKey: OUTRO_KEY,
        descricaoCustom: "",
        custeio: "REGULAR",
      });
      return;
    }
    const linha = linhasDaUnidade.find((l) => l.id === linhaId);
    onChange({
      ...value,
      linhaKey: linhaId,
      descricaoCustom: "",
      custeio: linha?.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR",
    });
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
      {/* Etapa 1: Unidade ou Sede EMSERH */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-900">1. Unidade / Origem</span>
          {value.unidadeKey && (
            <button
              type="button"
              className="text-xs font-semibold text-blue-700 hover:underline"
              onClick={() => escolherUnidade("")}
            >
              Trocar unidade
            </button>
          )}
        </div>

        {!value.unidadeKey ? (
          <div className="space-y-2">
            <input
              type="search"
              className={inputClass}
              value={buscaUnidade}
              onChange={(e) => setBuscaUnidade(e.target.value)}
              placeholder="Buscar unidade de saúde ou Sede EMSERH…"
              aria-label="Buscar unidade ou Sede EMSERH"
            />
            <div className="max-h-48 overflow-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
              {mostrarSedeNaLista && (
                <button
                  type="button"
                  onClick={() => escolherUnidade(SEDE_EMSERH_KEY)}
                  className="flex w-full items-center justify-between gap-2 bg-indigo-50/70 px-3 py-2.5 text-left text-sm font-semibold text-indigo-950 hover:bg-indigo-100"
                >
                  <span>Sede EMSERH</span>
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
                    Fora do PDT (Virtual)
                  </span>
                </button>
              )}
              {unidadesFiltradas.map((unidade) => {
                const qtdLinhas = contagemPorUnidade.get(unidade.id) ?? 0;
                return (
                  <button
                    key={unidade.id}
                    type="button"
                    onClick={() => escolherUnidade(unidade.id)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-blue-50"
                  >
                    <span className="truncate font-medium">{unidade.nome}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {qtdLinhas} {qtdLinhas === 1 ? "item PDT" : "itens PDT"}
                    </span>
                  </button>
                );
              })}
              {!mostrarSedeNaLista && unidadesFiltradas.length === 0 && (
                <p className="px-3 py-2.5 text-sm text-slate-500">Nenhuma unidade encontrada.</p>
              )}
            </div>
          </div>
        ) : isSede ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm">
            <SedeEmserhBadge />
            <span className="text-xs text-indigo-900">
              Demanda institucional da Sede (não vinculada ao Plano de Trabalho de uma unidade).
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-950">
            <span>{unidadeSelecionada?.nome}</span>
          </div>
        )}
      </div>

      {/* Etapa 2 (Sede EMSERH) */}
      {isSede && (
        <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800 sm:col-span-2">
            Descrição do objeto *
            <input
              type="text"
              className={inputClass}
              value={value.descricaoCustom}
              onChange={(e) => onChange({ ...value, descricaoCustom: e.target.value })}
              placeholder="Descreva o serviço ou objeto contratado para a Sede EMSERH"
              maxLength={1500}
            />
          </label>
          <div className="grid content-start gap-1 text-sm">
            <span className="font-medium text-slate-800">Valor no Plano de Trabalho</span>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              Não se aplica (Sede EMSERH)
            </div>
          </div>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Custeio
            <select
              className={inputClass}
              value={value.custeio}
              onChange={(e) =>
                onChange({ ...value, custeio: e.target.value as "REGULAR" | "INVESTIMENTO" })
              }
            >
              {custeiosItem.map((opt) => (
                <option key={opt} value={opt}>
                  {labels[opt] ?? opt}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {/* Etapa 2 (Unidade regular): Item do PDT ou OUTRO */}
      {unidadeSelecionada && (
        <div className="space-y-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              2. Item do Plano de Trabalho (ou OUTRO)
            </span>
            {value.linhaKey && (
              <button
                type="button"
                className="text-xs font-semibold text-blue-700 hover:underline"
                onClick={() => onChange({ ...value, linhaKey: "", descricaoCustom: "" })}
              >
                Trocar item
              </button>
            )}
          </div>

          {!value.linhaKey ? (
            <div className="space-y-2">
              {linhasDaUnidade.length > 5 && (
                <input
                  type="search"
                  className={inputClass}
                  value={buscaLinha}
                  onChange={(e) => setBuscaLinha(e.target.value)}
                  placeholder="Filtrar itens ativos do PDT desta unidade…"
                  aria-label="Filtrar itens do PDT"
                />
              )}
              <div className="max-h-52 overflow-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                {linhasFiltradas.map((linha) => {
                  const jaAdicionada = disabledLinhaIds?.has(linha.id) ?? false;
                  return (
                    <button
                      key={linha.id}
                      type="button"
                      disabled={jaAdicionada}
                      onClick={() => escolherLinha(linha.id)}
                      className={
                        "flex w-full items-start justify-between gap-3 px-3 py-2 text-left text-sm " +
                        (jaAdicionada
                          ? "cursor-not-allowed bg-slate-50 text-slate-400"
                          : "text-slate-800 hover:bg-blue-50")
                      }
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-medium leading-snug">
                          {linha.codigoLinha ? `${linha.codigoLinha} · ` : ""}
                          {linha.descricao}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CusteioBadge custeio={linha.custeio} />
                          {jaAdicionada && (
                            <span className="text-[11px] font-medium text-slate-500">Já adicionado</span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-slate-700">
                        {formatCurrencyBRL(linha.valorAtual)}
                      </span>
                    </button>
                  );
                })}
                {linhasFiltradas.length === 0 && (
                  <p className="px-3 py-2 text-xs text-slate-500">
                    Nenhum item ativo do PDT encontrado para este filtro.
                  </p>
                )}
                {/* OUTRO sempre no final */}
                <button
                  type="button"
                  onClick={() => escolherLinha(OUTRO_KEY)}
                  className="flex w-full items-center justify-between gap-2 bg-amber-50/80 px-3 py-2.5 text-left text-sm font-semibold text-amber-950 hover:bg-amber-100"
                >
                  <span>OUTRO (serviço fora do Plano de Trabalho)</span>
                  <ForaDoPlanoBadge />
                </button>
              </div>
            </div>
          ) : linhaSelecionada ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm">
                <p className="font-semibold text-slate-900">
                  {linhaSelecionada.codigoLinha ? `${linhaSelecionada.codigoLinha} · ` : ""}
                  {linhaSelecionada.descricao}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid content-start gap-1 text-sm">
                  <span className="font-medium text-slate-800">Valor no Plano de Trabalho</span>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">
                    {formatCurrencyBRL(linhaSelecionada.valorAtual)}
                  </div>
                </div>
                <div className="grid content-start gap-1 text-sm">
                  <span className="font-medium text-slate-800">Custeio (do PDT)</span>
                  <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                    <CusteioBadge custeio={linhaSelecionada.custeio} />
                    <span className="ml-2 text-xs text-slate-600">
                      {labels[linhaSelecionada.custeio] ?? linhaSelecionada.custeio}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : isOutro ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                <ForaDoPlanoBadge />
                <span>
                  Este item será sinalizado como <strong>Fora do PDT</strong> (serviço não previsto no Plano de
                  Trabalho vigente da unidade).
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800 sm:col-span-2">
                  Nome do Objeto (Fora do PDT) *
                  <input
                    type="text"
                    className={inputClass}
                    value={value.descricaoCustom}
                    onChange={(e) => onChange({ ...value, descricaoCustom: e.target.value })}
                    placeholder="Informe o nome do serviço ou item fora do Plano de Trabalho"
                    maxLength={1500}
                  />
                </label>
                <div className="grid content-start gap-1 text-sm">
                  <span className="font-medium text-slate-800">Valor no Plano de Trabalho</span>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                    Não consta no Plano de Trabalho
                  </div>
                </div>
                <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
                  Custeio
                  <select
                    className={inputClass}
                    value={value.custeio}
                    onChange={(e) =>
                      onChange({ ...value, custeio: e.target.value as "REGULAR" | "INVESTIMENTO" })
                    }
                  >
                    {custeiosItem.map((opt) => (
                      <option key={opt} value={opt}>
                        {labels[opt] ?? opt}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function Comparativo({
  valor,
}: {
  valor: {
    base: string;
    aprovado: number;
    contratado: number;
    diferenca: number | null;
    percentual: number | null;
  };
}) {
  const { base, aprovado, contratado, diferenca, percentual } = valor;
  const per =
    percentual === null
      ? ""
      : " (" + new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(Math.abs(percentual)) + "%)";
  const destaque =
    diferenca === null
      ? "Bases diferentes"
      : diferenca === 0
        ? "Dentro do orçamento"
        : (diferenca < 0 ? "Economia de " : "Acima do PDT em ") + formatCurrencyBRL(Math.abs(diferenca)) + per;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
      <span>
        {labels[base] ?? base} · PDT <strong>{formatCurrencyBRL(aprovado)}</strong>
      </span>
      <span>
        Custo contratado <strong>{formatCurrencyBRL(contratado)}</strong>
      </span>
      <strong
        className={
          diferenca != null && diferenca < 0
            ? "text-emerald-800"
            : diferenca != null && diferenca > 0
              ? "text-red-800"
              : "text-slate-800"
        }
      >
        {destaque}
      </strong>
    </p>
  );
}
