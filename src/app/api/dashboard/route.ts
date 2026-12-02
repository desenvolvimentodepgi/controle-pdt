import { NextResponse } from "next/server";
import { roundCurrency } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import {
  buildRadarRevisoes,
  buildRadarVigenciasFromUnidades,
} from "@/lib/radar-acao";
import { buildMonitoramentoSla, computeRevisaoSla } from "@/lib/sla-revisao";
import type { StatusRevisao } from "@/types/domain";
import { requireActiveUser } from "../auth/_session";
import {
  buildLatestRevisionByUnitMap,
  computeLinhaTotals,
} from "../unidades/_helpers";

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const [unidadesAtivas, revisoesAtivas, latestRevMap] = await Promise.all([
    prisma.unidade.findMany({
      where: { ativa: true, archivedAt: null },
      orderBy: { nome: "asc" },
      include: {
        linhas: {
          where: { ativa: true, archivedAt: null },
          select: {
            custeio: true,
            valorAtual: true,
            ativa: true,
            archivedAt: true,
          },
        },
      },
    }),
    prisma.revisaoPdt.findMany({
      where: { archivedAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        tituloReferencia: true,
        processoSei: true,
        contratoGestao: true,
        aditivoAlvo: true,
        tipoCusteio: true,
        statusRevisao: true,
        dataChegada: true,
        dataCriacao: true,
        dataEnvio: true,
        prazoRespostaSei: true,
        dataEnvioCorrecao: true,
        dataRetornoCorrecao: true,
        dataEnvioGcg: true,
        dataRetorno: true,
        createdAt: true,
        itens: {
          where: { archivedAt: null },
          select: {
            unidadeId: true,
            custeio: true,
            valorVigente: true,
            valorProposto: true,
            valorAprovado: true,
          },
        },
      },
    }),
    buildLatestRevisionByUnitMap(),
  ]);

  let totalLinhasAtivas = 0;
  let regularSum = 0;
  let investimentoSum = 0;

  const unidadesResumo = unidadesAtivas
    .map((unidade) => {
      const totals = computeLinhaTotals(unidade.linhas);
      for (const linha of unidade.linhas) {
        if (!linha.ativa || linha.archivedAt !== null) continue;
        totalLinhasAtivas += 1;
        if (linha.custeio === "INVESTIMENTO") {
          investimentoSum += linha.valorAtual;
        } else {
          regularSum += linha.valorAtual;
        }
      }

      const latestRev = latestRevMap.get(unidade.id);

      return {
        id: unidade.id,
        nome: unidade.nome,
        categoria: unidade.categoria,
        contratoGestao: unidade.contratoGestao,
        aditivoAtual: unidade.aditivoAtual,
        vigenciaContratoGestao: unidade.vigenciaContratoGestao,
        totalLinhas: totals.totalLinhas,
        valorTotalVigente: totals.valorTotalVigente,
        statusRevisaoMaisRecente: latestRev?.statusRevisao ?? null,
        ultimaRevisaoId: latestRev?.id ?? null,
        ultimaRevisaoTitulo: latestRev?.tituloReferencia ?? null,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const revisoesPorStatus: Record<StatusRevisao, number> = {
    EM_ELABORACAO: 0,
    DEVOLVIDA_SETOR: 0,
    AGUARDANDO_RESPOSTA: 0,
    EM_COMPARACAO: 0,
    CONCLUIDA: 0,
  };

  for (const rev of revisoesAtivas) {
    if (rev.statusRevisao in revisoesPorStatus) {
      revisoesPorStatus[rev.statusRevisao as StatusRevisao] += 1;
    }
  }

  const revisoesEmAndamento =
    revisoesPorStatus.EM_ELABORACAO +
    revisoesPorStatus.DEVOLVIDA_SETOR +
    revisoesPorStatus.AGUARDANDO_RESPOSTA +
    revisoesPorStatus.EM_COMPARACAO;

  const revisoesRecentes = revisoesAtivas.slice(0, 6).map((rev) => {
    const distinctUnits = new Set(rev.itens.map((item) => item.unidadeId));
    let totalVigente = 0;
    let totalProposto = 0;
    for (const item of rev.itens) {
      totalVigente += item.valorVigente ?? 0;
      totalProposto += item.valorProposto ?? 0;
    }

    return {
      id: rev.id,
      tituloReferencia: rev.tituloReferencia,
      processoSei: rev.processoSei,
      contratoGestao: rev.contratoGestao,
      aditivoAlvo: rev.aditivoAlvo,
      tipoCusteio: rev.tipoCusteio,
      statusRevisao: rev.statusRevisao,
      dataChegada: rev.dataChegada,
      dataCriacao: rev.dataCriacao,
      dataEnvio: rev.dataEnvio,
      prazoRespostaSei: rev.prazoRespostaSei,
      dataEnvioCorrecao: rev.dataEnvioCorrecao,
      dataRetornoCorrecao: rev.dataRetornoCorrecao,
      dataEnvioGcg: rev.dataEnvioGcg,
      dataRetorno: rev.dataRetorno,
      createdAt: rev.createdAt,
      totalItens: rev.itens.length,
      totalUnidades: distinctUnits.size,
      totalVigente: roundCurrency(totalVigente),
      totalProposto: roundCurrency(totalProposto),
      sla: computeRevisaoSla(rev),
    };
  });

  const valorRegularMensalVigente = roundCurrency(regularSum);
  const valorRegularVigente = valorRegularMensalVigente;
  const valorRegularAnualVigente = roundCurrency(valorRegularMensalVigente * 12);
  const valorInvestimentoVigente = roundCurrency(investimentoSum);
  const valorTotalVigente = roundCurrency(
    valorRegularAnualVigente + valorInvestimentoVigente
  );

  const radarVigencias = buildRadarVigenciasFromUnidades(unidadesAtivas);
  const radarRevisoes = buildRadarRevisoes(revisoesAtivas);
  const monitoramentoSla = buildMonitoramentoSla(revisoesAtivas);

  return NextResponse.json(
    {
      kpis: {
        totalUnidadesAtivas: unidadesAtivas.length,
        totalLinhasAtivas,
        valorTotalVigente,
        valorRegularMensalVigente,
        valorRegularVigente,
        valorRegularAnualVigente,
        valorInvestimentoVigente,
        revisoesPorStatus,
        revisoesEmAndamento,
      },
      revisoesRecentes,
      unidadesResumo,
      radarVigencias,
      radarRevisoes,
      monitoramentoSla,
    },
    { status: 200 }
  );
}
