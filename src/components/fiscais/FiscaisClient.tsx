"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Building2,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { normalizeSearchText } from "@/lib/text-normalize";
import type { UnidadeCatalogo } from "@/lib/contratos/consultas";
import type { FiscalRecord } from "@/lib/contratos/fiscais";

const SEDE_VALUE = "__SEDE_EMSERH__";

interface FiscaisClientProps {
  initialFiscais: FiscalRecord[];
  unidades: UnidadeCatalogo[];
}

interface FormState {
  nomeCompleto: string;
  matricula: string;
  cargo: string;
  unidadeKey: string;
  setorSede: string;
}

const EMPTY_FORM: FormState = {
  nomeCompleto: "",
  matricula: "",
  cargo: "",
  unidadeKey: "",
  setorSede: "",
};

export function FiscaisClient({ initialFiscais, unidades }: FiscaisClientProps) {
  const [fiscais, setFiscais] = useState<FiscalRecord[]>(initialFiscais);
  const [search, setSearch] = useState("");
  const [incluirInativos, setIncluirInativos] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FiscalRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [unidadeSearch, setUnidadeSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [feedback, setFeedback] = useState("");

  const filteredFiscais = useMemo(() => {
    const q = normalizeSearchText(search);
    return fiscais
      .filter((f) => (incluirInativos ? true : f.ativo))
      .filter((f) => {
        if (!q) return true;
        return (
          normalizeSearchText(f.nomeCompleto).includes(q) ||
          normalizeSearchText(f.matricula).includes(q) ||
          normalizeSearchText(f.cargo).includes(q) ||
          normalizeSearchText(f.unidadeNome).includes(q)
        );
      })
      .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"));
  }, [fiscais, search, incluirInativos]);

  const unidadesFiltradas = useMemo(() => {
    const q = normalizeSearchText(unidadeSearch);
    if (!q) return unidades;
    return unidades.filter(
      (u) =>
        normalizeSearchText(u.nome).includes(q) ||
        normalizeSearchText(u.categoria).includes(q)
    );
  }, [unidades, unidadeSearch]);

  const totalAtivos = useMemo(() => fiscais.filter((f) => f.ativo).length, [fiscais]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setUnidadeSearch("");
    setErro("");
    setModalOpen(true);
  }

  function openEdit(fiscal: FiscalRecord) {
    setEditing(fiscal);
    setForm({
      nomeCompleto: fiscal.nomeCompleto,
      matricula: fiscal.matricula,
      cargo: fiscal.cargo,
      unidadeKey: fiscal.sedeEmserh ? SEDE_VALUE : fiscal.unidadeId ?? "",
      setorSede: fiscal.setorSede ?? "",
    });
    setUnidadeSearch("");
    setErro("");
    setModalOpen(true);
  }

  function closeModal() {
    if (busy) return;
    setModalOpen(false);
    setEditing(null);
    setErro("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    setFeedback("");

    if (!form.unidadeKey) {
      setErro("Selecione uma Unidade ou Sede EMSERH.");
      return;
    }

    const isSede = form.unidadeKey === SEDE_VALUE;
    const payload = {
      nomeCompleto: form.nomeCompleto.trim(),
      matricula: form.matricula.trim(),
      cargo: form.cargo.trim(),
      sedeEmserh: isSede,
      unidadeId: isSede ? null : form.unidadeKey,
      setorSede: isSede ? form.setorSede.trim() || null : null,
    };

    setBusy(true);
    try {
      const url = editing ? `/api/fiscais/${editing.id}` : "/api/fiscais";
      const method = editing ? "PATCH" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => null)) as {
        fiscal?: FiscalRecord;
        error?: string;
      } | null;

      if (!response.ok || !result?.fiscal) {
        throw new Error(result?.error || "Não foi possível salvar o cadastro do fiscal.");
      }

      const saved = result.fiscal;
      setFiscais((prev) =>
        editing ? prev.map((f) => (f.id === saved.id ? saved : f)) : [...prev, saved]
      );
      setFeedback(
        editing
          ? `Cadastro de ${saved.nomeCompleto} atualizado com sucesso.`
          : `Fiscal ${saved.nomeCompleto} cadastrado com sucesso.`
      );
      setModalOpen(false);
      setEditing(null);
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAtivo(fiscal: FiscalRecord) {
    setTogglingId(fiscal.id);
    setFeedback("");
    try {
      const response = await fetch(`/api/fiscais/${fiscal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !fiscal.ativo }),
      });
      const result = (await response.json().catch(() => null)) as {
        fiscal?: FiscalRecord;
        error?: string;
      } | null;
      if (!response.ok || !result?.fiscal) {
        throw new Error(result?.error || "Não foi possível alterar o status do fiscal.");
      }
      const saved = result.fiscal;
      setFiscais((prev) => prev.map((f) => (f.id === saved.id ? saved : f)));
      setFeedback(
        saved.ativo
          ? `Fiscal ${saved.nomeCompleto} reativado.`
          : `Fiscal ${saved.nomeCompleto} inativado.`
      );
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setTogglingId(null);
    }
  }

  const unidadeSelecionadaNome =
    form.unidadeKey === SEDE_VALUE
      ? "Sede EMSERH"
      : unidades.find((u) => u.id === form.unidadeKey)?.nome ?? "";

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">
            Cadastro de Fiscal de Contrato
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cadastre os funcionários aptos a atuarem como Fiscal Técnico ou Fiscal Administrativo nos contratos.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
        >
          <Plus className="h-4 w-4" />
          <span>Cadastrar Fiscal</span>
        </button>
      </header>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {erro && !modalOpen && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {erro}
        </div>
      )}

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Funcionários cadastrados
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
              {totalAtivos} {totalAtivos === 1 ? "ativo" : "ativos"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[260px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, matrícula, cargo ou unidade..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Limpar busca"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={incluirInativos}
                onChange={(e) => setIncluirInativos(e.target.checked)}
              />
              <span>Incluir inativos</span>
            </label>
          </div>
        </div>

        {filteredFiscais.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
            {fiscais.length === 0
              ? 'Nenhum fiscal cadastrado ainda. Clique em "Cadastrar Fiscal" para começar.'
              : "Nenhum fiscal encontrado para os filtros informados."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5">Nome Completo</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Matrícula</th>
                  <th className="px-3 py-2.5">Cargo</th>
                  <th className="px-3 py-2.5">Unidade</th>
                  <th className="px-3 py-2.5 whitespace-nowrap text-center">Contratos</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-3.5 py-2.5 whitespace-nowrap text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFiscais.map((fiscal) => (
                  <tr
                    key={fiscal.id}
                    className={`hover:bg-slate-50/80 ${!fiscal.ativo ? "opacity-65 bg-slate-50/60" : ""}`}
                  >
                    <td className="px-3.5 py-3 font-semibold text-slate-900">
                      {fiscal.nomeCompleto}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {fiscal.matricula}
                    </td>
                    <td className="px-3 py-3 text-slate-700">{fiscal.cargo}</td>
                    <td className="px-3 py-3 text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        {fiscal.sedeEmserh && (
                          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-900">
                            Sede
                          </span>
                        )}
                        <span>{fiscal.unidadeNome}</span>
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center tabular-nums text-slate-700">
                      {fiscal.totalContratos}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {fiscal.ativo ? (
                        <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          Ativo
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                          Inativo
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(fiscal)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === fiscal.id}
                          onClick={() => void handleToggleAtivo(fiscal)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                            fiscal.ativo
                              ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                              : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
                          }`}
                        >
                          {fiscal.ativo ? (
                            <>
                              <UserX className="h-3 w-3" />
                              <span>Inativar</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3" />
                              <span>Reativar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Criar / Editar Fiscal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fiscal-modal-title"
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 id="fiscal-modal-title" className="text-lg font-bold text-slate-950">
                  {editing ? "Editar Fiscal de Contrato" : "Cadastrar Fiscal de Contrato"}
                </h2>
                <p className="text-xs text-slate-600">
                  Dados puxados automaticamente ao vincular o fiscal em um contrato.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Fechar modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <fieldset disabled={busy} className="space-y-4">
                <label className="grid gap-1.5 text-sm font-medium text-slate-800">
                  Nome Completo *
                  <input
                    type="text"
                    required
                    value={form.nomeCompleto}
                    onChange={(e) => setForm((f) => ({ ...f, nomeCompleto: e.target.value }))}
                    placeholder="Ex: Maria Silva Santos"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-sm font-medium text-slate-800">
                    Matrícula *
                    <input
                      type="text"
                      required
                      value={form.matricula}
                      onChange={(e) => setForm((f) => ({ ...f, matricula: e.target.value }))}
                      placeholder="Ex: 12345"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                    />
                  </label>

                  <label className="grid gap-1.5 text-sm font-medium text-slate-800">
                    Cargo *
                    <input
                      type="text"
                      required
                      value={form.cargo}
                      onChange={(e) => setForm((f) => ({ ...f, cargo: e.target.value }))}
                      placeholder="Ex: Analista de TI"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                    />
                  </label>
                </div>

                {/* Unidade Selector */}
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800">
                      <Building2 className="h-4 w-4 text-slate-500" />
                      Unidade *
                    </span>
                    {form.unidadeKey && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({ ...f, unidadeKey: "", setorSede: "" }))
                        }
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Trocar unidade
                      </button>
                    )}
                  </div>

                  {form.unidadeKey ? (
                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-sm font-semibold text-slate-900">
                      {unidadeSelecionadaNome}
                    </div>
                  ) : (
                    <>
                      <input
                        type="search"
                        value={unidadeSearch}
                        onChange={(e) => setUnidadeSearch(e.target.value)}
                        placeholder="Buscar unidade de saúde ou Sede EMSERH..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                      />
                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({ ...f, unidadeKey: SEDE_VALUE }))
                          }
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-indigo-50"
                        >
                          <span className="font-semibold text-indigo-900">Sede EMSERH</span>
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                            Sede Administrativa
                          </span>
                        </button>
                        {unidadesFiltradas.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                unidadeKey: u.id,
                                setorSede: "",
                              }))
                            }
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50"
                          >
                            <span>{u.nome}</span>
                            <span className="text-[11px] text-slate-500">{u.categoria}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {form.unidadeKey === SEDE_VALUE && (
                    <label className="mt-2 grid gap-1.5 text-xs font-medium text-slate-700">
                      Setor na Sede EMSERH (opcional)
                      <input
                        type="text"
                        value={form.setorSede}
                        onChange={(e) => setForm((f) => ({ ...f, setorSede: e.target.value }))}
                        placeholder="Ex: DEPGI, GTIC, Diretoria Administrativa..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                      />
                    </label>
                  )}
                </div>
              </fieldset>

              {erro && (
                <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
                  {erro}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={busy}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {busy ? "Salvando…" : editing ? "Salvar alterações" : "Cadastrar Fiscal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
