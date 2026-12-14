"use client";

import { useCallback, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckSquare,
  FilePlus2,
  FileText,
  Info,
  Lock,
  RefreshCw,
  Square,
} from "lucide-react";
import {
  CUSTEIO_LABELS,
  formatCurrencyBRL,
  formatDateBR,
  formatDateTimeBR,
} from "@/lib/format";
import { canStartRevision } from "@/lib/permissions";
import { useSessionUser } from "@/components/AppShell";
import { ContratoCombobox } from "@/components/revisao/ContratoCombobox";
import type { ContratoGrupo } from "@/components/revisao/types";

type CusteioFiltroImport = "TODOS" | "REGULAR" | "INVESTIMENTO";

function resolveInitialSelection(
  list: ContratoGrupo[],
  queryContrato: string,
  queryUnidadeId: string
): { contrato: string; unidades: string[] } {
  if (list.length === 0) return { contrato: "", unidades: [] };
  const contratoFromUnidade = queryUnidadeId
    ? list.find((c) => c.unidades.some((u) => u.id === queryUnidadeId))
    : undefined;
  const contratoFromParam = queryContrato
    ? list.find((c) => c.contratoGestao === queryContrato)
    : undefined;
  const initialGrupo = contratoFromUnidade ?? contratoFromParam ?? null;
  if (initialGrupo) {
    const unidades =
      queryUnidadeId && initialGrupo.unidades.some((u) => u.id === queryUnidadeId)
        ? [queryUnidadeId]
        : [];
    return { contrato: initialGrupo.contratoGestao, unidades };
  }
  if (list.length === 1) {
    return { contrato: list[0].contratoGestao, unidades: [] };
  }
  return { contrato: "", unidades: [] };
}

export interface NovaRevisaoClientProps {
  initialContratos: ContratoGrupo[];
  initialQueryContrato?: string;
  initialQueryUnidadeId?: string;
}

