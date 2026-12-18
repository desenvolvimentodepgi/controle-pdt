import { unstable_cache } from "next/cache";
import { CACHE_TAGS, revisaoTag } from "@/lib/cache-tags";
import { roundCurrency } from "@/lib/format";
import { isRevisaoSetor } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { computeRevisaoSla } from "@/lib/sla-revisao";
import type { Role, StatusRevisao, TipoCusteioRevisao } from "@/types/domain";
import type {
  AuditLogEntry,
  ContratoGrupo,
  ItemRevisaoDetalhe,
  RevisaoCabecalho,
  RevisaoDetalheResponse,
  RevisaoListaItem,
  UnidadeContratoOption,
  UnidadeDoContrato,
} from "@/components/revisao/types";
import {
  compareItensRevisao,
  computeRevisaoTotais,
  ITEM_REVISAO_INCLUDE,
  normalizeSearchText,
  serializeItemWithSinalizacoes,
} from "@/app/api/revisoes/_helpers";

const SETOR_ALLOWED_STATUSES = ["EM_ELABORACAO", "DEVOLVIDA_SETOR"] as const;

export interface RevisoesListParams {
  status?: string;
  contratoGestao?: string;
  tipoCusteio?: string;
  q?: string;
}

export interface RevisoesListData {
  revisoes: RevisaoListaItem[];
  total: number;
  contratosDisponiveis: string[];
  kpiCounts: Record<StatusRevisao, number>;
}

const loadRevisoesListBase = unstable_cache(
  async (): Promise<{
    revisoes: RevisaoListaItem[];
    contratosDisponiveis: string[];
  }> => {
    const [revisoesDb, contratosUnidades] = await Promise.all([
      prisma.revisaoPdt.findMany({
        where: { archivedAt: null },
        orderBy: { createdAt: "desc" },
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
          criadoPorId: true,
          createdAt: true,
          updatedAt: true,
          criadoPor: {
            select: { id: true, name: true, email: true, role: true },
          },
          itens: {
            where: { archivedAt: null },
            select: {
              id: true,
              unidadeId: true,
              origemItem: true,
              alteracaoSolicitada: true,
              valorVigente: true,
              valorProposto: true,
              diferencaSolicitada: true,
              resultadoRetorno: true,
              valorAprovado: true,
              unidade: {
                select: { id: true, nome: true },
              },
            },
          },
        },
      }),
      prisma.unidade.findMany({
        where: { archivedAt: null, ativa: true },
        select: { contratoGestao: true },
        distinct: ["contratoGestao"],
        orderBy: { contratoGestao: "asc" },
      }),
    ]);

    const revisoes: RevisaoListaItem[] = revisoesDb.map((revisao) => {
      const unidadesMap = new Map<string, { id: string; nome: string }>();
      for (const item of revisao.itens) {
        if (!unidadesMap.has(item.unidade.id)) {
          unidadesMap.set(item.unidade.id, {
            id: item.unidade.id,
            nome: item.unidade.nome,
          });
        }
      }

      const unidades = Array.from(unidadesMap.values()).sort((a, b) =>
        a.nome.localeCompare(b.nome, "pt-BR")
      );

      const { totais, contagemRetorno } = computeRevisaoTotais(revisao.itens);

      return {
        id: revisao.id,
        tituloReferencia: revisao.tituloReferencia,
        processoSei: revisao.processoSei,
        contratoGestao: revisao.contratoGestao,
        aditivoAlvo: revisao.aditivoAlvo,
        tipoCusteio: (revisao.tipoCusteio ?? null) as TipoCusteioRevisao | null,
        statusRevisao: revisao.statusRevisao as StatusRevisao,
        dataChegada: revisao.dataChegada ? revisao.dataChegada.toISOString() : null,
        dataCriacao: revisao.dataCriacao.toISOString(),
        dataEnvio: revisao.dataEnvio ? revisao.dataEnvio.toISOString() : null,
        prazoRespostaSei: revisao.prazoRespostaSei
          ? revisao.prazoRespostaSei.toISOString()
          : null,
        dataEnvioCorrecao: revisao.dataEnvioCorrecao
          ? revisao.dataEnvioCorrecao.toISOString()
          : null,
        dataRetornoCorrecao: revisao.dataRetornoCorrecao
          ? revisao.dataRetornoCorrecao.toISOString()
          : null,
        dataEnvioGcg: revisao.dataEnvioGcg
          ? revisao.dataEnvioGcg.toISOString()
          : null,
        dataRetorno: revisao.dataRetorno ? revisao.dataRetorno.toISOString() : null,
        observacaoGeral: revisao.observacaoGeral,
        criadoPorId: revisao.criadoPorId,
        createdAt: revisao.createdAt.toISOString(),
        updatedAt: revisao.updatedAt.toISOString(),
        criadoPor: revisao.criadoPor,
        totalItens: totais.totalItens,
        unidadesCount: unidades.length,
        unidades,
        totais,
        contagemRetorno,
        sla: computeRevisaoSla(revisao),
      };
    });

    const contratosDisponiveis = contratosUnidades
      .map((u) => u.contratoGestao)
      .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

    return { revisoes, contratosDisponiveis };
  },
  ["revisoes-list-base"],
  {
    tags: [CACHE_TAGS.REVISOES, CACHE_TAGS.UNIDADES],
    revalidate: 60,
  }
);

