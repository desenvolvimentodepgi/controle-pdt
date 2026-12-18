"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { normalizeSearchPT } from "@/components/cadastro-unidades/types";
import {
  ordenarFiscaisContrato,
  TIPO_FISCAL_LABELS,
  tiposFiscal,
  type FiscalRecord,
  type TipoFiscal,
} from "@/lib/contratos/constants";
import { botaoSecundario, inputClass, jsonApi } from "./FormFields";

export interface FiscalSelecionadoDraft {
  fiscalId: string;
  tipo: TipoFiscal;
  nomeCompleto: string;
  matricula: string;
  cargo: string;
  unidadeNome: string;
}

interface SeletorFiscaisContratoProps {
  fiscaisDisponiveis: FiscalRecord[];
  value: FiscalSelecionadoDraft[];
  onChange: (next: FiscalSelecionadoDraft[]) => void;
  onRefreshFiscais?: (novos: FiscalRecord[]) => void;
}

export function SeletorFiscaisContrato({
  fiscaisDisponiveis,
  value,
  onChange,
  onRefreshFiscais,
}: SeletorFiscaisContratoProps) {
  const [listaLocal, setListaLocal] = useState<FiscalRecord[]>(fiscaisDisponiveis);
  const [busca, setBusca] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [fiscalIdAtual, setFiscalIdAtual] = useState("");
  const [tipoAtual, setTipoAtual] = useState<TipoFiscal>("FISCAL_ADMINISTRATIVO");
  const [erroLocal, setErroLocal] = useState("");
  const [reloading, setReloading] = useState(false);
  const comboboxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const disponiveis =
    listaLocal.length >= fiscaisDisponiveis.length ? listaLocal : fiscaisDisponiveis;

  const selecionadosIds = useMemo(() => new Set(value.map((v) => v.fiscalId)), [value]);

  const filtrados = useMemo(() => {
    const q = normalizeSearchPT(busca);
    return disponiveis.filter((f) => {
      if (!f.ativo) return false;
      if (selecionadosIds.has(f.id)) return false;
      if (!q) return true;
      return (
        normalizeSearchPT(f.nomeCompleto).includes(q) ||
        normalizeSearchPT(f.matricula).includes(q) ||
        normalizeSearchPT(f.cargo).includes(q) ||
        normalizeSearchPT(f.unidadeNome).includes(q)
      );
    });
  }, [disponiveis, busca, selecionadosIds]);

  const fiscalEscolhido = useMemo(
    () => disponiveis.find((f) => f.id === fiscalIdAtual) ?? null,
    [disponiveis, fiscalIdAtual]
  );

  const ordenados = useMemo(() => ordenarFiscaisContrato(value), [value]);
  const qtdAdmin = value.filter((f) => f.tipo === "FISCAL_ADMINISTRATIVO").length;
  const qtdTecnico = value.filter((f) => f.tipo === "FISCAL_TECNICO").length;

  async function recarregarLista() {
    setReloading(true);
    setErroLocal("");
    try {
      const data = await jsonApi<{ rows: FiscalRecord[] }>("/api/fiscais");
      setListaLocal(data.rows);
      onRefreshFiscais?.(data.rows);
    } catch (error) {
      setErroLocal((error as Error).message);
    } finally {
      setReloading(false);
    }
  }

  function selecionarFuncionario(fiscal: FiscalRecord) {
    setFiscalIdAtual(fiscal.id);
    setBusca(fiscal.nomeCompleto);
    setDropdownOpen(false);
    setErroLocal("");
  }

  function limparEscolha() {
    setFiscalIdAtual("");
    setBusca("");
    setDropdownOpen(true);
  }

  function adicionarFiscal() {
    setErroLocal("");
    if (!fiscalEscolhido) {
      setErroLocal("Selecione um funcionário cadastrado antes de adicionar.");
      return;
    }
    if (selecionadosIds.has(fiscalEscolhido.id)) {
      setErroLocal("Este funcionário já foi adicionado como fiscal neste contrato.");
      return;
    }
    const novo: FiscalSelecionadoDraft = {
      fiscalId: fiscalEscolhido.id,
      tipo: tipoAtual,
      nomeCompleto: fiscalEscolhido.nomeCompleto,
      matricula: fiscalEscolhido.matricula,
      cargo: fiscalEscolhido.cargo,
      unidadeNome: fiscalEscolhido.unidadeNome,
    };
    onChange(ordenarFiscaisContrato([...value, novo]));
    setFiscalIdAtual("");
    setBusca("");
    setDropdownOpen(false);
    if (tipoAtual === "FISCAL_ADMINISTRATIVO" && qtdTecnico === 0) {
      setTipoAtual("FISCAL_TECNICO");
    } else if (tipoAtual === "FISCAL_TECNICO" && qtdAdmin === 0) {
      setTipoAtual("FISCAL_ADMINISTRATIVO");
    }
  }

  function removerFiscal(fiscalId: string) {
    onChange(value.filter((f) => f.fiscalId !== fiscalId));
  }

  function alterarTipo(fiscalId: string, novoTipo: TipoFiscal) {
    onChange(
      ordenarFiscaisContrato(
        value.map((f) => (f.fiscalId === fiscalId ? { ...f, tipo: novoTipo } : f))
      )
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <UserCheck className="h-4 w-4 text-slate-700" />
            <span>Fiscais de Contrato *</span>
          </h3>
          <p className="text-xs text-slate-600">
            Obrigatório informar pelo menos 1 Fiscal Administrativo e 1 Fiscal Técnico. Clique no
            campo abaixo para pesquisar e selecionar o funcionário.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void recarregarLista()}
            disabled={reloading}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            title="Recarregar lista de fiscais cadastrados"
          >
            <RefreshCw className={`h-3 w-3 ${reloading ? "animate-spin" : ""}`} />
            <span>Atualizar lista</span>
          </button>
          <Link
            href="/fiscais"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100"
          >
            <Plus className="h-3 w-3" />
            <span>Cadastrar novo fiscal</span>
          </Link>
        </div>
      </div>

      {/* Checklist de obrigatoriedade */}
      <div className="flex flex-wrap gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${
            qtdAdmin >= 1
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {qtdAdmin >= 1 ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5" />
          )}
          Fiscal Administrativo: {qtdAdmin} {qtdAdmin === 0 ? "(obrigatório ≥ 1)" : ""}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${
            qtdTecnico >= 1
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {qtdTecnico >= 1 ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5" />
          )}
          Fiscal Técnico: {qtdTecnico} {qtdTecnico === 0 ? "(obrigatório ≥ 1)" : ""}
        </span>
      </div>

      {/* Campo compacto com dropdown dinâmico ao clicar */}
      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
        <div className="grid gap-3 sm:grid-cols-12 items-end">
          <div className="sm:col-span-6 space-y-1.5" ref={comboboxRef}>
            <span className="block text-xs font-semibold text-slate-700">
              1. Funcionário (clique para pesquisar)
            </span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                role="combobox"
                value={busca}
                onFocus={() => setDropdownOpen(true)}
                onClick={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setFiscalIdAtual("");
                  setDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setDropdownOpen(false);
                }}
                placeholder="Clique ou digite nome, matrícula, cargo ou unidade..."
                aria-expanded={dropdownOpen}
                aria-controls="fiscais-combobox-list"
                aria-autocomplete="list"
                className={`${inputClass} pl-8 pr-14`}
              />
              <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                {(busca || fiscalIdAtual) && (
                  <button
                    type="button"
                    onClick={limparEscolha}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Limpar seleção"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDropdownOpen((o) => !o)}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                  aria-label="Abrir lista de funcionários"
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${dropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>
              </div>

              {dropdownOpen && (
                <div
                  id="fiscais-combobox-list"
                  role="listbox"
                  className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white shadow-lg"
                >
                  {disponiveis.length === 0 ? (
                    <p className="px-3 py-2.5 text-xs text-amber-800">
                      Nenhum fiscal cadastrado ainda. Clique em &ldquo;Cadastrar novo fiscal&rdquo; e
                      depois em &ldquo;Atualizar lista&rdquo;.
                    </p>
                  ) : filtrados.length === 0 ? (
                    <p className="px-3 py-2.5 text-xs text-slate-500">
                      Nenhum funcionário disponível encontrado para &ldquo;{busca}&rdquo;.
                    </p>
                  ) : (
                    filtrados.slice(0, 50).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => selecionarFuncionario(f)}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-blue-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{f.nomeCompleto}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            Mat. {f.matricula} · {f.cargo} · {f.unidadeNome}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] font-semibold text-blue-700">
                          Selecionar
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="sm:col-span-3">
            <label className="grid content-start gap-1.5 text-xs font-semibold text-slate-700">
              2. Tipo de Fiscalização *
              <select
                value={tipoAtual}
                onChange={(e) => setTipoAtual(e.target.value as TipoFiscal)}
                className={inputClass}
              >
                {tiposFiscal.map((t) => (
                  <option key={t} value={t}>
                    {TIPO_FISCAL_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={adicionarFiscal}
              disabled={!fiscalEscolhido}
              className={`${botaoSecundario} w-full inline-flex items-center justify-center gap-1.5`}
            >
              <Plus className="h-4 w-4" />
              <span>Adicionar</span>
            </button>
          </div>
        </div>

        {/* Preview dos 4 campos puxados automaticamente */}
        {fiscalEscolhido && (
          <div className="grid gap-2 rounded-md border border-blue-200 bg-blue-50/50 p-2.5 text-xs sm:grid-cols-4">
            <div>
              <span className="block text-[10px] uppercase text-slate-500">Nome Completo</span>
              <strong className="text-slate-900">{fiscalEscolhido.nomeCompleto}</strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-slate-500">Matrícula</span>
              <strong className="font-mono text-slate-900">{fiscalEscolhido.matricula}</strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-slate-500">Cargo</span>
              <strong className="text-slate-900">{fiscalEscolhido.cargo}</strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-slate-500">Unidade</span>
              <strong className="text-slate-900">{fiscalEscolhido.unidadeNome}</strong>
            </div>
          </div>
        )}

        {erroLocal && (
          <p role="alert" className="rounded-md bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800">
            {erroLocal}
          </p>
        )}
      </div>

      {/* Tabela de Fiscais adicionados (Fiscal Administrativo A-Z, depois Fiscal Técnico A-Z) */}
      {ordenados.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Nome Completo</th>
                <th className="px-3 py-2">Matrícula</th>
                <th className="px-3 py-2">Cargo</th>
                <th className="px-3 py-2">Unidade</th>
                <th className="px-3 py-2 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordenados.map((f) => (
                <tr key={f.fiscalId} className="align-middle">
                  <td className="px-3 py-2 whitespace-nowrap">
                    <select
                      aria-label={`Tipo de fiscal de ${f.nomeCompleto}`}
                      value={f.tipo}
                      onChange={(e) => alterarTipo(f.fiscalId, e.target.value as TipoFiscal)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                    >
                      {tiposFiscal.map((t) => (
                        <option key={t} value={t}>
                          {TIPO_FISCAL_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-900">{f.nomeCompleto}</td>
                  <td className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap">
                    {f.matricula}
                  </td>
                  <td className="px-3 py-2 text-slate-700">{f.cargo}</td>
                  <td className="px-3 py-2 text-slate-700">{f.unidadeNome}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => removerFiscal(f.fiscalId)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      title="Remover fiscal"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remover</span>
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
