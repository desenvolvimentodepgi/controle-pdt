"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { formatCurrencyBRL, formatDateBR } from "@/lib/format";
import { canStartRevision } from "@/lib/permissions";
import type { MonitoramentoSlaData, RevisaoSlaInfo } from "@/lib/sla-revisao";
import { useSessionUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ActionRadarCard } from "@/components/dashboard-gerencial/ActionRadarCard";
import { RevisaoSlaMonitorCard } from "@/components/dashboard-gerencial/RevisaoSlaMonitorCard";
import type {
  RadarRevisoesData,
  RadarVigenciasData,
} from "@/components/dashboard-gerencial/types";

interface DashboardKpis {
  totalUnidadesAtivas: number;
  totalLinhasAtivas: number;
  valorTotalVigente: number;
  valorRegularMensalVigente: number;
  valorRegularVigente: number;
  valorRegularAnualVigente: number;
  valorInvestimentoVigente: number;
  revisoesPorStatus: {
    EM_ELABORACAO: number;
    DEVOLVIDA_SETOR: number;
    AGUARDANDO_RESPOSTA: number;
    EM_COMPARACAO: number;
    CONCLUIDA: number;
  };
  revisoesEmAndamento: number;
}

interface DashboardRevisaoRecente {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  tipoCusteio: string;
  statusRevisao: string;
  dataChegada?: string | null;
  dataCriacao?: string | null;
  dataEnvio?: string | null;
  prazoRespostaSei?: string | null;
  dataEnvioCorrecao?: string | null;
  dataRetornoCorrecao?: string | null;
  dataEnvioGcg?: string | null;
  dataRetorno?: string | null;
  createdAt?: string;
  itensCount?: number;
  totalItens?: number;
  unidadesCount?: number;
  totalUnidades?: number;
  _count?: { itens?: number };
  sla?: RevisaoSlaInfo;
}

interface DashboardResponse {
  kpis: DashboardKpis;
  revisoesRecentes: DashboardRevisaoRecente[];
  radarVigencias: RadarVigenciasData | null;
  radarRevisoes: RadarRevisoesData | null;
  monitoramentoSla: MonitoramentoSlaData | null;
}

