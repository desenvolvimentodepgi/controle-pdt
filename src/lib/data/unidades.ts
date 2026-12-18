import { unstable_cache } from "next/cache";
import { CACHE_TAGS, unidadeTag } from "@/lib/cache-tags";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import {
  buildSituacoesMap,
  fetchSituacaoRawPorUnidade,
  situacaoContratualLinhas,
  type SituacaoContratualLinha,
} from "@/lib/contratos/consultas";
import { derivarCamposContratuais } from "@/lib/contratos/situacao";
import { normalizeSearchText, parseSinalizacoes, roundCurrency } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { computeRevisaoSla } from "@/lib/sla-revisao";
import type { UnidadesApiResponse } from "@/components/plano-trabalho/types";
import type {
  CadastroUnidadeItem,
  CadastroUnidadesResponse,
} from "@/components/cadastro-unidades/types";
import type { UnidadeDetailResponse } from "@/components/unidade/types";
import type { StatusRevisao } from "@/types/domain";
import { computeEffectiveApprovedValue } from "@/app/api/revisoes/_helpers";
import {
  buildLatestRevisionByUnitMap,
  compareLinhas,
  computeLinhaTotals,
  type LatestUnitRevisionInfo,
} from "@/app/api/unidades/_helpers";

export interface UnidadesPlanoParams {
  q?: string;
  categoria?: string;
  contratoGestao?: string;
  statusRevisao?: string;
  servico?: string;
  custeio?: string;
  incluirInativas?: boolean;
}

function custeioSortRank(custeio: string): number {
  if (custeio === "REGULAR") return 0;
  if (custeio === "INVESTIMENTO") return 1;
  return 2;
}

function comparePlanoLinhas<
  T extends { custeio: string; descricao: string; codigoLinha: string | null },
>(a: T, b: T): number {
  const rankDiff = custeioSortRank(a.custeio) - custeioSortRank(b.custeio);
  if (rankDiff !== 0) return rankDiff;

  const descDiff = a.descricao.localeCompare(b.descricao, "pt-BR", {
    sensitivity: "base",
  });
  if (descDiff !== 0) return descDiff;

  const codeA = a.codigoLinha?.trim() ?? "";
  const codeB = b.codigoLinha?.trim() ?? "";
  if (codeA && !codeB) return -1;
  if (!codeA && codeB) return 1;
  return codeA.localeCompare(codeB, "pt-BR", { numeric: true });
}

interface UnidadesPlanoBaseLinha {
  id: string;
  codigoLinha: string | null;
  area: string | null;
  descricao: string;
  custeio: string;
  quantidade: number | null;
  valorUnitario: number | null;
  valorAtual: number;
  statusContratoAtual: string | null;
  tipoContratoAtual: string | null;
  fornecedorNome: string | null;
  processoSeiContratacao: string | null;
  ativa: boolean;
  archivedAt: string | null;
}

interface UnidadesPlanoBaseUnit {
  id: string;
  nome: string;
  categoria: string;
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao: string;
  ativa: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  linhas: UnidadesPlanoBaseLinha[];
}

interface UnidadesPlanoBaseDataset {
  unidadesDb: UnidadesPlanoBaseUnit[];
  latestRevByUnit: Record<string, LatestUnitRevisionInfo>;
  situacoes: Record<string, SituacaoContratualLinha> | null;
}

async function fetchUnidadesPlanoBase(
  incluirInativas: boolean
): Promise<UnidadesPlanoBaseDataset> {
  const [unidadesDb, latestRevMap] = await Promise.all([
    prisma.unidade.findMany({
      where: incluirInativas ? undefined : { ativa: true, archivedAt: null },
      select: {
        id: true,
        nome: true,
        categoria: true,
        contratoGestao: true,
        aditivoAtual: true,
        vigenciaContratoGestao: true,
        ativa: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
        linhas: {
          where: { ativa: true, archivedAt: null },
          orderBy: [
            { custeio: "asc" },
            { descricao: "asc" },
            { codigoLinha: "asc" },
          ],
          select: {
            id: true,
            codigoLinha: true,
            area: true,
            descricao: true,
            custeio: true,
            quantidade: true,
            valorUnitario: true,
            valorAtual: true,
            statusContratoAtual: true,
            tipoContratoAtual: true,
            fornecedorNome: true,
            processoSeiContratacao: true,
            ativa: true,
            archivedAt: true,
          },
        },
      },
    }),
    buildLatestRevisionByUnitMap(),
  ]);

  const situacoesMap = contratosHabilitados
    ? await situacaoContratualLinhas(unidadesDb.flatMap((u) => u.linhas))
    : null;

  return {
    unidadesDb: unidadesDb.map((u) => ({
      ...u,
      vigenciaContratoGestao: u.vigenciaContratoGestao.toISOString(),
      archivedAt: u.archivedAt ? u.archivedAt.toISOString() : null,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
      linhas: u.linhas.map((l) => ({
        ...l,
        archivedAt: l.archivedAt ? l.archivedAt.toISOString() : null,
      })),
    })),
    latestRevByUnit: Object.fromEntries(latestRevMap.entries()),
    situacoes: situacoesMap ? Object.fromEntries(situacoesMap.entries()) : null,
  };
}

