import { roundCurrency, STATUS_REVISAO_LABELS } from "@/lib/format";
import { STATUS_REVISAO, type StatusRevisao } from "@/types/constants";
import type {
  ProximoVencimentoItem,
  RadarRevisoesData,
  RadarVigenciaBucketKey,
  RadarVigenciasData,
  VigenciaBucket,
} from "@/components/dashboard-gerencial/types";

export const VIGENCIA_BUCKET_META: ReadonlyArray<{
  key: RadarVigenciaBucketKey;
  label: string;
}> = [
  { key: "VENCIDOS", label: "Vencidos" },
  { key: "ATE_90_DIAS", label: "Até 90 dias" },
  { key: "ATE_12_MESES", label: "Até 12 meses" },
  { key: "ACIMA_12_MESES", label: "Acima de 12 meses" },
];

export function getTodayUtcMidnightMs(now = new Date()): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export function computeDaysRemaining(
  targetDate: Date,
  todayUtcMidnightMs: number
): number {
  const targetUtcMidnightMs = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate()
  );
  return Math.round((targetUtcMidnightMs - todayUtcMidnightMs) / 86_400_000);
}

export function getVigenciaBucket(
  diasRestantes: number
): RadarVigenciaBucketKey {
  if (diasRestantes < 0) return "VENCIDOS";
  if (diasRestantes <= 90) return "ATE_90_DIAS";
  if (diasRestantes <= 365) return "ATE_12_MESES";
  return "ACIMA_12_MESES";
}

export interface RadarContratoSummaryInput {
  contratoGestao: string;
  aditivoAtual: string;
  proximaVigencia: string;
  diasRestantes: number;
  qtdUnidades: number;
  valorTotalAnualizado: number;
}

export interface RadarUnidadeLinhaInput {
  custeio: string;
  valorAtual: number;
  ativa?: boolean;
  archivedAt?: Date | null;
}

export interface RadarUnidadeInput {
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao: Date;
  linhas: RadarUnidadeLinhaInput[];
}

export interface RadarRevisaoItemInput {
  custeio: string;
  valorVigente: number | null;
  valorProposto: number | null;
  valorAprovado: number | null;
}

export interface RadarRevisaoInput {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  statusRevisao: string;
  itens: RadarRevisaoItemInput[];
}

export function buildRadarVigenciasFromContratos(
  contratosInput: RadarContratoSummaryInput[]
): RadarVigenciasData {
  const bucketsMap = new Map<RadarVigenciaBucketKey, VigenciaBucket>();
  for (const meta of VIGENCIA_BUCKET_META) {
    bucketsMap.set(meta.key, {
      key: meta.key,
      label: meta.label,
      qtdContratos: 0,
      qtdUnidades: 0,
      valorTotalAnualizado: 0,
    });
  }

  const contratos: ProximoVencimentoItem[] = [...contratosInput]
    .sort((a, b) => {
      if (a.diasRestantes !== b.diasRestantes) {
        return a.diasRestantes - b.diasRestantes;
      }
      if (b.valorTotalAnualizado !== a.valorTotalAnualizado) {
        return b.valorTotalAnualizado - a.valorTotalAnualizado;
      }
      return a.contratoGestao.localeCompare(b.contratoGestao, "pt-BR", {
        numeric: true,
      });
    })
    .map((c) => {
      const bucket = getVigenciaBucket(c.diasRestantes);
      const bucketAgg = bucketsMap.get(bucket)!;
      bucketAgg.qtdContratos += 1;
      bucketAgg.qtdUnidades += c.qtdUnidades;
      bucketAgg.valorTotalAnualizado = roundCurrency(
        bucketAgg.valorTotalAnualizado + c.valorTotalAnualizado
      );

      return {
        contratoGestao: c.contratoGestao,
        aditivoAtual: c.aditivoAtual,
        proximaVigencia: c.proximaVigencia,
        diasRestantes: c.diasRestantes,
        bucket,
        qtdUnidades: c.qtdUnidades,
        valorTotalAnualizado: c.valorTotalAnualizado,
      };
    });

  return {
    buckets: VIGENCIA_BUCKET_META.map((m) => bucketsMap.get(m.key)!),
    contratos,
    proximosVencimentos: contratos.slice(0, 5),
  };
}

