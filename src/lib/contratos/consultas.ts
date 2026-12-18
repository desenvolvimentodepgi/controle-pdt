import { unstable_cache } from "next/cache";
import { Prisma } from "@prisma/client";
import { CACHE_TAGS, processoTag } from "@/lib/cache-tags";
import { prisma } from "@/lib/prisma";
import {
  compararValores,
  diaBanco,
  diaISO,
  estadoProcesso,
  hojeSaoPaulo,
  resumoDisputas,
  statusInstrumento,
} from "./domain";
import { ErroContratacao } from "./operacoes";
import { descreverAlteracoesAuditoria } from "./auditoria";
import {
  formatarUnidadeFiscal,
  ordenarFiscaisContrato,
  type ContratoFiscalExibicao,
  type FiscalRecord,
  type TipoFiscal,
} from "./fiscais";
import type { EstagioAtendimento } from "./situacao";

const referenciaLinha = {
  id: true,
  unidadeId: true,
  codigoLinha: true,
  descricao: true,
  custeio: true,
  valorAtual: true,
  ativa: true,
  archivedAt: true,
  unidade: { select: { id: true, nome: true, ativa: true, archivedAt: true } },
} satisfies Prisma.LinhaPdtSelect;

const referenciaUnidade = {
  id: true,
  nome: true,
  categoria: true,
} satisfies Prisma.UnidadeSelect;

const entidadeResumo = Prisma.validator<Prisma.ProcessoContratacaoDefaultArgs>()({
  select: {
    id: true,
    modalidade: true,
    agrupamento: true,
    objeto: true,
    sei: true,
    legado: true,
    dataAbertura: true,
    dataAutorizacao: true,
    createdAt: true,
    archivedAt: true,
    disputas: {
      select: {
        tentativas: { select: { resultado: true }, orderBy: { rodada: "desc" }, take: 1 },
      },
    },
    contratos: {
      select: {
        modoAlocacao: true,
        inicioVigencia: true,
        fimVigencia: true,
        archivedAt: true,
        ordens: { select: { inicio: true } },
      },
    },
    indenizatorios: { select: { id: true } },
  },
});

type ProcessoResumo = Prisma.ProcessoContratacaoGetPayload<typeof entidadeResumo>;

