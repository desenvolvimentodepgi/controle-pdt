import { STATUS_ENVIO_SEI_LABELS } from "@/lib/format";
import { STATUS_ENVIO_SEI, type StatusEnvioSei } from "@/types/constants";

const MS_PER_DAY = 86_400_000;

export interface SlaRevisaoInput {
  id?: string;
  tituloReferencia?: string;
  processoSei?: string;
  contratoGestao?: string;
  aditivoAlvo?: string;
  statusRevisao: string;
  dataCriacao: Date | string;
  dataEnvio?: Date | string | null;
  prazoRespostaSei?: Date | string | null;
  dataEnvioCorrecao?: Date | string | null;
  dataRetornoCorrecao?: Date | string | null;
  dataEnvioGcg?: Date | string | null;
  dataRetorno?: Date | string | null;
}

export interface TempoRespostaGtic {
  ciclo1Dias: number | null;
  ciclo1EmAndamento: boolean;
  ciclo2Dias: number | null;
  ciclo2EmAndamento: boolean;
  totalDias: number;
  emAndamento: boolean;
  teveDevolucao: boolean;
}

export interface StatusEnvioSeiInfo {
  status: StatusEnvioSei;
  pendenteEmAtraso: boolean;
  diasParaPrazo: number | null;
  diasAtraso: number;
}

export interface RevisaoSlaInfo {
  gtic: TempoRespostaGtic;
  envioSei: StatusEnvioSeiInfo;
}

export interface MonitoramentoSlaItem {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  statusRevisao: string;
  dataCriacao: string;
  dataEnvio: string | null;
  prazoRespostaSei: string | null;
  dataEnvioCorrecao: string | null;
  dataRetornoCorrecao: string | null;
  dataEnvioGcg: string | null;
  dataRetorno: string | null;
  gtic: TempoRespostaGtic;
  envioSei: StatusEnvioSeiInfo;
}

export interface MonitoramentoSlaData {
  totalRevisoes: number;
  tempoMedioGticDias: number | null;
  tempoMedioCiclo1Dias: number | null;
  tempoMedioCiclo2Dias: number | null;
  qtdComDevolucao: number;
  qtdEmPosseSetor: number;
  aguardandoEnvioGcg: number;
  pendentesEnvioSei: number;
  pendentesEmAtraso: number;
  enviadosNoPrazo: number;
  enviadosEmAtraso: number;
  enviadosSemPrazo: number;
  taxaCumprimentoPrazo: number | null;
  porStatusEnvioSei: Array<{
    key: StatusEnvioSei;
    label: string;
    qtd: number;
  }>;
  itens: MonitoramentoSlaItem[];
}