export function NovaRevisaoClient({
  initialContratos,
  initialQueryContrato = "",
  initialQueryUnidadeId = "",
}: NovaRevisaoClientProps) {
  const router = useRouter();
  const user = useSessionUser();
  const allowStart = canStartRevision(user);

  const initialSelection = useMemo(
    () =>
      resolveInitialSelection(
        initialContratos,
        initialQueryContrato,
        initialQueryUnidadeId
      ),
    [initialContratos, initialQueryContrato, initialQueryUnidadeId]
  );

  const [contratos, setContratos] = useState<ContratoGrupo[]>(initialContratos);
  const [loadingContratos, setLoadingContratos] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [contratoGestao, setContratoGestao] = useState(initialSelection.contrato);
  const [selectedUnidadeIds, setSelectedUnidadeIds] = useState<string[]>(
    initialSelection.unidades
  );
  const [tituloReferencia, setTituloReferencia] = useState("");
  const [processoSei, setProcessoSei] = useState("");
  const [aditivoAlvo, setAditivoAlvo] = useState("");
  const [dataChegada, setDataChegada] = useState("");
  const [prazoRespostaSei, setPrazoRespostaSei] = useState("");
  const [observacaoGeral, setObservacaoGeral] = useState("");

  const [prepopularLinhas, setPrepopularLinhas] = useState(true);
  const [custeioFiltro, setCusteioFiltro] =
    useState<CusteioFiltroImport>("TODOS");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadContratos = useCallback(async () => {
    setLoadingContratos(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/revisoes/contratos", {
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        contratos?: ContratoGrupo[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(
          payload.error || "Não foi possível carregar os contratos de gestão."
        );
      }

      const list = Array.isArray(payload.contratos) ? payload.contratos : [];
      setContratos(list);
      const next = resolveInitialSelection(
        list,
        initialQueryContrato,
        initialQueryUnidadeId
      );
      if (next.contrato) setContratoGestao(next.contrato);
      if (next.unidades.length > 0) setSelectedUnidadeIds(next.unidades);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Erro ao consultar contratos."
      );
    } finally {
      setLoadingContratos(false);
    }
  }, [initialQueryContrato, initialQueryUnidadeId]);

  const selectedGrupo = useMemo(
    () => contratos.find((c) => c.contratoGestao === contratoGestao) ?? null,
    [contratos, contratoGestao]
  );

  const selectedUnidadesList = useMemo(() => {
    if (!selectedGrupo) return [];
    const selectedSet = new Set(selectedUnidadeIds);
    return selectedGrupo.unidades.filter((u) => selectedSet.has(u.id));
  }, [selectedGrupo, selectedUnidadeIds]);

  const unidadesComContexto = useMemo(
    () =>
      selectedUnidadesList.filter(
        (u) =>
          (u.fatosRelevantes?.length ?? 0) > 0 ||
          (u.linhasComObservacao?.length ?? 0) > 0
      ),
    [selectedUnidadesList]
  );

  function handleContratoChange(nextContrato: string) {
    setContratoGestao(nextContrato);
    setSubmitError(null);
    const grupo = contratos.find((c) => c.contratoGestao === nextContrato);
    if (
      grupo &&
      initialQueryUnidadeId &&
      grupo.unidades.some((u) => u.id === initialQueryUnidadeId)
    ) {
      setSelectedUnidadeIds([initialQueryUnidadeId]);
    } else {
      setSelectedUnidadeIds([]);
    }
  }

  function toggleUnidade(id: string) {
    setSubmitError(null);
    setSelectedUnidadeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function selectAllUnidades() {
    if (!selectedGrupo) return;
    setSubmitError(null);
    setSelectedUnidadeIds(selectedGrupo.unidades.map((u) => u.id));
  }

  function clearUnidades() {
    setSelectedUnidadeIds([]);
  }

  const previewImportStats = useMemo(() => {
    if (!selectedGrupo) {
      return { linhasCount: 0, valorVigenteSum: 0 };
    }
    const selectedSet = new Set(selectedUnidadeIds);
    let linhasCount = 0;
    let valorVigenteSum = 0;
    for (const u of selectedGrupo.unidades) {
      if (!selectedSet.has(u.id)) continue;
      valorVigenteSum += u.valorTotalVigente;
      if (custeioFiltro === "REGULAR") {
        linhasCount += u.totalLinhasRegular;
      } else if (custeioFiltro === "INVESTIMENTO") {
        linhasCount += u.totalLinhasInvestimento;
      } else {
        linhasCount += u.totalLinhas;
      }
    }
    return { linhasCount, valorVigenteSum };
  }, [selectedGrupo, selectedUnidadeIds, custeioFiltro]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    if (!contratoGestao) {
      setSubmitError("Selecione o Contrato de Gestão da revisão.");
      return;
    }
    if (tituloReferencia.trim().length < 2) {
      setSubmitError("Informe o Título de Referência (ex.: REVISÃO 11-2026).");
      return;
    }
    if (!processoSei.trim()) {
      setSubmitError("Informe o número do Processo SEI.");
      return;
    }
    if (!aditivoAlvo.trim()) {
      setSubmitError("Informe o Aditivo Alvo (ex.: 13º Aditivo).");
      return;
    }
    if (prepopularLinhas && selectedUnidadeIds.length === 0) {
      setSubmitError(
        "Selecione pelo menos uma unidade para importar as linhas vigentes, ou desmarque a opção de importação inicial."
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/revisoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tituloReferencia: tituloReferencia.trim(),
          processoSei: processoSei.trim(),
          contratoGestao,
          aditivoAlvo: aditivoAlvo.trim(),
          dataChegada: dataChegada || null,
          prazoRespostaSei: prazoRespostaSei || null,
          observacaoGeral: observacaoGeral.trim() ? observacaoGeral.trim() : null,
          unidadeIds: selectedUnidadeIds,
          prepopularLinhas,
          custeioFiltro: prepopularLinhas ? custeioFiltro : "TODOS",
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        revisao?: { id: string };
        error?: string;
      };
      if (!response.ok || !payload.revisao?.id) {
        throw new Error(payload.error || "Não foi possível criar a revisão.");
      }

      router.push(`/revisoes/${payload.revisao.id}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Erro ao salvar nova revisão."
      );
      setSubmitting(false);
    }
  }

  if (!allowStart) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="rounded-xl border border-amber-200 bg-white p-6 sm:p-8 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <Lock className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900">
              Acesso restrito para iniciar revisões
            </h1>
            <p className="text-sm text-slate-600">
              A abertura de novas revisões de PDT é permitida apenas para Analistas Administrativos e Diretores.
            </p>
          </div>
          <div>
            <Link
              href="/revisoes"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar para Revisões
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/revisoes"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para Revisões
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Nova Revisão de PDT
          </h1>
          <p className="text-sm text-slate-600">
            Inicie um processo de revisão para um Contrato de Gestão e selecione as unidades envolvidas.
          </p>
        </div>
      </div>

      {loadError ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadContratos()}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </button>
        </div>
      ) : null}

      {loadingContratos ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
          Carregando contratos de gestão e unidades ativas...
        </div>
      ) : contratos.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-3">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Building2 className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Nenhum contrato de gestão com unidades ativas encontrado
          </p>
          <p className="text-xs text-slate-500">
            Cadastre pelo menos uma unidade ativa no Plano de Trabalho antes de abrir uma revisão.
          </p>
          <Link
            href="/unidades"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Ir para Plano de Trabalho
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Bloco 1: Contrato e Identificação */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                1. Identificação do Processo de Revisão
              </h2>
              <p className="text-xs text-slate-500">
                Informe o Contrato de Gestão, processo SEI de referência e o aditivo alvo da alteração.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label
                  htmlFor="nova-contrato"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Contrato de Gestão <span className="text-rose-600">*</span>
                </label>
                <ContratoCombobox
                  id="nova-contrato"
                  contratos={contratos}
                  value={contratoGestao}
                  onChange={handleContratoChange}
                  disabled={submitting}
                />
                {selectedGrupo && selectedGrupo.aditivosAtuais.length > 0 ? (
                  <p className="text-xs text-slate-500">
                    Aditivos atuais nas unidades deste contrato:{" "}
                    <span className="font-semibold text-slate-700">
                      {selectedGrupo.aditivosAtuais.join(", ")}
                    </span>
                  </p>
                ) : null}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="nova-titulo"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Título de Referência <span className="text-rose-600">*</span>
                </label>
                <input
                  id="nova-titulo"
                  type="text"
                  required
                  value={tituloReferencia}
                  onChange={(e) => setTituloReferencia(e.target.value)}
                  placeholder="Ex.: REVISÃO 11-2026"
                  disabled={submitting}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="nova-sei"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Processo SEI <span className="text-rose-600">*</span>
                </label>
                <input
                  id="nova-sei"
                  type="text"
                  required
                  value={processoSei}
                  onChange={(e) => setProcessoSei(e.target.value)}
                  placeholder="Ex.: 00000-00000000/2026-00"
                  disabled={submitting}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="nova-aditivo"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Aditivo Alvo <span className="text-rose-600">*</span>
                </label>
                <input
                  id="nova-aditivo"
                  type="text"
                  required
                  value={aditivoAlvo}
                  onChange={(e) => setAditivoAlvo(e.target.value)}
                  placeholder="Ex.: 13º Aditivo"
                  disabled={submitting}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="nova-chegada"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Data de Recebimento (SEI) (opcional)
                </label>
                <input
                  id="nova-chegada"
                  type="date"
                  value={dataChegada}
                  onChange={(e) => setDataChegada(e.target.value)}
                  disabled={submitting}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="nova-prazo-sei"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Prazo de Resposta (SEI) (opcional)
                </label>
                <input
                  id="nova-prazo-sei"
                  type="date"
                  value={prazoRespostaSei}
                  onChange={(e) => setPrazoRespostaSei(e.target.value)}
                  disabled={submitting}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  htmlFor="nova-obs"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Observação Geral (opcional)
                </label>
                <textarea
                  id="nova-obs"
                  rows={3}
                  value={observacaoGeral}
                  onChange={(e) => setObservacaoGeral(e.target.value)}
                  placeholder="Contexto da solicitação, ofício de origem ou observações iniciais..."
                  disabled={submitting}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>
            </div>
          </section>

          {/* Bloco 2: Unidades Multi-Unidade e Importação */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  2. Unidades Envolvidas e Base Inicial
                </h2>
                <p className="text-xs text-slate-500">
                  Selecione as unidades deste contrato que farão parte da revisão.
                </p>
              </div>

              {selectedGrupo ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllUnidades}
                    disabled={submitting}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <CheckSquare className="h-3.5 w-3.5 text-blue-700" />
                    Selecionar todas
                  </button>
                  <button
                    type="button"
                    onClick={clearUnidades}
                    disabled={submitting || selectedUnidadeIds.length === 0}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Limpar
                  </button>
                </div>
              ) : null}
            </div>

            {!selectedGrupo ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Selecione um Contrato de Gestão acima para visualizar suas unidades ativas.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedGrupo.unidades.map((u) => {
                    const checked = selectedUnidadeIds.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                          checked
                            ? "border-blue-400 bg-blue-50/50 ring-1 ring-blue-200"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleUnidade(u.id)}
                          disabled={submitting}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="font-semibold text-sm text-slate-900 leading-snug">
                            {u.nome}
                          </div>
                          <div className="text-xs text-slate-500">
                            {u.categoria} · {u.aditivoAtual} · Vigência{" "}
                            {formatDateBR(u.vigenciaContratoGestao)}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs tabular-nums">
                            <span className="text-slate-600">
                              {u.totalLinhas} linhas ({u.totalLinhasRegular} reg. /{" "}
                              {u.totalLinhasInvestimento} inv.)
                            </span>
                            <span className="font-bold text-slate-900">
                              {formatCurrencyBRL(u.valorTotalVigente)}
                            </span>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prepopularLinhas}
                      onChange={(e) => setPrepopularLinhas(e.target.checked)}
                      disabled={submitting}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900">
                        Já importar as linhas vigentes atuais das unidades selecionadas como base da revisão
                      </div>
                      <p className="text-xs text-slate-600">
                        Cria os itens iniciais vinculados às linhas atuais do PDT (marcados como &ldquo;Manter&rdquo; com o valor vigente), prontos para edição na próxima tela.
                      </p>
                    </div>
                  </label>

                  {prepopularLinhas ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200 pt-3 pl-6">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700">
                          Filtrar linhas a importar:
                        </span>
                        {(
                          [
                            { value: "TODOS", label: "Todos" },
                            { value: "REGULAR", label: CUSTEIO_LABELS.REGULAR },
                            { value: "INVESTIMENTO", label: CUSTEIO_LABELS.INVESTIMENTO },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setCusteioFiltro(opt.value)}
                            disabled={submitting}
                            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                              custeioFiltro === opt.value
                                ? "border-blue-700 bg-blue-700 text-white"
                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="text-xs font-medium text-slate-700 tabular-nums">
                        {selectedUnidadeIds.length === 0 ? (
                          <span className="text-amber-700">
                            Nenhuma unidade selecionada
                          </span>
                        ) : (
                          <span>
                            <strong>{previewImportStats.linhasCount}</strong> linha(s) serão importadas ({selectedUnidadeIds.length} unidade(s))
                          </span>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>

                {selectedUnidadesList.length > 0 && unidadesComContexto.length > 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-bold text-amber-950">
                          Fatos Relevantes e Observações das Unidades Selecionadas
                        </h3>
                        <p className="text-xs text-amber-900/90">
                          Considere estes registros históricos e observações operacionais das linhas antes de finalizar a abertura da revisão.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {unidadesComContexto.map((u) => (
                        <div
                          key={u.id}
                          className="rounded-lg border border-amber-200 bg-white p-3.5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                            <span className="text-xs sm:text-sm font-bold text-slate-900">
                              {u.nome}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {u.fatosRelevantes.length > 0 ? (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                                  {u.fatosRelevantes.length}{" "}
                                  {u.fatosRelevantes.length === 1
                                    ? "fato relevante"
                                    : "fatos relevantes"}
                                </span>
                              ) : null}
                              {u.linhasComObservacao.length > 0 ? (
                                <span className="rounded-full bg-blue-50 px-2 py-0.5 font-semibold text-blue-800">
                                  {u.linhasComObservacao.length}{" "}
                                  {u.linhasComObservacao.length === 1
                                    ? "linha com observação"
                                    : "linhas com observação"}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          {u.fatosRelevantes.length > 0 ? (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                                Fatos Relevantes
                              </div>
                              <ul className="space-y-1.5">
                                {u.fatosRelevantes.map((fato) => (
                                  <li
                                    key={fato.id}
                                    className="rounded-md border border-amber-100 bg-amber-50/50 px-2.5 py-2 text-xs text-slate-800"
                                  >
                                    <p className="leading-relaxed">{fato.descricao}</p>
                                    <p className="mt-1 text-[11px] text-slate-500">
                                      Registrado por <strong>{fato.userName}</strong> em{" "}
                                      {formatDateTimeBR(fato.createdAt)}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}

                          {u.linhasComObservacao.length > 0 ? (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                                Linhas com Observação
                              </div>
                              <ul className="space-y-1.5">
                                {u.linhasComObservacao.map((linha) => (
                                  <li
                                    key={linha.id}
                                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-800"
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                                      <FileText className="h-3.5 w-3.5 text-slate-500" />
                                      {linha.codigoLinha ? (
                                        <span className="font-mono text-blue-800">
                                          #{linha.codigoLinha}
                                        </span>
                                      ) : null}
                                      <span>{linha.descricao}</span>
                                    </div>
                                    <p className="mt-1 text-slate-700">
                                      <span className="font-semibold">Obs.: </span>
                                      {linha.observacao}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </section>

          {submitError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{submitError}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <Link
              href="/revisoes"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </Link>
            <button
              type="submit"
              disabled={submitting || !contratoGestao}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>{submitting ? "Criando revisão..." : "Criar Revisão"}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
