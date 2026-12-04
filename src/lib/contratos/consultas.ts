import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  compararValores, diaBanco, diaISO, estadoProcesso, hojeSaoPaulo, resumoDisputas, statusInstrumento,
} from "./domain";
import { ErroContratacao } from "./operacoes";

const referenciaLinha = {
  id: true, codigoLinha: true, descricao: true, custeio: true, valorAtual: true, ativa: true, archivedAt: true,
  unidade: { select: { id: true, nome: true, ativa: true, archivedAt: true } },
} satisfies Prisma.LinhaPdtSelect;

const entidadeResumo = Prisma.validator<Prisma.ProcessoContratacaoDefaultArgs>()({
  include: {
    disputas: { select: { tentativas: { select: { resultado: true }, orderBy: { rodada: "desc" }, take: 1 } } },
    contratos: { include: { ordens: { select: { inicio: true } } } },
    indenizatorios: { select: { id: true } },
  },
});

type ProcessoResumo = Prisma.ProcessoContratacaoGetPayload<typeof entidadeResumo>;

export function resumoProcesso(processo: ProcessoResumo, hoje: string) {
  const resultados = resumoDisputas(processo.disputas.map((disputa) => disputa.tentativas[0]?.resultado ?? "PENDENTE"));
  const instrumentos = processo.contratos.map((contrato) => statusInstrumento(
    hoje, diaISO(contrato.fimVigencia), contrato.ordens.map((ordem) => diaISO(ordem.inicio)), !!contrato.archivedAt,
  ));
  const etapa = processo.legado && !processo.archivedAt
    ? (["EM_EXECUCAO", "ASSINADO", "ENCERRADO"] as const).find((status) => instrumentos.includes(status)) ?? "ARQUIVADO"
    : estadoProcesso(processo.modalidade, !!processo.dataAbertura, !!processo.dataAutorizacao, resultados, !!processo.archivedAt);
  const { id, modalidade, agrupamento, objeto, sei, legado, createdAt, archivedAt } = processo;
  return {
    id, modalidade, agrupamento, objeto, sei, legado, createdAt, archivedAt, etapa, resultados,
    assinados: instrumentos.filter((estado) => estado === "ASSINADO").length,
    emExecucao: instrumentos.filter((estado) => estado === "EM_EXECUCAO").length,
    indenizatorios: processo.indenizatorios.length,
  };
}

