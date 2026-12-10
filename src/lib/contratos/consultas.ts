import { Prisma } from "@prisma/client";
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
  include: {
    disputas: {
      select: {
        tentativas: { select: { resultado: true }, orderBy: { rodada: "desc" }, take: 1 },
      },
    },
    contratos: { include: { ordens: { select: { inicio: true } } } },
    indenizatorios: { select: { id: true } },
  },
});

type ProcessoResumo = Prisma.ProcessoContratacaoGetPayload<typeof entidadeResumo>;

function normalizarModalidade(modalidade: string): string {
  return modalidade === "DISPENSA_LICITACAO" ? "EMERGENCIAL" : modalidade;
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
    createdAt,
    archivedAt,
    etapa,
    resultados,
    assinados: instrumentos.filter((estado) => estado === "ASSINADO").length,
    emExecucao: instrumentos.filter((estado) => estado === "EM_EXECUCAO").length,
    indenizatorios: processo.indenizatorios.length,
  };
}

export async function listarProcessos(search: {
  q: string;
  modalidade: string;
  etapa: string;
  arquivados: boolean;
  page: number;
  escopo?: string;
}) {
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
  const hoje = hojeSaoPaulo();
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

export type ContratoListado = {
  id: string;
  processoId: string;
  numero: string;
  numeroAditivo: string | null;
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
};

export type ListaContratos = {
  rows: ContratoListado[];
  total: number;
  pageSize: number;
};

export async function listarContratos(search: {
  q: string;
  modalidade: string;
  etapa: string;
  origem: string;
  arquivados: boolean;
  page: number;
}): Promise<ListaContratos> {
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
            ],
          }
        : {}),
    },
    include: {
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
      coberturas: {
        select: {
          sedeEmserh: true,
          unidade: { select: { nome: true } },
          linha: { select: { unidade: { select: { nome: true } } } },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  const hoje = hojeSaoPaulo();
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
      );
      const unidadesSet = new Set<string>();
      for (const cob of contrato.coberturas) {
        if (cob.sedeEmserh) {
          unidadesSet.add("Sede EMSERH");
        } else {
          const nome = cob.unidade?.nome ?? cob.linha?.unidade.nome;
          if (nome) unidadesSet.add(nome);
        }
      }
      return {
        id: contrato.id,
        processoId: contrato.processoId,
        numero: contrato.numero,
        numeroAditivo: contrato.numeroAditivo,
        fornecedor: contrato.fornecedor,
        cnpj: contrato.cnpj,
        inicioVigencia,
        fimVigencia,
        valorGlobal: contrato.valorGlobal.toNumber(),
        archivedAt: contrato.archivedAt ? contrato.archivedAt.toISOString() : null,
        etapa,
        modalidade: normalizarModalidade(contrato.processo.modalidade),
        sei: contrato.processo.sei,
        objetoProcesso: contrato.processo.objeto,
        legado: contrato.processo.legado,
        totalItens: contrato.coberturas.length,
        unidades: [...unidadesSet].sort((a, b) => a.localeCompare(b, "pt-BR")),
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
};

export async function listarLinhasPdt() {
  return prisma.linhaPdt.findMany({
    where: { ativa: true, archivedAt: null, unidade: { ativa: true, archivedAt: null } },
    select: referenciaLinha,
    orderBy: [{ unidade: { nome: "asc" } }, { descricao: "asc" }],
  });
}

export async function listarCatalogoContratacao(): Promise<CatalogoContratacao> {
  const [unidades, linhas] = await Promise.all([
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
  ]);
  return { unidades, linhas };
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

export async function detalharProcesso(id: string) {
  const hoje = hojeSaoPaulo();
  const [processo, auditoria] = await Promise.all([
    prisma.processoContratacao.findUnique({
      where: { id },
      include: {
        origemTentativa: {
          select: { id: true, rodada: true, disputa: { select: { processoId: true, codigo: true } } },
        },
        disputas: {
          orderBy: { codigo: "asc" },
          include: {
            itens: {
              orderBy: { id: "asc" },
              include: {
                linha: { select: referenciaLinha },
                unidade: { select: referenciaUnidade },
                coberturas: { where: { contrato: { archivedAt: null } }, select: { id: true } },
                _count: { select: { coberturas: true } },
              },
            },
            tentativas: {
              orderBy: { rodada: "desc" },
              include: { sucessores: { select: { id: true, objeto: true, sei: true } } },
            },
          },
        },
        contratos: {
          orderBy: { createdAt: "desc" },
          include: {
            coberturas: {
              include: {
                linha: { select: referenciaLinha },
                unidade: { select: referenciaUnidade },
                item: true,
              },
            },
            ordens: { orderBy: [{ inicio: "desc" }, { id: "desc" }] },
          },
        },
        indenizatorios: {
          orderBy: { inicio: "desc" },
          include: { linha: { select: referenciaLinha } },
        },
      },
    }),
    prisma.auditLog.findMany({
      where: { entityType: "PROCESSO_CONTRATACAO", entityId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, action: true, motivo: true, userName: true, createdAt: true },
    }),
  ]);
  if (!processo) throw new ErroContratacao("Processo não encontrado.", 404);

  const disputasOrdenadas = [...processo.disputas].sort((a, b) =>
    a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }),
  );

  const contratos = processo.contratos.map((contrato) => {
    const linhaIds = [
      ...new Set(
        contrato.coberturas
          .map(({ linhaId }) => linhaId)
          .filter((linhaId): linhaId is string => typeof linhaId === "string" && linhaId.length > 0),
      ),
    ];
    const comparativos = linhaIds
      .map((linhaId) => {
        const itens = contrato.coberturas.filter((row) => row.linhaId === linhaId);
        const linhaRef = itens[0]?.linha;
        if (!linhaRef) return null;
        const comp = valoresLinha(linhaRef, itens);
        return comp ? { linhaId, ...comp } : null;
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    return {
      ...contrato,
      etapa: statusInstrumento(
        hoje,
        diaISO(contrato.inicioVigencia),
        diaISO(contrato.fimVigencia),
        contrato.ordens.map((r) => diaISO(r.inicio)),
        !!contrato.archivedAt,
        processo.legado,
      ),
      comparativos,
    };
  });

  return {
    ...processo,
    ...resumoProcesso(processo, hoje),
    disputas: disputasOrdenadas,
    hoje,
    contratos,
    auditoria,
    indenizatorios: processo.indenizatorios.map((row) => ({
      ...row,
      comparativo: valoresLinha(row.linha, [{ ...row, base: "MENSAL" }]),
    })),
  };
}

export type DetalheProcesso = Awaited<ReturnType<typeof detalharProcesso>>;

export type ReferenciaAtendimento = {
  processoId: string;
  rota: "/licitacoes" | "/contratos";
  ancora?: string;
  nome: string;
  fornecedor: string | null;
  tipo: string;
  sei: string | null;
  inicio: string | null;
  fim: string | null;
  ordem: string | null;
  comparativo: NonNullable<ReturnType<typeof valoresLinha>> | null;
};

export type SituacaoContratualLinha = {
  vigente: ReferenciaAtendimento | null;
  sucessor: ReferenciaAtendimento | null;
  historico: ReferenciaAtendimento[];
};

export async function situacaoContratualLinhas(
  linhas: { id: string; valorAtual: number; custeio: string }[],
  hoje = hojeSaoPaulo(),
): Promise<Map<string, SituacaoContratualLinha>> {
  if (linhas.length === 0) return new Map();
  const linhaId = { in: linhas.map(({ id }) => id) };
  const hojeDate = diaBanco(hoje);

  const [coberturas, indenizatorios, itens] = await Promise.all([
    prisma.coberturaInstrumento.findMany({
      where: {
        linhaId,
        OR: [
          { contrato: { archivedAt: null } },
          { ordem: { inicio: { lte: hojeDate } } },
        ],
      },
      include: { ordem: true, contrato: { include: { processo: true } } },
    }),
    prisma.atendimentoIndenizatorio.findMany({
      where: { linhaId, archivedAt: null },
      include: { processo: true },
    }),
    prisma.itemDisputa.findMany({
      where: { linhaId, disputa: { processo: { archivedAt: null, legado: false } } },
      include: {
        disputa: { include: { processo: true, tentativas: { orderBy: { rodada: "desc" }, take: 1 } } },
        coberturas: { where: { contrato: { archivedAt: null } }, select: { id: true } },
      },
      orderBy: { id: "asc" },
    }),
  ]);

  const situacoes = new Map<string, SituacaoContratualLinha>();
  for (const linha of linhas) {
    const ligacoes = coberturas.filter((row) => row.linhaId === linha.id);
    const timeline: ReferenciaAtendimento[] = [];
    for (const id of new Set(ligacoes.map((row) => row.contratoId))) {
      const rows = ligacoes.filter((row) => row.contratoId === id);
      const [{ contrato, ordem }] = rows;
      const legado = contrato.processo.legado;
      if (contrato.archivedAt && !ordem) continue;
      const inicio = legado
        ? (ordem ? diaISO(ordem.inicio) : diaISO(contrato.inicioVigencia))
        : (ordem ? diaISO(ordem.inicio) : null);
      if (!inicio && (contrato.archivedAt || diaISO(contrato.fimVigencia) < hoje)) continue;
      timeline.push({
        processoId: contrato.processoId,
        rota: "/contratos",
        ancora: "instrumento-" + contrato.id,
        nome: "Contrato " + contrato.numero,
        fornecedor: contrato.fornecedor,
        tipo: normalizarModalidade(contrato.processo.modalidade),
        sei: contrato.processo.sei,
        inicio,
        fim: diaISO(contrato.fimVigencia),
        ordem: ordem?.numero ?? null,
        comparativo: valoresLinha(linha, rows),
      });
    }
    for (const indenizatorio of indenizatorios.filter((row) => row.linhaId === linha.id)) {
      timeline.push({
        processoId: indenizatorio.processoId,
        rota: "/contratos",
        ancora: "indenizatorio-" + indenizatorio.id,
        nome: "Atendimento indenizatório",
        fornecedor: indenizatorio.fornecedor,
        tipo: "INDENIZATORIO",
        sei: indenizatorio.processo.sei,
        inicio: diaISO(indenizatorio.inicio),
        fim: null,
        ordem: indenizatorio.numeroOrdem,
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
    const item = itens.find(
      (row) =>
        row.linhaId === linha.id &&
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
            nome: processo.objeto,
            fornecedor: null,
            tipo: normalizarModalidade(processo.modalidade),
            sei: processo.sei,
            inicio: null,
            fim: null,
            ordem: null,
            comparativo: null,
          }
        : null);
    if (vigente || historico.length || sucessor) {
      situacoes.set(linha.id, { vigente, historico, sucessor });
    }
  }
  return situacoes;
}