function toUtcMidnightMs(
  input: Date | string | number | null | undefined
): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    const d = new Date(input);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function toIsoStringOrNull(input: Date | string | null | undefined): string | null {
  if (input === null || input === undefined) return null;
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function roundOneDecimal(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

/**
 * Computes the signed difference in whole UTC calendar days (`end - start`).
 */
export function computeUtcDaysDiff(
  start: Date | string | number,
  end: Date | string | number
): number {
  const startMs = toUtcMidnightMs(start);
  const endMs = toUtcMidnightMs(end);
  if (startMs === null || endMs === null) return 0;
  return Math.round((endMs - startMs) / MS_PER_DAY);
}

/**
 * Computes GTIC turnaround time across Cycle 1 (creation -> initial submission)
 * and Cycle 2 (return to sector -> correction submission).
 */
export function computeTempoRespostaGtic(
  revisao: Pick<
    SlaRevisaoInput,
    | "statusRevisao"
    | "dataCriacao"
    | "dataEnvio"
    | "dataEnvioCorrecao"
    | "dataRetornoCorrecao"
  >,
  todayUtcMs?: number
): TempoRespostaGtic {
  const referenceTodayMs =
    toUtcMidnightMs(todayUtcMs) ?? toUtcMidnightMs(new Date()) ?? Date.now();

  const criacaoMs = toUtcMidnightMs(revisao.dataCriacao);
  const envioMs = toUtcMidnightMs(revisao.dataEnvio);
  const envioCorrecaoMs = toUtcMidnightMs(revisao.dataEnvioCorrecao);
  const retornoCorrecaoMs = toUtcMidnightMs(revisao.dataRetornoCorrecao);

  let ciclo1Dias: number | null = null;
  let ciclo1EmAndamento = false;
  if (criacaoMs !== null && envioMs !== null) {
    ciclo1Dias = Math.max(0, computeUtcDaysDiff(criacaoMs, envioMs));
  } else if (criacaoMs !== null && revisao.statusRevisao === "EM_ELABORACAO") {
    ciclo1Dias = Math.max(0, computeUtcDaysDiff(criacaoMs, referenceTodayMs));
    ciclo1EmAndamento = true;
  }

  let ciclo2Dias: number | null = null;
  let ciclo2EmAndamento = false;
  if (envioCorrecaoMs !== null && retornoCorrecaoMs !== null) {
    ciclo2Dias = Math.max(0, computeUtcDaysDiff(envioCorrecaoMs, retornoCorrecaoMs));
  } else if (envioCorrecaoMs !== null && revisao.statusRevisao === "DEVOLVIDA_SETOR") {
    ciclo2Dias = Math.max(0, computeUtcDaysDiff(envioCorrecaoMs, referenceTodayMs));
    ciclo2EmAndamento = true;
  }

  const totalDias = (ciclo1Dias ?? 0) + (ciclo2Dias ?? 0);
  const teveDevolucao = Boolean(
    envioCorrecaoMs !== null ||
      retornoCorrecaoMs !== null ||
      revisao.statusRevisao === "DEVOLVIDA_SETOR"
  );
  const emAndamento =
    ciclo1EmAndamento ||
    ciclo2EmAndamento ||
    revisao.statusRevisao === "DEVOLVIDA_SETOR";

  return {
    ciclo1Dias,
    ciclo1EmAndamento,
    ciclo2Dias,
    ciclo2EmAndamento,
    totalDias,
    emAndamento,
    teveDevolucao,
  };
}

/**
 * Evaluates GCG/SEI dispatch deadline status (`PENDENTE`, `ENVIADO_NO_PRAZO`,
 * `ENVIADO_EM_ATRASO`, `ENVIADO_SEM_PRAZO`) and remaining/overdue days.
 */
export function computeStatusEnvioSei(
  revisao: Pick<SlaRevisaoInput, "prazoRespostaSei" | "dataEnvioGcg">,
  todayUtcMs?: number
): StatusEnvioSeiInfo {
  const referenceTodayMs =
    toUtcMidnightMs(todayUtcMs) ?? toUtcMidnightMs(new Date()) ?? Date.now();

  const envioGcgMs = toUtcMidnightMs(revisao.dataEnvioGcg);
  const prazoMs = toUtcMidnightMs(revisao.prazoRespostaSei);

  if (envioGcgMs === null) {
    if (prazoMs === null) {
      return {
        status: "PENDENTE",
        pendenteEmAtraso: false,
        diasParaPrazo: null,
        diasAtraso: 0,
      };
    }

    const diasParaPrazo = computeUtcDaysDiff(referenceTodayMs, prazoMs);
    const pendenteEmAtraso = diasParaPrazo < 0;
    return {
      status: "PENDENTE",
      pendenteEmAtraso,
      diasParaPrazo,
      diasAtraso: pendenteEmAtraso ? Math.abs(diasParaPrazo) : 0,
    };
  }

  if (prazoMs === null) {
    return {
      status: "ENVIADO_SEM_PRAZO",
      pendenteEmAtraso: false,
      diasParaPrazo: null,
      diasAtraso: 0,
    };
  }

  const diff = computeUtcDaysDiff(envioGcgMs, prazoMs);
  if (diff >= 0) {
    return {
      status: "ENVIADO_NO_PRAZO",
      pendenteEmAtraso: false,
      diasParaPrazo: diff,
      diasAtraso: 0,
    };
  }

  return {
    status: "ENVIADO_EM_ATRASO",
    pendenteEmAtraso: false,
    diasParaPrazo: diff,
    diasAtraso: Math.abs(diff),
  };
}

/**
 * Convenience helper returning both GTIC turnaround and SEI/GCG dispatch SLA info.
 */
export function computeRevisaoSla(
  revisao: SlaRevisaoInput,
  todayUtcMs?: number
): RevisaoSlaInfo {
  return {
    gtic: computeTempoRespostaGtic(revisao, todayUtcMs),
    envioSei: computeStatusEnvioSei(revisao, todayUtcMs),
  };
}

/**
 * Aggregates SLA metrics across a list of revisions for dashboards and operational monitoring.
 */
export function buildMonitoramentoSla(
  revisoes: SlaRevisaoInput[],
  todayUtcMs?: number
): MonitoramentoSlaData {
  const referenceTodayMs =
    toUtcMidnightMs(todayUtcMs) ?? toUtcMidnightMs(new Date()) ?? Date.now();

  const statusCounts: Record<StatusEnvioSei, number> = {
    PENDENTE: 0,
    ENVIADO_NO_PRAZO: 0,
    ENVIADO_EM_ATRASO: 0,
    ENVIADO_SEM_PRAZO: 0,
  };

  let totalGticDiasSum = 0;
  let totalGticCount = 0;
  let ciclo1Sum = 0;
  let ciclo1Count = 0;
  let ciclo2Sum = 0;
  let ciclo2Count = 0;
  let qtdComDevolucao = 0;
  let qtdEmPosseSetor = 0;
  let aguardandoEnvioGcg = 0;
  let pendentesEnvioSei = 0;
  let pendentesEmAtraso = 0;

  const itens: MonitoramentoSlaItem[] = revisoes.map((rev) => {
    const gtic = computeTempoRespostaGtic(rev, referenceTodayMs);
    const envioSei = computeStatusEnvioSei(rev, referenceTodayMs);

    statusCounts[envioSei.status] += 1;

    if (gtic.ciclo1Dias !== null && !gtic.ciclo1EmAndamento) {
      ciclo1Sum += gtic.ciclo1Dias;
      ciclo1Count += 1;
      totalGticDiasSum += gtic.totalDias;
      totalGticCount += 1;
    }

    if (gtic.ciclo2Dias !== null && !gtic.ciclo2EmAndamento) {
      ciclo2Sum += gtic.ciclo2Dias;
      ciclo2Count += 1;
    }

    if (gtic.teveDevolucao) {
      qtdComDevolucao += 1;
    }

    if (
      rev.statusRevisao === "EM_ELABORACAO" ||
      rev.statusRevisao === "DEVOLVIDA_SETOR"
    ) {
      qtdEmPosseSetor += 1;
    }

    if (rev.statusRevisao === "AGUARDANDO_RESPOSTA" && !rev.dataEnvioGcg) {
      aguardandoEnvioGcg += 1;
    }

    if (envioSei.status === "PENDENTE" && rev.statusRevisao !== "CONCLUIDA") {
      pendentesEnvioSei += 1;
      if (envioSei.pendenteEmAtraso) {
        pendentesEmAtraso += 1;
      }
    }

    return {
      id: rev.id ?? "",
      tituloReferencia: rev.tituloReferencia ?? "",
      processoSei: rev.processoSei ?? "",
      contratoGestao: rev.contratoGestao ?? "",
      aditivoAlvo: rev.aditivoAlvo ?? "",
      statusRevisao: rev.statusRevisao,
      dataCriacao: toIsoStringOrNull(rev.dataCriacao) ?? new Date().toISOString(),
      dataEnvio: toIsoStringOrNull(rev.dataEnvio),
      prazoRespostaSei: toIsoStringOrNull(rev.prazoRespostaSei),
      dataEnvioCorrecao: toIsoStringOrNull(rev.dataEnvioCorrecao),
      dataRetornoCorrecao: toIsoStringOrNull(rev.dataRetornoCorrecao),
      dataEnvioGcg: toIsoStringOrNull(rev.dataEnvioGcg),
      dataRetorno: toIsoStringOrNull(rev.dataRetorno),
      gtic,
      envioSei,
    };
  });

  // Sort by urgency: overdue pending first, then nearest SEI deadline, then active sector elaboration, then newest
  itens.sort((a, b) => {
    const aOverdue = a.envioSei.pendenteEmAtraso && a.statusRevisao !== "CONCLUIDA";
    const bOverdue = b.envioSei.pendenteEmAtraso && b.statusRevisao !== "CONCLUIDA";
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
    if (aOverdue && bOverdue && a.envioSei.diasAtraso !== b.envioSei.diasAtraso) {
      return b.envioSei.diasAtraso - a.envioSei.diasAtraso;
    }

    const aPendingWithDeadline =
      a.envioSei.status === "PENDENTE" &&
      a.statusRevisao !== "CONCLUIDA" &&
      a.envioSei.diasParaPrazo !== null;
    const bPendingWithDeadline =
      b.envioSei.status === "PENDENTE" &&
      b.statusRevisao !== "CONCLUIDA" &&
      b.envioSei.diasParaPrazo !== null;
    if (aPendingWithDeadline !== bPendingWithDeadline) {
      return aPendingWithDeadline ? -1 : 1;
    }
    if (aPendingWithDeadline && bPendingWithDeadline) {
      return (a.envioSei.diasParaPrazo ?? 0) - (b.envioSei.diasParaPrazo ?? 0);
    }

    const aActive = a.statusRevisao !== "CONCLUIDA";
    const bActive = b.statusRevisao !== "CONCLUIDA";
    if (aActive !== bActive) return aActive ? -1 : 1;

    return new Date(b.dataCriacao).getTime() - new Date(a.dataCriacao).getTime();
  });

  const enviadosNoPrazo = statusCounts.ENVIADO_NO_PRAZO;
  const enviadosEmAtraso = statusCounts.ENVIADO_EM_ATRASO;
  const enviadosSemPrazo = statusCounts.ENVIADO_SEM_PRAZO;
  const comPrazoAvaliado = enviadosNoPrazo + enviadosEmAtraso;

  return {
    totalRevisoes: revisoes.length,
    tempoMedioGticDias:
      totalGticCount > 0 ? roundOneDecimal(totalGticDiasSum / totalGticCount) : null,
    tempoMedioCiclo1Dias:
      ciclo1Count > 0 ? roundOneDecimal(ciclo1Sum / ciclo1Count) : null,
    tempoMedioCiclo2Dias:
      ciclo2Count > 0 ? roundOneDecimal(ciclo2Sum / ciclo2Count) : null,
    qtdComDevolucao,
    qtdEmPosseSetor,
    aguardandoEnvioGcg,
    pendentesEnvioSei,
    pendentesEmAtraso,
    enviadosNoPrazo,
    enviadosEmAtraso,
    enviadosSemPrazo,
    taxaCumprimentoPrazo:
      comPrazoAvaliado > 0
        ? roundOneDecimal((enviadosNoPrazo / comPrazoAvaliado) * 100)
        : null,
    porStatusEnvioSei: STATUS_ENVIO_SEI.map((status) => ({
      key: status,
      label: STATUS_ENVIO_SEI_LABELS[status],
      qtd: statusCounts[status],
    })),
    itens,
  };
}