const loadUnidadesPlanoActive = unstable_cache(
  () => fetchUnidadesPlanoBase(false),
  ["unidades-plano-base", "active"],
  {
    tags: [
      CACHE_TAGS.UNIDADES,
      CACHE_TAGS.LINHAS,
      CACHE_TAGS.REVISOES,
      CACHE_TAGS.CONTRATOS,
    ],
    revalidate: 60,
  }
);

const loadUnidadesPlanoAll = unstable_cache(
  () => fetchUnidadesPlanoBase(true),
  ["unidades-plano-base", "all"],
  {
    tags: [
      CACHE_TAGS.UNIDADES,
      CACHE_TAGS.LINHAS,
      CACHE_TAGS.REVISOES,
      CACHE_TAGS.CONTRATOS,
    ],
    revalidate: 60,
  }
);

export async function getUnidadesPlanoData(
  params: UnidadesPlanoParams = {}
): Promise<UnidadesApiResponse> {
  const q = params.q?.trim() ?? "";
  const categoria = params.categoria?.trim() ?? "";
  const contratoGestao = params.contratoGestao?.trim() ?? "";
  const statusRevisao = params.statusRevisao?.trim() ?? "";
  const servico = params.servico?.trim() ?? "";
  const rawCusteio = params.custeio?.trim().toUpperCase() ?? "";
  const custeioFilter =
    rawCusteio === "REGULAR" || rawCusteio === "INVESTIMENTO" ? rawCusteio : "";
  const incluirInativas = Boolean(params.incluirInativas);

  const { unidadesDb, latestRevByUnit, situacoes } = incluirInativas
    ? await loadUnidadesPlanoAll()
    : await loadUnidadesPlanoActive();

  const categoriasSet = new Set<string>();
  const contratosSet = new Set<string>();
  const servicosMap = new Map<string, string>();
  const normalizedServico = normalizeSearchText(servico);

  const enriched = unidadesDb.map((u) => {
    categoriasSet.add(u.categoria);
    contratosSet.add(u.contratoGestao);

    const isActiveUnit = u.ativa && u.archivedAt === null;
    const sortedLinhas = [...u.linhas].sort(comparePlanoLinhas);

    if (isActiveUnit) {
      for (const linha of sortedLinhas) {
        const trimmedDesc = linha.descricao.trim();
        if (!trimmedDesc) continue;
        const key = normalizeSearchText(trimmedDesc);
        if (key && !servicosMap.has(key)) {
          servicosMap.set(key, trimmedDesc);
        }
      }
    }

    const effectiveLinhas = custeioFilter
      ? sortedLinhas.filter((l) => l.custeio === custeioFilter)
      : sortedLinhas;

    let totalLinhas = 0;
    let regularSum = 0;
    let investimentoSum = 0;
    for (const linha of effectiveLinhas) {
      if (!linha.ativa || linha.archivedAt !== null) continue;
      totalLinhas += 1;
      if (linha.custeio === "INVESTIMENTO") {
        investimentoSum += linha.valorAtual;
      } else {
        regularSum += linha.valorAtual;
      }
    }

    const valorRegular = roundCurrency(regularSum);
    const valorInvestimento = roundCurrency(investimentoSum);
    const valorTotalVigente = roundCurrency(valorRegular + valorInvestimento);
    const valorRegularAnual = roundCurrency(valorRegular * 12);
    const valorTotalAnualizado = roundCurrency(
      valorRegular * 12 + valorInvestimento
    );
    const latestRev = latestRevByUnit[u.id];

    const linhasPayload = effectiveLinhas.map((l) => {
      const situacao = situacoes?.[l.id];
      const campos = derivarCamposContratuais(l, situacao);
      const matchServico = normalizedServico
        ? normalizeSearchText(l.descricao).includes(normalizedServico)
        : false;

      return {
        id: l.id,
        codigoLinha: l.codigoLinha,
        area: l.area,
        descricao: l.descricao,
        custeio: l.custeio,
        quantidade: l.quantidade,
        valorUnitario: l.valorUnitario,
        valorAtual: l.valorAtual,
        statusContratoAtual: campos.statusContratoAtual,
        tipoContratoAtual: campos.tipoContratoAtual,
        fornecedorNome: campos.fornecedorNome,
        processoSeiContratacao: campos.processoSeiContratacao,
        ...(situacao ? { contratacao: situacao } : {}),
        matchServico,
      };
    });

    const linhasMatchCount = normalizedServico
      ? linhasPayload.filter((l) => l.matchServico).length
      : 0;

    return {
      unit: {
        id: u.id,
        nome: u.nome,
        categoria: u.categoria,
        contratoGestao: u.contratoGestao,
        aditivoAtual: u.aditivoAtual,
        vigenciaContratoGestao: u.vigenciaContratoGestao,
        ativa: u.ativa,
        archivedAt: u.archivedAt,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        totalLinhas,
        valorTotalVigente,
        valorRegular,
        valorRegularAnual,
        valorInvestimento,
        valorTotalAnualizado,
        statusRevisaoMaisRecente: latestRev?.statusRevisao ?? null,
        ultimaRevisaoId: latestRev?.id ?? null,
        ultimaRevisaoTitulo: latestRev?.tituloReferencia ?? null,
        linhasMatchCount,
        linhas: linhasPayload,
      },
      linhasParaBusca: linhasPayload,
    };
  });

  const normalizedQuery = normalizeSearchText(q);

  const filtered = enriched
    .filter(({ unit, linhasParaBusca }) => {
      if (categoria && categoria !== "TODAS" && unit.categoria !== categoria) {
        return false;
      }
      if (
        contratoGestao &&
        contratoGestao !== "TODOS" &&
        unit.contratoGestao !== contratoGestao
      ) {
        return false;
      }
      if (statusRevisao && statusRevisao !== "TODOS") {
        if (statusRevisao === "SEM_REVISAO") {
          if (unit.statusRevisaoMaisRecente !== null) return false;
        } else if (unit.statusRevisaoMaisRecente !== statusRevisao) {
          return false;
        }
      }
      if (custeioFilter && unit.totalLinhas === 0) {
        return false;
      }
      if (normalizedServico && unit.linhasMatchCount === 0) {
        return false;
      }
      if (normalizedQuery) {
        const matchesUnit =
          normalizeSearchText(unit.nome).includes(normalizedQuery) ||
          normalizeSearchText(unit.contratoGestao).includes(normalizedQuery);
        if (matchesUnit) return true;

        const matchesLine = linhasParaBusca.some(
          (l) =>
            normalizeSearchText(l.descricao).includes(normalizedQuery) ||
            normalizeSearchText(l.fornecedorNome ?? "").includes(normalizedQuery) ||
            normalizeSearchText(l.processoSeiContratacao ?? "").includes(
              normalizedQuery
            ) ||
            normalizeSearchText(l.contratacao?.sucessor?.sei ?? "").includes(
              normalizedQuery
            ) ||
            normalizeSearchText(l.contratacao?.sucessor?.nome ?? "").includes(
              normalizedQuery
            ) ||
            normalizeSearchText(l.contratacao?.vigente?.nome ?? "").includes(
              normalizedQuery
            ) ||
            normalizeSearchText(l.codigoLinha ?? "").includes(normalizedQuery) ||
            normalizeSearchText(l.area ?? "").includes(normalizedQuery)
        );
        if (!matchesLine) return false;
      }
      return true;
    })
    .map(({ unit }) => unit)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const categoriasDisponiveis = Array.from(categoriasSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  );
  const contratosGestaoDisponiveis = Array.from(contratosSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  );
  const servicosDisponiveis = Array.from(servicosMap.values()).sort((a, b) =>
    a.localeCompare(b, "pt-BR", { sensitivity: "base" })
  );

  return {
    unidades: filtered,
    categoriasDisponiveis,
    contratosGestaoDisponiveis,
    servicosDisponiveis,
  };
}