function normalizarModalidade(modalidade: string): string {
  return modalidade === "DISPENSA_LICITACAO" ? "EMERGENCIAL" : modalidade;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function decToNum(value: Prisma.Decimal | null | undefined): number | null {
  return value !== null && value !== undefined ? value.toNumber() : null;
}

function dateToIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function efetivoValoresCobertura(cob: {
  quantidade: Prisma.Decimal;
  valorUnitario: Prisma.Decimal | null;
  valorContrato: Prisma.Decimal | null;
  itensOrdem: { quantidade: Prisma.Decimal }[];
}) {
  const quantidade = cob.quantidade.toNumber();
  const valorUnitario =
    cob.valorUnitario !== null
      ? cob.valorUnitario.toNumber()
      : cob.valorContrato !== null && quantidade > 0
        ? round2(cob.valorContrato.toNumber() / quantidade)
        : null;
  const valorContrato =
    cob.valorContrato !== null
      ? cob.valorContrato.toNumber()
      : valorUnitario !== null
        ? round2(quantidade * valorUnitario)
        : null;
  const quantidadeOrdenada = round4(
    cob.itensOrdem.reduce((sum, io) => sum + io.quantidade.toNumber(), 0),
  );
  const saldoContratual = Math.max(0, round4(quantidade - quantidadeOrdenada));
  return { quantidade, quantidadeOrdenada, saldoContratual, valorUnitario, valorContrato };
}

export function resumoProcesso(processo: ProcessoResumo, hoje: string) {
  const resultados = resumoDisputas(
    processo.disputas.map((disputa) => disputa.tentativas[0]?.resultado ?? "PENDENTE"),
  );
  const instrumentos = processo.contratos.map((contrato) =>
    statusInstrumento(
      hoje,
      diaISO(contrato.inicioVigencia),
      diaISO(contrato.fimVigencia),
      contrato.ordens.map((ordem) => diaISO(ordem.inicio)),
      !!contrato.archivedAt,
      processo.legado,
      contrato.modoAlocacao,
    ),
  );
  const etapa =
    processo.legado && !processo.archivedAt
      ? (["EM_EXECUCAO", "ASSINADO", "ENCERRADO"] as const).find((status) => instrumentos.includes(status)) ?? "ARQUIVADO"
      : estadoProcesso(
          processo.modalidade,
          !!processo.dataAbertura,
          !!processo.dataAutorizacao,
          resultados,
          !!processo.archivedAt,
        );
  const { id, agrupamento, objeto, sei, legado, createdAt, archivedAt } = processo;
  return {
    id,
    modalidade: normalizarModalidade(processo.modalidade),
    agrupamento,
    objeto,
    sei,
    legado,
    createdAt: createdAt.toISOString(),
    archivedAt: dateToIso(archivedAt),
    etapa,
    resultados,
    assinados: instrumentos.filter((estado) => estado === "ASSINADO").length,
    emExecucao: instrumentos.filter((estado) => estado === "EM_EXECUCAO").length,
    indenizatorios: processo.indenizatorios.length,
  };
}

export type ProcessoListado = ReturnType<typeof resumoProcesso>;

export type ListaProcessos = {
  rows: ProcessoListado[];
  total: number;
  pageSize: number;
};

async function fetchProcessos(
  search: {
    q: string;
    modalidade: string;
    etapa: string;
    arquivados: boolean;
    page: number;
    escopo?: string;
  },
  hoje: string,
): Promise<ListaProcessos> {
  const q = search.q.trim().slice(0, 150);
  const match = { contains: q, mode: "insensitive" } as const;
  const linha: Prisma.LinhaPdtWhereInput = {
    OR: [{ descricao: match }, { codigoLinha: match }, { unidade: { nome: match } }],
  };

  const modalidadeFilter: Prisma.ProcessoContratacaoWhereInput =
    search.modalidade === "INDENIZATORIO"
      ? { OR: [{ modalidade: "INDENIZATORIO" }, { indenizatorios: { some: {} } }] }
      : search.modalidade === "EMERGENCIAL"
        ? { modalidade: { in: ["EMERGENCIAL", "DISPENSA_LICITACAO"] } }
        : search.modalidade
          ? { modalidade: search.modalidade }
          : {};

  const escopoFilter: Prisma.ProcessoContratacaoWhereInput =
    search.escopo === "licitacoes" ? { legado: false } : {};

  const processos = await prisma.processoContratacao.findMany({
    where: {
      ...(search.arquivados ? {} : { archivedAt: null }),
      ...escopoFilter,
      ...modalidadeFilter,
      ...(q
        ? {
            OR: [
              { objeto: match },
              { sei: match },
              {
                contratos: {
                  some: {
                    OR: [
                      { numero: match },
                      { numeroAditivo: match },
                      { objeto: match },
                      { seiKitContrato: match },
                      { fornecedor: match },
                      {
                        coberturas: {
                          some: {
                            OR: [
                              { descricaoObjeto: match },
                              { unidade: { nome: match } },
                              { linha },
                            ],
                          },
                        },
                      },
                    ],
                  },
                },
              },
              {
                disputas: {
                  some: {
                    OR: [
                      { codigo: match },
                      { objeto: match },
                      {
                        itens: {
                          some: {
                            OR: [
                              { objeto: match },
                              { unidade: { nome: match } },
                              { linha },
                            ],
                          },
                        },
                      },
                    ],
                  },
                },
              },
              { indenizatorios: { some: { OR: [{ fornecedor: match }, { linha }] } } },
            ],
          }
        : {}),
    },
    ...entidadeResumo,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  const rows = processos
    .map((processo) => resumoProcesso(processo, hoje))
    .filter((processo) => {
      if (!search.etapa) return true;
      if (search.etapa === "EM_EXECUCAO") return processo.emExecucao > 0;
      if (search.etapa === "ASSINADO") return processo.assinados > 0;
      return processo.etapa === search.etapa;
    });
  const pageSize = 30;
  return {
    rows: rows.slice((search.page - 1) * pageSize, search.page * pageSize),
    total: rows.length,
    pageSize,
  };
}

export async function listarProcessos(search: {
  q: string;
  modalidade: string;
  etapa: string;
  arquivados: boolean;
  page: number;
  escopo?: string;
}): Promise<ListaProcessos> {
  const hoje = hojeSaoPaulo();
  const qTrimmed = search.q.trim().slice(0, 150);
  if (qTrimmed) {
    return fetchProcessos(search, hoje);
  }
  const key = [
    "listar-processos",
    hoje,
    search.escopo ?? "",
    search.modalidade,
    search.etapa,
    search.arquivados ? "1" : "0",
    String(search.page),
  ];
  const cached = unstable_cache(() => fetchProcessos(search, hoje), key, {
    tags: [CACHE_TAGS.CONTRATOS, CACHE_TAGS.UNIDADES, CACHE_TAGS.LINHAS],
    revalidate: 60,
  });
  return cached();
}

export type ItemContratoListado = {
  id: string;
  loteCodigo: string | null;
  descricaoObjeto: string;
  unidadeNome: string | null;
  sedeEmserh: boolean;
  foraDoPlano: boolean;
  custeio: string;
  quantidade: number;
  quantidadeOrdenada: number;
  saldoContratual: number;
  valorUnitario: number | null;
  valorContrato: number | null;
};

export type ContratoListado = {
  id: string;
  processoId: string;
  numero: string;
  numeroAditivo: string | null;
  objeto: string;
  seiKitContrato: string | null;
  modoAlocacao: string;
  totalLotes: number;
  fornecedor: string;
  cnpj: string;
  inicioVigencia: string;
  fimVigencia: string;
  valorGlobal: number;
  archivedAt: string | null;
  etapa: "EM_EXECUCAO" | "ASSINADO" | "ENCERRADO" | "ARQUIVADO";
  modalidade: string;
  sei: string | null;
  objetoProcesso: string;
  legado: boolean;
  totalItens: number;
  unidades: string[];
  itens: ItemContratoListado[];
};

export type ListaContratos = {
  rows: ContratoListado[];
  total: number;
  pageSize: number;
};

async function fetchContratos(
  search: {
    q: string;
    modalidade: string;
    etapa: string;
    origem: string;
    arquivados: boolean;
    page: number;
  },
  hoje: string,
): Promise<ListaContratos> {
  const q = search.q.trim().slice(0, 150);
  const match = { contains: q, mode: "insensitive" } as const;

  const processoWhere: Prisma.ProcessoContratacaoWhereInput = {
    ...(search.arquivados ? {} : { archivedAt: null }),
    ...(search.origem === "LEGADO"
      ? { legado: true }
      : search.origem === "LICITACAO"
        ? { legado: false }
        : {}),
    ...(search.modalidade === "EMERGENCIAL"
      ? { modalidade: { in: ["EMERGENCIAL", "DISPENSA_LICITACAO"] } }
      : search.modalidade
        ? { modalidade: search.modalidade }
        : {}),
  };

  const contratos = await prisma.instrumentoFornecedor.findMany({
    where: {
      ...(search.arquivados ? {} : { archivedAt: null }),
      processo: processoWhere,
      ...(q
        ? {
            OR: [
              { numero: match },
              { numeroAditivo: match },
              { objeto: match },
              { seiKitContrato: match },
              { fornecedor: match },
              { cnpj: match },
              { processo: { OR: [{ sei: match }, { objeto: match }] } },
              {
                coberturas: {
                  some: {
                    OR: [
                      { descricaoObjeto: match },
                      { unidade: { nome: match } },
                      {
                        linha: {
                          OR: [
                            { descricao: match },
                            { codigoLinha: match },
                            { unidade: { nome: match } },
                          ],
                        },
                      },
                    ],
                  },
                },
              },
              {
                lotes: {
                  some: {
                    OR: [
                      { codigo: match },
                      { descricao: match },
                      {
                        unidades: {
                          some: {
                            OR: [
                              { descricaoObjeto: match },
                              { unidade: { nome: match } },
                              {
                                linha: {
                                  OR: [
                                    { descricao: match },
                                    { codigoLinha: match },
                                    { unidade: { nome: match } },
                                  ],
                                },
                              },
                            ],
                          },
                        },
                      },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      processoId: true,
      numero: true,
      numeroAditivo: true,
      objeto: true,
      seiKitContrato: true,
      modoAlocacao: true,
      fornecedor: true,
      cnpj: true,
      inicioVigencia: true,
      fimVigencia: true,
      valorGlobal: true,
      archivedAt: true,
      processo: {
        select: {
          id: true,
          modalidade: true,
          sei: true,
          objeto: true,
          legado: true,
          archivedAt: true,
        },
      },
      ordens: { select: { inicio: true } },
      lotes: {
        orderBy: { codigo: "asc" },
        select: {
          id: true,
          codigo: true,
          unidades: {
            select: {
              sedeEmserh: true,
              unidade: { select: { nome: true } },
              linha: { select: { unidade: { select: { nome: true } } } },
            },
          },
        },
      },
      coberturas: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          descricaoObjeto: true,
          sedeEmserh: true,
          foraDoPlano: true,
          custeio: true,
          quantidade: true,
          valorUnitario: true,
          valorContrato: true,
          lote: { select: { codigo: true } },
          unidade: { select: { nome: true } },
          linha: { select: { descricao: true, unidade: { select: { nome: true } } } },
          item: { select: { objeto: true } },
          itensOrdem: { select: { quantidade: true } },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  const mapped: ContratoListado[] = contratos
    .map((contrato) => {
      const inicioVigencia = diaISO(contrato.inicioVigencia);
      const fimVigencia = diaISO(contrato.fimVigencia);
      const arquivado = !!contrato.archivedAt || !!contrato.processo.archivedAt;
      const etapa = statusInstrumento(
        hoje,
        inicioVigencia,
        fimVigencia,
        contrato.ordens.map((o) => diaISO(o.inicio)),
        arquivado,
        contrato.processo.legado,
        contrato.modoAlocacao,
      );
      const unidadesSet = new Set<string>();
      for (const lote of contrato.lotes) {
        for (const u of lote.unidades) {
          const nome = u.sedeEmserh ? "Sede EMSERH" : (u.unidade?.nome ?? u.linha?.unidade.nome ?? null);
          if (nome) unidadesSet.add(nome);
        }
      }
      const itens: ItemContratoListado[] = contrato.coberturas.map((cob) => {
        const unidadeNome = cob.sedeEmserh
          ? "Sede EMSERH"
          : (cob.unidade?.nome ?? cob.linha?.unidade.nome ?? null);
        if (unidadeNome) unidadesSet.add(unidadeNome);
        const descricaoObjeto =
          cob.descricaoObjeto ?? cob.linha?.descricao ?? cob.item?.objeto ?? "Item sem descrição";
        const valores = efetivoValoresCobertura(cob);
        return {
          id: cob.id,
          loteCodigo: cob.lote?.codigo ?? null,
          descricaoObjeto,
          unidadeNome,
          sedeEmserh: cob.sedeEmserh,
          foraDoPlano: cob.foraDoPlano,
          custeio: cob.custeio,
          quantidade: valores.quantidade,
          quantidadeOrdenada: valores.quantidadeOrdenada,
          saldoContratual: valores.saldoContratual,
          valorUnitario: valores.valorUnitario,
          valorContrato: valores.valorContrato,
        };
      });

      const seiKitContrato = contrato.seiKitContrato ?? contrato.processo.sei;
      const objeto = contrato.objeto?.trim() || contrato.processo.objeto;

      return {
        id: contrato.id,
        processoId: contrato.processoId,
        numero: contrato.numero,
        numeroAditivo: contrato.numeroAditivo,
        objeto,
        seiKitContrato,
        modoAlocacao: contrato.modoAlocacao,
        totalLotes: contrato.lotes.length,
        fornecedor: contrato.fornecedor,
        cnpj: contrato.cnpj,
        inicioVigencia,
        fimVigencia,
        valorGlobal: contrato.valorGlobal.toNumber(),
        archivedAt: dateToIso(contrato.archivedAt),
        etapa,
        modalidade: normalizarModalidade(contrato.processo.modalidade),
        sei: contrato.processo.sei,
        objetoProcesso: contrato.processo.objeto,
        legado: contrato.processo.legado,
        totalItens: contrato.coberturas.length,
        unidades: [...unidadesSet].sort((a, b) => a.localeCompare(b, "pt-BR")),
        itens,
      };
    })
    .filter((row) => !search.etapa || row.etapa === search.etapa);

  const pageSize = 30;
  return {
    rows: mapped.slice((search.page - 1) * pageSize, search.page * pageSize),
    total: mapped.length,
    pageSize,
  };
}

export async function listarContratos(search: {
  q: string;
  modalidade: string;
  etapa: string;
  origem: string;
  arquivados: boolean;
  page: number;
}): Promise<ListaContratos> {
  const hoje = hojeSaoPaulo();
  const qTrimmed = search.q.trim().slice(0, 150);
  if (qTrimmed) {
    return fetchContratos(search, hoje);
  }
  const key = [
    "listar-contratos",
    hoje,
    search.modalidade,
    search.etapa,
    search.origem,
    search.arquivados ? "1" : "0",
    String(search.page),
  ];
  const cached = unstable_cache(() => fetchContratos(search, hoje), key, {
    tags: [CACHE_TAGS.CONTRATOS, CACHE_TAGS.UNIDADES, CACHE_TAGS.LINHAS],
    revalidate: 60,
  });
  return cached();
}

export type UnidadeCatalogo = {
  id: string;
  nome: string;
  categoria: string;
};

export type LinhaCatalogo = {
  id: string;
  unidadeId: string;
  codigoLinha: string | null;
  descricao: string;
  custeio: string;
  valorAtual: number;
  unidade: {
    id: string;
    nome: string;
  };
};

export type CatalogoContratacao = {
  unidades: UnidadeCatalogo[];
  linhas: LinhaCatalogo[];
  fiscais: FiscalRecord[];
};

export async function listarLinhasPdt() {
  return prisma.linhaPdt.findMany({
    where: { ativa: true, archivedAt: null, unidade: { ativa: true, archivedAt: null } },
    select: referenciaLinha,
    orderBy: [{ unidade: { nome: "asc" } }, { descricao: "asc" }],
  });
}

const loadCatalogoContratacaoCached = unstable_cache(
  async (): Promise<CatalogoContratacao> => {
    const [unidades, linhas, fiscaisDb] = await Promise.all([
      prisma.unidade.findMany({
        where: { ativa: true, archivedAt: null },
        select: referenciaUnidade,
        orderBy: { nome: "asc" },
      }),
      prisma.linhaPdt.findMany({
        where: { ativa: true, archivedAt: null, unidade: { ativa: true, archivedAt: null } },
        select: {
          id: true,
          unidadeId: true,
          codigoLinha: true,
          descricao: true,
          custeio: true,
          valorAtual: true,
          unidade: { select: { id: true, nome: true } },
        },
        orderBy: [{ unidade: { nome: "asc" } }, { descricao: "asc" }],
      }),
      prisma.fiscal.findMany({
        where: { ativo: true, archivedAt: null },
        orderBy: { nomeCompleto: "asc" },
        select: {
          id: true,
          nomeCompleto: true,
          matricula: true,
          cargo: true,
          unidadeId: true,
          sedeEmserh: true,
          setorSede: true,
          ativo: true,
          createdAt: true,
          unidade: { select: { nome: true } },
          _count: { select: { contratos: true } },
        },
      }),
    ]);
    const fiscais: FiscalRecord[] = fiscaisDb.map((f) => ({
      id: f.id,
      nomeCompleto: f.nomeCompleto,
      matricula: f.matricula,
      cargo: f.cargo,
      unidadeId: f.unidadeId,
      unidadeNome: formatarUnidadeFiscal(f),
      sedeEmserh: f.sedeEmserh,
      setorSede: f.setorSede,
      ativo: f.ativo,
      totalContratos: f._count.contratos,
      createdAt: f.createdAt.toISOString(),
    }));
    return { unidades, linhas, fiscais };
  },
  ["catalogo-contratacao"],
  {
    tags: [CACHE_TAGS.UNIDADES, CACHE_TAGS.LINHAS, CACHE_TAGS.FISCAIS],
    revalidate: 60,
  },
);

export async function listarCatalogoContratacao(): Promise<CatalogoContratacao> {
  return loadCatalogoContratacaoCached();
}

const loadUnidadesCatalogoCached = unstable_cache(
  async (): Promise<UnidadeCatalogo[]> =>
    prisma.unidade.findMany({
      where: { ativa: true, archivedAt: null },
      select: referenciaUnidade,
      orderBy: { nome: "asc" },
    }),
  ["unidades-catalogo"],
  {
    tags: [CACHE_TAGS.UNIDADES],
    revalidate: 60,
  },
);

export async function listarUnidadesCatalogo(): Promise<UnidadeCatalogo[]> {
  return loadUnidadesCatalogoCached();
}

const loadFiscaisCached = unstable_cache(
  async (includeInactive: boolean): Promise<FiscalRecord[]> => {
    const rows = await prisma.fiscal.findMany({
      where: includeInactive ? { archivedAt: null } : { ativo: true, archivedAt: null },
      orderBy: { nomeCompleto: "asc" },
      select: {
        id: true,
        nomeCompleto: true,
        matricula: true,
        cargo: true,
        unidadeId: true,
        sedeEmserh: true,
        setorSede: true,
        ativo: true,
        createdAt: true,
        unidade: { select: { nome: true } },
        _count: { select: { contratos: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      nomeCompleto: row.nomeCompleto,
      matricula: row.matricula,
      cargo: row.cargo,
      unidadeId: row.unidadeId,
      unidadeNome: formatarUnidadeFiscal(row),
      sedeEmserh: row.sedeEmserh,
      setorSede: row.setorSede,
      ativo: row.ativo,
      totalContratos: row._count.contratos,
      createdAt: row.createdAt.toISOString(),
    }));
  },
  ["listar-fiscais"],
  {
    tags: [CACHE_TAGS.FISCAIS, CACHE_TAGS.UNIDADES],
    revalidate: 60,
  },
);

export async function listarFiscais(includeInactive = false): Promise<FiscalRecord[]> {
  return loadFiscaisCached(includeInactive);
}

function valorCobertura(item: {
  quantidade: Prisma.Decimal;
  valorUnitario?: Prisma.Decimal | null;
  valorContrato?: Prisma.Decimal | null;
}): Prisma.Decimal | null {
  if (item.valorContrato !== undefined && item.valorContrato !== null) {
    return item.valorContrato.toDecimalPlaces(2);
  }
  if (item.valorUnitario !== undefined && item.valorUnitario !== null) {
    return item.quantidade.mul(item.valorUnitario).toDecimalPlaces(2);
  }
  return null;
}

function valoresLinha(
  linha: { valorAtual: number; custeio: string },
  custos: {
    base: string;
    quantidade: Prisma.Decimal;
    valorUnitario?: Prisma.Decimal | null;
    valorContrato?: Prisma.Decimal | null;
  }[],
) {
  const base = linha.custeio === "REGULAR" ? "MENSAL" : "PONTUAL";
  const parcelas = custos.map(valorCobertura);
  if (parcelas.length === 0 || parcelas.some((v) => v === null)) {
    return null;
  }
  const contrato = parcelas
    .reduce<Prisma.Decimal>((total, item) => total.add(item!), new Prisma.Decimal(0))
    .toNumber();
  const comparavel = custos.every((item) => item.base === base);
  return {
    base,
    ...(comparavel
      ? compararValores(linha.valorAtual, contrato)
      : { aprovado: linha.valorAtual, contratado: contrato, diferenca: null, percentual: null }),
  };
}

async function fetchDetalheProcesso(id: string, hoje: string) {
  const [processo, auditoria] = await Promise.all([
    prisma.processoContratacao.findUnique({
      where: { id },
      select: {
        id: true,
        modalidade: true,
        agrupamento: true,
        quantidadeLotes: true,
        objeto: true,
        sei: true,
        legado: true,
        dataAbertura: true,
        dataAutorizacao: true,
        origemTentativaId: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
        origemTentativa: {
          select: { id: true, rodada: true, disputa: { select: { processoId: true, codigo: true } } },
        },
        disputas: {
          orderBy: { codigo: "asc" },
          select: {
            id: true,
            processoId: true,
            codigo: true,
            objeto: true,
            loteNumero: true,
            itens: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                disputaId: true,
                linhaId: true,
                unidadeId: true,
                sedeEmserh: true,
                foraDoPlano: true,
                objeto: true,
                custeio: true,
                quantidade: true,
                valorPdt: true,
                valorMapaApuracao: true,
                valorUnitarioLicitado: true,
                valorLicitado: true,
                linha: { select: referenciaLinha },
                unidade: { select: referenciaUnidade },
                coberturas: { where: { contrato: { archivedAt: null } }, select: { id: true } },
                _count: { select: { coberturas: true } },
              },
            },
            tentativas: {
              orderBy: { rodada: "desc" },
              select: {
                id: true,
                disputaId: true,
                rodada: true,
                resultado: true,
                data: true,
                observacao: true,
                createdAt: true,
                sucessores: { select: { id: true, objeto: true, sei: true } },
              },
            },
          },
        },
        contratos: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            processoId: true,
            numero: true,
            numeroAditivo: true,
            objeto: true,
            seiKitContrato: true,
            modoAlocacao: true,
            fornecedor: true,
            cnpj: true,
            assinatura: true,
            inicioVigencia: true,
            fimVigencia: true,
            valorGlobal: true,
            archivedAt: true,
            createdAt: true,
            fiscais: {
              select: {
                id: true,
                fiscalId: true,
                tipo: true,
                fiscal: {
                  select: {
                    id: true,
                    nomeCompleto: true,
                    matricula: true,
                    cargo: true,
                    sedeEmserh: true,
                    setorSede: true,
                    unidade: { select: { nome: true } },
                  },
                },
              },
            },
            lotes: {
              orderBy: { codigo: "asc" },
              select: {
                id: true,
                codigo: true,
                descricao: true,
                unidades: {
                  orderBy: { id: "asc" },
                  select: {
                    id: true,
                    unidadeId: true,
                    linhaId: true,
                    sedeEmserh: true,
                    foraDoPlano: true,
                    descricaoObjeto: true,
                    valorPdt: true,
                    unidade: { select: { nome: true } },
                    linha: { select: { descricao: true, unidade: { select: { nome: true } } } },
                    ordens: {
                      select: {
                        id: true,
                        inicio: true,
                        itens: {
                          select: {
                            quantidade: true,
                            valorUnitario: true,
                            valorTotal: true,
                            cobertura: { select: { base: true } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            coberturas: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                contratoId: true,
                loteId: true,
                itemId: true,
                tentativaId: true,
                linhaId: true,
                unidadeId: true,
                sedeEmserh: true,
                foraDoPlano: true,
                descricaoObjeto: true,
                custeio: true,
                valorPdt: true,
                ordemId: true,
                base: true,
                quantidade: true,
                valorUnitario: true,
                valorContrato: true,
                linha: { select: referenciaLinha },
                unidade: { select: referenciaUnidade },
                item: {
                  select: {
                    id: true,
                    disputaId: true,
                    linhaId: true,
                    unidadeId: true,
                    sedeEmserh: true,
                    foraDoPlano: true,
                    objeto: true,
                    custeio: true,
                    quantidade: true,
                    valorPdt: true,
                    valorMapaApuracao: true,
                    valorLicitado: true,
                  },
                },
                itensOrdem: {
                  select: { id: true, ordemId: true, quantidade: true, valorUnitario: true, valorTotal: true },
                },
              },
            },
            ordens: {
              orderBy: [{ inicio: "desc" }, { id: "desc" }],
              select: {
                id: true,
                contratoId: true,
                loteId: true,
                lote: { select: { codigo: true } },
                loteUnidadeId: true,
                loteUnidade: {
                  select: {
                    sedeEmserh: true,
                    descricaoObjeto: true,
                    unidade: { select: { nome: true } },
                    linha: { select: { unidade: { select: { nome: true } } } },
                  },
                },
                justificativaTetoPdt: true,
                tipo: true,
                numero: true,
                inicio: true,
                createdAt: true,
                fiscais: {
                  select: {
                    id: true,
                    fiscalId: true,
                    fiscal: {
                      select: {
                        id: true,
                        nomeCompleto: true,
                        matricula: true,
                        cargo: true,
                        sedeEmserh: true,
                        setorSede: true,
                        unidade: { select: { nome: true } },
                      },
                    },
                  },
                },
                itens: {
                  orderBy: { id: "asc" },
                  select: {
                    id: true,
                    coberturaId: true,
                    quantidade: true,
                    valorUnitario: true,
                    valorTotal: true,
                    cobertura: {
                      select: {
                        descricaoObjeto: true,
                        custeio: true,
                        sedeEmserh: true,
                        foraDoPlano: true,
                        unidade: { select: { nome: true } },
                        linha: { select: { descricao: true, unidade: { select: { nome: true } } } },
                        item: { select: { objeto: true } },
                      },
                    },
                  },
                },
              },
            },
            aditivos: {
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                contratoId: true,
                numero: true,
                aditivoPrazo: true,
                aditivoQuantidade: true,
                aditivoValor: true,
                fimVigenciaAnterior: true,
                novoFimVigencia: true,
                valorGlobalAnterior: true,
                novoValorGlobal: true,
                motivoValor: true,
                observacao: true,
                createdAt: true,
                itens: {
                  orderBy: { id: "asc" },
                  select: {
                    id: true,
                    aditivoId: true,
                    coberturaId: true,
                    quantidadeAnterior: true,
                    novaQuantidade: true,
                    valorUnitarioAnterior: true,
                    novoValorUnitario: true,
                    valorContratoAnterior: true,
                    novoValorContrato: true,
                    cobertura: {
                      select: {
                        id: true,
                        descricaoObjeto: true,
                        custeio: true,
                        sedeEmserh: true,
                        foraDoPlano: true,
                        unidade: { select: { nome: true } },
                        linha: { select: { descricao: true, unidade: { select: { nome: true } } } },
                        item: { select: { objeto: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        indenizatorios: {
          orderBy: { inicio: "desc" },
          select: {
            id: true,
            processoId: true,
            linhaId: true,
            fornecedor: true,
            quantidade: true,
            valorUnitario: true,
            inicio: true,
            tipoOrdem: true,
            numeroOrdem: true,
            archivedAt: true,
            createdAt: true,
            linha: { select: referenciaLinha },
          },
        },
      },
    }),
    prisma.auditLog.findMany({
      where: { entityType: "PROCESSO_CONTRATACAO", entityId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: {
        id: true,
        action: true,
        motivo: true,
        beforeJson: true,
        afterJson: true,
        userName: true,
        createdAt: true,
      },
    }),
  ]);
  if (!processo) return null;

  const disputasOrdenadas = [...processo.disputas]
    .sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }))
    .map((disputa) => ({
      ...disputa,
      itens: disputa.itens.map((item) => ({
        ...item,
        quantidade: item.quantidade.toNumber(),
        valorPdt: decToNum(item.valorPdt),
        valorMapaApuracao: decToNum(item.valorMapaApuracao),
        valorUnitarioLicitado: decToNum(item.valorUnitarioLicitado),
        valorLicitado: decToNum(item.valorLicitado),
        linha: item.linha
          ? {
              ...item.linha,
              archivedAt: dateToIso(item.linha.archivedAt),
              unidade: {
                ...item.linha.unidade,
                archivedAt: dateToIso(item.linha.unidade.archivedAt),
              },
            }
          : null,
      })),
      tentativas: disputa.tentativas.map((t) => ({
        ...t,
        data: dateToIso(t.data),
        createdAt: t.createdAt.toISOString(),
      })),
    }));

  const contratos = processo.contratos.map((contrato) => {
    const coberturasByLinha = new Map<string, typeof contrato.coberturas>();
    for (const row of contrato.coberturas) {
      if (row.linhaId) {
        const list = coberturasByLinha.get(row.linhaId);
        if (list) list.push(row);
        else coberturasByLinha.set(row.linhaId, [row]);
      }
    }
    const comparativos = [...coberturasByLinha.entries()]
      .map(([linhaId, itens]) => {
        const linhaRef = itens[0]?.linha;
        if (!linhaRef) return null;
        const comp = valoresLinha(linhaRef, itens);
        return comp ? { linhaId, ...comp } : null;
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    const coberturasEnriquecidas = contrato.coberturas.map((cob) => {
      const valores = efetivoValoresCobertura(cob);
      return {
        ...cob,
        quantidade: valores.quantidade,
        quantidadeOrdenada: valores.quantidadeOrdenada,
        saldoContratual: valores.saldoContratual,
        valorPdt: decToNum(cob.valorPdt),
        valorUnitario: valores.valorUnitario,
        valorContrato: valores.valorContrato,
        linha: cob.linha
          ? {
              ...cob.linha,
              archivedAt: dateToIso(cob.linha.archivedAt),
              unidade: {
                ...cob.linha.unidade,
                archivedAt: dateToIso(cob.linha.unidade.archivedAt),
              },
            }
          : null,
        item: cob.item
          ? {
              ...cob.item,
              quantidade: cob.item.quantidade.toNumber(),
              valorPdt: decToNum(cob.item.valorPdt),
              valorMapaApuracao: decToNum(cob.item.valorMapaApuracao),
              valorLicitado: decToNum(cob.item.valorLicitado),
            }
          : null,
        itensOrdem: cob.itensOrdem.map((io) => ({
          id: io.id,
          ordemId: io.ordemId,
          quantidade: io.quantidade.toNumber(),
          valorUnitario: decToNum(io.valorUnitario),
          valorTotal: decToNum(io.valorTotal),
        })),
      };
    });

    const coberturasByLote = new Map<string, typeof coberturasEnriquecidas>();
    for (const cob of coberturasEnriquecidas) {
      if (cob.loteId) {
        const list = coberturasByLote.get(cob.loteId);
        if (list) list.push(cob);
        else coberturasByLote.set(cob.loteId, [cob]);
      }
    }

    const ordensEnriquecidas = contrato.ordens.map((ordem) => {
      const lu = ordem.loteUnidade;
      const unidadeDestinoNome = lu
        ? lu.sedeEmserh
          ? "Sede EMSERH"
          : (lu.unidade?.nome ?? lu.linha?.unidade.nome ?? null)
        : null;
      return {
        id: ordem.id,
        contratoId: ordem.contratoId,
        loteId: ordem.loteId,
        loteCodigo: ordem.lote?.codigo ?? null,
        loteUnidadeId: ordem.loteUnidadeId,
        unidadeDestinoNome,
        justificativaTetoPdt: ordem.justificativaTetoPdt,
        tipo: ordem.tipo,
        numero: ordem.numero,
        inicio: ordem.inicio.toISOString(),
        createdAt: ordem.createdAt.toISOString(),
        fiscais: ordem.fiscais
          .map((of) => ({
            id: of.id,
            fiscalId: of.fiscalId,
            nomeCompleto: of.fiscal.nomeCompleto,
            matricula: of.fiscal.matricula,
            cargo: of.fiscal.cargo,
            unidadeNome: formatarUnidadeFiscal(of.fiscal),
          }))
          .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR")),
        itens: ordem.itens.map((io) => {
          const cob = io.cobertura;
          const unidadeNome = cob.sedeEmserh
            ? "Sede EMSERH"
            : (cob.unidade?.nome ?? cob.linha?.unidade.nome ?? null);
          const descricaoObjeto =
            cob.descricaoObjeto ?? cob.linha?.descricao ?? cob.item?.objeto ?? "Item sem descrição";
          return {
            id: io.id,
            coberturaId: io.coberturaId,
            quantidade: io.quantidade.toNumber(),
            valorUnitario: decToNum(io.valorUnitario),
            valorTotal: decToNum(io.valorTotal),
            custeio: cob.custeio,
            descricaoObjeto,
            unidadeNome,
            sedeEmserh: cob.sedeEmserh,
            foraDoPlano: cob.foraDoPlano,
          };
        }),
      };
    });

    const contratoVigente = diaISO(contrato.fimVigencia) >= hoje && !contrato.archivedAt;
    const lotesEnriquecidos = [...contrato.lotes]
      .sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }))
      .map((lote) => {
        const coberturasDoLote = coberturasByLote.get(lote.id) ?? [];
        const unidadesDoLote = lote.unidades.map((lu) => {
          const unidadeNome = lu.sedeEmserh
            ? "Sede EMSERH"
            : (lu.unidade?.nome ?? lu.linha?.unidade.nome ?? null);
          let valorComprometidoMensal = 0;
          let valorComprometidoPontual = 0;
          for (const ord of lu.ordens) {
            for (const io of ord.itens) {
              const total =
                io.valorTotal !== null
                  ? io.valorTotal.toNumber()
                  : io.valorUnitario !== null
                    ? round2(io.quantidade.toNumber() * io.valorUnitario.toNumber())
                    : 0;
              if (io.cobertura.base === "PONTUAL") {
                valorComprometidoPontual = round2(valorComprometidoPontual + total);
              } else {
                valorComprometidoMensal = round2(valorComprometidoMensal + total);
              }
            }
          }
          const emExecucao = contratoVigente && lu.ordens.some((o) => diaISO(o.inicio) <= hoje);
          return {
            id: lu.id,
            unidadeId: lu.unidadeId,
            unidadeNome,
            linhaId: lu.linhaId,
            sedeEmserh: lu.sedeEmserh,
            foraDoPlano: lu.foraDoPlano,
            descricaoObjeto: lu.descricaoObjeto ?? lu.linha?.descricao ?? null,
            valorPdt: decToNum(lu.valorPdt),
            valorComprometidoMensal,
            valorComprometidoPontual,
            ordensCount: lu.ordens.length,
            emExecucao,
          };
        });
        return {
          id: lote.id,
          codigo: lote.codigo,
          descricao: lote.descricao,
          coberturas: coberturasDoLote,
          unidades: unidadesDoLote,
        };
      });

    const aditivosEnriquecidos = contrato.aditivos.map((aditivo) => ({
      ...aditivo,
      fimVigenciaAnterior: dateToIso(aditivo.fimVigenciaAnterior),
      novoFimVigencia: dateToIso(aditivo.novoFimVigencia),
      valorGlobalAnterior: decToNum(aditivo.valorGlobalAnterior),
      novoValorGlobal: decToNum(aditivo.novoValorGlobal),
      createdAt: aditivo.createdAt.toISOString(),
      itens: aditivo.itens.map((ia) => {
        const cob = ia.cobertura;
        const unidadeNome = cob.sedeEmserh
          ? "Sede EMSERH"
          : (cob.unidade?.nome ?? cob.linha?.unidade.nome ?? null);
        const descricaoObjeto =
          cob.descricaoObjeto ?? cob.linha?.descricao ?? cob.item?.objeto ?? "Item sem descrição";
        return {
          ...ia,
          quantidadeAnterior: decToNum(ia.quantidadeAnterior),
          novaQuantidade: decToNum(ia.novaQuantidade),
          valorUnitarioAnterior: decToNum(ia.valorUnitarioAnterior),
          novoValorUnitario: decToNum(ia.novoValorUnitario),
          valorContratoAnterior: decToNum(ia.valorContratoAnterior),
          novoValorContrato: decToNum(ia.novoValorContrato),
          descricaoObjeto,
          unidadeNome,
          custeio: cob.custeio,
          sedeEmserh: cob.sedeEmserh,
          foraDoPlano: cob.foraDoPlano,
        };
      }),
    }));

    const aditivosPrazoCount = contrato.aditivos.filter((a) => a.aditivoPrazo).length;
    const jaTeveAditivoQuantidade = contrato.aditivos.some((a) => a.aditivoQuantidade);
    const fiscaisOrdenados: ContratoFiscalExibicao[] = ordenarFiscaisContrato(
      contrato.fiscais.map((cf) => ({
        id: cf.id,
        fiscalId: cf.fiscalId,
        tipo: (cf.tipo === "FISCAL_ADMINISTRATIVO"
          ? "FISCAL_ADMINISTRATIVO"
          : "FISCAL_TECNICO") as TipoFiscal,
        nomeCompleto: cf.fiscal.nomeCompleto,
        matricula: cf.fiscal.matricula,
        cargo: cf.fiscal.cargo,
        unidadeNome: formatarUnidadeFiscal(cf.fiscal),
        sedeEmserh: cf.fiscal.sedeEmserh,
        setorSede: cf.fiscal.setorSede,
      })),
    );

    return {
      ...contrato,
      assinatura: dateToIso(contrato.assinatura),
      inicioVigencia: contrato.inicioVigencia.toISOString(),
      fimVigencia: contrato.fimVigencia.toISOString(),
      valorGlobal: contrato.valorGlobal.toNumber(),
      archivedAt: dateToIso(contrato.archivedAt),
      createdAt: contrato.createdAt.toISOString(),
      fiscais: fiscaisOrdenados,
      coberturas: coberturasEnriquecidas,
      ordens: ordensEnriquecidas,
      lotes: lotesEnriquecidos,
      aditivos: aditivosEnriquecidos,
      aditivosPrazoCount,
      jaTeveAditivoQuantidade,
      etapa: statusInstrumento(
        hoje,
        diaISO(contrato.inicioVigencia),
        diaISO(contrato.fimVigencia),
        contrato.ordens.map((r) => diaISO(r.inicio)),
        !!contrato.archivedAt,
        processo.legado,
        contrato.modoAlocacao,
      ),
      comparativos,
    };
  });

  const resumo = resumoProcesso(processo, hoje);

  return {
    ...processo,
    ...resumo,
    dataAbertura: dateToIso(processo.dataAbertura),
    dataAutorizacao: dateToIso(processo.dataAutorizacao),
    updatedAt: processo.updatedAt.toISOString(),
    disputas: disputasOrdenadas,
    hoje,
    contratos,
    auditoria: auditoria.map((log) => ({
      id: log.id,
      action: log.action,
      motivo: log.motivo,
      userName: log.userName,
      createdAt: log.createdAt.toISOString(),
      detalhes: descreverAlteracoesAuditoria(log.action, log.beforeJson, log.afterJson),
    })),
    indenizatorios: processo.indenizatorios.map((row) => ({
      ...row,
      quantidade: row.quantidade.toNumber(),
      valorUnitario: row.valorUnitario.toNumber(),
      inicio: row.inicio.toISOString(),
      archivedAt: dateToIso(row.archivedAt),
      createdAt: row.createdAt.toISOString(),
      linha: {
        ...row.linha,
        archivedAt: dateToIso(row.linha.archivedAt),
        unidade: {
          ...row.linha.unidade,
          archivedAt: dateToIso(row.linha.unidade.archivedAt),
        },
      },
      comparativo: valoresLinha(row.linha, [{ ...row, base: "MENSAL" }]),
    })),
  };
}

export async function detalharProcesso(id: string) {
  const hoje = hojeSaoPaulo();
  const cached = unstable_cache(
    async (processoId: string) => fetchDetalheProcesso(processoId, hoje),
    ["detalhar-processo", id, hoje],
    {
      tags: [
        processoTag(id),
        CACHE_TAGS.UNIDADES,
        CACHE_TAGS.LINHAS,
        CACHE_TAGS.FISCAIS,
      ],
      revalidate: 60,
    },
  );
  const result = await cached(id);
  if (!result) throw new ErroContratacao("Processo não encontrado.", 404);
  return result;
}

export type DetalheProcesso = Awaited<ReturnType<typeof detalharProcesso>>;

export type ReferenciaAtendimento = {
  processoId: string;
  rota: "/licitacoes" | "/contratos";
  ancora?: string;
  estagio: EstagioAtendimento;
  contratoNumero: string | null;
  nome: string;
  fornecedor: string | null;
  tipo: string;
  sei: string | null;
  inicio: string | null;
  fim: string | null;
  ordem: string | null;
  quantidade: number | null;
  valorUnitario: number | null;
  valorContratado: number | null;
  comparativo: NonNullable<ReturnType<typeof valoresLinha>> | null;
};

function resumirMetricasCustos(
  custos: {
    quantidade: Prisma.Decimal;
    valorUnitario?: Prisma.Decimal | null;
    valorContrato?: Prisma.Decimal | null;
  }[],
): { quantidade: number | null; valorUnitario: number | null; valorContratado: number | null } {
  if (custos.length === 0) {
    return { quantidade: null, valorUnitario: null, valorContratado: null };
  }
  const quantidade = round4(
    custos.reduce((acc, item) => acc + item.quantidade.toNumber(), 0),
  );
  const parcelas = custos.map(valorCobertura);
  const temAlgumValor = parcelas.some((v) => v !== null);
  const valorContratado = temAlgumValor
    ? round2(
        parcelas.reduce<number>(
          (acc, val) => acc + (val !== null ? val.toNumber() : 0),
          0,
        ),
      )
    : null;
  let valorUnitario: number | null = null;
  if (custos.length === 1 && custos[0].valorUnitario !== undefined && custos[0].valorUnitario !== null) {
    valorUnitario = custos[0].valorUnitario.toNumber();
  } else if (valorContratado !== null && quantidade > 0) {
    valorUnitario = round2(valorContratado / quantidade);
  }
  return { quantidade, valorUnitario, valorContratado };
}

export type SituacaoContratualLinha = {
  vigente: ReferenciaAtendimento | null;
  sucessor: ReferenciaAtendimento | null;
  historico: ReferenciaAtendimento[];
};

function groupByLinhaId<T extends { linhaId: string | null }>(rows: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    if (!row.linhaId) continue;
    const list = map.get(row.linhaId);
    if (list) list.push(row);
    else map.set(row.linhaId, [row]);
  }
  return map;
}

async function fetchSituacaoRaw(
  linhaFilter: { linhaId: { in: string[] } } | { linha: { unidadeId: string; archivedAt: null } },
  hojeDate: Date,
) {
  return Promise.all([
    prisma.coberturaInstrumento.findMany({
      where: {
        ...linhaFilter,
        OR: [
          { contrato: { archivedAt: null } },
          { ordem: { inicio: { lte: hojeDate } } },
          { itensOrdem: { some: { ordem: { inicio: { lte: hojeDate } } } } },
        ],
      },
      select: {
        contratoId: true,
        linhaId: true,
        base: true,
        quantidade: true,
        valorUnitario: true,
        valorContrato: true,
        ordem: { select: { id: true, numero: true, inicio: true } },
        itensOrdem: {
          select: { ordem: { select: { id: true, numero: true, inicio: true } } },
        },
        contrato: {
          select: {
            id: true,
            processoId: true,
            numero: true,
            fornecedor: true,
            seiKitContrato: true,
            inicioVigencia: true,
            fimVigencia: true,
            archivedAt: true,
            processo: { select: { modalidade: true, sei: true, legado: true } },
          },
        },
      },
    }),
    prisma.atendimentoIndenizatorio.findMany({
      where: { ...linhaFilter, archivedAt: null },
      select: {
        id: true,
        processoId: true,
        linhaId: true,
        fornecedor: true,
        quantidade: true,
        valorUnitario: true,
        inicio: true,
        numeroOrdem: true,
        processo: { select: { sei: true } },
      },
    }),
    prisma.itemDisputa.findMany({
      where: { ...linhaFilter, disputa: { processo: { archivedAt: null, legado: false } } },
      select: {
        linhaId: true,
        quantidade: true,
        valorUnitarioLicitado: true,
        valorLicitado: true,
        disputa: {
          select: {
            processo: {
              select: { id: true, objeto: true, modalidade: true, sei: true, dataAbertura: true },
            },
            tentativas: { orderBy: { rodada: "desc" }, take: 1, select: { resultado: true } },
          },
        },
        coberturas: { where: { contrato: { archivedAt: null } }, select: { id: true } },
      },
      orderBy: { id: "asc" },
    }),
    prisma.loteUnidadeInstrumento.findMany({
      where: {
        ...linhaFilter,
        lote: { contrato: { archivedAt: null } },
      },
      select: {
        id: true,
        linhaId: true,
        lote: {
          select: {
            id: true,
            codigo: true,
            contrato: {
              select: {
                id: true,
                processoId: true,
                numero: true,
                fornecedor: true,
                seiKitContrato: true,
                inicioVigencia: true,
                fimVigencia: true,
                archivedAt: true,
                processo: { select: { modalidade: true, sei: true, legado: true } },
              },
            },
          },
        },
        ordens: {
          select: {
            id: true,
            numero: true,
            inicio: true,
            itens: {
              select: {
                quantidade: true,
                valorUnitario: true,
                valorTotal: true,
                cobertura: { select: { base: true } },
              },
            },
          },
        },
      },
    }),
  ]);
}

export async function fetchSituacaoRawPorUnidade(unidadeId: string, hoje = hojeSaoPaulo()) {
  return fetchSituacaoRaw({ linha: { unidadeId, archivedAt: null } }, diaBanco(hoje));
}

export function buildSituacoesMap(
  linhas: { id: string; valorAtual: number; custeio: string }[],
  raw: Awaited<ReturnType<typeof fetchSituacaoRaw>>,
  hoje = hojeSaoPaulo(),
): Map<string, SituacaoContratualLinha> {
  const [coberturas, indenizatorios, itens, lotesUnidades] = raw;
  const coberturasByLinha = groupByLinhaId(coberturas);
  const indenizatoriosByLinha = groupByLinhaId(indenizatorios);
  const itensByLinha = groupByLinhaId(itens);
  const lotesUnidadesByLinha = groupByLinhaId(lotesUnidades);

  const situacoes = new Map<string, SituacaoContratualLinha>();
  for (const linha of linhas) {
    const ligacoes = coberturasByLinha.get(linha.id) ?? [];
    const timeline: ReferenciaAtendimento[] = [];
    const ligacoesPorContrato = new Map<string, typeof ligacoes>();
    for (const row of ligacoes) {
      const list = ligacoesPorContrato.get(row.contratoId);
      if (list) list.push(row);
      else ligacoesPorContrato.set(row.contratoId, [row]);
    }
    for (const rows of ligacoesPorContrato.values()) {
      const [{ contrato }] = rows;
      const legado = contrato.processo.legado;

      const ordensMap = new Map<string, { id: string; numero: string; inicio: Date }>();
      for (const r of rows) {
        for (const io of r.itensOrdem) {
          ordensMap.set(io.ordem.id, io.ordem);
        }
        if (r.ordem) {
          ordensMap.set(r.ordem.id, r.ordem);
        }
      }
      const ordens = [...ordensMap.values()];
      const ordensAtivas = ordens
        .filter((o) => diaISO(o.inicio) <= hoje)
        .sort((a, b) => diaISO(a.inicio).localeCompare(diaISO(b.inicio)));
      const ordensFuturas = ordens
        .filter((o) => diaISO(o.inicio) > hoje)
        .sort((a, b) => diaISO(a.inicio).localeCompare(diaISO(b.inicio)));
      const ordemRef = ordensAtivas[0] ?? ordensFuturas[0] ?? null;
      const temOrdemAtiva = ordensAtivas.length > 0;

      if (contrato.archivedAt && !temOrdemAtiva) continue;

      const inicio = legado
        ? (temOrdemAtiva ? diaISO(ordensAtivas[0].inicio) : diaISO(contrato.inicioVigencia))
        : (ordemRef ? diaISO(ordemRef.inicio) : null);

      const fim = diaISO(contrato.fimVigencia);
      if (!inicio && (contrato.archivedAt || fim < hoje)) continue;

      const estagio: EstagioAtendimento =
        inicio !== null && inicio <= hoje && fim >= hoje ? "EM_EXECUCAO" : "ASSINADO";

      const metricasContrato = resumirMetricasCustos(rows);
      timeline.push({
        processoId: contrato.processoId,
        rota: "/contratos",
        ancora: "instrumento-" + contrato.id,
        estagio,
        contratoNumero: contrato.numero,
        nome: "Contrato " + contrato.numero,
        fornecedor: contrato.fornecedor,
        tipo: normalizarModalidade(contrato.processo.modalidade),
        sei: contrato.seiKitContrato ?? contrato.processo.sei,
        inicio,
        fim,
        ordem: ordemRef?.numero ?? null,
        quantidade: metricasContrato.quantidade,
        valorUnitario: metricasContrato.valorUnitario,
        valorContratado: metricasContrato.valorContratado,
        comparativo: valoresLinha(linha, rows),
      });
    }
    for (const lu of lotesUnidadesByLinha.get(linha.id) ?? []) {
      const contrato = lu.lote.contrato;
      const fim = diaISO(contrato.fimVigencia);
      const ordensAtivas = lu.ordens
        .filter((o) => diaISO(o.inicio) <= hoje)
        .sort((a, b) => diaISO(a.inicio).localeCompare(diaISO(b.inicio)));

      if (ordensAtivas.length > 0) {
        const earliestInicio = diaISO(ordensAtivas[0].inicio);
        const latestOrdem = ordensAtivas[ordensAtivas.length - 1];
        const custos = ordensAtivas.flatMap((o) =>
          o.itens.map((io) => ({
            base: io.cobertura.base,
            quantidade: io.quantidade,
            valorUnitario: io.valorUnitario,
            valorContrato: io.valorTotal,
          })),
        );
        const metricasLote = resumirMetricasCustos(custos);
        timeline.push({
          processoId: contrato.processoId,
          rota: "/contratos",
          ancora: "instrumento-" + contrato.id,
          estagio: "EM_EXECUCAO",
          contratoNumero: contrato.numero,
          nome: "Contrato " + contrato.numero,
          fornecedor: contrato.fornecedor,
          tipo: normalizarModalidade(contrato.processo.modalidade),
          sei: contrato.seiKitContrato ?? contrato.processo.sei,
          inicio: earliestInicio,
          fim,
          ordem: latestOrdem.numero,
          quantidade: metricasLote.quantidade,
          valorUnitario: metricasLote.valorUnitario,
          valorContratado: metricasLote.valorContratado,
          comparativo: custos.length > 0 ? valoresLinha(linha, custos) : null,
        });
      } else if (fim >= hoje) {
        timeline.push({
          processoId: contrato.processoId,
          rota: "/contratos",
          ancora: "instrumento-" + contrato.id,
          estagio: "ASSINADO",
          contratoNumero: contrato.numero,
          nome: "Contrato " + contrato.numero,
          fornecedor: contrato.fornecedor,
          tipo: normalizarModalidade(contrato.processo.modalidade),
          sei: contrato.seiKitContrato ?? contrato.processo.sei,
          inicio: null,
          fim,
          ordem: null,
          quantidade: null,
          valorUnitario: null,
          valorContratado: null,
          comparativo: null,
        });
      }
    }
    for (const indenizatorio of indenizatoriosByLinha.get(linha.id) ?? []) {
      const qtdInd = indenizatorio.quantidade.toNumber();
      const vuInd = indenizatorio.valorUnitario.toNumber();
      timeline.push({
        processoId: indenizatorio.processoId,
        rota: "/contratos",
        ancora: "indenizatorio-" + indenizatorio.id,
        estagio: "EM_EXECUCAO",
        contratoNumero: null,
        nome: "Atendimento indenizatório",
        fornecedor: indenizatorio.fornecedor,
        tipo: "INDENIZATORIO",
        sei: indenizatorio.processo.sei,
        inicio: diaISO(indenizatorio.inicio),
        fim: null,
        ordem: indenizatorio.numeroOrdem,
        quantidade: qtdInd,
        valorUnitario: vuInd,
        valorContratado: round2(qtdInd * vuInd),
        comparativo: valoresLinha(linha, [{ ...indenizatorio, base: "MENSAL" }]),
      });
    }

    const iniciados = timeline
      .filter(({ inicio }) => inicio !== null && inicio <= hoje)
      .sort((a, b) => b.inicio!.localeCompare(a.inicio!));
    const [recente] = iniciados;
    const vigente = recente && (!recente.fim || recente.fim >= hoje) ? recente : null;
    const historico = iniciados
      .filter((r) => r !== vigente)
      .map((r) => {
        const proximo = iniciados[iniciados.indexOf(r) - 1];
        return {
          ...r,
          fim: proximo?.inicio && (!r.fim || proximo.inicio < r.fim) ? proximo.inicio : r.fim,
        };
      });
    const proximoContrato = timeline
      .filter(({ inicio }) => !inicio || inicio > hoje)
      .sort((a, b) => (a.inicio ?? "9999").localeCompare(b.inicio ?? "9999"))[0];
    const item = (itensByLinha.get(linha.id) ?? []).find(
      (row) =>
        row.coberturas.length === 0 &&
        row.disputa.tentativas[0]?.resultado !== "FRACASSADA",
    );
    const processo = item?.disputa.processo;
    const sucessor: ReferenciaAtendimento | null =
      proximoContrato ??
      (processo
        ? {
            processoId: processo.id,
            rota: "/licitacoes",
            estagio:
              processo.modalidade === "LICITATORIO" && Boolean(processo.dataAbertura)
                ? "PROCESSO_LICITATORIO_ABERTO"
                : "EM_ANDAMENTO",
            contratoNumero: null,
            nome: processo.objeto,
            fornecedor: null,
            tipo: normalizarModalidade(processo.modalidade),
            sei: processo.sei,
            inicio: null,
            fim: null,
            ordem: null,
            quantidade: item ? item.quantidade.toNumber() : null,
            valorUnitario: item
              ? decToNum(item.valorUnitarioLicitado) ??
                (item.valorLicitado && item.quantidade.gt(0)
                  ? round2(item.valorLicitado.toNumber() / item.quantidade.toNumber())
                  : null)
              : null,
            valorContratado: null,
            comparativo: null,
          }
        : null);
    if (vigente || historico.length || sucessor) {
      situacoes.set(linha.id, { vigente, historico, sucessor });
    }
  }
  return situacoes;
}

export async function situacaoContratualLinhas(
  linhas: { id: string; valorAtual: number; custeio: string }[],
  hoje = hojeSaoPaulo(),
): Promise<Map<string, SituacaoContratualLinha>> {
  if (linhas.length === 0) return new Map();
  const raw = await fetchSituacaoRaw(
    { linhaId: { in: linhas.map(({ id }) => id) } },
    diaBanco(hoje),
  );
  return buildSituacoesMap(linhas, raw, hoje);
}
