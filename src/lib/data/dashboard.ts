import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import {
  situacaoContratualLinhas,
  type SituacaoContratualLinha,
} from "@/lib/contratos/consultas";
import {
  derivarCamposContratuais,
  derivarMetricasLinha,
  normalizarStatusContrato,
  normalizarTipoContrato,
} from "@/lib/contratos/situacao";
import {
  roundCurrency,
  STATUS_CONTRATO_LABELS,
  TIPO_CONTRATO_LABELS,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";
import {
  buildRadarRevisoes,
  buildRadarVigenciasFromContratos,
  buildRadarVigenciasFromUnidades,
  computeDaysRemaining,
  getTodayUtcMidnightMs,
} from "@/lib/radar-acao";
import {
  buildMonitoramentoSla,
  computeRevisaoSla,
  type MonitoramentoSlaData,
  type RevisaoSlaInfo,
} from "@/lib/sla-revisao";
import {
  normalizeServiceKey,
  resolveServiceTaxonomy,
  SERVICE_SUBCATEGORIAS,
} from "@/lib/service-taxonomy";
import {
  STATUS_CONTRATO,
  TIPO_CONTRATO,
  UNIDADE_CATEGORIAS,
  type StatusRevisao,
} from "@/types/domain";
import type {
  DashboardGerencialResponse,
  GovernancaSlice,
  MatrizContratoRow,
  MatrizUnidadeRow,
  ParetoGrupoItem,
  ParetoLinhaDetalhe,
  ParetoObjetoItem,
  ParetoServicoItem,
  RadarRevisoesData,
  RadarVigenciasData,
  ServicoFilterOption,
  TipoUnidadeResumo,
  UnidadeFilterOption,
} from "@/components/dashboard-gerencial/types";

export interface PainelInicialKpis {
  totalUnidadesAtivas: number;
  totalLinhasAtivas: number;
  valorTotalVigente: number;
  valorRegularMensalVigente: number;
  valorRegularVigente: number;
  valorRegularAnualVigente: number;
  valorInvestimentoVigente: number;
  revisoesPorStatus: Record<StatusRevisao, number>;
  revisoesEmAndamento: number;
}

export interface PainelInicialRevisaoRecente {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  tipoCusteio: string | null;
  statusRevisao: string;
  dataChegada: string | null;
  dataCriacao: string;
  dataEnvio: string | null;
  prazoRespostaSei: string | null;
  dataEnvioCorrecao: string | null;
  dataRetornoCorrecao: string | null;
  dataEnvioGcg: string | null;
  dataRetorno: string | null;
  createdAt: string;
  totalItens: number;
  totalUnidades: number;
  totalVigente: number;
  totalProposto: number;
  sla: RevisaoSlaInfo;
}

export interface PainelInicialData {
  kpis: PainelInicialKpis;
  revisoesRecentes: PainelInicialRevisaoRecente[];
  radarVigencias: RadarVigenciasData;
  radarRevisoes: RadarRevisoesData;
  monitoramentoSla: MonitoramentoSlaData;
}

const loadPainelInicialCached = unstable_cache(
  async (): Promise<PainelInicialData> => {
    const [unidadesAtivas, revisoesAtivas] = await Promise.all([
      prisma.unidade.findMany({
        where: { ativa: true, archivedAt: null },
        orderBy: { nome: "asc" },
        select: {
          id: true,
          nome: true,
          categoria: true,
          contratoGestao: true,
          aditivoAtual: true,
          vigenciaContratoGestao: true,
          linhas: {
            where: { ativa: true, archivedAt: null },
            select: {
              custeio: true,
              valorAtual: true,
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
    ]);

    let totalLinhasAtivas = 0;
    let regularSum = 0;
    let investimentoSum = 0;

    for (const unidade of unidadesAtivas) {
      for (const linha of unidade.linhas) {
        totalLinhasAtivas += 1;
        if (linha.custeio === "INVESTIMENTO") {
          investimentoSum += linha.valorAtual;
        } else {
          regularSum += linha.valorAtual;
        }
      }
    }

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

    const revisoesRecentes: PainelInicialRevisaoRecente[] = revisoesAtivas
      .slice(0, 6)
      .map((rev) => {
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
          createdAt: rev.createdAt.toISOString(),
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

    return {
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
      radarVigencias,
      radarRevisoes,
      monitoramentoSla,
    };
  },
  ["painel-inicial"],
  {
    tags: [CACHE_TAGS.UNIDADES, CACHE_TAGS.LINHAS, CACHE_TAGS.REVISOES],
    revalidate: 60,
  }
);

export async function getPainelInicialData(): Promise<PainelInicialData> {
  return loadPainelInicialCached();
}

// ---------------------------------------------------------------------------
// Dashboard Gerencial
// ---------------------------------------------------------------------------

export interface DashboardGerencialFilters {
  categoria?: string;
  unidadeId?: string;
  contratoGestao?: string;
  custeio?: string;
  subcategoria?: string;
  servico?: string;
  statusContrato?: string;
  tipoContrato?: string;
}

const STATUS_CONTRATO_ORDER = [...STATUS_CONTRATO] as const;
const TIPO_CONTRATO_ORDER = [...TIPO_CONTRATO] as const;

function roundPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

function annualizedLineValue(custeio: string, valorAtual: number): number {
  return custeio === "INVESTIMENTO"
    ? roundCurrency(valorAtual)
    : roundCurrency(valorAtual * 12);
}

function getStatusContratoLabel(key: string): string {
  return (STATUS_CONTRATO_LABELS as Record<string, string>)[key] ?? key;
}

function getTipoContratoLabel(key: string): string {
  return (TIPO_CONTRATO_LABELS as Record<string, string>)[key] ?? key;
}

interface GerencialBaseLinha {
  id: string;
  descricao: string;
  custeio: string;
  quantidade: number | null;
  valorUnitario: number | null;
  valorAtual: number;
  statusContratoAtual: string | null;
  tipoContratoAtual: string | null;
}

interface GerencialBaseUnidade {
  id: string;
  nome: string;
  categoria: string;
  contratoGestao: string;
  aditivoAtual: string;
  vigenciaContratoGestao: string;
  linhas: GerencialBaseLinha[];
}

interface GerencialBaseRevisao {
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
  itens: Array<{
    unidadeId: string;
    custeio: string;
    valorVigente: number | null;
    valorProposto: number | null;
    valorAprovado: number | null;
  }>;
}

interface GerencialBaseDataset {
  unidadesAtivas: GerencialBaseUnidade[];
  revisoesAtivas: GerencialBaseRevisao[];
  situacoes: Record<string, SituacaoContratualLinha> | null;
}

const loadDashboardGerencialBase = unstable_cache(
  async (): Promise<GerencialBaseDataset> => {
    const [unidadesDb, revisoesDb] = await Promise.all([
      prisma.unidade.findMany({
        where: { ativa: true, archivedAt: null },
        orderBy: { nome: "asc" },
        select: {
          id: true,
          nome: true,
          categoria: true,
          contratoGestao: true,
          aditivoAtual: true,
          vigenciaContratoGestao: true,
          linhas: {
            where: { ativa: true, archivedAt: null },
            select: {
              id: true,
              descricao: true,
              custeio: true,
              quantidade: true,
              valorUnitario: true,
              valorAtual: true,
              statusContratoAtual: true,
              tipoContratoAtual: true,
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
          statusRevisao: true,
          dataCriacao: true,
          dataEnvio: true,
          prazoRespostaSei: true,
          dataEnvioCorrecao: true,
          dataRetornoCorrecao: true,
          dataEnvioGcg: true,
          dataRetorno: true,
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
    ]);

    const situacoesMap = contratosHabilitados
      ? await situacaoContratualLinhas(unidadesDb.flatMap((u) => u.linhas))
      : null;

    const situacoesRecord: Record<string, SituacaoContratualLinha> | null =
      situacoesMap ? Object.fromEntries(situacoesMap.entries()) : null;

    return {
      unidadesAtivas: unidadesDb.map((u) => ({
        ...u,
        vigenciaContratoGestao: u.vigenciaContratoGestao.toISOString(),
      })),
      revisoesAtivas: revisoesDb.map((r) => ({
        ...r,
        dataCriacao: r.dataCriacao.toISOString(),
        dataEnvio: r.dataEnvio ? r.dataEnvio.toISOString() : null,
        prazoRespostaSei: r.prazoRespostaSei ? r.prazoRespostaSei.toISOString() : null,
        dataEnvioCorrecao: r.dataEnvioCorrecao
          ? r.dataEnvioCorrecao.toISOString()
          : null,
        dataRetornoCorrecao: r.dataRetornoCorrecao
          ? r.dataRetornoCorrecao.toISOString()
          : null,
        dataEnvioGcg: r.dataEnvioGcg ? r.dataEnvioGcg.toISOString() : null,
        dataRetorno: r.dataRetorno ? r.dataRetorno.toISOString() : null,
      })),
      situacoes: situacoesRecord,
    };
  },
  ["dashboard-gerencial-base-v2"],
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

export async function getDashboardGerencialData(
  filters: DashboardGerencialFilters = {}
): Promise<DashboardGerencialResponse> {
  const filterCategoria = filters.categoria?.trim() || "";
  const filterUnidadeId = filters.unidadeId?.trim() || "";
  const filterContrato = filters.contratoGestao?.trim() || "";
  const filterCusteio = filters.custeio?.trim().toUpperCase() || "";
  const filterSubcategoria = filters.subcategoria?.trim() || "";
  const filterServico = filters.servico?.trim() || "";
  const filterStatusContrato = filters.statusContrato?.trim() || "";
  const filterTipoContrato = filters.tipoContrato?.trim() || "";

  const normalizedFilterSubcategoria = filterSubcategoria
    ? normalizeServiceKey(filterSubcategoria)
    : "";
  const normalizedFilterServico = filterServico
    ? normalizeServiceKey(filterServico)
    : "";

  const hasLineLevelFilter = Boolean(
    filterCusteio ||
      filterSubcategoria ||
      filterServico ||
      filterStatusContrato ||
      filterTipoContrato
  );

  const { unidadesAtivas, revisoesAtivas, situacoes } =
    await loadDashboardGerencialBase();

  // 1. Build complete filterOptions BEFORE applying filters
  const categoriasSet = new Set<string>();
  const contratosSet = new Set<string>();
  const subcategoriasSet = new Set<string>();
  const servicosMap = new Map<string, ServicoFilterOption>();

  for (const unidade of unidadesAtivas) {
    if (unidade.categoria) categoriasSet.add(unidade.categoria);
    if (unidade.contratoGestao) contratosSet.add(unidade.contratoGestao);
    for (const linha of unidade.linhas) {
      const tax = resolveServiceTaxonomy(linha.descricao);
      subcategoriasSet.add(tax.subcategoria);
      const desc = linha.descricao.trim();
      if (desc && !servicosMap.has(desc)) {
        servicosMap.set(desc, {
          value: desc,
          label: desc,
          subcategoria: tax.subcategoria,
          categoriaObjeto: tax.categoriaObjeto,
        });
      }
    }
  }

  const canonicalCategoryOrder = new Map<string, number>(
    UNIDADE_CATEGORIAS.map((cat, idx) => [cat, idx])
  );
  const categoriasOptions = Array.from(categoriasSet).sort((a, b) => {
    const idxA = canonicalCategoryOrder.get(a) ?? 999;
    const idxB = canonicalCategoryOrder.get(b) ?? 999;
    if (idxA !== idxB) return idxA - idxB;
    return a.localeCompare(b, "pt-BR");
  });

  const unidadesOptions: UnidadeFilterOption[] = unidadesAtivas
    .map((u) => ({
      id: u.id,
      nome: u.nome,
      categoria: u.categoria,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const contratosOptions = Array.from(contratosSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR", { numeric: true })
  );

  const canonicalSubcatOrder = new Map<string, number>(
    SERVICE_SUBCATEGORIAS.map((sub, idx) => [sub, idx])
  );
  const subcategoriasOptions = Array.from(
    new Set([...SERVICE_SUBCATEGORIAS, ...subcategoriasSet])
  ).sort((a, b) => {
    const idxA = canonicalSubcatOrder.get(a) ?? 999;
    const idxB = canonicalSubcatOrder.get(b) ?? 999;
    if (idxA !== idxB) return idxA - idxB;
    return a.localeCompare(b, "pt-BR");
  });

  const servicosOptions = Array.from(servicosMap.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "pt-BR")
  );

  const statusContratosOptions = STATUS_CONTRATO_ORDER.map((key) => ({
    value: key,
    label: getStatusContratoLabel(key),
  }));

  const tiposContratoOptions = TIPO_CONTRATO_ORDER.map((key) => ({
    value: key,
    label: getTipoContratoLabel(key),
  }));

  // 2. Apply filters to units & lines
  interface EnrichedLine {
    id: string;
    unidadeId: string;
    unidadeNome: string;
    unidadeCategoria: string;
    descricao: string;
    categoriaObjeto: string;
    subcategoria: string;
    custeio: string;
    quantidade: number | null;
    valorUnitario: number | null;
    valorAtual: number;
    valorTotalContratado: number | null;
    diferencaContratado: number | null;
    percentualDiferenca: number | null;
    valorAnualizado: number;
    statusKey: string;
    tipoKey: string;
  }

  interface FilteredUnit {
    id: string;
    nome: string;
    categoria: string;
    contratoGestao: string;
    aditivoAtual: string;
    vigenciaContratoGestao: Date;
    linhas: EnrichedLine[];
  }

  const filteredUnits: FilteredUnit[] = [];
  const allFilteredLines: EnrichedLine[] = [];

  for (const unidade of unidadesAtivas) {
    if (filterCategoria && unidade.categoria !== filterCategoria) continue;
    if (filterUnidadeId && unidade.id !== filterUnidadeId) continue;
    if (filterContrato && unidade.contratoGestao !== filterContrato) continue;

    const matchingLines: EnrichedLine[] = [];

    for (const linha of unidade.linhas) {
      const tax = resolveServiceTaxonomy(linha.descricao);
      const campos = derivarCamposContratuais(
        {
          statusContratoAtual: linha.statusContratoAtual,
          tipoContratoAtual: linha.tipoContratoAtual,
          fornecedorNome: null,
          processoSeiContratacao: null,
        },
        situacoes?.[linha.id]
      );
      const statusKey = normalizarStatusContrato(campos.statusContratoAtual);
      const tipoKey = normalizarTipoContrato(campos.tipoContratoAtual);

      if (filterCusteio && linha.custeio !== filterCusteio) continue;
      if (
        normalizedFilterSubcategoria &&
        normalizeServiceKey(tax.subcategoria) !== normalizedFilterSubcategoria
      ) {
        continue;
      }
      if (normalizedFilterServico) {
        const descNorm = normalizeServiceKey(linha.descricao);
        const objNorm = normalizeServiceKey(tax.categoriaObjeto);
        if (
          descNorm !== normalizedFilterServico &&
          objNorm !== normalizedFilterServico
        ) {
          continue;
        }
      }
      if (filterStatusContrato && statusKey !== filterStatusContrato) continue;
      if (filterTipoContrato && tipoKey !== filterTipoContrato) continue;

      const metricas = derivarMetricasLinha(
        {
          quantidade: linha.quantidade,
          valorUnitario: linha.valorUnitario,
          valorAtual: linha.valorAtual,
        },
        situacoes?.[linha.id]
      );
      const enriched: EnrichedLine = {
        id: linha.id,
        unidadeId: unidade.id,
        unidadeNome: unidade.nome,
        unidadeCategoria: unidade.categoria,
        descricao: linha.descricao.trim(),
        categoriaObjeto: tax.categoriaObjeto,
        subcategoria: tax.subcategoria,
        custeio: linha.custeio,
        quantidade: metricas.quantidade,
        valorUnitario: metricas.valorUnitario,
        valorAtual: roundCurrency(linha.valorAtual),
        valorTotalContratado: metricas.valorTotalContratado,
        diferencaContratado: metricas.diferenca,
        percentualDiferenca: metricas.percentualDiferenca,
        valorAnualizado: annualizedLineValue(linha.custeio, linha.valorAtual),
        statusKey,
        tipoKey,
      };
      matchingLines.push(enriched);
      allFilteredLines.push(enriched);
    }

    if (hasLineLevelFilter && matchingLines.length === 0) {
      continue;
    }

    filteredUnits.push({
      id: unidade.id,
      nome: unidade.nome,
      categoria: unidade.categoria,
      contratoGestao: unidade.contratoGestao,
      aditivoAtual: unidade.aditivoAtual,
      vigenciaContratoGestao: new Date(unidade.vigenciaContratoGestao),
      linhas: matchingLines,
    });
  }

  // 3. Global KPIs
  let regularMensalSum = 0;
  let investimentoSum = 0;
  let totalLinhasRegular = 0;
  let totalLinhasInvestimento = 0;
  let totalClassificadosStatus = 0;
  let totalEmExecucao = 0;
  let totalClassificadosTipo = 0;
  let totalNaoContratado = 0;
  let valorAnualNaoContratado = 0;
  const totalNaoInformadoStatus = 0;
  const valorAnualNaoInformadoStatus = 0;
  let totalIndenizatorio = 0;
  let valorAnualIndenizatorio = 0;

  const distinctObjetos = new Set<string>();
  const distinctGrupos = new Set<string>();

  for (const linha of allFilteredLines) {
    distinctObjetos.add(linha.categoriaObjeto);
    distinctGrupos.add(linha.subcategoria);

    if (linha.custeio === "INVESTIMENTO") {
      totalLinhasInvestimento += 1;
      investimentoSum += linha.valorAtual;
    } else {
      totalLinhasRegular += 1;
      regularMensalSum += linha.valorAtual;
    }

    totalClassificadosStatus += 1;
    if (linha.statusKey === "CONTRATO_EM_EXECUCAO") {
      totalEmExecucao += 1;
    }
    if (linha.statusKey === "NAO_CONTRATADO") {
      totalNaoContratado += 1;
      valorAnualNaoContratado += linha.valorAnualizado;
    }

    totalClassificadosTipo += 1;
    if (linha.tipoKey === "INDENIZATORIO") {
      totalIndenizatorio += 1;
      valorAnualIndenizatorio += linha.valorAnualizado;
    }
  }

  const valorRegularMensal = roundCurrency(regularMensalSum);
  const valorRegularAnual = roundCurrency(valorRegularMensal * 12);
  const valorInvestimento = roundCurrency(investimentoSum);
  const valorTotalAnualizado = roundCurrency(valorRegularAnual + valorInvestimento);

  const pctRegularAnual =
    valorTotalAnualizado > 0
      ? roundPct((valorRegularAnual / valorTotalAnualizado) * 100)
      : 0;
  const pctInvestimento =
    valorTotalAnualizado > 0 ? roundPct(100 - pctRegularAnual) : 0;

  const totalLinhas = allFilteredLines.length;
  const totalUnidades = filteredUnits.length;
  const unidadesComLinhas = filteredUnits.filter((u) => u.linhas.length > 0).length;

  const pctEmExecucaoClassificados =
    totalClassificadosStatus > 0
      ? roundPct((totalEmExecucao / totalClassificadosStatus) * 100)
      : 0;
  const pctEmExecucaoTotal =
    totalLinhas > 0 ? roundPct((totalEmExecucao / totalLinhas) * 100) : 0;

  // 4. Por Tipo de Unidade
  const porTipoMap = new Map<
    string,
    {
      categoria: string;
      qtdUnidades: number;
      qtdLinhas: number;
      regularMensal: number;
      investimento: number;
    }
  >();

  for (const unidade of filteredUnits) {
    const entry = porTipoMap.get(unidade.categoria) ?? {
      categoria: unidade.categoria,
      qtdUnidades: 0,
      qtdLinhas: 0,
      regularMensal: 0,
      investimento: 0,
    };
    entry.qtdUnidades += 1;
    for (const linha of unidade.linhas) {
      entry.qtdLinhas += 1;
      if (linha.custeio === "INVESTIMENTO") {
        entry.investimento += linha.valorAtual;
      } else {
        entry.regularMensal += linha.valorAtual;
      }
    }
    porTipoMap.set(unidade.categoria, entry);
  }

  const porTipoUnidade: TipoUnidadeResumo[] = Array.from(porTipoMap.values())
    .map((entry) => {
      const regMensal = roundCurrency(entry.regularMensal);
      const regAnual = roundCurrency(regMensal * 12);
      const inv = roundCurrency(entry.investimento);
      const totalAnual = roundCurrency(regAnual + inv);
      return {
        categoria: entry.categoria,
        qtdUnidades: entry.qtdUnidades,
        qtdLinhas: entry.qtdLinhas,
        valorRegularMensal: regMensal,
        valorRegularAnual: regAnual,
        valorInvestimento: inv,
        valorTotalAnualizado: totalAnual,
        pctTotal:
          valorTotalAnualizado > 0
            ? roundPct((totalAnual / valorTotalAnualizado) * 100)
            : 0,
      };
    })
    .sort((a, b) => b.valorTotalAnualizado - a.valorTotalAnualizado);

  // 5. Governança Contratual
  const statusAgg = new Map<string, { qtdLinhas: number; valorAnual: number }>();
  const tipoAgg = new Map<string, { qtdLinhas: number; valorAnual: number }>();

  for (const key of STATUS_CONTRATO_ORDER) {
    statusAgg.set(key, { qtdLinhas: 0, valorAnual: 0 });
  }
  for (const key of TIPO_CONTRATO_ORDER) {
    tipoAgg.set(key, { qtdLinhas: 0, valorAnual: 0 });
  }

  for (const linha of allFilteredLines) {
    const sEntry = statusAgg.get(linha.statusKey) ?? {
      qtdLinhas: 0,
      valorAnual: 0,
    };
    sEntry.qtdLinhas += 1;
    sEntry.valorAnual += linha.valorAnualizado;
    statusAgg.set(linha.statusKey, sEntry);

    const tEntry = tipoAgg.get(linha.tipoKey) ?? {
      qtdLinhas: 0,
      valorAnual: 0,
    };
    tEntry.qtdLinhas += 1;
    tEntry.valorAnual += linha.valorAnualizado;
    tipoAgg.set(linha.tipoKey, tEntry);
  }

  const porStatus: GovernancaSlice[] = Array.from(statusAgg.entries())
    .map(([key, agg]) => ({
      key,
      label: getStatusContratoLabel(key),
      qtdLinhas: agg.qtdLinhas,
      valorTotalAnualizado: roundCurrency(agg.valorAnual),
      pctLinhas: totalLinhas > 0 ? roundPct((agg.qtdLinhas / totalLinhas) * 100) : 0,
    }))
    .filter((slice) => slice.qtdLinhas > 0);

  const porTipoContrato: GovernancaSlice[] = Array.from(tipoAgg.entries())
    .map(([key, agg]) => ({
      key,
      label: getTipoContratoLabel(key),
      qtdLinhas: agg.qtdLinhas,
      valorTotalAnualizado: roundCurrency(agg.valorAnual),
      pctLinhas: totalLinhas > 0 ? roundPct((agg.qtdLinhas / totalLinhas) * 100) : 0,
    }))
    .filter((slice) => slice.qtdLinhas > 0);

  const taxaPreenchimentoStatus =
    totalLinhas > 0 ? roundPct((totalClassificadosStatus / totalLinhas) * 100) : 0;
  const taxaPreenchimentoTipo =
    totalLinhas > 0 ? roundPct((totalClassificadosTipo / totalLinhas) * 100) : 0;

  // 6. Pareto Grupos, Objetos, Serviços
  const gruposMap = new Map<
    string,
    { unidades: Set<string>; qtdLinhas: number; valorAnual: number }
  >();
  const objetosMap = new Map<
    string,
    {
      label: string;
      subcategoria: string;
      unidades: Set<string>;
      qtdLinhas: number;
      valorAnual: number;
    }
  >();
  const servicosParetoMap = new Map<
    string,
    {
      label: string;
      subcategoria: string;
      categoriaObjeto: string;
      unidades: Set<string>;
      qtdLinhas: number;
      valorAnual: number;
    }
  >();

  for (const linha of allFilteredLines) {
    const gEntry = gruposMap.get(linha.subcategoria) ?? {
      unidades: new Set<string>(),
      qtdLinhas: 0,
      valorAnual: 0,
    };
    gEntry.unidades.add(linha.unidadeId);
    gEntry.qtdLinhas += 1;
    gEntry.valorAnual += linha.valorAnualizado;
    gruposMap.set(linha.subcategoria, gEntry);

    const oEntry = objetosMap.get(linha.categoriaObjeto) ?? {
      label: linha.categoriaObjeto,
      subcategoria: linha.subcategoria,
      unidades: new Set<string>(),
      qtdLinhas: 0,
      valorAnual: 0,
    };
    oEntry.unidades.add(linha.unidadeId);
    oEntry.qtdLinhas += 1;
    oEntry.valorAnual += linha.valorAnualizado;
    objetosMap.set(linha.categoriaObjeto, oEntry);

    const sEntry = servicosParetoMap.get(linha.descricao) ?? {
      label: linha.descricao,
      subcategoria: linha.subcategoria,
      categoriaObjeto: linha.categoriaObjeto,
      unidades: new Set<string>(),
      qtdLinhas: 0,
      valorAnual: 0,
    };
    sEntry.unidades.add(linha.unidadeId);
    sEntry.qtdLinhas += 1;
    sEntry.valorAnual += linha.valorAnualizado;
    servicosParetoMap.set(linha.descricao, sEntry);
  }

  let accGrupo = 0;
  const paretoGrupos: ParetoGrupoItem[] = Array.from(gruposMap.entries())
    .sort((a, b) => b[1].valorAnual - a[1].valorAnual)
    .map(([subcategoria, agg]) => {
      const val = roundCurrency(agg.valorAnual);
      const pct =
        valorTotalAnualizado > 0 ? (val / valorTotalAnualizado) * 100 : 0;
      accGrupo += pct;
      return {
        subcategoria,
        qtdUnidades: agg.unidades.size,
        qtdLinhas: agg.qtdLinhas,
        valorTotalAnualizado: val,
        pctTotal: roundPct(pct),
        pctAcumulado: Math.min(100, roundPct(accGrupo)),
      };
    });

  let accObjeto = 0;
  const paretoObjetos: ParetoObjetoItem[] = Array.from(objetosMap.values())
    .sort((a, b) => b.valorAnual - a.valorAnual)
    .slice(0, 12)
    .map((agg) => {
      const val = roundCurrency(agg.valorAnual);
      const pct =
        valorTotalAnualizado > 0 ? (val / valorTotalAnualizado) * 100 : 0;
      accObjeto += pct;
      return {
        label: agg.label,
        subcategoria: agg.subcategoria,
        qtdUnidades: agg.unidades.size,
        qtdLinhas: agg.qtdLinhas,
        valorTotalAnualizado: val,
        pctTotal: roundPct(pct),
        pctAcumulado: Math.min(100, roundPct(accObjeto)),
      };
    });

  let accServico = 0;
  const paretoServicos: ParetoServicoItem[] = Array.from(
    servicosParetoMap.values()
  )
    .sort((a, b) => b.valorAnual - a.valorAnual)
    .slice(0, 10)
    .map((agg) => {
      const val = roundCurrency(agg.valorAnual);
      const pct =
        valorTotalAnualizado > 0 ? (val / valorTotalAnualizado) * 100 : 0;
      accServico += pct;
      return {
        label: agg.label,
        subcategoria: agg.subcategoria,
        categoriaObjeto: agg.categoriaObjeto,
        qtdUnidades: agg.unidades.size,
        qtdLinhas: agg.qtdLinhas,
        valorTotalAnualizado: val,
        pctTotal: roundPct(pct),
        pctAcumulado: Math.min(100, roundPct(accServico)),
      };
    });

  const paretoLinhas: ParetoLinhaDetalhe[] = [...allFilteredLines]
    .sort((a, b) => {
      const unitCmp = a.unidadeNome.localeCompare(b.unidadeNome, "pt-BR");
      if (unitCmp !== 0) return unitCmp;
      return a.descricao.localeCompare(b.descricao, "pt-BR");
    })
    .map((linha) => ({
      linhaId: linha.id,
      unidadeId: linha.unidadeId,
      unidadeNome: linha.unidadeNome,
      unidadeCategoria: linha.unidadeCategoria,
      descricao: linha.descricao,
      subcategoria: linha.subcategoria,
      categoriaObjeto: linha.categoriaObjeto,
      custeio: linha.custeio,
      quantidade: linha.quantidade,
      valorUnitario: linha.valorUnitario,
      valorTotal: linha.valorAtual,
      valorTotalContratado: linha.valorTotalContratado,
      diferencaContratado: linha.diferencaContratado,
      percentualDiferenca: linha.percentualDiferenca,
      valorAnualizado: linha.valorAnualizado,
      statusContratoKey: linha.statusKey,
      statusContratoLabel: getStatusContratoLabel(linha.statusKey),
      tipoContratoKey: linha.tipoKey,
      tipoContratoLabel: getTipoContratoLabel(linha.tipoKey),
    }));

  // 7. Matriz Contratos + Radar de Vigências
  const todayUtcMidnightMs = getTodayUtcMidnightMs();
  const contratosAgg = new Map<
    string,
    {
      contratoGestao: string;
      aditivosCount: Map<string, number>;
      earliestVigencia: Date;
      qtdUnidades: number;
      qtdLinhas: number;
      regularMensal: number;
      investimento: number;
    }
  >();

  for (const unidade of filteredUnits) {
    const existing = contratosAgg.get(unidade.contratoGestao);
    const entry = existing ?? {
      contratoGestao: unidade.contratoGestao,
      aditivosCount: new Map<string, number>(),
      earliestVigencia: unidade.vigenciaContratoGestao,
      qtdUnidades: 0,
      qtdLinhas: 0,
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
      unidade.vigenciaContratoGestao.getTime() < entry.earliestVigencia.getTime()
    ) {
      entry.earliestVigencia = unidade.vigenciaContratoGestao;
    }

    for (const linha of unidade.linhas) {
      entry.qtdLinhas += 1;
      if (linha.custeio === "INVESTIMENTO") {
        entry.investimento += linha.valorAtual;
      } else {
        entry.regularMensal += linha.valorAtual;
      }
    }

    contratosAgg.set(unidade.contratoGestao, entry);
  }

  const matrizContratos: MatrizContratoRow[] = Array.from(contratosAgg.values())
    .map((entry) => {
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
        qtdLinhas: entry.qtdLinhas,
        valorRegularMensal: regMensal,
        valorRegularAnual: regAnual,
        valorInvestimento: inv,
        valorTotalAnualizado: totalAnual,
        pctTotal:
          valorTotalAnualizado > 0
            ? roundPct((totalAnual / valorTotalAnualizado) * 100)
            : 0,
      };
    })
    .sort((a, b) => b.valorTotalAnualizado - a.valorTotalAnualizado);

  const radarVigencias = buildRadarVigenciasFromContratos(matrizContratos);

  // 8. Matriz Unidades
  const matrizUnidades: MatrizUnidadeRow[] = filteredUnits
    .map((unidade) => {
      let regMensal = 0;
      let inv = 0;
      for (const linha of unidade.linhas) {
        if (linha.custeio === "INVESTIMENTO") {
          inv += linha.valorAtual;
        } else {
          regMensal += linha.valorAtual;
        }
      }
      const valorRegularMensalU = roundCurrency(regMensal);
      const valorRegularAnualU = roundCurrency(valorRegularMensalU * 12);
      const valorInvestimentoU = roundCurrency(inv);
      const valorTotalAnualizadoU = roundCurrency(
        valorRegularAnualU + valorInvestimentoU
      );
      return {
        id: unidade.id,
        nome: unidade.nome,
        categoria: unidade.categoria,
        contratoGestao: unidade.contratoGestao,
        aditivoAtual: unidade.aditivoAtual,
        vigenciaContratoGestao: unidade.vigenciaContratoGestao.toISOString(),
        qtdLinhas: unidade.linhas.length,
        valorRegularMensal: valorRegularMensalU,
        valorRegularAnual: valorRegularAnualU,
        valorInvestimento: valorInvestimentoU,
        valorTotalAnualizado: valorTotalAnualizadoU,
        pctTotal:
          valorTotalAnualizado > 0
            ? roundPct((valorTotalAnualizadoU / valorTotalAnualizado) * 100)
            : 0,
      };
    })
    .sort((a, b) => {
      if (b.valorTotalAnualizado !== a.valorTotalAnualizado) {
        return b.valorTotalAnualizado - a.valorTotalAnualizado;
      }
      return a.nome.localeCompare(b.nome, "pt-BR");
    });

  // 9. Radar de Revisões
  const filteredUnitIds = new Set(filteredUnits.map((u) => u.id));
  const filteredContractsSet = new Set(
    filteredUnits.map((u) => u.contratoGestao)
  );
  const hasAnyFilter = Boolean(
    filterCategoria || filterUnidadeId || filterContrato || hasLineLevelFilter
  );

  const revisoesNoEscopo = hasAnyFilter
    ? revisoesAtivas.filter(
        (rev) =>
          filteredContractsSet.has(rev.contratoGestao) ||
          rev.itens.some((item) => filteredUnitIds.has(item.unidadeId))
      )
    : revisoesAtivas;

  const radarRevisoes = buildRadarRevisoes(revisoesNoEscopo);
  const monitoramentoSla = buildMonitoramentoSla(
    revisoesNoEscopo,
    todayUtcMidnightMs
  );

  return {
    filterOptions: {
      categorias: categoriasOptions,
      unidades: unidadesOptions,
      contratos: contratosOptions,
      subcategorias: subcategoriasOptions,
      servicos: servicosOptions,
      statusContratos: statusContratosOptions,
      tiposContrato: tiposContratoOptions,
    },
    kpis: {
      valorTotalAnualizado,
      valorRegularMensal,
      valorRegularAnual,
      valorInvestimento,
      pctRegularAnual,
      pctInvestimento,
      totalUnidades,
      unidadesComLinhas,
      totalLinhas,
      totalLinhasRegular,
      totalLinhasInvestimento,
      totalObjetos: distinctObjetos.size,
      totalGrupos: distinctGrupos.size,
      totalClassificadosStatus,
      totalEmExecucao,
      pctEmExecucaoClassificados,
      pctEmExecucaoTotal,
      totalNaoInformadoStatus,
      valorAnualNaoInformadoStatus: roundCurrency(valorAnualNaoInformadoStatus),
      totalNaoContratado,
      valorAnualNaoContratado: roundCurrency(valorAnualNaoContratado),
      totalIndenizatorio,
      valorAnualIndenizatorio: roundCurrency(valorAnualIndenizatorio),
      revisoesEmAndamento: radarRevisoes.emAndamento,
      revisoesTotal: radarRevisoes.totalRevisoes,
    },
    porTipoUnidade,
    governancaContratual: {
      porStatus,
      porTipoContrato,
      taxaPreenchimentoStatus,
      taxaPreenchimentoTipo,
    },
    paretoGrupos,
    paretoObjetos,
    paretoServicos,
    paretoLinhas,
    radarVigencias,
    radarRevisoes,
    monitoramentoSla,
    matrizContratos,
    matrizUnidades,
  };
}