// ---------------------------------------------------------------------------
// Detalhe da Unidade (eliminates 4-stage sequential waterfall)
// ---------------------------------------------------------------------------

async function fetchUnidadeDetalhe(
  id: string
): Promise<UnidadeDetailResponse | null> {
  const [
    unidade,
    linhasRaw,
    historicos,
    revisoesRaw,
    fatosRelevantes,
    auditLogs,
    situacaoRaw,
  ] = await Promise.all([
    prisma.unidade.findUnique({
      where: { id },
      select: {
        id: true,
        nome: true,
        categoria: true,
        contratoGestao: true,
        aditivoAtual: true,
        vigenciaContratoGestao: true,
        ativa: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.linhaPdt.findMany({
      where: { unidadeId: id, archivedAt: null },
      select: {
        id: true,
        unidadeId: true,
        codigoLinha: true,
        area: true,
        descricao: true,
        custeio: true,
        quantidade: true,
        valorUnitario: true,
        valorAtual: true,
        statusContratoAtual: true,
        tipoContratoAtual: true,
        processoSeiContratacao: true,
        fornecedorNome: true,
        observacao: true,
        ativa: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.historicoLinhaPdt.findMany({
      where: { unidadeId: id },
      orderBy: { dataArquivamento: "desc" },
      select: {
        id: true,
        linhaPdtId: true,
        unidadeId: true,
        revisaoId: true,
        aditivoReferencia: true,
        descricaoAnterior: true,
        custeioAnterior: true,
        valorAnterior: true,
        dataArquivamento: true,
        revisao: {
          select: {
            id: true,
            tituloReferencia: true,
            processoSei: true,
          },
        },
        linhaPdt: {
          select: {
            id: true,
            codigoLinha: true,
            area: true,
            descricao: true,
            ativa: true,
          },
        },
      },
    }),
    prisma.revisaoPdt.findMany({
      where: {
        archivedAt: null,
        itens: {
          some: {
            unidadeId: id,
            archivedAt: null,
          },
        },
      },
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
        observacaoGeral: true,
        createdAt: true,
        updatedAt: true,
        itens: {
          where: {
            unidadeId: id,
            archivedAt: null,
          },
          select: {
            id: true,
            revisaoId: true,
            unidadeId: true,
            linhaPdtId: true,
            origemItem: true,
            codigoItem: true,
            area: true,
            custeio: true,
            descricao: true,
            novaNomenclatura: true,
            quantidade: true,
            valorUnitario: true,
            valorVigente: true,
            valorProposto: true,
            diferencaSolicitada: true,
            alteracaoSolicitada: true,
            justificativaTecnica: true,
            memoriaCalculo: true,
            sinalizacoes: true,
            resultadoRetorno: true,
            valorAprovado: true,
            notaQuestionamento: true,
            precisaCorrecao: true,
            motivoDevolucao: true,
            archivedAt: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    }),
    prisma.fatoRelevanteUnidade.findMany({
      where: { unidadeId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        unidadeId: true,
        descricao: true,
        userId: true,
        userName: true,
        userRole: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.auditLog.findMany({
      where: {
        OR: [
          { unidadeId: id },
          { entityId: id },
          {
            revisao: {
              archivedAt: null,
              itens: { some: { unidadeId: id, archivedAt: null } },
            },
          },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        entityType: true,
        entityId: true,
        revisaoId: true,
        unidadeId: true,
        action: true,
        motivo: true,
        beforeJson: true,
        afterJson: true,
        userId: true,
        userName: true,
        userRole: true,
        createdAt: true,
      },
    }),
    contratosHabilitados ? fetchSituacaoRawPorUnidade(id) : Promise.resolve(null),
  ]);

  if (!unidade) return null;

  const linhas = [...linhasRaw].sort(compareLinhas);
  const totals = computeLinhaTotals(linhas);
  const situacoes =
    situacaoRaw && linhas.length > 0 ? buildSituacoesMap(linhas, situacaoRaw) : null;

  const revisoes = revisoesRaw.map((rev) => {
    const sortedItems = [...rev.itens].sort((a, b) => {
      const codeA = a.codigoItem?.trim() ?? "";
      const codeB = b.codigoItem?.trim() ?? "";
      if (codeA && !codeB) return -1;
      if (!codeA && codeB) return 1;
      if (codeA && codeB) {
        const cmp = codeA.localeCompare(codeB, "pt-BR", { numeric: true });
        if (cmp !== 0) return cmp;
      }
      return a.descricao.localeCompare(b.descricao, "pt-BR");
    });

    let totalVigente = 0;
    let totalProposto = 0;
    let totalAprovado = 0;
    let aguardandoCount = 0;
    let aprovadosIntegralCount = 0;
    let aprovadosParcialCount = 0;
    let negadosCount = 0;

    const itens = sortedItems.map((item) => {
      const valorVigente = item.valorVigente ?? null;
      const valorProposto = item.valorProposto ?? null;
      const diferencaSolicitada =
        item.diferencaSolicitada ??
        (valorProposto !== null || valorVigente !== null
          ? roundCurrency((valorProposto ?? 0) - (valorVigente ?? 0))
          : null);

      if (item.resultadoRetorno === "AGUARDANDO") aguardandoCount += 1;
      else if (item.resultadoRetorno === "APROVADO_INTEGRAL")
        aprovadosIntegralCount += 1;
      else if (item.resultadoRetorno === "APROVADO_PARCIAL")
        aprovadosParcialCount += 1;
      else if (item.resultadoRetorno === "NEGADO") negadosCount += 1;

      totalVigente += valorVigente ?? 0;
      totalProposto += valorProposto ?? 0;

      const effectiveApprovedValue = computeEffectiveApprovedValue({
        origemItem: item.origemItem,
        alteracaoSolicitada: item.alteracaoSolicitada,
        resultadoRetorno: item.resultadoRetorno,
        valorVigente,
        valorProposto,
        valorAprovado: item.valorAprovado ?? null,
      });

      if (effectiveApprovedValue !== null) {
        totalAprovado += effectiveApprovedValue;
      }

      const diferencaAprovada =
        effectiveApprovedValue !== null
          ? roundCurrency(effectiveApprovedValue - (valorVigente ?? 0))
          : null;

      return {
        ...item,
        archivedAt: item.archivedAt ? item.archivedAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
        diferencaSolicitada,
        diferencaAprovada,
        sinalizacoesParsed: parseSinalizacoes(item.sinalizacoes),
      };
    });

    const roundedVigente = roundCurrency(totalVigente);
    const roundedProposto = roundCurrency(totalProposto);
    const roundedAprovado = roundCurrency(totalAprovado);

    return {
      id: rev.id,
      tituloReferencia: rev.tituloReferencia,
      processoSei: rev.processoSei,
      contratoGestao: rev.contratoGestao,
      aditivoAlvo: rev.aditivoAlvo,
      tipoCusteio: rev.tipoCusteio,
      statusRevisao: rev.statusRevisao,
      dataChegada: rev.dataChegada ? rev.dataChegada.toISOString() : null,
      dataCriacao: rev.dataCriacao.toISOString(),
      dataEnvio: rev.dataEnvio ? rev.dataEnvio.toISOString() : null,
      prazoRespostaSei: rev.prazoRespostaSei
        ? rev.prazoRespostaSei.toISOString()
        : null,
      dataEnvioCorrecao: rev.dataEnvioCorrecao
        ? rev.dataEnvioCorrecao.toISOString()
        : null,
      dataRetornoCorrecao: rev.dataRetornoCorrecao
        ? rev.dataRetornoCorrecao.toISOString()
        : null,
      dataEnvioGcg: rev.dataEnvioGcg ? rev.dataEnvioGcg.toISOString() : null,
      dataRetorno: rev.dataRetorno ? rev.dataRetorno.toISOString() : null,
      observacaoGeral: rev.observacaoGeral,
      createdAt: rev.createdAt.toISOString(),
      updatedAt: rev.updatedAt.toISOString(),
      itens,
      sla: computeRevisaoSla(rev),
      comparativo: {
        totalItens: itens.length,
        totalVigente: roundedVigente,
        totalProposto: roundedProposto,
        diferencaSolicitada: roundCurrency(roundedProposto - roundedVigente),
        totalAprovado: roundedAprovado,
        diferencaAprovada: roundCurrency(roundedAprovado - roundedVigente),
        aguardandoCount,
        aprovadosIntegralCount,
        aprovadosParcialCount,
        negadosCount,
      },
    };
  });

  const latestRevision = revisoes[0] ?? null;

  return {
    unidade: {
      id: unidade.id,
      nome: unidade.nome,
      categoria: unidade.categoria,
      contratoGestao: unidade.contratoGestao,
      aditivoAtual: unidade.aditivoAtual,
      vigenciaContratoGestao: unidade.vigenciaContratoGestao.toISOString(),
      ativa: unidade.ativa,
      archivedAt: unidade.archivedAt ? unidade.archivedAt.toISOString() : null,
      createdAt: unidade.createdAt.toISOString(),
      updatedAt: unidade.updatedAt.toISOString(),
      totalLinhas: totals.totalLinhas,
      valorTotalVigente: totals.valorTotalVigente,
      valorRegular: totals.valorRegular,
      valorInvestimento: totals.valorInvestimento,
      statusRevisaoMaisRecente: (latestRevision?.statusRevisao ??
        null) as UnidadeDetailResponse["unidade"]["statusRevisaoMaisRecente"],
      ultimaRevisaoId: latestRevision?.id ?? null,
      ultimaRevisaoTitulo: latestRevision?.tituloReferencia ?? null,
    },
    linhas: linhas.map((linha) => ({
      ...linha,
      archivedAt: linha.archivedAt ? linha.archivedAt.toISOString() : null,
      createdAt: linha.createdAt.toISOString(),
      updatedAt: linha.updatedAt.toISOString(),
      ...(situacoes?.get(linha.id) ? { contratacao: situacoes.get(linha.id) } : {}),
    })),
    historicos: historicos.map((h) => ({
      ...h,
      dataArquivamento: h.dataArquivamento.toISOString(),
    })),
    revisoes,
    fatosRelevantes: fatosRelevantes.map((f) => ({
      ...f,
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
    })),
    auditLogs: auditLogs.map((log) => ({
      ...log,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}

export async function getUnidadeDetalheData(
  id: string
): Promise<UnidadeDetailResponse | null> {
  const cached = unstable_cache(
    async (unitId: string) => fetchUnidadeDetalhe(unitId),
    ["unidade-detalhe", id],
    {
      tags: [
        unidadeTag(id),
        CACHE_TAGS.LINHAS,
        CACHE_TAGS.REVISOES,
        CACHE_TAGS.CONTRATOS,
      ],
      revalidate: 60,
    }
  );
  return cached(id);
}

const loadCadastroUnidadesCached = unstable_cache(
  async (): Promise<CadastroUnidadesResponse> => {
    const [unidadesDb, latestRevMap] = await Promise.all([
      prisma.unidade.findMany({
        select: {
          id: true,
          nome: true,
          categoria: true,
          contratoGestao: true,
          aditivoAtual: true,
          vigenciaContratoGestao: true,
          ativa: true,
          archivedAt: true,
          createdAt: true,
          updatedAt: true,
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
      buildLatestRevisionByUnitMap(),
    ]);

    const categoriasSet = new Set<string>();
    const contratosSet = new Set<string>();

    const unidades: CadastroUnidadeItem[] = unidadesDb
      .map((u) => {
        if (u.categoria) categoriasSet.add(u.categoria);
        if (u.contratoGestao) contratosSet.add(u.contratoGestao);
        const totals = computeLinhaTotals(u.linhas);
        const valorRegularAnual = roundCurrency(totals.valorRegular * 12);
        const valorTotalAnualizado = roundCurrency(
          valorRegularAnual + totals.valorInvestimento
        );
        const latestRev = latestRevMap.get(u.id);
        return {
          id: u.id,
          nome: u.nome,
          categoria: u.categoria,
          contratoGestao: u.contratoGestao,
          aditivoAtual: u.aditivoAtual,
          vigenciaContratoGestao: u.vigenciaContratoGestao.toISOString(),
          ativa: u.ativa,
          archivedAt: u.archivedAt ? u.archivedAt.toISOString() : null,
          createdAt: u.createdAt.toISOString(),
          updatedAt: u.updatedAt.toISOString(),
          totalLinhas: totals.totalLinhas,
          valorTotalVigente: totals.valorTotalVigente,
          valorRegular: totals.valorRegular,
          valorRegularAnual,
          valorInvestimento: totals.valorInvestimento,
          valorTotalAnualizado,
          statusRevisaoMaisRecente: (latestRev?.statusRevisao ?? null) as StatusRevisao | null,
          ultimaRevisaoId: latestRev?.id ?? null,
          ultimaRevisaoTitulo: latestRev?.tituloReferencia ?? null,
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return {
      unidades,
      categoriasDisponiveis: Array.from(categoriasSet).sort((a, b) =>
        a.localeCompare(b, "pt-BR")
      ),
      contratosGestaoDisponiveis: Array.from(contratosSet).sort((a, b) =>
        a.localeCompare(b, "pt-BR", { numeric: true })
      ),
    };
  },
  ["cadastro-unidades-resumo"],
  {
    tags: [CACHE_TAGS.UNIDADES, CACHE_TAGS.LINHAS, CACHE_TAGS.REVISOES],
    revalidate: 60,
  }
);

export async function getCadastroUnidadesData(): Promise<CadastroUnidadesResponse> {
  return loadCadastroUnidadesCached();
}
