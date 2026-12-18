"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { formatCurrencyBRL, formatDateBR } from "@/lib/format";
import { normalizeSearchPT } from "@/components/cadastro-unidades/types";
import { custeiosItem, hojeSaoPaulo, labels, type ModoAlocacao } from "@/lib/contratos/constants";
import type {
  CatalogoContratacao,
  LinhaCatalogo,
  UnidadeCatalogo,
} from "@/lib/contratos/consultas";

export type { CatalogoContratacao, LinhaCatalogo, UnidadeCatalogo };

type Json = Record<string, unknown>;

const QUANTITY_FMT = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });
const PERCENT_TWO_FMT = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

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
  return QUANTITY_FMT.format(n);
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
  valorGlobalValue,
  onValorGlobalChange,
  valorGlobalSugerido,
  onRecalcularValorGlobal,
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
  valorGlobalValue?: string;
  onValorGlobalChange?: (value: string) => void;
  valorGlobalSugerido?: number | null;
  onRecalcularValorGlobal?: () => void;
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
      {incluirValorGlobal &&
        (valorGlobalValue !== undefined && onValorGlobalChange ? (
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            <span className="flex items-center justify-between gap-2">
              <span>Valor global do contrato (R$)</span>
              {onRecalcularValorGlobal && valorGlobalSugerido !== null && valorGlobalSugerido !== undefined && (
                <button
                  type="button"
                  onClick={onRecalcularValorGlobal}
                  className="text-[11px] font-semibold text-blue-700 hover:underline"
                  title="Preencher com o cálculo automático (12× Regular + Investimento)"
                >
                  Recalcular ({formatCurrencyBRL(valorGlobalSugerido)})
                </button>
              )}
            </span>
            <input
              className={inputClass}
              name="valorGlobal"
              type="number"
              required
              min={0}
              step={0.01}
              value={valorGlobalValue}
              onChange={(e) => onValorGlobalChange(e.target.value)}
            />
            <span className="text-[11px] font-normal text-slate-500">
              Pré-calculado: 12× Mensal (Regular) + Investimento (editável)
            </span>
          </label>
        ) : (
          <Campo
            name="valorGlobal"
            label="Valor global do contrato (R$)"
            type="number"
            min={0}
            step={0.01}
          />
        ))}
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
  const [modoBusca, setModoBusca] = useState<"unidade" | "item">("unidade");
  const [buscaUnidade, setBuscaUnidade] = useState("");
  const [buscaLinha, setBuscaLinha] = useState("");
  const [buscaItemGlobal, setBuscaItemGlobal] = useState("");
  const [itemGrupoKey, setItemGrupoKey] = useState("");
  const [buscaUnidadeDoItem, setBuscaUnidadeDoItem] = useState("");

  const unidadesCatalogo = catalogo.unidades;
  const linhasCatalogo = catalogo.linhas;

  const isSede = value.unidadeKey === SEDE_EMSERH_KEY;
  const unidadeSelecionada = useMemo(
    () => (value.unidadeKey && !isSede ? unidadesCatalogo.find((u) => u.id === value.unidadeKey) ?? null : null),
    [unidadesCatalogo, value.unidadeKey, isSede],
  );

  const unidadesById = useMemo(() => {
    const map = new Map<string, UnidadeCatalogo>();
    for (const u of unidadesCatalogo) {
      map.set(u.id, u);
    }
    return map;
  }, [unidadesCatalogo]);

  const contagemPorUnidade = useMemo(() => {
    const map = new Map<string, number>();
    for (const linha of linhasCatalogo) {
      map.set(linha.unidadeId, (map.get(linha.unidadeId) ?? 0) + 1);
    }
    return map;
  }, [linhasCatalogo]);

  const gruposDeItens = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        descricao: string;
        linhas: LinhaCatalogo[];
        codigos: string[];
      }
    >();

    for (const linha of linhasCatalogo) {
      const key = normalizeSearchPT(linha.descricao);
      if (!key) continue;
      let grupo = map.get(key);
      if (!grupo) {
        grupo = {
          key,
          descricao: linha.descricao.trim(),
          linhas: [],
          codigos: [],
        };
        map.set(key, grupo);
      }
      grupo.linhas.push(linha);
      if (linha.codigoLinha && !grupo.codigos.includes(linha.codigoLinha)) {
        grupo.codigos.push(linha.codigoLinha);
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      a.descricao.localeCompare(b.descricao, "pt-BR"),
    );
  }, [linhasCatalogo]);

  const gruposFiltrados = useMemo(() => {
    const q = normalizeSearchPT(buscaItemGlobal);
    if (!q) return gruposDeItens;
    return gruposDeItens.filter(
      (g) =>
        g.key.includes(q) ||
        g.codigos.some((c) => normalizeSearchPT(c).includes(q)),
    );
  }, [gruposDeItens, buscaItemGlobal]);

  const grupoSelecionado = useMemo(
    () => (itemGrupoKey ? gruposDeItens.find((g) => g.key === itemGrupoKey) ?? null : null),
    [gruposDeItens, itemGrupoKey],
  );

  const linhasDoGrupoFiltradas = useMemo(() => {
    if (!grupoSelecionado) return [];
    const q = normalizeSearchPT(buscaUnidadeDoItem);
    const items = grupoSelecionado.linhas
      .map((linha) => ({
        linha,
        unidade: unidadesById.get(linha.unidadeId),
      }))
      .filter((entry): entry is { linha: LinhaCatalogo; unidade: UnidadeCatalogo } => Boolean(entry.unidade))
      .sort((a, b) => a.unidade.nome.localeCompare(b.unidade.nome, "pt-BR"));

    if (!q) return items;
    return items.filter(
      (entry) =>
        normalizeSearchPT(entry.unidade.nome).includes(q) ||
        (entry.linha.codigoLinha ? normalizeSearchPT(entry.linha.codigoLinha).includes(q) : false),
    );
  }, [grupoSelecionado, buscaUnidadeDoItem, unidadesById]);

  const unidadesFiltradas = useMemo(() => {
    const q = normalizeSearchPT(buscaUnidade);
    if (!q) return unidadesCatalogo;
    return unidadesCatalogo.filter((u) => normalizeSearchPT(u.nome).includes(q));
  }, [unidadesCatalogo, buscaUnidade]);

  const mostrarSedeNaLista = useMemo(() => {
    const q = normalizeSearchPT(buscaUnidade);
    if (!q) return true;
    return normalizeSearchPT("Sede EMSERH").includes(q);
  }, [buscaUnidade]);

  const linhasDaUnidade = useMemo(
    () => (unidadeSelecionada ? linhasCatalogo.filter((l) => l.unidadeId === unidadeSelecionada.id) : []),
    [linhasCatalogo, unidadeSelecionada],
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

  function alternarModo(proximoModo: "unidade" | "item") {
    if (proximoModo === modoBusca) return;
    setModoBusca(proximoModo);
    setBuscaUnidade("");
    setBuscaLinha("");
    setBuscaItemGlobal("");
    setItemGrupoKey("");
    setBuscaUnidadeDoItem("");
    onChange({
      unidadeKey: "",
      linhaKey: "",
      descricaoCustom: "",
      custeio: "REGULAR",
    });
  }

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

  function escolherGrupoItem(key: string) {
    setItemGrupoKey(key);
    setBuscaItemGlobal("");
    setBuscaUnidadeDoItem("");
    onChange({
      unidadeKey: "",
      linhaKey: "",
      descricaoCustom: "",
      custeio: "REGULAR",
    });
  }

  function escolherLinhaNoModoItem(linha: (typeof catalogo.linhas)[number]) {
    setBuscaUnidadeDoItem("");
    onChange({
      unidadeKey: linha.unidadeId,
      linhaKey: linha.id,
      descricaoCustom: "",
      custeio: linha.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR",
    });
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
      {/* Modo de pesquisa */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <span className="text-xs font-medium text-slate-600">Ordem da pesquisa:</span>
        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs"
          role="tablist"
          aria-label="Ordem de pesquisa de item e unidade"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modoBusca === "unidade"}
            onClick={() => alternarModo("unidade")}
            className={
              "rounded-md px-2.5 py-1 font-semibold transition-colors " +
              (modoBusca === "unidade"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900")
            }
          >
            Unidade → Item
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modoBusca === "item"}
            onClick={() => alternarModo("item")}
            className={
              "rounded-md px-2.5 py-1 font-semibold transition-colors " +
              (modoBusca === "item"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900")
            }
          >
            Item → Unidade
          </button>
        </div>
      </div>

      {modoBusca === "item" ? (
        <>
          {/* Etapa 1 (Modo Item): Item do Plano de Trabalho */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">1. Item do Plano de Trabalho</span>
              {grupoSelecionado && (
                <button
                  type="button"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                  onClick={() => escolherGrupoItem("")}
                >
                  Trocar item
                </button>
              )}
            </div>

            {!grupoSelecionado ? (
              <div className="space-y-2">
                <input
                  type="search"
                  className={inputClass}
                  value={buscaItemGlobal}
                  onChange={(e) => setBuscaItemGlobal(e.target.value)}
                  placeholder="Buscar item ou serviço no PDT..."
                  aria-label="Buscar item ou serviço no PDT"
                />
                <div className="max-h-52 overflow-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {gruposFiltrados.map((grupo) => (
                    <button
                      key={grupo.key}
                      type="button"
                      onClick={() => escolherGrupoItem(grupo.key)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-slate-800 hover:bg-blue-50"
                    >
                      <span className="min-w-0 font-medium leading-snug">{grupo.descricao}</span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        {grupo.linhas.length} {grupo.linhas.length === 1 ? "unidade" : "unidades"}
                      </span>
                    </button>
                  ))}
                  {gruposFiltrados.length === 0 && (
                    <p className="px-3 py-2.5 text-sm text-slate-500">Nenhum item encontrado no PDT.</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm">
                <p className="font-semibold text-slate-900">{grupoSelecionado.descricao}</p>
              </div>
            )}
          </div>

          {/* Etapa 2 (Modo Item): Unidade */}
          {grupoSelecionado && (
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">2. Unidade</span>
                {unidadeSelecionada && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-blue-700 hover:underline"
                    onClick={() =>
                      onChange({
                        unidadeKey: "",
                        linhaKey: "",
                        descricaoCustom: "",
                        custeio: "REGULAR",
                      })
                    }
                  >
                    Trocar unidade
                  </button>
                )}
              </div>

              {!unidadeSelecionada ? (
                <div className="space-y-2">
                  {grupoSelecionado.linhas.length > 5 && (
                    <input
                      type="search"
                      className={inputClass}
                      value={buscaUnidadeDoItem}
                      onChange={(e) => setBuscaUnidadeDoItem(e.target.value)}
                      placeholder="Filtrar unidades com este item..."
                      aria-label="Filtrar unidades com este item"
                    />
                  )}
                  <div className="max-h-52 overflow-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                    {linhasDoGrupoFiltradas.map(({ linha, unidade }) => {
                      const jaAdicionada = disabledLinhaIds?.has(linha.id) ?? false;
                      return (
                        <button
                          key={linha.id}
                          type="button"
                          disabled={jaAdicionada}
                          onClick={() => escolherLinhaNoModoItem(linha)}
                          className={
                            "flex w-full items-start justify-between gap-3 px-3 py-2 text-left text-sm " +
                            (jaAdicionada
                              ? "cursor-not-allowed bg-slate-50 text-slate-400"
                              : "text-slate-800 hover:bg-blue-50")
                          }
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-medium leading-snug">{unidade.nome}</p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {linha.codigoLinha && (
                                <span className="text-[11px] font-medium text-slate-500">
                                  {linha.codigoLinha}
                                </span>
                              )}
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
                    {linhasDoGrupoFiltradas.length === 0 && (
                      <p className="px-3 py-2 text-xs text-slate-500">
                        Nenhuma unidade encontrada para este filtro.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-950">
                    <span>{unidadeSelecionada.nome}</span>
                  </div>
                  {linhaSelecionada && (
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
                  )}
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <>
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
        </>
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
      : " (" + PERCENT_TWO_FMT.format(Math.abs(percentual)) + "%)";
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

export function PorLoteBadge({ compacto = false }: { compacto?: boolean }) {
  return (
    <span className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-900">
      {compacto ? "Por Lote" : "Por Lote (Saldo Compartilhado)"}
    </span>
  );
}

export function ModoAlocacaoToggle({
  value,
  onChange,
}: {
  value: ModoAlocacao;
  onChange: (next: ModoAlocacao) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium text-slate-800">Modo de alocação do contrato</span>
      <div
        role="radiogroup"
        aria-label="Modo de alocação do contrato"
        className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-slate-100 p-1 gap-1"
      >
        <button
          type="button"
          role="radio"
          aria-checked={value === "POR_UNIDADE"}
          onClick={() => onChange("POR_UNIDADE")}
          className={
            "rounded-md px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors " +
            (value === "POR_UNIDADE"
              ? "bg-white text-slate-950 shadow-xs"
              : "text-slate-600 hover:text-slate-900")
          }
        >
          Por Unidade (padrão)
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={value === "POR_LOTE"}
          onClick={() => onChange("POR_LOTE")}
          className={
            "rounded-md px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors " +
            (value === "POR_LOTE"
              ? "bg-violet-700 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900")
          }
        >
          Por Lote (Saldo Compartilhado)
        </button>
      </div>
      <p className="text-xs text-slate-600">
        {value === "POR_LOTE"
          ? "Ideal para contratos como Outsourcing de Impressão (ARP): o saldo dos itens é compartilhado entre todas as unidades do lote e consumido a cada ordem emitida."
          : "Cada item contratado é vinculado diretamente a uma unidade específica (ou Sede EMSERH)."}
      </p>
    </div>
  );
}

export type LoteUnidadeDraft = {
  key: string;
  sedeEmserh: boolean;
  unidadeId: string | null;
  unidadeNome: string;
  linhaId: string | null;
  codigoLinha: string | null;
  foraDoPlano: boolean;
  descricaoObjeto: string;
  valorPdt: number | null;
  locked?: boolean;
};

export type LoteItemDraft = {
  key: string;
  descricaoObjeto: string;
  custeio: "REGULAR" | "INVESTIMENTO";
  quantidade: number;
  valorUnitario: number | null;
  valorContrato: number | null;
};

export type LoteDraft = {
  key: string;
  codigo: string;
  descricao: string;
  unidades: LoteUnidadeDraft[];
  itens: LoteItemDraft[];
};

export function criarLoteVazio(numero: number): LoteDraft {
  return {
    key: `lote-${Date.now()}-${numero}-${Math.random().toString(36).slice(2, 6)}`,
    codigo: `Lote ${numero}`,
    descricao: "",
    unidades: [],
    itens: [],
  };
}

export function validarLotesDraft(lotes: LoteDraft[]): string | null {
  if (!lotes.length) return "Adicione ao menos um lote ao contrato.";
  const codigos = new Set<string>();
  for (const lote of lotes) {
    const cod = lote.codigo.trim();
    if (!cod) return "Informe o código de cada lote (ex.: Lote 1).";
    const norm = cod.toLowerCase();
    if (codigos.has(norm)) return `O código "${cod}" está repetido entre os lotes.`;
    codigos.add(norm);
    if (!lote.unidades.length) {
      return `Vincule ao menos uma unidade (ou Sede EMSERH) ao ${cod}.`;
    }
    if (!lote.itens.length) {
      return `Adicione ao menos um item ao pool de saldo do ${cod}.`;
    }
  }
  return null;
}

export function serializarLotesPayload(lotes: LoteDraft[]) {
  return lotes.map((lote) => ({
    codigo: lote.codigo.trim(),
    descricao: lote.descricao.trim() || undefined,
    unidades: lote.unidades.map((u) => ({
      sedeEmserh: u.sedeEmserh,
      unidadeId: u.unidadeId,
      linhaId: u.linhaId,
      foraDoPlano: u.foraDoPlano,
      descricaoObjeto: u.descricaoObjeto,
    })),
    itens: lote.itens.map((item) => ({
      descricaoObjeto: item.descricaoObjeto,
      custeio: item.custeio,
      quantidade: item.quantidade,
      valorUnitario: item.valorUnitario,
      valorContrato: item.valorContrato,
      base: item.custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL",
    })),
  }));
}

export function SeletorUnidadesLote({
  catalogo,
  unidades,
  onChange,
}: {
  catalogo: CatalogoContratacao;
  unidades: LoteUnidadeDraft[];
  onChange: (next: LoteUnidadeDraft[]) => void;
}) {
  const [modo, setModo] = useState<"servico" | "avulsa">("servico");
  const [servicoBusca, setServicoBusca] = useState("");
  const [servicoSelecionado, setServicoSelecionado] = useState("");
  const [marcadasServico, setMarcadasServico] = useState<Set<string>>(() => new Set());
  const [selecaoAvulsa, setSelecaoAvulsa] = useState<ItemSelecaoState>(criarSelecaoVazia);
  const [erroLocal, setErroLocal] = useState("");

  const existingLinhaIds = useMemo(
    () => new Set(unidades.map((u) => u.linhaId).filter((id): id is string => !!id)),
    [unidades],
  );

  // Agrupa serviços distintos presentes nas linhas ativas do PDT
  const servicosAgrupados = useMemo(() => {
    const map = new Map<string, { label: string; linhas: LinhaCatalogo[] }>();
    for (const linha of catalogo.linhas) {
      const norm = normalizeSearchPT(linha.descricao);
      if (!norm) continue;
      const existing = map.get(norm);
      if (existing) {
        existing.linhas.push(linha);
      } else {
        map.set(norm, { label: linha.descricao.trim(), linhas: [linha] });
      }
    }
    return [...map.entries()]
      .map(([key, val]) => ({
        key,
        label: val.label,
        linhas: [...val.linhas].sort((a, b) => a.unidade.nome.localeCompare(b.unidade.nome, "pt-BR")),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [catalogo.linhas]);

  const servicosFiltrados = useMemo(() => {
    const q = normalizeSearchPT(servicoBusca);
    if (!q) return servicosAgrupados;
    return servicosAgrupados.filter((s) => normalizeSearchPT(s.label).includes(q));
  }, [servicosAgrupados, servicoBusca]);

  const grupoAtual = useMemo(
    () => servicosAgrupados.find((s) => s.key === servicoSelecionado) ?? null,
    [servicosAgrupados, servicoSelecionado],
  );

  const linhasDisponiveisServico = useMemo(
    () => (grupoAtual ? grupoAtual.linhas.filter((l) => !existingLinhaIds.has(l.id)) : []),
    [grupoAtual, existingLinhaIds],
  );

  function selecionarServico(key: string) {
    setServicoSelecionado(key);
    setMarcadasServico(new Set());
    setErroLocal("");
  }

  function toggleLinhaServico(linhaId: string) {
    setMarcadasServico((prev) => {
      const next = new Set(prev);
      if (next.has(linhaId)) next.delete(linhaId);
      else next.add(linhaId);
      return next;
    });
  }

  function selecionarTodasDoServico() {
    setMarcadasServico(new Set(linhasDisponiveisServico.map((l) => l.id)));
  }

  function adicionarSelecionadasDoServico() {
    setErroLocal("");
    if (!grupoAtual || marcadasServico.size === 0) {
      setErroLocal("Marque ao menos uma unidade para adicionar ao lote.");
      return;
    }
    const novas: LoteUnidadeDraft[] = [];
    for (const linha of grupoAtual.linhas) {
      if (!marcadasServico.has(linha.id) || existingLinhaIds.has(linha.id)) continue;
      novas.push({
        key: `lu-${linha.id}`,
        sedeEmserh: false,
        unidadeId: linha.unidadeId,
        unidadeNome: linha.unidade.nome,
        linhaId: linha.id,
        codigoLinha: linha.codigoLinha,
        foraDoPlano: false,
        descricaoObjeto: linha.descricao,
        valorPdt: linha.valorAtual,
      });
    }
    if (!novas.length) return;
    onChange([...unidades, ...novas]);
    setMarcadasServico(new Set());
  }

  function adicionarAvulsa() {
    setErroLocal("");
    const valid = validarSelecaoItem(selecaoAvulsa, catalogo);
    if (!valid.ok) {
      setErroLocal(valid.erro);
      return;
    }
    if (valid.resolved.linhaId && existingLinhaIds.has(valid.resolved.linhaId)) {
      setErroLocal("Esta linha do PDT já está vinculada a este lote.");
      return;
    }
    const nova: LoteUnidadeDraft = {
      key: `lu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sedeEmserh: valid.resolved.sedeEmserh,
      unidadeId: valid.resolved.unidadeId,
      unidadeNome: valid.resolved.unidadeNome,
      linhaId: valid.resolved.linhaId,
      codigoLinha: valid.resolved.codigoLinha,
      foraDoPlano: valid.resolved.foraDoPlano,
      descricaoObjeto: valid.resolved.descricao,
      valorPdt: valid.resolved.valorPdt,
    };
    onChange([...unidades, nova]);
    setSelecaoAvulsa(criarSelecaoVazia());
  }

  function removerUnidade(key: string) {
    onChange(unidades.filter((u) => u.key !== key));
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
          Unidades / Linhas do PDT elegíveis ({unidades.length})
        </span>
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setModo("servico");
              setErroLocal("");
            }}
            className={
              "rounded px-2.5 py-1 font-semibold " +
              (modo === "servico" ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900")
            }
          >
            Seleção rápida por Serviço
          </button>
          <button
            type="button"
            onClick={() => {
              setModo("avulsa");
              setErroLocal("");
            }}
            className={
              "rounded px-2.5 py-1 font-semibold " +
              (modo === "avulsa" ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900")
            }
          >
            Unidade avulsa / OUTRO / Sede
          </button>
        </div>
      </div>

      {modo === "servico" ? (
        <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="search"
              className={inputClass}
              value={servicoBusca}
              onChange={(e) => setServicoBusca(e.target.value)}
              placeholder="Filtrar serviço (ex.: Outsourcing de Impressão)…"
              aria-label="Filtrar serviço do PDT"
            />
            <select
              className={inputClass}
              value={servicoSelecionado}
              onChange={(e) => selecionarServico(e.target.value)}
              aria-label="Selecionar serviço do PDT"
            >
              <option value="">Selecione um serviço do PDT…</option>
              {servicosFiltrados.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label} ({s.linhas.length} {s.linhas.length === 1 ? "unidade" : "unidades"})
                </option>
              ))}
            </select>
          </div>

          {grupoAtual && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700">
                  {linhasDisponiveisServico.length} de {grupoAtual.linhas.length} unidade(s) disponíveis
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={linhasDisponiveisServico.length === 0}
                    onClick={selecionarTodasDoServico}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Selecionar todas
                  </button>
                  <button
                    type="button"
                    disabled={marcadasServico.size === 0}
                    onClick={adicionarSelecionadasDoServico}
                    className="rounded bg-slate-900 px-2.5 py-1 font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                  >
                    Adicionar selecionadas ({marcadasServico.size})
                  </button>
                </div>
              </div>

              <div className="max-h-48 overflow-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                {grupoAtual.linhas.map((linha) => {
                  const jaNoLote = existingLinhaIds.has(linha.id);
                  const checked = marcadasServico.has(linha.id);
                  return (
                    <label
                      key={linha.id}
                      className={
                        "flex items-center justify-between gap-3 px-3 py-2 text-xs " +
                        (jaNoLote ? "bg-slate-50 text-slate-400" : "cursor-pointer hover:bg-blue-50/50")
                      }
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          disabled={jaNoLote}
                          checked={jaNoLote || checked}
                          onChange={() => toggleLinhaServico(linha.id)}
                        />
                        <span className="truncate font-medium text-slate-800">{linha.unidade.nome}</span>
                        {jaNoLote && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            No lote
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-semibold text-slate-700">
                        Teto PDT: {formatCurrencyBRL(linha.valorAtual)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <SeletorItemUnidade
            catalogo={catalogo}
            value={selecaoAvulsa}
            onChange={setSelecaoAvulsa}
            disabledLinhaIds={existingLinhaIds}
          />
          <button type="button" className={botaoSecundario} onClick={adicionarAvulsa}>
            + Adicionar unidade ao lote
          </button>
        </div>
      )}

      <CaixaErro erro={erroLocal} />

      {unidades.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-2.5 py-2">Unidade / Origem</th>
                <th className="px-2.5 py-2">Serviço / Objeto</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Teto PDT</th>
                <th className="px-2.5 py-2 text-right">Remover</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {unidades.map((u) => (
                <tr key={u.key} className="align-top">
                  <td className="px-2.5 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {u.sedeEmserh ? (
                        <SedeEmserhBadge />
                      ) : (
                        <span className="font-semibold text-slate-900">{u.unidadeNome}</span>
                      )}
                      {u.foraDoPlano && <ForaDoPlanoBadge />}
                    </div>
                  </td>
                  <td className="px-2.5 py-2 text-slate-700">
                    {u.codigoLinha ? `${u.codigoLinha} · ` : ""}
                    {u.descricaoObjeto}
                  </td>
                  <td className="px-2.5 py-2 whitespace-nowrap font-semibold text-slate-800">
                    {u.valorPdt !== null ? formatCurrencyBRL(u.valorPdt) : "Não aplicável"}
                  </td>
                  <td className="px-2.5 py-2 text-right">
                    {u.locked ? (
                      <span
                        className="text-[11px] text-slate-400"
                        title="Unidade com ordens emitidas não pode ser removida"
                      >
                        Com ordens
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => removerUnidade(u.key)}
                        className="font-semibold text-red-700 hover:underline"
                        aria-label={`Remover ${u.unidadeNome}`}
                      >
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function EditorItensLote({
  itens,
  onChange,
}: {
  itens: LoteItemDraft[];
  onChange: (next: LoteItemDraft[]) => void;
}) {
  const [descricao, setDescricao] = useState("");
  const [custeio, setCusteio] = useState<"REGULAR" | "INVESTIMENTO">("REGULAR");
  const [qtdRaw, setQtdRaw] = useState("1");
  const [unitRaw, setUnitRaw] = useState("");
  const [totalRaw, setTotalRaw] = useState("");
  const [erro, setErro] = useState("");

  function handleQtd(val: string) {
    setQtdRaw(val);
    const q = Number(val.trim().replace(",", "."));
    const u = Number(unitRaw.trim().replace(",", "."));
    if (val.trim() && Number.isFinite(q) && q > 0 && unitRaw.trim() && Number.isFinite(u) && u >= 0) {
      setTotalRaw(String(round2(q * u)));
    }
  }

  function handleUnit(val: string) {
    setUnitRaw(val);
    if (!val.trim()) {
      setTotalRaw("");
      return;
    }
    const q = Number(qtdRaw.trim().replace(",", "."));
    const u = Number(val.trim().replace(",", "."));
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u >= 0) {
      setTotalRaw(String(round2(q * u)));
    }
  }

  function handleTotal(val: string) {
    setTotalRaw(val);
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

  function adicionar() {
    setErro("");
    const desc = descricao.trim();
    if (!desc) {
      setErro("Informe a descrição do item do lote (ex.: Locação de Impressora).");
      return;
    }
    let quantidade: number;
    let valorUnitario: number | null;
    let valorContrato: number | null;
    try {
      quantidade = parseQuantity(qtdRaw);
      valorUnitario = parseOptionalMoney(unitRaw);
      valorContrato = parseOptionalMoney(totalRaw);
      if (valorContrato === null && valorUnitario !== null) {
        valorContrato = round2(quantidade * valorUnitario);
      } else if (valorUnitario === null && valorContrato !== null && quantidade > 0) {
        valorUnitario = round2(valorContrato / quantidade);
      }
    } catch (error) {
      setErro((error as Error).message);
      return;
    }

    onChange([
      ...itens,
      {
        key: `li-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        descricaoObjeto: desc,
        custeio,
        quantidade,
        valorUnitario,
        valorContrato,
      },
    ]);
    setDescricao("");
    setQtdRaw("1");
    setUnitRaw("");
    setTotalRaw("");
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <span className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
        Itens do Lote — Pool de Saldo Compartilhado ({itens.length})
      </span>

      <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="grid content-start gap-1 text-xs font-medium text-slate-800 sm:col-span-2">
          Descrição do item *
          <input
            type="text"
            className={inputClass}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: Locação de Impressora / Franquia de Impressões"
            maxLength={1500}
          />
        </label>

        <label className="grid content-start gap-1 text-xs font-medium text-slate-800">
          Custeio
          <select
            className={inputClass}
            value={custeio}
            onChange={(e) => setCusteio(e.target.value as "REGULAR" | "INVESTIMENTO")}
          >
            {custeiosItem.map((opt) => (
              <option key={opt} value={opt}>
                {labels[opt] ?? opt}
              </option>
            ))}
          </select>
        </label>

        <label className="grid content-start gap-1 text-xs font-medium text-slate-800">
          Quantidade *
          <input
            type="number"
            className={inputClass}
            min={0.0001}
            step={0.0001}
            value={qtdRaw}
            onChange={(e) => handleQtd(e.target.value)}
          />
        </label>

        <label className="grid content-start gap-1 text-xs font-medium text-slate-800">
          Valor unitário (R$)
          <input
            type="number"
            className={inputClass}
            min={0}
            step={0.01}
            value={unitRaw}
            onChange={(e) => handleUnit(e.target.value)}
            placeholder="Opcional"
          />
        </label>

        <label className="grid content-start gap-1 text-xs font-medium text-slate-800 sm:col-span-2">
          {custeio === "INVESTIMENTO"
            ? "Valor Total do item (R$) — opcional"
            : "Valor Mensal do item (R$) — opcional"}
          <input
            type="number"
            className={inputClass}
            min={0}
            step={0.01}
            value={totalRaw}
            onChange={(e) => handleTotal(e.target.value)}
            placeholder="Calculado automaticamente ou preencha"
          />
        </label>

        <div className="flex items-end sm:col-span-2 lg:col-span-3">
          <button type="button" className={botao} onClick={adicionar}>
            + Adicionar item ao lote
          </button>
        </div>
      </div>

      <CaixaErro erro={erro} />

      {itens.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-2.5 py-2">Descrição</th>
                <th className="px-2.5 py-2">Custeio</th>
                <th className="px-2.5 py-2">Quantidade</th>
                <th className="px-2.5 py-2">Valor Unitário</th>
                <th className="px-2.5 py-2">Valor Mensal / Total</th>
                <th className="px-2.5 py-2 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {itens.map((item) => (
                <tr key={item.key} className="align-top">
                  <td className="px-2.5 py-2 font-medium text-slate-900">{item.descricaoObjeto}</td>
                  <td className="px-2.5 py-2">
                    <CusteioBadge custeio={item.custeio} />
                  </td>
                  <td className="px-2.5 py-2 font-semibold text-slate-800">
                    {formatQuantityBR(item.quantidade)}
                  </td>
                  <td className="px-2.5 py-2 text-slate-800">
                    {item.valorUnitario !== null ? formatCurrencyBRL(item.valorUnitario) : "—"}
                  </td>
                  <td className="px-2.5 py-2 font-semibold text-slate-900">
                    {item.valorContrato !== null ? (
                      <div>
                        <span>{formatCurrencyBRL(item.valorContrato)}</span>
                        <span className="block text-[11px] font-normal text-slate-500">
                          {item.custeio === "INVESTIMENTO" ? "Valor total" : "Mensal"}
                        </span>
                      </div>
                    ) : (
                      <span className="font-normal text-slate-500">A preencher</span>
                    )}
                  </td>
                  <td className="px-2.5 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => onChange(itens.filter((i) => i.key !== item.key))}
                      className="font-semibold text-red-700 hover:underline"
                    >
                      Remover
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ConstrutorLotes({
  catalogo,
  lotes,
  onChange,
}: {
  catalogo: CatalogoContratacao;
  lotes: LoteDraft[];
  onChange: (next: LoteDraft[]) => void;
}) {
  function atualizarLote(key: string, patch: Partial<LoteDraft>) {
    onChange(lotes.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function adicionarLote() {
    onChange([...lotes, criarLoteVazio(lotes.length + 1)]);
  }

  function removerLote(key: string) {
    if (lotes.length <= 1) return;
    onChange(lotes.filter((l) => l.key !== key));
  }

  return (
    <div className="space-y-4">
      {lotes.map((lote, idx) => (
        <div
          key={lote.key}
          className="space-y-3 rounded-xl border border-violet-200 bg-white p-3.5 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <PorLoteBadge compacto />
              <span className="text-sm font-semibold text-slate-900">
                {lote.codigo || `Lote ${idx + 1}`}
              </span>
            </div>
            {lotes.length > 1 && (
              <button
                type="button"
                onClick={() => removerLote(lote.key)}
                className="text-xs font-semibold text-red-700 hover:underline"
              >
                Remover lote
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid content-start gap-1 text-sm font-medium text-slate-800">
              Código do lote *
              <input
                type="text"
                className={inputClass}
                value={lote.codigo}
                onChange={(e) => atualizarLote(lote.key, { codigo: e.target.value })}
                placeholder="Ex.: Lote 1"
                maxLength={120}
                required
              />
            </label>
            <label className="grid content-start gap-1 text-sm font-medium text-slate-800">
              Descrição / Regional (opcional)
              <input
                type="text"
                className={inputClass}
                value={lote.descricao}
                onChange={(e) => atualizarLote(lote.key, { descricao: e.target.value })}
                placeholder="Ex.: Regional São Luís"
                maxLength={1500}
              />
            </label>
          </div>

          <SeletorUnidadesLote
            catalogo={catalogo}
            unidades={lote.unidades}
            onChange={(unidades) => atualizarLote(lote.key, { unidades })}
          />

          <EditorItensLote
            itens={lote.itens}
            onChange={(itens) => atualizarLote(lote.key, { itens })}
          />
        </div>
      ))}

      <div>
        <button type="button" className={botaoSecundario} onClick={adicionarLote}>
          + Adicionar Lote
        </button>
      </div>
    </div>
  );
}