export default function PainelInicialPage() {
  const user = useSessionUser();
  const canCreateRevision = canStartRevision(user);
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as Partial<DashboardResponse> & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(
          payload.error || "Não foi possível carregar os indicadores do painel."
        );
      }
      setData({
        kpis: payload.kpis ?? {
          totalUnidadesAtivas: 0,
          totalLinhasAtivas: 0,
          valorTotalVigente: 0,
          valorRegularMensalVigente: 0,
          valorRegularVigente: 0,
          valorRegularAnualVigente: 0,
          valorInvestimentoVigente: 0,
          revisoesPorStatus: {
            EM_ELABORACAO: 0,
            DEVOLVIDA_SETOR: 0,
            AGUARDANDO_RESPOSTA: 0,
            EM_COMPARACAO: 0,
            CONCLUIDA: 0,
          },
          revisoesEmAndamento: 0,
        },
        revisoesRecentes: Array.isArray(payload.revisoesRecentes)
          ? payload.revisoesRecentes
          : [],
        radarVigencias: payload.radarVigencias ?? null,
        radarRevisoes: payload.radarRevisoes ?? null,
        monitoramentoSla: payload.monitoramentoSla ?? null,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao carregar o painel."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const kpis = data?.kpis;
  const revisoesAbertas = kpis
    ? (kpis.revisoesPorStatus.EM_ELABORACAO ?? 0) +
      (kpis.revisoesPorStatus.DEVOLVIDA_SETOR ?? 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Cabeçalho da página */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Painel Inicial
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Visão consolidada dos Planos de Trabalho vigentes e acompanhamento das revisões.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/unidades"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
          >
            <FolderOpen className="h-4 w-4 text-slate-500" />
            <span>Abrir Módulo Plano de Trabalho</span>
          </Link>

          {canCreateRevision ? (
            <Link
              href="/revisoes/nova"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 transition-colors"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Nova Revisão</span>
            </Link>
          ) : null}
        </div>
      </div>

      {/* Estado de erro */}
      {error ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </button>
        </div>
      ) : null}

      {/* Cards KPI principais */}
      <section
        aria-label="Indicadores principais"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      >
        {/* KPI 1: Unidades & Linhas */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Unidades Ativas
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {loading ? "—" : kpis?.totalUnidadesAtivas ?? 0}
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-800 tabular-nums">
              {loading ? "—" : kpis?.totalLinhasAtivas ?? 0}
            </span>{" "}
            linhas vigentes no PDT
          </p>
        </div>

        {/* KPI 2: Valor Vigente Total */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Valor Vigente Total
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-[15px] sm:text-xl lg:text-2xl font-bold tracking-tight text-slate-900 tabular-nums break-words">
            {loading ? "—" : formatCurrencyBRL(kpis?.valorTotalVigente ?? 0)}
          </div>
          <div className="mt-1.5 space-y-0.5 text-[11px] sm:text-xs text-slate-600 tabular-nums">
            <div className="flex items-center justify-between gap-1">
              <span>Regular (Mensal):</span>
              <span className="font-medium text-slate-800">
                {loading
                  ? "—"
                  : formatCurrencyBRL(
                      kpis?.valorRegularMensalVigente ??
                        kpis?.valorRegularVigente ??
                        0
                    )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span>Regular (Anual):</span>
              <span className="font-medium text-slate-800">
                {loading
                  ? "—"
                  : formatCurrencyBRL(
                      kpis?.valorRegularAnualVigente ??
                        (kpis?.valorRegularMensalVigente ??
                          kpis?.valorRegularVigente ??
                          0) * 12
                    )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span>Investimento:</span>
              <span className="font-medium text-slate-800">
                {loading
                  ? "—"
                  : formatCurrencyBRL(kpis?.valorInvestimentoVigente ?? 0)}
              </span>
            </div>
          </div>
        </div>

        {/* KPI 3: Revisões Em Aberto */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Revisões em Aberto
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {loading ? "—" : revisoesAbertas}
          </div>
          <div className="mt-1.5 space-y-0.5 text-[11px] sm:text-xs text-slate-600 tabular-nums">
            <div className="flex items-center justify-between gap-1">
              <span>Em Elaboração:</span>
              <span className="font-medium text-slate-800">
                {loading ? "—" : kpis?.revisoesPorStatus.EM_ELABORACAO ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span>Devolvidas:</span>
              <span className="font-medium text-slate-800">
                {loading ? "—" : kpis?.revisoesPorStatus.DEVOLVIDA_SETOR ?? 0}
              </span>
            </div>
          </div>
        </div>

        {/* KPI 4: Aguardando / Em Comparação / Concluídas */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Retornos e Conclusões
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {loading
              ? "—"
              : (kpis?.revisoesPorStatus.AGUARDANDO_RESPOSTA ?? 0) +
                (kpis?.revisoesPorStatus.EM_COMPARACAO ?? 0) +
                (kpis?.revisoesPorStatus.CONCLUIDA ?? 0)}
          </div>
          <div className="mt-1.5 space-y-0.5 text-[11px] sm:text-xs text-slate-600 tabular-nums">
            <div className="flex items-center justify-between gap-1">
              <span>Aguardando Resp.:</span>
              <span className="font-medium text-slate-800">
                {loading ? "—" : kpis?.revisoesPorStatus.AGUARDANDO_RESPOSTA ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span>Em Comparação:</span>
              <span className="font-medium text-slate-800">
                {loading ? "—" : kpis?.revisoesPorStatus.EM_COMPARACAO ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span>Concluídas:</span>
              <span className="font-medium text-emerald-700">
                {loading ? "—" : kpis?.revisoesPorStatus.CONCLUIDA ?? 0}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Revisões Recentes + Radar de Ação */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Resumo de Revisões Recentes */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col">
          <div className="border-b border-slate-100 p-4 sm:p-5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Revisões Recentes
              </h2>
              <p className="text-xs text-slate-500">
                Últimas revisões registradas nos Contratos de Gestão.
              </p>
            </div>
            <Link
              href="/revisoes"
              className="shrink-0 text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline"
            >
              Ver todas
            </Link>
          </div>

          <div className="flex-1">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Carregando revisões...
              </div>
            ) : (data?.revisoesRecentes.length ?? 0) === 0 ? (
              <div className="p-8 text-center space-y-3">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-800">
                    Nenhuma revisão registrada ainda
                  </p>
                  <p className="text-xs text-slate-500">
                    {canCreateRevision
                      ? "Inicie uma nova revisão de PDT ou consulte as unidades no Plano de Trabalho."
                      : "Consulte as unidades no Plano de Trabalho ou acompanhe as revisões liberadas para o setor."}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {canCreateRevision ? (
                    <Link
                      href="/revisoes/nova"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Nova Revisão
                    </Link>
                  ) : null}
                  <Link
                    href="/unidades"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Ver Unidades
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 p-4 sm:p-5">
                {data?.revisoesRecentes.map((rev) => {
                  const totalItens =
                    rev.itensCount ?? rev.totalItens ?? rev._count?.itens ?? 0;
                  const totalUnidades =
                    rev.unidadesCount ?? rev.totalUnidades ?? null;

                  return (
                    <Link
                      key={rev.id}
                      href={`/revisoes/${rev.id}`}
                      className="block rounded-lg border border-slate-200 bg-white p-3.5 hover:border-blue-300 hover:bg-slate-50/80 transition-colors space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 truncate">
                            {rev.tituloReferencia}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            SEI {rev.processoSei} · {rev.contratoGestao} ({rev.aditivoAlvo})
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            kind="statusRevisao"
                            value={rev.statusRevisao}
                          />
                          <StatusBadge
                            kind="tipoCusteioRevisao"
                            value={rev.tipoCusteio}
                          />
                          {rev.sla?.envioSei ? (
                            <StatusBadge
                              kind="statusEnvioSei"
                              value={rev.sla.envioSei.status}
                              pendenteEmAtraso={rev.sla.envioSei.pendenteEmAtraso}
                            />
                          ) : null}
                        </div>

                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {totalItens} {totalItens === 1 ? "item" : "itens"}
                          {totalUnidades !== null
                            ? ` · ${totalUnidades} ${
                                totalUnidades === 1 ? "unidade" : "unidades"
                              }`
                            : ""}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                        <span>
                          Recebimento (SEI): {formatDateBR(rev.dataChegada)}
                        </span>
                        <span>
                          Prazo (SEI): {formatDateBR(rev.prazoRespostaSei)}
                        </span>
                        {rev.dataEnvio ? (
                          <span>Retorno GTIC: {formatDateBR(rev.dataEnvio)}</span>
                        ) : null}
                        {rev.dataEnvioCorrecao ? (
                          <span>
                            Envio para Correção:{" "}
                            {formatDateBR(rev.dataEnvioCorrecao)}
                          </span>
                        ) : null}
                        {rev.dataRetornoCorrecao ? (
                          <span>
                            Retorno da Correção:{" "}
                            {formatDateBR(rev.dataRetornoCorrecao)}
                          </span>
                        ) : null}
                        {rev.dataEnvioGcg ? (
                          <span>Envio GCG: {formatDateBR(rev.dataEnvioGcg)}</span>
                        ) : null}
                        {rev.dataRetorno ? (
                          <span>
                            Retorno Contrato: {formatDateBR(rev.dataRetorno)}
                          </span>
                        ) : null}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Radar de Ação */}
        <ActionRadarCard
          radarVigencias={data?.radarVigencias ?? null}
          radarRevisoes={data?.radarRevisoes ?? null}
          loading={loading}
          className="lg:col-span-6"
        />
      </div>

      {/* Monitoramento SEI / GTIC / GCG */}
      <RevisaoSlaMonitorCard
        data={data?.monitoramentoSla ?? null}
        loading={loading}
        compact
      />
    </div>
  );
}