export function buildRadarVigenciasFromUnidades(
  unidades: RadarUnidadeInput[],
  todayUtcMidnightMs = getTodayUtcMidnightMs()
): RadarVigenciasData {
  const contratosAgg = new Map<
    string,
    {
      contratoGestao: string;
      aditivosCount: Map<string, number>;
      earliestVigencia: Date;
      qtdUnidades: number;
      regularMensal: number;
      investimento: number;
    }
  >();

  for (const unidade of unidades) {
    const existing = contratosAgg.get(unidade.contratoGestao);
    const entry = existing ?? {
      contratoGestao: unidade.contratoGestao,
      aditivosCount: new Map<string, number>(),
      earliestVigencia: unidade.vigenciaContratoGestao,
      qtdUnidades: 0,
      regularMensal: 0,
      investimento: 0,
    };

    entry.qtdUnidades += 1;
    if (unidade.aditivoAtual) {
      entry.aditivosCount.set(
        unidade.aditivoAtual,
        (entry.aditivosCount.get(unidade.aditivoAtual) ?? 0) + 1
      );
    }
    if (
      unidade.vigenciaContratoGestao.getTime() <
      entry.earliestVigencia.getTime()
    ) {
      entry.earliestVigencia = unidade.vigenciaContratoGestao;
    }

    for (const linha of unidade.linhas) {
      if (linha.ativa === false || linha.archivedAt != null) continue;
      if (linha.custeio === "INVESTIMENTO") {
        entry.investimento += linha.valorAtual;
      } else {
        entry.regularMensal += linha.valorAtual;
      }
    }

    contratosAgg.set(unidade.contratoGestao, entry);
  }

  const summaries: RadarContratoSummaryInput[] = Array.from(
    contratosAgg.values()
  ).map((entry) => {
    const regMensal = roundCurrency(entry.regularMensal);
    const regAnual = roundCurrency(regMensal * 12);
    const inv = roundCurrency(entry.investimento);
    const totalAnual = roundCurrency(regAnual + inv);
    const diasRestantes = computeDaysRemaining(
      entry.earliestVigencia,
      todayUtcMidnightMs
    );

    let aditivoAtual = "—";
    let maxCount = 0;
    for (const [adit, count] of entry.aditivosCount.entries()) {
      if (count > maxCount) {
        maxCount = count;
        aditivoAtual = adit;
      }
    }

    return {
      contratoGestao: entry.contratoGestao,
      aditivoAtual,
      proximaVigencia: entry.earliestVigencia.toISOString(),
      diasRestantes,
      qtdUnidades: entry.qtdUnidades,
      valorTotalAnualizado: totalAnual,
    };
  });

  return buildRadarVigenciasFromContratos(summaries);
}

export function buildRadarRevisoes(
  revisoes: RadarRevisaoInput[]
): RadarRevisoesData {
  const revisoesStatusCounts: Record<StatusRevisao, number> = {
    EM_ELABORACAO: 0,
    AGUARDANDO_RESPOSTA: 0,
    DEVOLVIDA_SETOR: 0,
    EM_COMPARACAO: 0,
    CONCLUIDA: 0,
  };

  let revVigente = 0;
  let revProposto = 0;
  let revAprovado = 0;

  for (const rev of revisoes) {
    if (rev.statusRevisao in revisoesStatusCounts) {
      revisoesStatusCounts[rev.statusRevisao as StatusRevisao] += 1;
    }
    for (const item of rev.itens) {
      const mult = item.custeio === "INVESTIMENTO" ? 1 : 12;
      if (item.valorVigente !== null && item.valorVigente !== undefined) {
        revVigente += item.valorVigente * mult;
      }
      if (item.valorProposto !== null && item.valorProposto !== undefined) {
        revProposto += item.valorProposto * mult;
      }
      if (item.valorAprovado !== null && item.valorAprovado !== undefined) {
        revAprovado += item.valorAprovado * mult;
      }
    }
  }

  const emAndamento =
    revisoesStatusCounts.EM_ELABORACAO +
    revisoesStatusCounts.DEVOLVIDA_SETOR +
    revisoesStatusCounts.AGUARDANDO_RESPOSTA +
    revisoesStatusCounts.EM_COMPARACAO;

  const revVigenteR = roundCurrency(revVigente);
  const revPropostoR = roundCurrency(revProposto);
  const revAprovadoR = roundCurrency(revAprovado);

  return {
    totalRevisoes: revisoes.length,
    emAndamento,
    porStatus: STATUS_REVISAO.map((status) => ({
      key: status,
      label: STATUS_REVISAO_LABELS[status],
      qtd: revisoesStatusCounts[status],
    })),
    financeiro: {
      valorVigente: revVigenteR,
      valorProposto: revPropostoR,
      valorAprovado: revAprovadoR,
      deltaProposto: roundCurrency(revPropostoR - revVigenteR),
      deltaAprovado: roundCurrency(revAprovadoR - revVigenteR),
    },
    recentes: revisoes.slice(0, 4).map((rev) => ({
      id: rev.id,
      tituloReferencia: rev.tituloReferencia,
      processoSei: rev.processoSei,
      contratoGestao: rev.contratoGestao,
      aditivoAlvo: rev.aditivoAlvo,
      statusRevisao: rev.statusRevisao as StatusRevisao,
    })),
  };
}
