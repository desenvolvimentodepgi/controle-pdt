"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { formatCurrencyBRL, formatDateBR } from "@/lib/format";
import { normalizeSearchPT } from "@/components/cadastro-unidades/types";
import { hojeSaoPaulo, labels } from "@/lib/contratos/domain";
import type { listarLinhasPdt } from "@/lib/contratos/consultas";

type Json = Record<string, unknown>;
export type LinhaCatalogo = Awaited<ReturnType<typeof listarLinhasPdt>>[number];
export const botao = "rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
export const botaoSecundario = "rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:border-slate-500 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
const inputClass = "min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-blue-600 focus:outline-2 focus:outline-blue-200";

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
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
}

export function Painel({ titulo, children, actions }: { titulo: string; children: ReactNode; actions?: ReactNode }) {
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
    : value === "FRACASSADA" ? "bg-red-100 text-red-900"
    : value === "PARCIAL" ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-800";
  return <span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold " + cores}>{rotulo ?? labels[value] ?? value}</span>;
}

export function Campo({
  name, label, type = "text", required = true, defaultValue, min, step, placeholder,
}: {
  name: string; label: string; type?: string; required?: boolean; defaultValue?: string | number;
  min?: number | string; step?: number; placeholder?: string;
}) {
  return (
    <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
      {label}
      <input className={inputClass} name={name} type={type} required={required} defaultValue={defaultValue}
        min={min} step={step} placeholder={placeholder} maxLength={type === "text" ? 1500 : undefined} />
    </label>
  );
}

export function Escolha({
  name, label, options, defaultValue, onChange,
}: {
  name: string; label: string; options: readonly string[]; defaultValue?: string; onChange?: (value: string) => void;
}) {
  return (
    <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
      {label}
      <select className={inputClass} name={name} required defaultValue={defaultValue}
        onChange={(event) => onChange?.(event.target.value)}>
        {options.map((option) => <option key={option} value={option}>{labels[option] ?? option}</option>)}
      </select>
    </label>
  );
}

export function CaixaErro({ erro }: { erro: string }) {
  return erro ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{erro}</p> : null;
}

export const getString = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
export const getNumber = (form: FormData, key: string) => getString(form, key) ? Number(getString(form, key)) : NaN;
export const dataLocal = (value: string | Date | null) => value ? formatDateBR(value) : "—";
export const textoLinha = (linha: LinhaCatalogo) =>
  [linha.unidade.nome, linha.codigoLinha, linha.descricao].filter(Boolean).join(" · ");

export function FormAcao({
  endpoint, montar, onSaved, label = "Salvar", cancelar, children,
}: {
  endpoint: string; montar: (values: FormData) => Json;
  onSaved: (id: string, result: Awaited<ReturnType<typeof salvarAcao>>) => void;
  label?: string; cancelar?: () => void; children?: ReactNode;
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
      <fieldset disabled={busy} className="space-y-3">{children}</fieldset>
      <CaixaErro erro={erro} />
      <div className="flex flex-wrap gap-2">
        <button className={botao} disabled={busy}>{busy ? "Salvando…" : label}</button>
        {cancelar && <button type="button" className={botaoSecundario} onClick={cancelar} disabled={busy}>Cancelar</button>}
      </div>
    </form>
  );
}

export function DateField({ name, label, prefill = false }: { name: string; label: string; prefill?: boolean }) {
  return <Campo name={name} label={label} type="date" defaultValue={prefill ? hojeSaoPaulo() : undefined} />;
}

export function IdentificacaoInstrumento() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Campo name="numero" label="Número do contrato" />
      <Campo name="fornecedor" label="Fornecedor" />
      <Campo name="cnpj" label="CNPJ" />
      <DateField name="assinatura" label="Data de assinatura" />
      <DateField name="inicioVigencia" label="Início da vigência" />
      <DateField name="fimVigencia" label="Fim da vigência" />
      <Campo name="valorGlobal" label="Valor global (R$)" type="number" min={0} step={0.01} />
    </div>
  );
}

