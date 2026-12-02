"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CalendarPlus,
  CheckCircle2,
  GitCompare,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  CUSTEIO_LABELS,
  RESULTADO_RETORNO_LABELS,
  STATUS_REVISAO_LABELS,
  formatCurrencyBRL,
  formatDateBR,
  formatDateInputISO,
  formatQuantityBR,
  parseCurrencyBRL,
  parseDateBR,
  roundCurrency,
} from "@/lib/format";
import {
  ALTERACAO_SOLICITADA_OPCOES,
  CUSTEIOS,
  RESULTADO_RETORNO,
  type Custeio,
  type ResultadoRetorno,
  formatAlteracoesSolicitadas,
  hasExclusaoAlteracao,
  parseAlteracoesSolicitadas,
} from "@/types/domain";
import {
  type ConclusaoResumo,
  type ItemRevisaoDetalhe,
  type RevisaoCabecalho,
  type UnidadeDoContrato,
  type UnidadeImpactadaOption,
  computeConclusaoPreview,
  formatCurrencyInputBR,
} from "./types";

function todayInputISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addOneYearToDateInput(rawDate: string | null | undefined): string {
  const base = parseDateBR(rawDate);
  if (!base) {
    const now = new Date();
    const y = now.getFullYear() + 1;
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const year = base.getUTCFullYear() + 1;
  const month = base.getUTCMonth();
  const day = base.getUTCDate();
  const next = new Date(Date.UTC(year, month, day, 12, 0, 0, 0));
  if (next.getUTCMonth() !== month) {
    return formatDateInputISO(new Date(Date.UTC(year, month + 1, 0, 12, 0, 0, 0)));
  }
  return formatDateInputISO(next);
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

// ============================================================
// 1. Enviar (Travar Solicitação) Modal
// ============================================================

export interface EnviarRevisaoModalProps {
  open: boolean;
  revisao: RevisaoCabecalho;
  totalItens: number;
  unidadesCount: number;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function EnviarRevisaoModal({
  open,
  revisao,
  totalItens,
  unidadesCount,
  onClose,
  onSuccess,
}: EnviarRevisaoModalProps) {
  const isDevolvida = revisao.statusRevisao === "DEVOLVIDA_SETOR";
  const [dataEnvio, setDataEnvio] = useState(todayInputISO());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const initialDate = isDevolvida
        ? formatDateInputISO(revisao.dataRetornoCorrecao)
        : formatDateInputISO(revisao.dataEnvio);
      setDataEnvio(initialDate || todayInputISO());
      setError(null);
    }
  }, [open, isDevolvida, revisao.dataEnvio, revisao.dataRetornoCorrecao]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/revisoes/${revisao.id}/enviar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataEnvio: dataEnvio || null }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível finalizar o envio da revisão.");
      }
      await onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao finalizar envio.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enviar-modal-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 id="enviar-modal-title" className="text-base font-bold text-slate-900">
                {isDevolvida
                  ? "Reenviar Correção (Travar Solicitação)"
                  : "Finalizar Envio (Travar Solicitação)"}
              </h2>
              <p className="text-xs text-slate-500">{revisao.tituloReferencia}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
            <p>
              Ao confirmar, os{" "}
              <strong className="text-slate-900">
                {totalItens} {totalItens === 1 ? "item" : "itens"}
              </strong>{" "}
              ({unidadesCount} {unidadesCount === 1 ? "unidade" : "unidades"}) serão travados para edição comum e o status passará para{" "}
              <strong className="text-slate-900">Aguardando Resposta</strong>.
            </p>
            <p className="text-slate-500">
              Após o envio, somente o Analista Administrativo poderá realizar correções pós-finalização ou devolver para o setor com motivo registrado.
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="enviar-data"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              {isDevolvida ? "Data de Retorno da Correção" : "Data de Retorno da GTIC"}
            </label>
            <input
              id="enviar-data"
              type="date"
              value={dataEnvio}
              onChange={(e) => setDataEnvio(e.target.value)}
              disabled={loading}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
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
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
            >
              {loading
                ? "Enviando..."
                : isDevolvida
                  ? "Confirmar Reenvio da Correção"
                  : "Confirmar e Travar Envio"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// 1b. Enviar para GCG Modal
// ============================================================

export interface EnviarGcgModalProps {
  open: boolean;
  revisao: RevisaoCabecalho;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function EnviarGcgModal({
  open,
  revisao,
  onClose,
  onSuccess,
}: EnviarGcgModalProps) {
  const [dataEnvioGcg, setDataEnvioGcg] = useState(todayInputISO());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDataEnvioGcg(formatDateInputISO(revisao.dataEnvioGcg) || todayInputISO());
      setError(null);
    }
  }, [open, revisao.dataEnvioGcg]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/revisoes/${revisao.id}/enviar-gcg`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataEnvioGcg: dataEnvioGcg || null }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível registrar o envio para a GCG.");
      }
      await onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao registrar envio para GCG.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enviar-gcg-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h2 id="enviar-gcg-title" className="text-base font-bold text-slate-900">
                Enviar para GCG
              </h2>
              <p className="text-xs text-slate-500">{revisao.tituloReferencia}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1.5">
            <p>
              Ao confirmar o <strong className="text-slate-900">Envio para GCG</strong>, o processo segue para análise da assinatura do contrato e será habilitada a etapa de{" "}
              <strong className="text-slate-900">Retorno Contrato Assinado (Iniciar Comparação)</strong>.
            </p>
            <p className="text-slate-500">
              Após o envio para a GCG, não será mais possível devolver esta revisão para o setor.
            </p>
            {revisao.prazoRespostaSei ? (
              <p className="text-slate-700 font-medium pt-0.5">
                Prazo de Resposta (SEI):{" "}
                <strong className="text-slate-900 tabular-nums">
                  {formatDateBR(revisao.prazoRespostaSei)}
                </strong>
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="enviar-gcg-data"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Data de Envio para GCG
            </label>
            <input
              id="enviar-gcg-data"
              type="date"
              value={dataEnvioGcg}
              onChange={(e) => setDataEnvioGcg(e.target.value)}
              disabled={loading}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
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
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-50"
            >
              {loading ? "Registrando..." : "Confirmar Envio para GCG"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// 2. Iniciar Comparação Modal
// ============================================================

export interface IniciarComparacaoModalProps {
  open: boolean;
  revisao: RevisaoCabecalho;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function IniciarComparacaoModal({
  open,
  revisao,
  onClose,
  onSuccess,
}: IniciarComparacaoModalProps) {
  const [dataRetorno, setDataRetorno] = useState(todayInputISO());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDataRetorno(formatDateInputISO(revisao.dataRetorno) || todayInputISO());
      setError(null);
    }
  }, [open, revisao.dataRetorno]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/revisoes/${revisao.id}/iniciar-comparacao`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataRetorno: dataRetorno || null }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível iniciar a comparação.");
      }
      await onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao iniciar comparação.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iniciar-comp-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <GitCompare className="h-5 w-5" />
            </div>
            <div>
              <h2 id="iniciar-comp-title" className="text-base font-bold text-slate-900">
                Retorno Contrato Assinado (Iniciar Comparação)
              </h2>
              <p className="text-xs text-slate-500">{revisao.tituloReferencia}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            A revisão passará para a etapa <strong className="text-slate-900">Em Comparação</strong>, liberando o registro do resultado aprovado (integral, parcial ou negado) e notas de questionamento para cada item, mantendo os valores originalmente solicitados travados.
          </p>

          <div className="space-y-1">
            <label
              htmlFor="retorno-data"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Data do Retorno Contrato Assinado
            </label>
            <input
              id="retorno-data"
              type="date"
              value={dataRetorno}
              onChange={(e) => setDataRetorno(e.target.value)}
              disabled={loading}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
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
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
            >
              {loading ? "Iniciando..." : "Iniciar Comparação"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// 3. Concluir e Aplicar ao PDT Modal
// ============================================================

export interface ConcluirRevisaoModalProps {
  open: boolean;
  revisao: RevisaoCabecalho;
  itens: ItemRevisaoDetalhe[];
  unidadesImpactadas?: UnidadeImpactadaOption[];
  onClose: () => void;
  onConfirm?: (params: {
    atualizarAditivoUnidades: boolean;
    novaVigencia: string | null;
  }) => Promise<ConclusaoResumo | void> | ConclusaoResumo | void;
  onConcluded?: (resumo: ConclusaoResumo) => Promise<void> | void;
}

export function ConcluirRevisaoModal({
  open,
  revisao,
  itens,
  unidadesImpactadas,
  onClose,
  onConfirm,
  onConcluded,
}: ConcluirRevisaoModalProps) {
  const [atualizarAditivoUnidades, setAtualizarAditivoUnidades] = useState(true);
  const [novaVigencia, setNovaVigencia] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => computeConclusaoPreview(itens), [itens]);
  const unidadesResolved = useMemo(
    () =>
      unidadesImpactadas && unidadesImpactadas.length > 0
        ? unidadesImpactadas
        : preview.unidadesImpactadas,
    [unidadesImpactadas, preview.unidadesImpactadas]
  );

  const primeiraUnidadeVigencia = unidadesResolved[0]?.vigenciaContratoGestao;

  useEffect(() => {
    if (open) {
      setAtualizarAditivoUnidades(true);
      setNovaVigencia("");
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  function handleAddOneYear() {
    setNovaVigencia(addOneYearToDateInput(primeiraUnidadeVigencia));
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payloadBody = {
        atualizarAditivoUnidades,
        novaVigencia: novaVigencia.trim() ? novaVigencia.trim() : null,
      };

      if (onConfirm) {
        const resumo = await onConfirm(payloadBody);
        if (resumo && onConcluded) {
          await onConcluded(resumo);
        }
        onClose();
      } else {
        const response = await fetch(`/api/revisoes/${revisao.id}/concluir`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payloadBody),
        });
        const payload = (await response.json().catch(() => ({}))) as {
          resumo?: ConclusaoResumo;
          error?: string;
        };
        if (!response.ok || !payload.resumo) {
          throw new Error(payload.error || "Não foi possível concluir a revisão.");
        }
        if (onConcluded) {
          await onConcluded(payload.resumo);
        }
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao concluir revisão.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="concluir-modal-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 id="concluir-modal-title" className="text-base font-bold text-slate-900">
                Concluir e Aplicar ao PDT
              </h2>
              <p className="text-xs text-slate-500">
                Consolidação final de {revisao.tituloReferencia}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4 px-5 py-4">
          <p className="text-sm text-slate-600">
            Um backup automático de segurança será gerado antes de aplicar os resultados aprovados nas linhas vigentes do Plano de Trabalho:
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center tabular-nums">
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-2.5">
              <div className="text-xl font-bold text-blue-900">{preview.atualizadas}</div>
              <div className="text-[11px] font-medium text-blue-800">Atualizadas</div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
              <div className="text-xl font-bold text-emerald-900">{preview.incluidas}</div>
              <div className="text-[11px] font-medium text-emerald-800">Incluídas</div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5">
              <div className="text-xl font-bold text-amber-900">{preview.excluidas}</div>
              <div className="text-[11px] font-medium text-amber-800">Arquivadas / Excl.</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-xl font-bold text-slate-800">{preview.negadas}</div>
              <div className="text-[11px] font-medium text-slate-600">Negadas</div>
            </div>
          </div>

          {unidadesResolved.length > 0 ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={atualizarAditivoUnidades}
                  onChange={(e) => setAtualizarAditivoUnidades(e.target.checked)}
                  disabled={loading}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                />
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-slate-900">
                    Atualizar o Aditivo Atual das unidades impactadas para{" "}
                    <span className="text-blue-700">{revisao.aditivoAlvo}</span>
                  </div>
                  <div className="text-slate-500">
                    Unidades participantes ({unidadesResolved.length}):{" "}
                    {unidadesResolved.map((u) => u.nome).join(", ")}
                  </div>
                </div>
              </label>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="concluir-nova-vigencia"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Nova Vigência do Contrato de Gestão{" "}
                    <span className="font-normal normal-case text-slate-400">
                      (opcional)
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAddOneYear}
                    disabled={loading}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    + 1 ano na vigência
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="concluir-nova-vigencia"
                    type="date"
                    value={novaVigencia}
                    onChange={(e) => setNovaVigencia(e.target.value)}
                    disabled={loading}
                    className="w-full sm:w-56 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                  {novaVigencia ? (
                    <button
                      type="button"
                      onClick={() => setNovaVigencia("")}
                      disabled={loading}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Limpar
                    </button>
                  ) : null}
                </div>

                <div className="space-y-0.5 text-[11px] text-slate-600">
                  {unidadesResolved.map((u) => (
                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-700">
                        {u.nome} ({u.aditivoAtual})
                      </span>
                      <span className="tabular-nums text-slate-500">
                        Vigência atual: {formatDateBR(u.vigenciaContratoGestao)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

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
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-50"
            >
              {loading ? "Aplicando ao PDT..." : "Confirmar Conclusão"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// 4. Corrigir Pós-Finalização Modal (Exclusivo Analista)
// ============================================================

export interface CorrigirPosLockModalProps {
  open: boolean;
  revisao: RevisaoCabecalho;
  itens: ItemRevisaoDetalhe[];
  unidadesDoContrato: UnidadeDoContrato[];
  initialTab?: "cabecalho" | "item";
  initialItem?: ItemRevisaoDetalhe | null;
  onClose: () => void;
  onCorrected: () => Promise<void> | void;
}

export function CorrigirPosLockModal({
  open,
  revisao,
  itens,
  unidadesDoContrato,
  initialTab = "cabecalho",
  initialItem = null,
  onClose,
  onCorrected,
}: CorrigirPosLockModalProps) {
  const [tab, setTab] = useState<"cabecalho" | "item">(initialTab);
  const [motivo, setMotivo] = useState("");

  // Header states
  const [tituloReferencia, setTituloReferencia] = useState("");
  const [processoSei, setProcessoSei] = useState("");
  const [contratoGestao, setContratoGestao] = useState("");
  const [aditivoAlvo, setAditivoAlvo] = useState("");
  const [dataChegada, setDataChegada] = useState("");
  const [prazoRespostaSei, setPrazoRespostaSei] = useState("");
  const [dataEnvio, setDataEnvio] = useState("");
  const [dataEnvioCorrecao, setDataEnvioCorrecao] = useState("");
  const [dataRetornoCorrecao, setDataRetornoCorrecao] = useState("");
  const [dataEnvioGcg, setDataEnvioGcg] = useState("");
  const [dataRetorno, setDataRetorno] = useState("");
  const [observacaoGeral, setObservacaoGeral] = useState("");

  // Item states
  const [selectedItemId, setSelectedItemId] = useState("");
  const [itemUnidadeId, setItemUnidadeId] = useState("");
  const [itemCodigo, setItemCodigo] = useState("");
  const [itemArea, setItemArea] = useState("DEPGI");
  const [itemCusteio, setItemCusteio] = useState<Custeio>("REGULAR");
  const [itemDescricao, setItemDescricao] = useState("");
  const [itemAlteracoes, setItemAlteracoes] = useState<string[]>(["Reajustar valor"]);
  const [itemQuantidadeText, setItemQuantidadeText] = useState("");
  const [itemValorUnitarioText, setItemValorUnitarioText] = useState("");
  const [itemValorVigenteText, setItemValorVigenteText] = useState("");
  const [itemValorPropostoText, setItemValorPropostoText] = useState("");
  const [itemJustificativa, setItemJustificativa] = useState("");
  const [itemMemoria, setItemMemoria] = useState("");
  const [itemResultado, setItemResultado] = useState<ResultadoRetorno>("AGUARDANDO");
  const [itemValorAprovadoText, setItemValorAprovadoText] = useState("");
  const [itemNota, setItemNota] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedItem = useMemo(
    () => itens.find((i) => i.id === selectedItemId) ?? null,
    [itens, selectedItemId]
  );

  // Sync when modal opens
  useEffect(() => {
    if (!open) return;
    setTab(initialItem ? "item" : initialTab);
    setMotivo("");
    setError(null);

    setTituloReferencia(revisao.tituloReferencia);
    setProcessoSei(revisao.processoSei);
    setContratoGestao(revisao.contratoGestao);
    setAditivoAlvo(revisao.aditivoAlvo);
    setDataChegada(formatDateInputISO(revisao.dataChegada));
    setPrazoRespostaSei(formatDateInputISO(revisao.prazoRespostaSei));
    setDataEnvio(formatDateInputISO(revisao.dataEnvio));
    setDataEnvioCorrecao(formatDateInputISO(revisao.dataEnvioCorrecao));
    setDataRetornoCorrecao(formatDateInputISO(revisao.dataRetornoCorrecao));
    setDataEnvioGcg(formatDateInputISO(revisao.dataEnvioGcg));
    setDataRetorno(formatDateInputISO(revisao.dataRetorno));
    setObservacaoGeral(revisao.observacaoGeral ?? "");

    const targetItem = initialItem ?? itens[0] ?? null;
    setSelectedItemId(targetItem?.id ?? "");
  }, [open, initialTab, initialItem, revisao, itens]);

  // Populate item fields whenever selectedItemId changes
  useEffect(() => {
    if (!open || !selectedItem) return;
    const parsedAlt = parseAlteracoesSolicitadas(selectedItem.alteracaoSolicitada);
    const negatedVal =
      selectedItem.origemItem === "LINHA_ATUAL"
        ? roundCurrency(selectedItem.valorVigente ?? 0)
        : 0;

    setItemUnidadeId(selectedItem.unidadeId);
    setItemCodigo(selectedItem.codigoItem ?? "");
    setItemArea(selectedItem.area || "DEPGI");
    setItemCusteio(selectedItem.custeio);
    setItemDescricao(selectedItem.descricao);
    setItemAlteracoes(
      parsedAlt.length > 0
        ? parsedAlt
        : [selectedItem.origemItem === "SUGESTAO_INCLUSAO" ? "Incluir" : "Reajustar valor"]
    );
    setItemQuantidadeText(
      selectedItem.quantidade !== null && selectedItem.quantidade !== undefined
        ? formatQuantityBR(selectedItem.quantidade, "")
        : ""
    );
    setItemValorUnitarioText(formatCurrencyInputBR(selectedItem.valorUnitario));
    setItemValorVigenteText(
      selectedItem.origemItem === "SUGESTAO_INCLUSAO"
        ? ""
        : formatCurrencyInputBR(selectedItem.valorVigente)
    );
    setItemValorPropostoText(formatCurrencyInputBR(selectedItem.valorProposto));
    setItemJustificativa(selectedItem.justificativaTecnica ?? "");
    setItemMemoria(selectedItem.memoriaCalculo ?? "");
    setItemResultado(selectedItem.resultadoRetorno);
    setItemValorAprovadoText(
      selectedItem.resultadoRetorno === "NEGADO"
        ? formatCurrencyInputBR(negatedVal)
        : selectedItem.resultadoRetorno === "APROVADO_INTEGRAL" &&
            hasExclusaoAlteracao(parsedAlt)
          ? "0,00"
          : formatCurrencyInputBR(selectedItem.valorAprovado)
    );
    setItemNota(selectedItem.notaQuestionamento ?? "");
  }, [open, selectedItem]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  const unitOptions = useMemo(() => {
    const map = new Map<string, { id: string; nome: string }>();
    for (const u of unidadesDoContrato) {
      map.set(u.id, { id: u.id, nome: u.nome });
    }
    for (const item of itens) {
      if (!map.has(item.unidadeId)) {
        map.set(item.unidadeId, { id: item.unidadeId, nome: item.unidade.nome });
      }
    }
    return Array.from(map.values());
  }, [unidadesDoContrato, itens]);

  const parsedItemQty = useMemo(
    () => parseQuantityInput(itemQuantidadeText),
    [itemQuantidadeText]
  );
  const parsedItemUnit = useMemo(
    () => parseCurrencyBRL(itemValorUnitarioText),
    [itemValorUnitarioText]
  );
  const hasBothItemQtyUnit =
    itemQuantidadeText.trim() !== "" &&
    itemValorUnitarioText.trim() !== "" &&
    parsedItemQty !== null &&
    parsedItemQty > 0 &&
    parsedItemUnit !== null &&
    parsedItemUnit >= 0;

  const calculatedItemTotal = hasBothItemQtyUnit
    ? roundCurrency(parsedItemQty * parsedItemUnit)
    : null;

  if (!open) return null;

  function syncItemPropostoFromQtyUnit(nextQtyText: string, nextUnitText: string) {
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
      setItemValorPropostoText(formatCurrencyInputBR(roundCurrency(qty * unit)));
    }
  }

  function handleItemAlteracaoChange(index: number, nextValue: string) {
    setItemAlteracoes((prev) => {
      const next = [...prev];
      next[index] = nextValue;
      const deduped = parseAlteracoesSolicitadas(next);
      return deduped.length > 0 ? deduped : [nextValue];
    });
  }

  function handleAddItemAlteracao() {
    const used = new Set(itemAlteracoes);
    const nextOption = ALTERACAO_SOLICITADA_OPCOES.find((op) => !used.has(op));
    if (!nextOption) return;
    setItemAlteracoes((prev) => [...prev, nextOption]);
  }

  function handleRemoveItemAlteracao(index: number) {
    if (itemAlteracoes.length <= 1) return;
    setItemAlteracoes((prev) => prev.filter((_, idx) => idx !== index));
  }

  const canAddMoreItemAlteracoes = ALTERACAO_SOLICITADA_OPCOES.some(
    (op) => !itemAlteracoes.includes(op)
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedMotivo = motivo.trim();
    if (trimmedMotivo.length < 5) {
      setError("Informe a justificativa/motivo da correção (mínimo 5 caracteres).");
      return;
    }

    const requestBody: {
      motivo: string;
      cabecalho?: Record<string, unknown>;
      item?: { id: string; data: Record<string, unknown> };
    } = { motivo: trimmedMotivo };

    if (tab === "cabecalho") {
      const cabChanges: Record<string, unknown> = {};
      if (tituloReferencia.trim() !== revisao.tituloReferencia) {
        cabChanges.tituloReferencia = tituloReferencia.trim();
      }
      if (processoSei.trim() !== revisao.processoSei) {
        cabChanges.processoSei = processoSei.trim();
      }
      if (contratoGestao.trim() !== revisao.contratoGestao) {
        cabChanges.contratoGestao = contratoGestao.trim();
      }
      if (aditivoAlvo.trim() !== revisao.aditivoAlvo) {
        cabChanges.aditivoAlvo = aditivoAlvo.trim();
      }
      if (dataChegada !== formatDateInputISO(revisao.dataChegada)) {
        cabChanges.dataChegada = dataChegada || null;
      }
      if (prazoRespostaSei !== formatDateInputISO(revisao.prazoRespostaSei)) {
        cabChanges.prazoRespostaSei = prazoRespostaSei || null;
      }
      if (dataEnvio !== formatDateInputISO(revisao.dataEnvio)) {
        cabChanges.dataEnvio = dataEnvio || null;
      }
      if (dataEnvioCorrecao !== formatDateInputISO(revisao.dataEnvioCorrecao)) {
        cabChanges.dataEnvioCorrecao = dataEnvioCorrecao || null;
      }
      if (dataRetornoCorrecao !== formatDateInputISO(revisao.dataRetornoCorrecao)) {
        cabChanges.dataRetornoCorrecao = dataRetornoCorrecao || null;
      }
      if (dataEnvioGcg !== formatDateInputISO(revisao.dataEnvioGcg)) {
        cabChanges.dataEnvioGcg = dataEnvioGcg || null;
      }
      if (dataRetorno !== formatDateInputISO(revisao.dataRetorno)) {
        cabChanges.dataRetorno = dataRetorno || null;
      }
      const nextObs = observacaoGeral.trim() || null;
      if (nextObs !== (revisao.observacaoGeral?.trim() || null)) {
        cabChanges.observacaoGeral = nextObs;
      }

      if (Object.keys(cabChanges).length === 0) {
        setError("Altere ao menos um campo do cabeçalho antes de confirmar a correção.");
        return;
      }
      requestBody.cabecalho = cabChanges;
    } else {
      if (!selectedItem) {
        setError("Selecione um item para corrigir.");
        return;
      }
      const itemChanges: Record<string, unknown> = {};

      if (itemUnidadeId && itemUnidadeId !== selectedItem.unidadeId) {
        itemChanges.unidadeId = itemUnidadeId;
      }
      const nextCodigo = itemCodigo.trim() || null;
      if (nextCodigo !== (selectedItem.codigoItem?.trim() || null)) {
        itemChanges.codigoItem = nextCodigo;
      }
      if (itemArea.trim() !== selectedItem.area) {
        itemChanges.area = itemArea.trim() || "DEPGI";
      }
      if (itemCusteio !== selectedItem.custeio) {
        itemChanges.custeio = itemCusteio;
      }
      if (itemDescricao.trim() !== selectedItem.descricao) {
        if (itemDescricao.trim().length < 2) {
          setError("Descrição do item deve ter pelo menos 2 caracteres.");
          return;
        }
        itemChanges.descricao = itemDescricao.trim();
      }

      const cleanedAlteracoes = parseAlteracoesSolicitadas(itemAlteracoes);
      if (cleanedAlteracoes.length === 0) {
        setError("Selecione ao menos uma alteração solicitada.");
        return;
      }
      const formattedAlteracao = formatAlteracoesSolicitadas(cleanedAlteracoes);
      const originalFormattedAlteracao = formatAlteracoesSolicitadas(
        parseAlteracoesSolicitadas(selectedItem.alteracaoSolicitada)
      );
      if (formattedAlteracao !== originalFormattedAlteracao) {
        itemChanges.alteracoesSolicitadas = cleanedAlteracoes;
        itemChanges.alteracaoSolicitada = formattedAlteracao;
      }

      let nextQuantidade: number | null = null;
      if (itemQuantidadeText.trim()) {
        if (parsedItemQty === null || parsedItemQty <= 0) {
          setError("Quantidade inválida. Informe um número maior que zero.");
          return;
        }
        nextQuantidade = parsedItemQty;
      }
      let nextValorUnitario: number | null = null;
      if (itemValorUnitarioText.trim()) {
        if (parsedItemUnit === null || parsedItemUnit < 0) {
          setError("Valor unitário inválido.");
          return;
        }
        nextValorUnitario = parsedItemUnit;
      }

      if (nextQuantidade !== (selectedItem.quantidade ?? null)) {
        itemChanges.quantidade = nextQuantidade;
      }
      if (nextValorUnitario !== (selectedItem.valorUnitario ?? null)) {
        itemChanges.valorUnitario = nextValorUnitario;
      }

      const parsedProp =
        nextQuantidade !== null && nextValorUnitario !== null
          ? roundCurrency(nextQuantidade * nextValorUnitario)
          : itemValorPropostoText.trim()
            ? parseCurrencyBRL(itemValorPropostoText)
            : null;
      if (
        !(nextQuantidade !== null && nextValorUnitario !== null) &&
        itemValorPropostoText.trim() &&
        (parsedProp === null || parsedProp < 0)
      ) {
        setError("Valor proposto inválido.");
        return;
      }
      if (parsedProp !== (selectedItem.valorProposto ?? null)) {
        itemChanges.valorProposto = parsedProp;
      }

      const nextJust = itemJustificativa.trim() || null;
      if (nextJust !== (selectedItem.justificativaTecnica?.trim() || null)) {
        itemChanges.justificativaTecnica = nextJust;
      }
      const nextMem = itemMemoria.trim() || null;
      if (nextMem !== (selectedItem.memoriaCalculo?.trim() || null)) {
        itemChanges.memoriaCalculo = nextMem;
      }

      if (itemResultado !== selectedItem.resultadoRetorno) {
        itemChanges.resultadoRetorno = itemResultado;
      }

      const negatedVal =
        selectedItem.origemItem === "LINHA_ATUAL"
          ? roundCurrency(selectedItem.valorVigente ?? 0)
          : 0;
      const isExcl = hasExclusaoAlteracao(cleanedAlteracoes);
      const trimmedAprov = itemValorAprovadoText.trim();
      const parsedAprov =
        itemResultado === "NEGADO"
          ? negatedVal
          : itemResultado === "AGUARDANDO"
            ? null
            : trimmedAprov
              ? parseCurrencyBRL(trimmedAprov)
              : itemResultado === "APROVADO_INTEGRAL"
                ? isExcl
                  ? 0
                  : roundCurrency(
                      (parsedProp ?? selectedItem.valorProposto) ??
                        selectedItem.valorVigente ??
                        0
                    )
                : null;

      if (
        itemResultado !== "NEGADO" &&
        itemResultado !== "AGUARDANDO" &&
        trimmedAprov &&
        (parsedAprov === null || parsedAprov < 0)
      ) {
        setError("Valor aprovado inválido.");
        return;
      }
      if (
        parsedAprov !== selectedItem.valorAprovado ||
        itemResultado !== selectedItem.resultadoRetorno
      ) {
        itemChanges.valorAprovado = parsedAprov;
      }

      const nextNota = itemNota.trim() || null;
      if (nextNota !== (selectedItem.notaQuestionamento?.trim() || null)) {
        itemChanges.notaQuestionamento = nextNota;
      }

      if (Object.keys(itemChanges).length === 0) {
        setError("Altere ao menos um campo do item antes de confirmar a correção.");
        return;
      }
      requestBody.item = {
        id: selectedItem.id,
        data: itemChanges,
      };
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/revisoes/${revisao.id}/corrigir`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível registrar a correção.");
      }

      await onCorrected();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar correção.");
    } finally {
      setLoading(false);
    }
  }

  const selectedItemNegatedVal =
    selectedItem?.origemItem === "LINHA_ATUAL"
      ? roundCurrency(selectedItem.valorVigente ?? 0)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="corrigir-poslock-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 id="corrigir-poslock-title" className="text-base font-bold text-slate-900">
                Correção Pós-Finalização (Analista)
              </h2>
              <p className="text-xs text-slate-500">
                Status atual: {STATUS_REVISAO_LABELS[revisao.statusRevisao]} · Ação registrada na auditoria com motivo obrigatório.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Tabs Cabeçalho / Item */}
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTab("cabecalho");
                setError(null);
              }}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                tab === "cabecalho"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Corrigir Cabeçalho
            </button>
            <button
              type="button"
              disabled={itens.length === 0}
              onClick={() => {
                setTab("item");
                setError(null);
              }}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                tab === "item"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Corrigir Item ({itens.length})
            </button>
          </div>

          {tab === "cabecalho" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Título de Referência
                </label>
                <input
                  type="text"
                  value={tituloReferencia}
                  onChange={(e) => setTituloReferencia(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Processo SEI
                </label>
                <input
                  type="text"
                  value={processoSei}
                  onChange={(e) => setProcessoSei(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Contrato de Gestão
                </label>
                <input
                  type="text"
                  value={contratoGestao}
                  onChange={(e) => setContratoGestao(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Aditivo Alvo
                </label>
                <input
                  type="text"
                  value={aditivoAlvo}
                  onChange={(e) => setAditivoAlvo(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Data de Recebimento (SEI)
                </label>
                <input
                  type="date"
                  value={dataChegada}
                  onChange={(e) => setDataChegada(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Prazo de Resposta (SEI)
                </label>
                <input
                  type="date"
                  value={prazoRespostaSei}
                  onChange={(e) => setPrazoRespostaSei(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Retorno da GTIC
                </label>
                <input
                  type="date"
                  value={dataEnvio}
                  onChange={(e) => setDataEnvio(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Envio para Correção
                </label>
                <input
                  type="date"
                  value={dataEnvioCorrecao}
                  onChange={(e) => setDataEnvioCorrecao(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Retorno da Correção
                </label>
                <input
                  type="date"
                  value={dataRetornoCorrecao}
                  onChange={(e) => setDataRetornoCorrecao(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Envio para GCG
                </label>
                <input
                  type="date"
                  value={dataEnvioGcg}
                  onChange={(e) => setDataEnvioGcg(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Retorno Contrato Assinado
                </label>
                <input
                  type="date"
                  value={dataRetorno}
                  onChange={(e) => setDataRetorno(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Observação Geral
                </label>
                <textarea
                  rows={2}
                  value={observacaoGeral}
                  onChange={(e) => setObservacaoGeral(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Item da Revisão
                </label>
                <select
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {itens.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.unidade.nome} — {it.codigoItem ? `[${it.codigoItem}] ` : ""}
                      {it.descricao}
                    </option>
                  ))}
                </select>
              </div>

              {selectedItem ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Unidade
                    </label>
                    <select
                      value={itemUnidadeId}
                      onChange={(e) => setItemUnidadeId(e.target.value)}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {unitOptions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Custeio
                    </label>
                    <select
                      value={itemCusteio}
                      onChange={(e) => setItemCusteio(e.target.value as Custeio)}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {CUSTEIOS.map((c) => (
                        <option key={c} value={c}>
                          {CUSTEIO_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Código
                    </label>
                    <input
                      type="text"
                      value={itemCodigo}
                      onChange={(e) => setItemCodigo(e.target.value)}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Área
                    </label>
                    <input
                      type="text"
                      value={itemArea}
                      onChange={(e) => setItemArea(e.target.value)}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                        Alterações Solicitadas
                      </span>
                      {canAddMoreItemAlteracoes ? (
                        <button
                          type="button"
                          onClick={handleAddItemAlteracao}
                          disabled={loading}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                        >
                          <Plus className="h-3 w-3" />
                          Adicionar outra alteração
                        </button>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      {itemAlteracoes.map((alt, index) => {
                        const otherSelected = new Set(
                          itemAlteracoes.filter((_, idx) => idx !== index)
                        );
                        const available = ALTERACAO_SOLICITADA_OPCOES.filter(
                          (op) => op === alt || !otherSelected.has(op)
                        );
                        const isLegacy =
                          alt.trim() !== "" &&
                          !(ALTERACAO_SOLICITADA_OPCOES as readonly string[]).includes(alt);

                        return (
                          <div key={index} className="flex items-center gap-2">
                            <select
                              aria-label={`Alteração solicitada ${index + 1}`}
                              value={alt}
                              onChange={(e) =>
                                handleItemAlteracaoChange(index, e.target.value)
                              }
                              disabled={loading}
                              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                            >
                              {isLegacy ? <option value={alt}>{alt}</option> : null}
                              {available.map((op) => (
                                <option key={op} value={op}>
                                  {op}
                                </option>
                              ))}
                            </select>
                            {itemAlteracoes.length > 1 ? (
                              <button
                                type="button"
                                onClick={() => handleRemoveItemAlteracao(index)}
                                disabled={loading}
                                aria-label={`Remover alteração ${alt}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Descrição
                    </label>
                    <textarea
                      rows={2}
                      value={itemDescricao}
                      onChange={(e) => setItemDescricao(e.target.value)}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Quantidade
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={itemQuantidadeText}
                      onChange={(e) => {
                        const next = e.target.value;
                        setItemQuantidadeText(next);
                        syncItemPropostoFromQtyUnit(next, itemValorUnitarioText);
                      }}
                      placeholder="Opcional"
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Valor Unitário (R$)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={itemValorUnitarioText}
                      onChange={(e) => {
                        const next = e.target.value;
                        setItemValorUnitarioText(next);
                        syncItemPropostoFromQtyUnit(itemQuantidadeText, next);
                      }}
                      placeholder="Opcional"
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Valor Vigente (R$)
                    </label>
                    <input
                      type="text"
                      readOnly
                      disabled
                      value={
                        selectedItem.origemItem === "SUGESTAO_INCLUSAO"
                          ? "—"
                          : itemValorVigenteText || "—"
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600 tabular-nums cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Valor Proposto (R$)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      readOnly={hasBothItemQtyUnit}
                      disabled={loading || hasBothItemQtyUnit}
                      value={
                        hasBothItemQtyUnit && calculatedItemTotal !== null
                          ? formatCurrencyInputBR(calculatedItemTotal)
                          : itemValorPropostoText
                      }
                      onChange={(e) => setItemValorPropostoText(e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 text-sm tabular-nums ${
                        hasBothItemQtyUnit
                          ? "border-blue-200 bg-blue-50/70 font-semibold text-slate-800 cursor-not-allowed"
                          : "border-slate-300 bg-white text-slate-900"
                      }`}
                    />
                    {hasBothItemQtyUnit && calculatedItemTotal !== null ? (
                      <p className="text-[11px] text-blue-700">
                        Calculado: {formatCurrencyBRL(calculatedItemTotal)}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Resultado Retorno
                    </label>
                    <select
                      value={itemResultado}
                      onChange={(e) => {
                        const next = e.target.value as ResultadoRetorno;
                        setItemResultado(next);
                        if (next === "APROVADO_INTEGRAL") {
                          setItemValorAprovadoText(
                            hasExclusaoAlteracao(itemAlteracoes)
                              ? "0,00"
                              : (hasBothItemQtyUnit && calculatedItemTotal !== null
                                  ? formatCurrencyInputBR(calculatedItemTotal)
                                  : itemValorPropostoText) ||
                                itemValorVigenteText ||
                                "0,00"
                          );
                        } else if (next === "NEGADO") {
                          setItemValorAprovadoText(
                            formatCurrencyInputBR(selectedItemNegatedVal)
                          );
                        } else if (next === "AGUARDANDO") {
                          setItemValorAprovadoText("");
                        }
                      }}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {RESULTADO_RETORNO.map((res) => (
                        <option key={res} value={res}>
                          {RESULTADO_RETORNO_LABELS[res]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Valor Aprovado (R$)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={
                        itemResultado === "NEGADO"
                          ? formatCurrencyInputBR(selectedItemNegatedVal)
                          : itemResultado === "AGUARDANDO"
                            ? ""
                            : itemValorAprovadoText
                      }
                      onChange={(e) => setItemValorAprovadoText(e.target.value)}
                      disabled={
                        loading ||
                        itemResultado === "NEGADO" ||
                        itemResultado === "AGUARDANDO"
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums disabled:bg-slate-100"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Nota de Questionamento
                    </label>
                    <input
                      type="text"
                      value={itemNota}
                      onChange={(e) => setItemNota(e.target.value)}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Justificativa Técnica
                    </label>
                    <textarea
                      rows={2}
                      value={itemJustificativa}
                      onChange={(e) => setItemJustificativa(e.target.value)}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Memória de Cálculo
                    </label>
                    <textarea
                      rows={2}
                      value={itemMemoria}
                      onChange={(e) => setItemMemoria(e.target.value)}
                      disabled={loading}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Motivo obrigatório */}
          <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3.5 space-y-1.5">
            <label
              htmlFor="corrigir-motivo"
              className="block text-xs font-semibold uppercase tracking-wide text-amber-900"
            >
              Motivo / Justificativa da Correção <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="corrigir-motivo"
              rows={2}
              required
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              disabled={loading}
              placeholder="Descreva o motivo técnico ou administrativo desta correção pós-finalização (mínimo 5 caracteres)..."
              className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
            />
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
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || motivo.trim().length < 5}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Registrando..." : "Registrar Correção"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// 5. Devolver para o Setor Modal (Seleção por Linha)
// ============================================================

export interface DevolverSetorModalProps {
  open: boolean;
  revisao: RevisaoCabecalho;
  itens: ItemRevisaoDetalhe[];
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function DevolverSetorModal({
  open,
  revisao,
  itens,
  onClose,
  onSuccess,
}: DevolverSetorModalProps) {
  const [search, setSearch] = useState("");
  const [unidadeFilter, setUnidadeFilter] = useState("");
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [motivosMap, setMotivosMap] = useState<Record<string, string>>({});
  const [motivoGeral, setMotivoGeral] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setUnidadeFilter("");
    setSelectedMap({});
    setMotivosMap({});
    setMotivoGeral("");
    setError(null);
  }, [open, revisao.id]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  const unidadesOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of itens) {
      if (!map.has(item.unidadeId)) {
        map.set(item.unidadeId, item.unidade.nome);
      }
    }
    return Array.from(map.entries())
      .map(([id, nome]) => ({ id, nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [itens]);

  const filteredItens = useMemo(() => {
    const term = search
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

    return itens.filter((item) => {
      if (unidadeFilter && item.unidadeId !== unidadeFilter) return false;
      if (!term) return true;
      const fields = [
        item.unidade.nome,
        item.codigoItem ?? "",
        item.area,
        item.descricao,
        item.alteracaoSolicitada,
      ];
      return fields.some((f) =>
        f
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .includes(term)
      );
    });
  }, [itens, search, unidadeFilter]);

  const selectedIds = useMemo(
    () => itens.filter((item) => Boolean(selectedMap[item.id])).map((item) => item.id),
    [itens, selectedMap]
  );

  const missingMotivoCount = useMemo(
    () =>
      selectedIds.filter((itemId) => (motivosMap[itemId] ?? "").trim().length < 3).length,
    [selectedIds, motivosMap]
  );

  if (!open) return null;

  function toggleItem(itemId: string) {
    setError(null);
    setSelectedMap((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (selectedIds.length === 0) {
      setError("Selecione ao menos uma linha da revisão para devolução ao setor.");
      return;
    }

    const itensDevolucao: Array<{ itemId: string; motivo: string }> = [];
    for (const itemId of selectedIds) {
      const motivoItem = (motivosMap[itemId] ?? "").trim();
      if (motivoItem.length < 3) {
        setError(
          "Informe o motivo da devolução (mínimo 3 caracteres) para todas as linhas selecionadas."
        );
        return;
      }
      itensDevolucao.push({ itemId, motivo: motivoItem });
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/revisoes/${revisao.id}/devolver`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itensDevolucao,
          motivoGeral: motivoGeral.trim() ? motivoGeral.trim() : null,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível devolver a revisão para o setor.");
      }
      await onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao devolver revisão.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="devolver-setor-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-700">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h2 id="devolver-setor-title" className="text-base font-bold text-slate-900">
                Devolver Revisão para o Setor
              </h2>
              <p className="text-xs text-slate-500">
                Selecione as linhas que precisam de ajuste e informe o motivo da devolução para cada uma.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-7 relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar linha por código, descrição ou unidade..."
                  aria-label="Buscar linha para devolução"
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
              </div>
              <div className="sm:col-span-5">
                <select
                  value={unidadeFilter}
                  onChange={(e) => setUnidadeFilter(e.target.value)}
                  aria-label="Filtrar linhas por unidade"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                >
                  <option value="">Todas as unidades ({itens.length})</option>
                  {unidadesOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                <strong className="text-slate-900 tabular-nums">{selectedIds.length}</strong>{" "}
                {selectedIds.length === 1 ? "linha selecionada" : "linhas selecionadas"} para correção
                {missingMotivoCount > 0 ? (
                  <span className="ml-1.5 text-orange-700 font-medium">
                    ({missingMotivoCount} pendente(s) de motivo)
                  </span>
                ) : null}
              </span>
              {selectedIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMap({});
                    setError(null);
                  }}
                  disabled={loading}
                  className="font-semibold text-slate-600 hover:text-slate-900 hover:underline"
                >
                  Limpar seleção
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-3">
            {filteredItens.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Nenhuma linha encontrada com os filtros atuais.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredItens.map((item) => {
                  const isSelected = Boolean(selectedMap[item.id]);
                  const motivoVal = motivosMap[item.id] ?? "";
                  const hasValidMotivo = motivoVal.trim().length >= 3;

                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3 transition-colors ${
                        isSelected
                          ? "border-orange-300 bg-orange-50/40"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleItem(item.id)}
                          disabled={loading}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-600"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                              {item.unidade.nome}
                            </span>
                            {item.codigoItem ? (
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono font-semibold text-blue-800">
                                #{item.codigoItem}
                              </span>
                            ) : null}
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                              {CUSTEIO_LABELS[item.custeio]}
                            </span>
                            <span className="text-slate-500">{item.alteracaoSolicitada}</span>
                          </div>

                          <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                            {item.descricao}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                            <span>Vigente: {formatCurrencyBRL(item.valorVigente)}</span>
                            <span>
                              Proposto:{" "}
                              <strong className="text-slate-800">
                                {formatCurrencyBRL(item.valorProposto)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </label>

                      {isSelected ? (
                        <div className="mt-2.5 pl-7 space-y-1">
                          <label
                            htmlFor={`motivo-item-${item.id}`}
                            className="block text-[11px] font-semibold uppercase tracking-wide text-orange-900"
                          >
                            Motivo da devolução <span className="text-rose-600">*</span>
                          </label>
                          <textarea
                            id={`motivo-item-${item.id}`}
                            rows={2}
                            value={motivoVal}
                            onChange={(e) => {
                              setError(null);
                              setMotivosMap((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }));
                            }}
                            disabled={loading}
                            placeholder="Descreva o que precisa ser ajustado nesta linha (mínimo 3 caracteres)..."
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                              hasValidMotivo
                                ? "border-orange-300 bg-white focus:border-orange-500 focus:ring-orange-500/20"
                                : "border-rose-300 bg-white focus:border-rose-500 focus:ring-rose-500/20"
                            }`}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1 pt-1">
              <label
                htmlFor="devolver-motivo-geral"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Observação Geral da Devolução{" "}
                <span className="font-normal normal-case text-slate-400">(opcional)</span>
              </label>
              <textarea
                id="devolver-motivo-geral"
                rows={2}
                value={motivoGeral}
                onChange={(e) => setMotivoGeral(e.target.value)}
                disabled={loading}
                placeholder="Orientação geral adicional para o Setor de Revisão e Contratos..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
            </div>

            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || selectedIds.length === 0 || missingMotivoCount > 0}
              className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? "Devolvendo..."
                : `Devolver ${selectedIds.length > 0 ? `(${selectedIds.length})` : ""} para o Setor`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