export async function listarProcessos(search: { q: string; modalidade: string; etapa: string; arquivados: boolean; page: number }) {
  const q = search.q.trim().slice(0, 150);
  const match = { contains: q, mode: "insensitive" } as const;
  const linha: Prisma.LinhaPdtWhereInput = {
    OR: [{ descricao: match }, { codigoLinha: match }, { unidade: { nome: match } }],
  };
  const processos = await prisma.processoContratacao.findMany({
    where: {
      ...(search.arquivados ? {} : { archivedAt: null }),
      ...(search.modalidade === "INDENIZATORIO" ? { indenizatorios: { some: {} } } :
        search.modalidade ? { modalidade: search.modalidade } : {}),
      ...(q ? { OR: [
        { objeto: match }, { sei: match },
        { contratos: { some: { OR: [{ numero: match }, { fornecedor: match }, { coberturas: { some: { linha } } }] } } },
        { disputas: { some: { OR: [{ codigo: match }, { objeto: match }, { itens: { some: { linha } } }] } } },
        { indenizatorios: { some: { OR: [{ fornecedor: match }, { linha }] } } },
      ] } : {}),
    },
    ...entidadeResumo,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const hoje = hojeSaoPaulo();
  const rows = processos.map((processo) => resumoProcesso(processo, hoje)).filter((processo) => {
    if (!search.etapa) return true;
    if (search.etapa === "EM_EXECUCAO") return processo.emExecucao > 0;
    if (search.etapa === "ASSINADO") return processo.assinados > 0;
    return processo.etapa === search.etapa;
  });
  const pageSize = 30;
  return { rows: rows.slice((search.page - 1) * pageSize, search.page * pageSize), total: rows.length, pageSize };
}

export async function listarLinhasPdt() {
  return prisma.linhaPdt.findMany({
    where: { ativa: true, archivedAt: null, unidade: { ativa: true, archivedAt: null } },
    select: referenciaLinha, orderBy: [{ unidade: { nome: "asc" } }, { descricao: "asc" }],
  });
}

function valoresLinha(
  linha: { valorAtual: number; custeio: string },
  custos: { base: string; quantidade: Prisma.Decimal; valorUnitario: Prisma.Decimal }[],
) {
  const base = linha.custeio === "REGULAR" ? "MENSAL" : "PONTUAL";
  const contrato = custos.reduce((total, item) =>
    total.add(item.quantidade.mul(item.valorUnitario).toDecimalPlaces(2)), new Prisma.Decimal(0)).toNumber();
  const comparavel = custos.every((item) => item.base === base);
  return {
    base,
    ...(comparavel ? compararValores(linha.valorAtual, contrato)
      : { aprovado: linha.valorAtual, contratado: contrato, diferenca: null, percentual: null }),
  };
}

export async function detalharProcesso(id: string) {
  const hoje = hojeSaoPaulo();
  const [processo, auditoria] = await Promise.all([
    prisma.processoContratacao.findUnique({
      where: { id },
      include: {
        origemTentativa: { select: { id: true, rodada: true, disputa: { select: { processoId: true, codigo: true } } } },
        disputas: {
          orderBy: { codigo: "asc" },
          include: {
            itens: {
              orderBy: { id: "asc" },
              include: {
                linha: { select: referenciaLinha },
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
            coberturas: { include: { linha: { select: referenciaLinha }, item: true } },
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
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
      select: { id: true, action: true, motivo: true, userName: true, createdAt: true },
    }),
  ]);
  if (!processo) throw new ErroContratacao("Processo não encontrado.", 404);
  const contratos = processo.contratos.map((contrato) => {
    const linhas = contrato.coberturas.map(({ linhaId }) => linhaId);
    const comparativos = [...new Set(linhas)].map((linhaId) => {
      const itens = contrato.coberturas.filter((row) => row.linhaId === linhaId);
      return { linhaId, ...valoresLinha(itens[0].linha, itens) };
    });
    return {
      ...contrato,
      etapa: statusInstrumento(hoje, diaISO(contrato.fimVigencia), contrato.ordens.map((r) => diaISO(r.inicio)), !!contrato.archivedAt),
      comparativos,
    };
  });
  return {
    ...processo, ...resumoProcesso(processo, hoje), hoje, contratos, auditoria,
    indenizatorios: processo.indenizatorios.map((row) => ({
      ...row, comparativo: valoresLinha(row.linha, [{ ...row, base: "MENSAL" }]),
    })),
  };
}

export type DetalheProcesso = Awaited<ReturnType<typeof detalharProcesso>>;

export type ReferenciaAtendimento = {
  processoId: string;
  ancora?: string;
  nome: string;
  fornecedor: string | null;
  tipo: string;
  sei: string | null;
  inicio: string | null;
  fim: string | null;
  ordem: string | null;
  comparativo: ReturnType<typeof valoresLinha> | null;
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
  const [coberturas, indenizatorios, itens] = await Promise.all([
    prisma.coberturaInstrumento.findMany({
      where: { linhaId, OR: [{ contrato: { archivedAt: null } }, { ordem: { inicio: { lte: diaBanco(hoje) } } }] },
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
      if (!ordem && (contrato.archivedAt || diaISO(contrato.fimVigencia) < hoje)) continue;
      timeline.push({
        processoId: contrato.processoId, ancora: "instrumento-" + contrato.id, nome: "Contrato " + contrato.numero,
        fornecedor: contrato.fornecedor, tipo: contrato.processo.modalidade, sei: contrato.processo.sei,
        inicio: ordem ? diaISO(ordem.inicio) : null, fim: diaISO(contrato.fimVigencia),
        ordem: ordem?.numero ?? null, comparativo: valoresLinha(linha, rows),
      });
    }
    for (const indenizatorio of indenizatorios.filter((row) => row.linhaId === linha.id)) {
      timeline.push({
        processoId: indenizatorio.processoId, ancora: "indenizatorio-" + indenizatorio.id, nome: "Atendimento indenizatório",
        fornecedor: indenizatorio.fornecedor, tipo: "INDENIZATORIO", sei: indenizatorio.processo.sei,
        inicio: diaISO(indenizatorio.inicio), fim: null, ordem: indenizatorio.numeroOrdem,
        comparativo: valoresLinha(linha, [{ ...indenizatorio, base: "MENSAL" }]),
      });
    }

    const iniciados = timeline.filter(({ inicio }) => inicio !== null && inicio <= hoje)
      .sort((a, b) => b.inicio!.localeCompare(a.inicio!));
    const [recente] = iniciados;
    const vigente = recente && (!recente.fim || recente.fim >= hoje) ? recente : null;
    const historico = iniciados.filter((r) => r !== vigente).map((r) => {
      const proximo = iniciados[iniciados.indexOf(r) - 1];
      return { ...r, fim: proximo?.inicio && (!r.fim || proximo.inicio < r.fim) ? proximo.inicio : r.fim };
    });
    const proximoContrato = timeline
      .filter(({ inicio }) => !inicio || inicio > hoje)
      .sort((a, b) => (a.inicio ?? "9999").localeCompare(b.inicio ?? "9999"))[0];
    const item = itens.find((row) => row.linhaId === linha.id && row.coberturas.length === 0 &&
      row.disputa.tentativas[0]?.resultado !== "FRACASSADA");
    const processo = item?.disputa.processo;
    const sucessor = proximoContrato ?? (processo ? {
      processoId: processo.id, nome: processo.objeto, fornecedor: null, tipo: processo.modalidade,
      sei: processo.sei, inicio: null, fim: null, ordem: null, comparativo: null,
    } : null);
    if (vigente || historico.length || sucessor) situacoes.set(linha.id, { vigente, historico, sucessor });
  }
  return situacoes;
}