export async function getRevisoesListData(
  user: { role: Role },
  params: RevisoesListParams = {}
): Promise<RevisoesListData> {
  const { revisoes: allRevisoes, contratosDisponiveis } =
    await loadRevisoesListBase();

  const statusParam = params.status?.trim();
  const contratoParam = params.contratoGestao?.trim();
  const tipoCusteioParam = params.tipoCusteio?.trim();
  const qParam = params.q?.trim();

  let allowedStatuses: Set<string> | null = null;
  let setorForceEmpty = false;

  if (isRevisaoSetor(user)) {
    if (!statusParam || statusParam === "TODOS" || statusParam === "ABERTAS") {
      allowedStatuses = new Set(SETOR_ALLOWED_STATUSES);
    } else {
      const requestedStatuses = statusParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const allowedRequested = requestedStatuses.filter((s) =>
        (SETOR_ALLOWED_STATUSES as readonly string[]).includes(s)
      );
      if (allowedRequested.length === 0) {
        setorForceEmpty = true;
      } else {
        allowedStatuses = new Set(allowedRequested);
      }
    }
  } else if (statusParam && statusParam !== "TODOS") {
    if (statusParam === "ABERTAS") {
      allowedStatuses = new Set(["EM_ELABORACAO", "DEVOLVIDA_SETOR"]);
    } else if (statusParam.includes(",")) {
      const statuses = statusParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (statuses.length > 0) {
        allowedStatuses = new Set(statuses);
      }
    } else {
      allowedStatuses = new Set([statusParam]);
    }
  }

  const normalizedQuery = normalizeSearchText(qParam);

  const kpiCounts: Record<StatusRevisao, number> = {
    EM_ELABORACAO: 0,
    DEVOLVIDA_SETOR: 0,
    AGUARDANDO_RESPOSTA: 0,
    EM_COMPARACAO: 0,
    CONCLUIDA: 0,
  };
  const setorRole = isRevisaoSetor(user);
  const baseMatched = allRevisoes.filter((revisao) => {
    if (setorRole && !SETOR_ALLOWED_STATUSES.includes(revisao.statusRevisao as (typeof SETOR_ALLOWED_STATUSES)[number])) {
      return false;
    }
    if (
      contratoParam &&
      contratoParam !== "TODOS" &&
      revisao.contratoGestao !== contratoParam
    ) {
      return false;
    }
    if (
      tipoCusteioParam &&
      tipoCusteioParam !== "TODOS" &&
      revisao.tipoCusteio !== tipoCusteioParam
    ) {
      return false;
    }
    if (normalizedQuery) {
      const fieldsToSearch = [
        revisao.tituloReferencia,
        revisao.processoSei,
        revisao.contratoGestao,
        revisao.aditivoAlvo,
        ...revisao.unidades.map((u) => u.nome),
      ];
      return fieldsToSearch.some((field) =>
        normalizeSearchText(field).includes(normalizedQuery)
      );
    }
    return true;
  });

  for (const rev of baseMatched) {
    if (rev.statusRevisao in kpiCounts) {
      kpiCounts[rev.statusRevisao] += 1;
    }
  }

  const revisoes = setorForceEmpty
    ? []
    : allowedStatuses
      ? baseMatched.filter((revisao) => allowedStatuses.has(revisao.statusRevisao))
      : baseMatched;

  return {
    revisoes,
    total: revisoes.length,
    contratosDisponiveis,
    kpiCounts,
  };
}

