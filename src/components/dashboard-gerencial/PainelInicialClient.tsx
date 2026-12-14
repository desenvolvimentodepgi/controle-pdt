"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  RefreshCw,
} from "lucide-react";
import type { PainelInicialData } from "@/lib/data/dashboard";
import { formatCurrencyBRL, formatDateBR } from "@/lib/format";
import { canStartRevision } from "@/lib/permissions";
import { useSessionUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { TickGauge } from "@/components/TickGauge";
import { ActionRadarCard } from "@/components/dashboard-gerencial/ActionRadarCard";
import { RevisaoSlaMonitorCard } from "@/components/dashboard-gerencial/RevisaoSlaMonitorCard";

interface PainelInicialClientProps {
  initialData: PainelInicialData;
}

export function PainelInicialClient({ initialData }: PainelInicialClientProps) {
  const user = useSessionUser();
  const canCreateRevision = canStartRevision(user);
  const [data, setData] = useState<PainelInicialData>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      const payload = (await response
        .json()
        .catch(() => ({}))) as Partial<PainelInicialData> & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(
          payload.error || "Não foi possível carregar os indicadores do painel."
        );
      }
      setData((prev) => ({
        kpis: payload.kpis ?? prev.kpis,
        revisoesRecentes: Array.isArray(payload.revisoesRecentes)
          ? payload.revisoesRecentes
          : prev.revisoesRecentes,
        radarVigencias: payload.radarVigencias ?? prev.radarVigencias,
        radarRevisoes: payload.radarRevisoes ?? prev.radarRevisoes,
        monitoramentoSla: payload.monitoramentoSla ?? prev.monitoramentoSla,
      }));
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

  const kpis = data.kpis;
  const revisoesAbertas =
    (kpis.revisoesPorStatus.EM_ELABORACAO ?? 0) +
    (kpis.revisoesPorStatus.DEVOLVIDA_SETOR ?? 0);
  const retornosTotal =
    (kpis.revisoesPorStatus.AGUARDANDO_RESPOSTA ?? 0) +
    (kpis.revisoesPorStatus.EM_COMPARACAO ?? 0) +
    (kpis.revisoesPorStatus.CONCLUIDA ?? 0);
  const totalRevisoesTodas = revisoesAbertas + retornosTotal;
  const abertasPct =
    totalRevisoesTodas > 0
      ? Math.round((revisoesAbertas / totalRevisoesTodas) * 100)
      : 0;
  const retornosPct =
    totalRevisoesTodas > 0
      ? Math.round((retornosTotal / totalRevisoesTodas) * 100)
      : 0;

  const regularMensal =
    kpis.valorRegularMensalVigente ?? kpis.valorRegularVigente;
  const regularAnual =
    kpis.valorRegularAnualVigente ?? regularMensal * 12;
  const investimento = kpis.valorInvestimentoVigente ?? 0;

  return (
    <div className="space-y-5">
      {/* Cabeçalho da página */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Painel Inicial</h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
            Visão consolidada dos Planos de Trabalho vigentes, vencimentos de
            contratos de gestão e SLA das revisões.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/unidades"
            className="inline-flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            <FolderOpen
              className="h-3.5 w-3.5"
              style={{ color: "var(--text-muted)" }}
            />
            <span>Abrir Plano de Trabalho</span>
          </Link>

          {canCreateRevision ? (
            <Link
              href="/revisoes/nova"
              className="surface-hero inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-95"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>+ Nova Revisão</span>
            </Link>
          ) : null}
        </div>
      </div>

      {/* Estado de erro */}
      {error ? (
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs"
          style={{
            backgroundColor: "var(--rose-soft)",
            border: "1px solid var(--rose-border)",
            color: "var(--rose)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4.5 w-4.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--rose-border)",
              color: "var(--rose)",
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </button>
        </div>
      ) : null}

      {/* Cards KPI principais (1 Hero + 3 Tick-Gauge Cards) */}
      <section
        aria-label="Indicadores principais"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {/* KPI 1 (Hero): Valor Vigente Total */}
        <div className="surface-hero rounded-xl p-4 flex flex-col justify-between gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-hero-muted)" }}
            >
              Valor Vigente Total
            </span>
            <span
              className="mono text-[11px] px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: "rgba(56,189,248,0.16)",
                color: "#7dd3fc",
              }}
            >
              Anualizado
            </span>
          </div>

          <div className="text-2xl font-bold tracking-tight tabular-nums break-words">
            {loading ? "—" : formatCurrencyBRL(kpis.valorTotalVigente)}
          </div>

          <div
            className="grid grid-cols-2 gap-x-2 gap-y-1 pt-2 text-[11px] tabular-nums"
            style={{
              borderTop: "1px solid rgba(148,163,184,0.2)",
              color: "var(--text-hero-muted)",
            }}
          >
            <div className="truncate">
              Regular/mês:{" "}
              <strong style={{ color: "var(--text-hero)" }}>
                {loading ? "—" : formatCurrencyBRL(regularMensal)}
              </strong>
            </div>
            <div className="text-right truncate">
              Invest.:{" "}
              <strong style={{ color: "var(--text-hero)" }}>
                {loading ? "—" : formatCurrencyBRL(investimento)}
              </strong>
            </div>
            <div className="col-span-2 truncate">
              Regular anual (×12):{" "}
              <strong style={{ color: "var(--text-hero)" }}>
                {loading ? "—" : formatCurrencyBRL(regularAnual)}
              </strong>
            </div>
          </div>
        </div>

        {/* KPI 2: Unidades Ativas */}
        <div className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-2 text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--brand)" }}
              />
              Unidades Ativas
            </span>
            <span
              className="mono text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              Rede EMSERH
            </span>
          </div>

          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums">
                {loading ? "—" : kpis.totalUnidadesAtivas}
              </span>
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                unidades
              </span>
            </div>
            <div
              className="text-xs mt-1 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              <strong style={{ color: "var(--text-primary)" }}>
                {loading ? "—" : kpis.totalLinhasAtivas}
              </strong>{" "}
              linhas vigentes no PDT
            </div>
          </div>

          <TickGauge
            filled={loading ? 0 : kpis.totalUnidadesAtivas > 0 ? 36 : 0}
            color="var(--brand)"
          />
        </div>

        {/* KPI 3: Revisões em Aberto */}
        <div className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-2 text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--amber)" }}
              />
              Revisões em Aberto
            </span>
            <span
              className="mono text-[11px]"
              style={{ color: "var(--amber)" }}
            >
              Em fluxo
            </span>
          </div>

          <div>
            <div className="text-2xl font-bold tracking-tight tabular-nums">
              {loading ? "—" : revisoesAbertas}
            </div>
            <div
              className="text-xs mt-1 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              <strong style={{ color: "var(--text-primary)" }}>
                {loading ? "—" : kpis.revisoesPorStatus.EM_ELABORACAO ?? 0}
              </strong>{" "}
              em elaboração ·{" "}
              <strong style={{ color: "var(--text-primary)" }}>
                {loading ? "—" : kpis.revisoesPorStatus.DEVOLVIDA_SETOR ?? 0}
              </strong>{" "}
              {kpis.revisoesPorStatus.DEVOLVIDA_SETOR === 1
                ? "devolvida"
                : "devolvidas"}
            </div>
          </div>

          <TickGauge
            percent={loading ? 0 : abertasPct}
            color="var(--amber)"
          />
        </div>

        {/* KPI 4: Retornos e Conclusões */}
        <div className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-2 text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--emerald)" }}
              />
              Retornos e Conclusões
            </span>
            <span
              className="mono text-[11px]"
              style={{ color: "var(--emerald)" }}
            >
              Ciclo GCG
            </span>
          </div>

          <div>
            <div className="text-2xl font-bold tracking-tight tabular-nums">
              {loading ? "—" : retornosTotal}
            </div>
            <div
              className="text-xs mt-1 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {loading ? "—" : kpis.revisoesPorStatus.AGUARDANDO_RESPOSTA ?? 0}{" "}
              aguardando ·{" "}
              {loading ? "—" : kpis.revisoesPorStatus.EM_COMPARACAO ?? 0} comp.
              ·{" "}
              <strong style={{ color: "var(--emerald)" }}>
                {loading ? "—" : kpis.revisoesPorStatus.CONCLUIDA ?? 0}{" "}
                concluídas
              </strong>
            </div>
          </div>

          <TickGauge
            percent={loading ? 0 : retornosPct}
            color="var(--emerald)"
          />
        </div>
      </section>

      {/* Revisões Recentes + Radar de Ação */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Resumo de Revisões Recentes */}
        <section className="lg:col-span-6 surface-card rounded-xl flex flex-col">
          <div
            className="px-5 py-4 flex items-center justify-between gap-2"
            style={{ borderBottom: "1px solid var(--border-hairline)" }}
          >
            <div>
              <h2 className="text-sm font-semibold">Revisões Recentes</h2>
              <p
                className="text-xs mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                Últimas revisões registradas nos Contratos de Gestão.
              </p>
            </div>
            <Link
              href="/revisoes"
              className="shrink-0 text-xs font-semibold hover:underline"
              style={{ color: "var(--brand-text)" }}
            >
              Ver todas →
            </Link>
          </div>

          <div className="flex-1">
            {loading ? (
              <div
                className="p-8 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Carregando revisões...
              </div>
            ) : data.revisoesRecentes.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <div
                  className="mx-auto flex h-10 w-10 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: "var(--bg-inset)",
                    color: "var(--text-muted)",
                    border: "1px solid var(--border-hairline)",
                  }}
                >
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">
                    Nenhuma revisão registrada ainda
                  </p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {canCreateRevision
                      ? "Inicie uma nova revisão de PDT ou consulte as unidades no Plano de Trabalho."
                      : "Consulte as unidades no Plano de Trabalho ou acompanhe as revisões liberadas para o setor."}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {canCreateRevision ? (
                    <Link
                      href="/revisoes/nova"
                      className="surface-hero inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Nova Revisão
                    </Link>
                  ) : null}
                  <Link
                    href="/unidades"
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      border: "1px solid var(--border-strong)",
                      color: "var(--text-primary)",
                    }}
                  >
                    Ver Unidades
                  </Link>
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-2.5">
                {data.revisoesRecentes.map((rev) => {
                  const totalItens = rev.totalItens ?? 0;
                  const totalUnidades = rev.totalUnidades ?? null;

                  return (
                    <Link
                      key={rev.id}
                      href={`/revisoes/${rev.id}`}
                      className="surface-inset block rounded-lg p-3.5 space-y-2 transition-colors hover:opacity-95"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-xs truncate">
                            {rev.tituloReferencia}
                          </div>
                          <div
                            className="mono text-[11px] mt-0.5 truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            SEI {rev.processoSei} · {rev.contratoGestao} (
                            {rev.aditivoAlvo})
                          </div>
                        </div>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 mt-0.5"
                          style={{ color: "var(--text-muted)" }}
                        />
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
                              pendenteEmAtraso={
                                rev.sla.envioSei.pendenteEmAtraso
                              }
                            />
                          ) : null}
                        </div>

                        <div
                          className="mono text-[11px] tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {totalItens} {totalItens === 1 ? "item" : "itens"}
                          {totalUnidades !== null
                            ? ` · ${totalUnidades} ${
                                totalUnidades === 1 ? "unidade" : "unidades"
                              }`
                            : ""}
                        </div>
                      </div>

                      <div
                        className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span>
                          Recebimento (SEI):{" "}
                          <strong style={{ color: "var(--text-primary)" }}>
                            {formatDateBR(rev.dataChegada)}
                          </strong>
                        </span>
                        <span>
                          Prazo (SEI):{" "}
                          <strong style={{ color: "var(--text-primary)" }}>
                            {formatDateBR(rev.prazoRespostaSei)}
                          </strong>
                        </span>
                        {rev.dataEnvio ? (
                          <span>
                            Retorno GTIC: {formatDateBR(rev.dataEnvio)}
                          </span>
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
                          <span>
                            Envio GCG: {formatDateBR(rev.dataEnvioGcg)}
                          </span>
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
          radarVigencias={data.radarVigencias ?? null}
          radarRevisoes={data.radarRevisoes ?? null}
          loading={loading}
          className="lg:col-span-6"
        />
      </div>

      {/* Monitoramento SEI / GTIC / GCG */}
      <RevisaoSlaMonitorCard
        data={data.monitoramentoSla ?? null}
        loading={loading}
        compact
      />
    </div>
  );
}