export function instrumento(form: FormData) {
  return {
    numero: getString(form, "numero"), fornecedor: getString(form, "fornecedor"), cnpj: getString(form, "cnpj"),
    assinatura: getString(form, "assinatura"), inicioVigencia: getString(form, "inicioVigencia"),
    fimVigencia: getString(form, "fimVigencia"), valorGlobal: getNumber(form, "valorGlobal"),
  };
}

export function CustosLinha({ prefix, linha }: { prefix: string; linha: LinhaCatalogo }) {
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-2">
      <Campo name={prefix + "_qtd"} label="Quantidade" type="number" min={0.0001} step={0.0001} defaultValue={1} />
      <Campo name={prefix + "_valor"} label={linha.custeio === "REGULAR" ? "Valor unitário mensal (R$)" : "Valor unitário pontual (R$)"}
        type="number" min={0} step={0.01} />
    </div>
  );
}

export const custosLinha = (form: FormData, prefix: string, linha: LinhaCatalogo) => ({
  linhaId: linha.id, quantidade: getNumber(form, prefix + "_qtd"), valorUnitario: getNumber(form, prefix + "_valor"),
  base: linha.custeio === "REGULAR" ? "MENSAL" : "PONTUAL",
});

export function EscolherLinhas({ data, selected, onChange, single = false }: {
  data: LinhaCatalogo[]; selected: LinhaCatalogo[]; onChange: (data: LinhaCatalogo[]) => void; single?: boolean;
}) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => data.filter((l) => normalizeSearchPT(textoLinha(l)).includes(normalizeSearchPT(q)))
    .filter((l) => !selected.some(({ id }) => l.id === id)).slice(0, 16), [data, q, selected]);
  return (
    <div className="grid gap-2">
      <label className="grid gap-1.5 text-sm font-medium text-slate-800">
        Buscar linha do PDT
        <input className={inputClass} type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Unidade, código ou objeto" />
      </label>
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {selected.map((linha) => (
            <li key={linha.id}>
              <button type="button" className="rounded-md bg-blue-50 px-2 py-1 text-left text-xs font-medium text-blue-950 hover:bg-blue-100"
                onClick={() => onChange(selected.filter(({ id }) => id !== linha.id))}>
                {textoLinha(linha)} <span aria-label="remover">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="max-h-44 overflow-auto rounded-lg border border-slate-200 bg-white">
        {matches.length ? matches.map((linha) => (
          <button key={linha.id} type="button" className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm text-slate-800 last:border-b-0 hover:bg-blue-50"
            onClick={() => onChange(single ? [linha] : [...selected, linha])}>
            {textoLinha(linha)}
          </button>
        )) : <p className="px-3 py-2 text-sm text-slate-600">Nenhuma linha disponível para esta busca.</p>}
      </div>
    </div>
  );
}

export function Comparativo({ valor }: {
  valor: { base: string; aprovado: number; contratado: number; diferenca: number | null; percentual: number | null };
}) {
  const { base, aprovado, contratado, diferenca, percentual } = valor;
  const per = percentual === null ? "" : " (" + new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(Math.abs(percentual)) + "%)";
  const destaque = diferenca === null ? "Bases diferentes" : diferenca === 0 ? "Dentro do orçamento"
    : (diferenca < 0 ? "Economia de " : "Acima do PDT em ") + formatCurrencyBRL(Math.abs(diferenca)) + per;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
      <span>{labels[base]} · PDT <strong>{formatCurrencyBRL(aprovado)}</strong></span>
      <span>Custo contratado <strong>{formatCurrencyBRL(contratado)}</strong></span>
      <strong className={diferenca != null && diferenca < 0 ? "text-emerald-800" : diferenca != null && diferenca > 0 ? "text-red-800" : "text-slate-800"}>
        {destaque}
      </strong>
    </p>
  );
}