// ---------------------------------------------------------------------------
// Detalhe da Revisão
// ---------------------------------------------------------------------------

async function getUnidadesDoContratoCached(
  contratoGestao: string
): Promise<UnidadeDoContrato[]> {
  const load = unstable_cache(
    async (contrato: string): Promise<UnidadeDoContrato[]> => {
      const unidadesRaw = await prisma.unidade.findMany({
        where: {
          contratoGestao: contrato,
          archivedAt: null,
          ativa: true,
        },
        orderBy: { nome: "asc" },
        select: {
          id: true,
          nome: true,
          categoria: true,
          contratoGestao: true,
          aditivoAtual: true,
          vigenciaContratoGestao: true,
          linhas: {
            where: { archivedAt: null, ativa: true },
            orderBy: [{ codigoLinha: "asc" }, { descricao: "asc" }],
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
            },
          },
          fatosRelevantes: {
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
          },
        },
      });

      return unidadesRaw
        .map((u) => ({
          ...u,
          vigenciaContratoGestao: u.vigenciaContratoGestao.toISOString(),
          linhas: u.linhas as UnidadeDoContrato["linhas"],
          fatosRelevantes: u.fatosRelevantes.map((f) => ({
            ...f,
            createdAt: f.createdAt.toISOString(),
            updatedAt: f.updatedAt.toISOString(),
          })),
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    },
    ["unidades-do-contrato", contratoGestao],
    {
      tags: [CACHE_TAGS.UNIDADES, CACHE_TAGS.LINHAS],
      revalidate: 60,
    }
  );
  return load(contratoGestao);
}

interface RevisaoDetalheBase {
  revisao: RevisaoCabecalho;
  itens: ItemRevisaoDetalhe[];
  auditLogs: AuditLogEntry[];
}

async function getRevisaoDetalheBaseCached(
  id: string
): Promise<RevisaoDetalheBase | null> {
  const load = unstable_cache(
    async (revId: string): Promise<RevisaoDetalheBase | null> => {
      const [revisao, auditLogs] = await Promise.all([
        prisma.revisaoPdt.findFirst({
          where: { id: revId, archivedAt: null },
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
            criadoPorId: true,
            createdAt: true,
            updatedAt: true,
            criadoPor: {
              select: { id: true, name: true, email: true, role: true },
            },
            itens: {
              where: { archivedAt: null },
              orderBy: [
                { unidade: { nome: "asc" } },
                { codigoItem: "asc" },
                { descricao: "asc" },
              ],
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
                createdAt: true,
                updatedAt: true,
                ...ITEM_REVISAO_INCLUDE,
              },
            },
          },
        }),
        prisma.auditLog.findMany({
          where: { revisaoId: revId },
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
      ]);

      if (!revisao) return null;

      const itensSerialized: ItemRevisaoDetalhe[] = [...revisao.itens]
        .sort(compareItensRevisao)
        .map((item) => {
          const enriched = serializeItemWithSinalizacoes(item);
          return {
            ...enriched,
            origemItem: enriched.origemItem as ItemRevisaoDetalhe["origemItem"],
            custeio: enriched.custeio as ItemRevisaoDetalhe["custeio"],
            resultadoRetorno:
              enriched.resultadoRetorno as ItemRevisaoDetalhe["resultadoRetorno"],
            createdAt: enriched.createdAt.toISOString(),
            updatedAt: enriched.updatedAt.toISOString(),
            unidade: {
              ...enriched.unidade,
              vigenciaContratoGestao:
                enriched.unidade.vigenciaContratoGestao.toISOString(),
            },
            linhaPdt: enriched.linhaPdt
              ? {
                  ...enriched.linhaPdt,
                  custeio:
                    enriched.linhaPdt.custeio as NonNullable<
                      ItemRevisaoDetalhe["linhaPdt"]
                    >["custeio"],
                  archivedAt: enriched.linhaPdt.archivedAt
                    ? enriched.linhaPdt.archivedAt.toISOString()
                    : null,
                }
              : null,
          };
        });

      const revisaoHeader: RevisaoCabecalho = {
        id: revisao.id,
        tituloReferencia: revisao.tituloReferencia,
        processoSei: revisao.processoSei,
        contratoGestao: revisao.contratoGestao,
        aditivoAlvo: revisao.aditivoAlvo,
        tipoCusteio: (revisao.tipoCusteio ?? null) as TipoCusteioRevisao | null,
        statusRevisao: revisao.statusRevisao as StatusRevisao,
        dataChegada: revisao.dataChegada ? revisao.dataChegada.toISOString() : null,
        dataCriacao: revisao.dataCriacao.toISOString(),
        dataEnvio: revisao.dataEnvio ? revisao.dataEnvio.toISOString() : null,
        prazoRespostaSei: revisao.prazoRespostaSei
          ? revisao.prazoRespostaSei.toISOString()
          : null,
        dataEnvioCorrecao: revisao.dataEnvioCorrecao
          ? revisao.dataEnvioCorrecao.toISOString()
          : null,
        dataRetornoCorrecao: revisao.dataRetornoCorrecao
          ? revisao.dataRetornoCorrecao.toISOString()
          : null,
        dataEnvioGcg: revisao.dataEnvioGcg
          ? revisao.dataEnvioGcg.toISOString()
          : null,
        dataRetorno: revisao.dataRetorno ? revisao.dataRetorno.toISOString() : null,
        observacaoGeral: revisao.observacaoGeral,
        criadoPorId: revisao.criadoPorId,
        createdAt: revisao.createdAt.toISOString(),
        updatedAt: revisao.updatedAt.toISOString(),
        criadoPor: revisao.criadoPor,
      };

      return {
        revisao: revisaoHeader,
        itens: itensSerialized,
        auditLogs: auditLogs.map((log) => ({
          ...log,
          createdAt: log.createdAt.toISOString(),
        })),
      };
    },
    ["revisao-detalhe", id],
    {
      tags: [
        CACHE_TAGS.REVISOES,
        revisaoTag(id),
        CACHE_TAGS.UNIDADES,
        CACHE_TAGS.LINHAS,
      ],
      revalidate: 60,
    }
  );
  return load(id);
}

export async function getRevisaoDetalheData(
  user: { role: Role },
  id: string
): Promise<RevisaoDetalheResponse | null> {
  const base = await getRevisaoDetalheBaseCached(id);
  if (!base) return null;

  const unidadesDoContrato = await getUnidadesDoContratoCached(
    base.revisao.contratoGestao
  );

  const totalItensRevisao = base.itens.length;
  const itensParaCorrecao = base.itens.filter((item) => item.precisaCorrecao);
  const itensParaCorrecaoCount = itensParaCorrecao.length;

  const itensVisiveis =
    isRevisaoSetor(user) &&
    base.revisao.statusRevisao === "DEVOLVIDA_SETOR" &&
    itensParaCorrecaoCount > 0
      ? itensParaCorrecao
      : base.itens;

  const { totais } = computeRevisaoTotais(itensVisiveis);

  return {
    revisao: base.revisao,
    itens: itensVisiveis,
    unidadesDoContrato,
    totais,
    auditLogs: base.auditLogs,
    sla: computeRevisaoSla(base.revisao),
    totalItensRevisao,
    itensParaCorrecaoCount,
  };
}

// ---------------------------------------------------------------------------
// Contratos de Gestão agrupados (para criação de nova revisão)
// ---------------------------------------------------------------------------

const loadRevisoesContratosCached = unstable_cache(
  async (): Promise<{ contratos: ContratoGrupo[] }> => {
    const unidades = await prisma.unidade.findMany({
      where: {
        archivedAt: null,
        ativa: true,
      },
      orderBy: [{ contratoGestao: "asc" }, { nome: "asc" }],
      select: {
        id: true,
        nome: true,
        categoria: true,
        contratoGestao: true,
        aditivoAtual: true,
        vigenciaContratoGestao: true,
        _count: {
          select: {
            linhas: {
              where: { archivedAt: null, ativa: true },
            },
          },
        },
        linhas: {
          where: { archivedAt: null, ativa: true },
          orderBy: [{ codigoLinha: "asc" }, { descricao: "asc" }],
          select: {
            id: true,
            codigoLinha: true,
            area: true,
            descricao: true,
            custeio: true,
            valorAtual: true,
            observacao: true,
          },
        },
        fatosRelevantes: {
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
        },
      },
    });

    const gruposMap = new Map<
      string,
      {
        contratoGestao: string;
        totalUnidades: number;
        totalLinhasAtivas: number;
        valorTotalVigente: number;
        aditivosAtuaisSet: Set<string>;
        unidades: UnidadeContratoOption[];
      }
    >();

    for (const unidade of unidades) {
      let grupo = gruposMap.get(unidade.contratoGestao);
      if (!grupo) {
        grupo = {
          contratoGestao: unidade.contratoGestao,
          totalUnidades: 0,
          totalLinhasAtivas: 0,
          valorTotalVigente: 0,
          aditivosAtuaisSet: new Set<string>(),
          unidades: [],
        };
        gruposMap.set(unidade.contratoGestao, grupo);
      }

      let totalLinhasRegular = 0;
      let totalLinhasInvestimento = 0;
      let valorUnidade = 0;
      const linhasComObservacao: UnidadeContratoOption["linhasComObservacao"] = [];

      for (const linha of unidade.linhas) {
        valorUnidade += linha.valorAtual;
        if (linha.custeio === "INVESTIMENTO") {
          totalLinhasInvestimento += 1;
        } else {
          totalLinhasRegular += 1;
        }
        const obsTrimmed = linha.observacao?.trim();
        if (obsTrimmed) {
          linhasComObservacao.push({
            id: linha.id,
            codigoLinha: linha.codigoLinha,
            area: linha.area,
            descricao: linha.descricao,
            custeio: linha.custeio,
            observacao: obsTrimmed,
          });
        }
      }

      const totalLinhas = unidade._count.linhas;
      const valorUnidadeRounded = roundCurrency(valorUnidade);

      grupo.totalUnidades += 1;
      grupo.totalLinhasAtivas += totalLinhas;
      grupo.valorTotalVigente = roundCurrency(
        grupo.valorTotalVigente + valorUnidadeRounded
      );
      if (unidade.aditivoAtual) {
        grupo.aditivosAtuaisSet.add(unidade.aditivoAtual);
      }

      grupo.unidades.push({
        id: unidade.id,
        nome: unidade.nome,
        categoria: unidade.categoria,
        contratoGestao: unidade.contratoGestao,
        aditivoAtual: unidade.aditivoAtual,
        vigenciaContratoGestao: unidade.vigenciaContratoGestao.toISOString(),
        _count: { linhas: totalLinhas },
        totalLinhas,
        totalLinhasRegular,
        totalLinhasInvestimento,
        valorTotalVigente: valorUnidadeRounded,
        fatosRelevantes: unidade.fatosRelevantes.map((f) => ({
          ...f,
          createdAt: f.createdAt.toISOString(),
          updatedAt: f.updatedAt.toISOString(),
        })),
        linhasComObservacao,
      });
    }

    const contratos: ContratoGrupo[] = Array.from(gruposMap.values())
      .map((grupo) => ({
        contratoGestao: grupo.contratoGestao,
        totalUnidades: grupo.totalUnidades,
        totalLinhasAtivas: grupo.totalLinhasAtivas,
        valorTotalVigente: grupo.valorTotalVigente,
        aditivosAtuais: Array.from(grupo.aditivosAtuaisSet).sort((a, b) =>
          a.localeCompare(b, "pt-BR", { numeric: true })
        ),
        unidades: [...grupo.unidades].sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR")
        ),
      }))
      .sort((a, b) =>
        a.contratoGestao.localeCompare(b.contratoGestao, "pt-BR", {
          numeric: true,
        })
      );

    return { contratos };
  },
  ["revisoes-contratos-grupos"],
  {
    tags: [CACHE_TAGS.UNIDADES, CACHE_TAGS.LINHAS],
    revalidate: 60,
  }
);

export async function getRevisoesContratosData(): Promise<{
  contratos: ContratoGrupo[];
}> {
  return loadRevisoesContratosCached();
}
