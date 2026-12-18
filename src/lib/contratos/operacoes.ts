import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canManageUnit } from "@/lib/permissions";
import {
  diaBanco,
  diaISO,
  hojeSaoPaulo,
  modalidadeComDisputa,
  type ContractAction,
  type ContractActor,
} from "./domain";
import {
  ordenarFiscaisContrato,
  validarListaFiscaisContrato,
} from "./fiscais";

export class ErroContratacao extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "ErroContratacao";
  }
}

export type DbContrato = Prisma.TransactionClient;

function exigir(value: unknown, message: string, status = 400): asserts value {
  if (!value) throw new ErroContratacao(message, status);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function transacaoContratos<T>(
  run: (db: DbContrato) => Promise<T>,
  timeout = 30000,
  isolationLevel: Prisma.TransactionIsolationLevel = "Serializable",
) {
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await prisma.$transaction(run, { isolationLevel, timeout, maxWait: 10000 });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
      if (error.code === "P2034" && tentativa < 2) continue;
      if (error.code === "P2034" || error.code === "P2002") {
        throw new ErroContratacao("Há um registro duplicado ou uma alteração concorrente. Atualize os dados e confira o cadastro.", 409);
      }
      throw error;
    }
  }
}

async function auditar(
  db: DbContrato,
  processoId: string,
  actor: ContractActor,
  action: string,
  data: unknown,
  motivo?: string,
  before?: unknown,
) {
  await db.auditLog.create({
    data: {
      entityType: "PROCESSO_CONTRATACAO",
      entityId: processoId,
      action,
      beforeJson: before !== undefined ? JSON.stringify(before) : null,
      afterJson: JSON.stringify(data),
      motivo,
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
    },
  });
}

async function salvarFiscaisContrato(
  db: DbContrato,
  contratoId: string,
  fiscaisInput: Array<{ fiscalId: string; tipo: string }> | undefined,
  exigirObrigatorio: boolean,
): Promise<Array<{ fiscalId: string; nomeCompleto: string; tipo: string }>> {
  const lista = fiscaisInput ?? [];
  if (!exigirObrigatorio && lista.length === 0) {
    return [];
  }
  const erroValidacao = validarListaFiscaisContrato(lista);
  exigir(!erroValidacao, erroValidacao ?? "Fiscais inválidos.");

  const ids = [...new Set(lista.map((f) => f.fiscalId))];
  const encontrados = await db.fiscal.findMany({
    where: { id: { in: ids }, archivedAt: null },
    select: { id: true, nomeCompleto: true, ativo: true },
  });
  exigir(
    encontrados.length === ids.length,
    "Um dos fiscais selecionados não foi encontrado no cadastro de fiscais.",
  );
  const mapaNomes = new Map(encontrados.map((f) => [f.id, f.nomeCompleto]));

  await db.contratoFiscal.deleteMany({ where: { contratoId } });
  await db.contratoFiscal.createMany({
    data: lista.map((f) => ({
      contratoId,
      fiscalId: f.fiscalId,
      tipo: f.tipo,
    })),
  });

  return ordenarFiscaisContrato(
    lista.map((f) => ({
      fiscalId: f.fiscalId,
      nomeCompleto: mapaNomes.get(f.fiscalId) ?? f.fiscalId,
      tipo: f.tipo,
    })),
  );
}

export async function linhasAtivas(db: DbContrato, ids: string[]) {
  const distinct = [...new Set(ids.filter(Boolean))];
  if (!distinct.length) {
    return new Map<string, { id: string; unidadeId: string; descricao: string; custeio: string; valorAtual: number }>();
  }
  const linhas = await db.linhaPdt.findMany({
    where: { id: { in: distinct }, ativa: true, archivedAt: null, unidade: { ativa: true, archivedAt: null } },
    select: { id: true, unidadeId: true, descricao: true, custeio: true, valorAtual: true },
  });
  exigir(linhas.length === distinct.length, "Uma das linhas do PDT está inativa, arquivada ou não existe.");
  return new Map(linhas.map((linha) => [linha.id, linha]));
}

async function unidadesAtivas(db: DbContrato, ids: string[]) {
  const distinct = [...new Set(ids.filter(Boolean))];
  if (!distinct.length) {
    return new Map<string, { id: string; nome: string }>();
  }
  const unidades = await db.unidade.findMany({
    where: { id: { in: distinct }, ativa: true, archivedAt: null },
    select: { id: true, nome: true },
  });
  exigir(unidades.length === distinct.length, "Uma das unidades selecionadas está inativa, arquivada ou não existe.");
  return new Map(unidades.map((u) => [u.id, u]));
}

function coberturaPendenteWhere(hojeDate: Date): Prisma.CoberturaInstrumentoWhereInput {
  return {
    OR: [
      {
        contrato: { processo: { legado: true }, inicioVigencia: { gt: hojeDate } },
      },
      {
        contrato: { processo: { legado: false } },
        AND: [
          { itensOrdem: { none: { ordem: { inicio: { lte: hojeDate } } } } },
          { OR: [{ ordemId: null }, { ordem: { inicio: { gt: hojeDate } } }] },
        ],
      },
    ],
  };
}

async function conferirSucessor(db: DbContrato, processoId: string, ids: string[], hoje: string) {
  const distinct = [...new Set(ids.filter(Boolean))];
  if (!distinct.length) return;
  const hojeDate = diaBanco(hoje);
  const [itens, contratos] = await Promise.all([
    db.itemDisputa.findMany({
      where: {
        linhaId: { in: distinct },
        disputa: { processoId: { not: processoId }, processo: { archivedAt: null, legado: false } },
      },
      select: {
        linhaId: true,
        disputa: {
          select: {
            tentativas: { orderBy: { rodada: "desc" }, take: 1, select: { resultado: true } },
          },
        },
        coberturas: {
          where: {
            OR: [
              { itensOrdem: { some: { ordem: { inicio: { lte: hojeDate } } } } },
              { ordem: { inicio: { lte: hojeDate } } },
            ],
          },
          select: { id: true },
        },
      },
    }),
    db.coberturaInstrumento.findFirst({
      where: {
        linhaId: { in: distinct },
        contrato: { processoId: { not: processoId }, archivedAt: null, fimVigencia: { gte: hojeDate } },
        ...coberturaPendenteWhere(hojeDate),
      },
      select: { id: true },
    }),
  ]);
  const conflito = itens.some((item) =>
    item.disputa.tentativas[0]?.resultado !== "FRACASSADA" && item.coberturas.length === 0,
  );
  exigir(!conflito && !contratos, "Uma das linhas já tem outro processo ou contrato sucessor em andamento.", 409);
}

type CadastroProcesso = Extract<ContractAction, { acao: "criar" | "legado" }>;

async function criarProcesso(db: DbContrato, data: CadastroProcesso, hoje: string) {
  const isLegado = data.acao === "legado";
  const agrupamento = isLegado || !modalidadeComDisputa(data.modalidade)
    ? "LOTE_UNICO"
    : data.agrupamento;
  const objeto = isLegado
    ? (data.contrato.objeto?.trim() || data.objeto?.trim() || `Contrato ${data.contrato.numero} · ${data.contrato.fornecedor}`)
    : data.objeto;

  const origem = data.origemTentativaId && await db.tentativaDisputa.findUnique({
    where: { id: data.origemTentativaId },
    include: { disputa: { include: { itens: true, tentativas: { orderBy: { rodada: "desc" }, take: 1 } } } },
  });
  if (data.origemTentativaId) {
    exigir(origem && origem.resultado === "FRACASSADA", "A origem deve ser uma tentativa fracassada.");
    exigir(origem.disputa.tentativas[0]?.id === origem.id, "A disputa de origem já tem uma nova tentativa.");
  }
  const quantidadeLotes =
    agrupamento === "POR_LOTE"
      ? (data.acao === "criar" ? (data.quantidadeLotes ?? 2) : 2)
      : null;
  const processo = await db.processoContratacao.create({
    data: {
      modalidade: data.modalidade,
      agrupamento,
      quantidadeLotes,
      objeto,
      sei: data.sei,
      origemTentativaId: data.origemTentativaId,
      legado: isLegado,
    },
  });
  if (origem) {
    const itens = origem.disputa.itens.map((item) => ({
      sedeEmserh: item.sedeEmserh,
      unidadeId: item.unidadeId,
      linhaId: item.linhaId,
      foraDoPlano: item.foraDoPlano,
      objeto: item.objeto,
      custeio: (item.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR") as "REGULAR" | "INVESTIMENTO",
      quantidade: item.quantidade.toNumber(),
      valorMapaApuracao: item.valorMapaApuracao ? item.valorMapaApuracao.toNumber() : null,
      valorLicitado: item.valorLicitado ? item.valorLicitado.toNumber() : null,
    }));
    if (agrupamento === "POR_ITEM") {
      const porObjeto = new Map<string, typeof itens>();
      for (const item of itens) {
        const key = item.objeto.toLowerCase();
        const grupo = porObjeto.get(key) ?? [];
        grupo.push(item);
        porObjeto.set(key, grupo);
      }
      for (const [index, grupo] of [...porObjeto.values()].entries()) {
        await gravarDisputa(db, processo, { codigo: String(index + 1), objeto: grupo[0].objeto, itens: grupo }, hoje);
      }
    } else {
      await gravarDisputa(db, processo, { codigo: origem.disputa.codigo, objeto: origem.disputa.objeto, itens }, hoje);
    }
  }
  return processo;
}

type DisputaInput = Pick<
  Extract<ContractAction, { acao: "incluirDisputa" }>,
  "codigo" | "objeto" | "loteNumero" | "itens"
>;

function resolverValoresLicitados(
  quantidade: number,
  valorUnitario?: number | null,
  valorTotal?: number | null,
): { valorUnitarioLicitado: number | null; valorLicitado: number | null } {
  const hasVu = valorUnitario !== undefined && valorUnitario !== null;
  const hasVt = valorTotal !== undefined && valorTotal !== null;
  if (hasVu && hasVt) {
    return { valorUnitarioLicitado: valorUnitario!, valorLicitado: valorTotal! };
  }
  if (hasVu) {
    return {
      valorUnitarioLicitado: valorUnitario!,
      valorLicitado: round2(quantidade * valorUnitario!),
    };
  }
  if (hasVt) {
    return {
      valorUnitarioLicitado: quantidade > 0 ? round2(valorTotal! / quantidade) : null,
      valorLicitado: valorTotal!,
    };
  }
  return { valorUnitarioLicitado: null, valorLicitado: null };
}

async function resolverItensDisputa(db: DbContrato, rawItens: DisputaInput["itens"]) {
  const linhaIds: string[] = [];
  const unidadeIds: string[] = [];

  for (const item of rawItens) {
    if (item.sedeEmserh) {
      exigir(!item.unidadeId && !item.linhaId, "Item da Sede EMSERH não deve ser vinculado a unidade nem linha do PDT.");
      exigir(item.objeto?.trim(), "Informe a descrição do item para a Sede EMSERH.");
      exigir(item.custeio, "Selecione o custeio do item.");
    } else if (item.foraDoPlano) {
      exigir(item.unidadeId, "Selecione a unidade para o item fora do PDT.");
      exigir(!item.linhaId, "Item fora do PDT (OUTRO) não deve ter linha do PDT vinculada.");
      exigir(item.objeto?.trim(), "Informe a descrição do item fora do PDT.");
      exigir(item.custeio, "Selecione o custeio do item.");
      unidadeIds.push(item.unidadeId);
    } else {
      exigir(item.linhaId, "Selecione uma linha do PDT, marque OUTRO ou selecione Sede EMSERH.");
      linhaIds.push(item.linhaId);
    }
  }

  const [linhasMap, unidadesMap] = await Promise.all([
    linhasAtivas(db, linhaIds),
    unidadesAtivas(db, unidadeIds),
  ]);

  const resolvidos = rawItens.map((item) => {
    const licitados = resolverValoresLicitados(
      item.quantidade,
      item.valorUnitarioLicitado,
      item.valorLicitado,
    );
    if (item.sedeEmserh) {
      return {
        sedeEmserh: true,
        unidadeId: null as string | null,
        linhaId: null as string | null,
        foraDoPlano: false,
        objeto: item.objeto!.trim(),
        custeio: item.custeio!,
        quantidade: item.quantidade,
        valorPdt: null as number | null,
        valorMapaApuracao: item.valorMapaApuracao ?? null,
        valorUnitarioLicitado: licitados.valorUnitarioLicitado,
        valorLicitado: licitados.valorLicitado,
      };
    }
    if (item.foraDoPlano) {
      exigir(unidadesMap.has(item.unidadeId!), "Unidade não encontrada.");
      return {
        sedeEmserh: false,
        unidadeId: item.unidadeId!,
        linhaId: null as string | null,
        foraDoPlano: true,
        objeto: item.objeto!.trim(),
        custeio: item.custeio!,
        quantidade: item.quantidade,
        valorPdt: null as number | null,
        valorMapaApuracao: item.valorMapaApuracao ?? null,
        valorUnitarioLicitado: licitados.valorUnitarioLicitado,
        valorLicitado: licitados.valorLicitado,
      };
    }
    const linha = linhasMap.get(item.linhaId!)!;
    if (item.unidadeId) {
      exigir(linha.unidadeId === item.unidadeId, "A linha do PDT selecionada não pertence à unidade informada.");
    }
    return {
      sedeEmserh: false,
      unidadeId: linha.unidadeId,
      linhaId: linha.id,
      foraDoPlano: false,
      objeto: linha.descricao,
      custeio: linha.custeio,
      quantidade: item.quantidade,
      valorPdt: linha.valorAtual,
      valorMapaApuracao: item.valorMapaApuracao ?? null,
      valorUnitarioLicitado: licitados.valorUnitarioLicitado,
      valorLicitado: licitados.valorLicitado,
    };
  });

  return { resolvidos, linhaIds };
}

async function proximoCodigoDisputa(db: DbContrato, processoId: string): Promise<string> {
  const existentes = await db.disputaContratacao.findMany({
    where: { processoId },
    select: { codigo: true },
  });
  let maxNumeric = 0;
  for (const row of existentes) {
    const trimmed = row.codigo.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (parsed > maxNumeric) maxNumeric = parsed;
    }
  }
  return String(maxNumeric + 1);
}

async function gravarDisputa(
  db: DbContrato,
  processo: {
    id: string;
    agrupamento: string;
    quantidadeLotes?: number | null;
    legado: boolean;
    dataAbertura?: Date | null;
  },
  data: DisputaInput,
  hoje: string,
  disputaId?: string,
) {
  exigir(!processo.legado, "Contratos cadastrados diretamente usam as linhas do instrumento.");
  if (processo.dataAbertura) {
    throw new ErroContratacao(
      disputaId
        ? "Após a abertura do processo licitatório, só é permitido alterar Agrupamento da disputa, Quantidade, Valor do Mapa de Apuração e Valor Licitado."
        : "Após a abertura do processo licitatório, não é permitido incluir novos itens.",
    );
  }
  const { resolvidos, linhaIds } = await resolverItensDisputa(db, data.itens);

  if (processo.agrupamento === "POR_ITEM" && resolvidos.length > 1) {
    exigir(
      new Set(resolvidos.map(({ objeto }) => objeto.toLowerCase())).size === 1,
      "Cada disputa por item deve conter um único item, que pode atender várias linhas do PDT.",
    );
  }

  const registros = new Set(
    resolvidos.map(({ sedeEmserh, unidadeId, linhaId, objeto }) =>
      JSON.stringify([sedeEmserh, unidadeId ?? "", linhaId ?? "", objeto.toLowerCase()]),
    ),
  );
  exigir(registros.size === resolvidos.length, "O mesmo item está repetido nesta disputa.");

  await conferirSucessor(db, processo.id, linhaIds, hoje);

  const objetoDisputa = data.objeto?.trim() || resolvidos[0].objeto;
  const maxLotes = processo.quantidadeLotes ?? 100;
  const loteNumero =
    processo.agrupamento === "POR_LOTE" && data.loteNumero !== undefined
      ? data.loteNumero
      : undefined;
  if (loteNumero !== undefined && loteNumero !== null) {
    exigir(
      loteNumero >= 1 && loteNumero <= maxLotes,
      `O lote informado (${loteNumero}) excede a quantidade de lotes configurada (${maxLotes}).`,
    );
  }

  if (disputaId) {
    const atual = await db.disputaContratacao.findFirst({
      where: { id: disputaId, processoId: processo.id },
      include: {
        tentativas: { select: { rodada: true, resultado: true } },
        itens: {
          orderBy: { id: "asc" },
          include: { _count: { select: { coberturas: true } } },
        },
      },
    });
    exigir(atual, "Disputa não encontrada.", 404);
    exigir(
      atual.tentativas.length === 1 && atual.tentativas[0].resultado === "PENDENTE",
      "A estrutura da disputa fica vinculada ao histórico depois do primeiro resultado.",
    );
    exigir(
      atual.itens.every((item) => item._count.coberturas === 0),
      "Uma disputa com itens vinculados a um contrato preserva os vínculos do instrumento.",
    );
    const codigo = data.codigo?.trim() || atual.codigo;
    const primeiroAntigo = atual.itens[0];
    const beforeSnapshot = {
      codigo: atual.codigo,
      loteNumero: atual.loteNumero,
      objeto: primeiroAntigo?.objeto ?? atual.objeto,
      quantidade: primeiroAntigo ? primeiroAntigo.quantidade.toNumber() : null,
      valorMapaApuracao: primeiroAntigo?.valorMapaApuracao?.toNumber() ?? null,
      valorLicitado: primeiroAntigo?.valorLicitado?.toNumber() ?? null,
    };
    const primeiroNovo = resolvidos[0];
    const nextLote = loteNumero !== undefined ? loteNumero : atual.loteNumero;
    await db.itemDisputa.deleteMany({ where: { disputaId } });
    const updated = await db.disputaContratacao.update({
      where: { id: disputaId },
      data: {
        codigo,
        objeto: objetoDisputa,
        loteNumero: nextLote,
        itens: { create: resolvidos },
      },
    });
    return {
      disputa: updated,
      beforeSnapshot,
      afterSnapshot: {
        codigo,
        loteNumero: nextLote,
        objeto: primeiroNovo.objeto,
        quantidade: primeiroNovo.quantidade,
        valorMapaApuracao: primeiroNovo.valorMapaApuracao,
        valorLicitado: primeiroNovo.valorLicitado,
      },
    };
  }

  const codigo = data.codigo?.trim() || (await proximoCodigoDisputa(db, processo.id));
  const created = await db.disputaContratacao.create({
    data: {
      processoId: processo.id,
      codigo,
      objeto: objetoDisputa,
      loteNumero: loteNumero ?? null,
      itens: { create: resolvidos },
      tentativas: { create: { rodada: 1 } },
    },
  });
  return { disputa: created, beforeSnapshot: undefined, afterSnapshot: undefined };
}

async function conferirContratoPendente(db: DbContrato, ids: string[], hoje: string) {
  const distinct = [...new Set(ids.filter(Boolean))];
  if (!distinct.length) return;
  const hojeDate = diaBanco(hoje);
  const conflito = await db.coberturaInstrumento.findFirst({
    where: {
      linhaId: { in: distinct },
      contrato: { archivedAt: null, fimVigencia: { gte: hojeDate } },
      ...coberturaPendenteWhere(hojeDate),
    },
    select: { id: true },
  });
  exigir(!conflito, "Uma linha já tem outro contrato assinado aguardando entrada em execução.", 409);
}

type ContratoInput = Pick<
  Extract<ContractAction, { acao: "assinar" }>,
  "numero" | "numeroAditivo" | "objeto" | "seiKitContrato" | "modoAlocacao" | "fornecedor" | "cnpj" | "assinatura" | "inicioVigencia" | "fimVigencia" | "valorGlobal"
>;
type CoberturaInput = Prisma.CoberturaInstrumentoUncheckedCreateWithoutContratoInput;
type LoteInput = NonNullable<Extract<ContractAction, { acao: "assinar" }>["lotes"]>[number];
type LoteUnidadeInput = LoteInput["unidades"][number];

async function resolverUnidadesLote(db: DbContrato, rawUnidades: LoteUnidadeInput[]) {
  const linhaIds: string[] = [];
  const unidadeIds: string[] = [];

  for (const u of rawUnidades) {
    if (u.sedeEmserh) {
      exigir(!u.unidadeId && !u.linhaId, "Sede EMSERH não deve ser vinculada a unidade nem linha do PDT.");
    } else if (u.foraDoPlano || !u.linhaId) {
      exigir(u.unidadeId, "Selecione a unidade ou linha do PDT para o lote.");
      exigir(!u.linhaId, "Item fora do PDT (OUTRO) não deve ter linha do PDT vinculada.");
      unidadeIds.push(u.unidadeId);
    } else {
      linhaIds.push(u.linhaId);
    }
  }

  exigir(
    new Set(linhaIds).size === linhaIds.length,
    "Uma mesma linha do PDT foi repetida no mesmo lote.",
  );

  const [linhasMap, unidadesMap] = await Promise.all([
    linhasAtivas(db, linhaIds),
    unidadesAtivas(db, unidadeIds),
  ]);

  return rawUnidades.map((u) => {
    if (u.sedeEmserh) {
      return {
        sedeEmserh: true,
        unidadeId: null as string | null,
        linhaId: null as string | null,
        foraDoPlano: false,
        descricaoObjeto: u.descricaoObjeto?.trim() || "Sede EMSERH",
        valorPdt: null as number | null,
      };
    }
    if (u.foraDoPlano || !u.linhaId) {
      exigir(unidadesMap.has(u.unidadeId!), "Unidade não encontrada.");
      return {
        sedeEmserh: false,
        unidadeId: u.unidadeId!,
        linhaId: null as string | null,
        foraDoPlano: true,
        descricaoObjeto: u.descricaoObjeto?.trim() || null,
        valorPdt: null as number | null,
      };
    }
    const linha = linhasMap.get(u.linhaId)!;
    if (u.unidadeId) {
      exigir(linha.unidadeId === u.unidadeId, "A linha do PDT selecionada não pertence à unidade informada.");
    }
    return {
      sedeEmserh: false,
      unidadeId: linha.unidadeId,
      linhaId: linha.id,
      foraDoPlano: false,
      descricaoObjeto: u.descricaoObjeto?.trim() || linha.descricao,
      valorPdt: linha.valorAtual,
    };
  });
}

async function criarLotesContrato(db: DbContrato, contratoId: string, rawLotes: LoteInput[]) {
  exigir(rawLotes.length > 0, "Informe ao menos um lote para o contrato.");
  const codigos = new Set<string>();
  for (const lote of rawLotes) {
    const key = lote.codigo.trim().toLowerCase();
    exigir(!codigos.has(key), `O código de lote "${lote.codigo}" está repetido neste contrato.`);
    codigos.add(key);
    exigir(lote.unidades.length > 0, `O lote "${lote.codigo}" precisa de ao menos uma unidade elegível.`);
    exigir(lote.itens.length > 0, `O lote "${lote.codigo}" precisa de ao menos um item de saldo.`);
  }

  for (const lote of rawLotes) {
    const unidadesResolvidas = await resolverUnidadesLote(db, lote.unidades);
    const loteCriado = await db.loteInstrumento.create({
      data: {
        contratoId,
        codigo: lote.codigo.trim(),
        descricao: lote.descricao?.trim() || null,
        unidades: { create: unidadesResolvidas },
      },
      select: { id: true },
    });

    const coberturasLote: Prisma.CoberturaInstrumentoCreateManyInput[] = lote.itens.map((item) => {
      const valores = resolverValoresCobertura(item.quantidade, item.valorContrato, item.valorUnitario);
      const base = item.base ?? (item.custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL");
      return {
        contratoId,
        loteId: loteCriado.id,
        linhaId: null,
        unidadeId: null,
        sedeEmserh: false,
        foraDoPlano: false,
        descricaoObjeto: item.descricaoObjeto.trim(),
        custeio: item.custeio,
        valorPdt: null,
        base,
        quantidade: item.quantidade,
        valorUnitario: valores.valorUnitario,
        valorContrato: valores.valorContrato,
      };
    });

    await db.coberturaInstrumento.createMany({ data: coberturasLote });
  }
}

function resolverValoresCobertura(
  quantidade: number,
  valorContrato?: number | null,
  valorUnitario?: number | null,
): { valorContrato: number | null; valorUnitario: number | null } {
  const hasVc = valorContrato !== undefined && valorContrato !== null;
  const hasVu = valorUnitario !== undefined && valorUnitario !== null;
  if (hasVc && hasVu) {
    return { valorContrato: valorContrato!, valorUnitario: valorUnitario! };
  }
  if (hasVu) {
    return {
      valorUnitario: valorUnitario!,
      valorContrato: round2(quantidade * valorUnitario!),
    };
  }
  if (hasVc) {
    return {
      valorContrato: valorContrato!,
      valorUnitario: quantidade > 0 ? round2(valorContrato! / quantidade) : null,
    };
  }
  return { valorContrato: null, valorUnitario: null };
}

async function criarInstrumento(
  db: DbContrato,
  processoId: string,
  data: ContratoInput,
  coberturas: CoberturaInput[],
  hoje: string,
) {
  if (data.assinatura) {
    exigir(data.assinatura <= hoje, "A data de assinatura não pode estar no futuro.");
    exigir(
      data.assinatura <= data.inicioVigencia,
      "A data de assinatura não pode ser posterior ao início da vigência.",
    );
  }
  exigir(data.inicioVigencia <= data.fimVigencia, "Confira a ordem das datas de vigência.");

  const linhaIds = coberturas
    .map((c) => c.linhaId)
    .filter((linhaId): linhaId is string => typeof linhaId === "string" && linhaId.length > 0);
  const linhas = await linhasAtivas(db, linhaIds);

  for (const cobertura of coberturas) {
    if (cobertura.linhaId) {
      const linha = linhas.get(cobertura.linhaId)!;
      exigir(
        cobertura.base === (linha.custeio === "REGULAR" ? "MENSAL" : "PONTUAL"),
        "A base de cobrança deve ser mensal no custeio regular e pontual no investimento.",
      );
    }
  }

  const {
    numero,
    numeroAditivo,
    objeto,
    seiKitContrato,
    modoAlocacao,
    fornecedor,
    cnpj,
    assinatura,
    inicioVigencia,
    fimVigencia,
    valorGlobal,
  } = data;

  return db.instrumentoFornecedor.create({
    data: {
      processoId,
      numero,
      numeroAditivo: numeroAditivo ?? null,
      objeto: objeto ?? null,
      seiKitContrato: seiKitContrato ?? null,
      modoAlocacao: modoAlocacao ?? "POR_UNIDADE",
      fornecedor,
      cnpj,
      valorGlobal,
      assinatura: assinatura ? diaBanco(assinatura) : null,
      inicioVigencia: diaBanco(inicioVigencia),
      fimVigencia: diaBanco(fimVigencia),
      ...(coberturas.length > 0 ? { coberturas: { create: coberturas } } : {}),
    },
    include: { coberturas: true },
  });
}

type OrdemInput = Omit<Extract<ContractAction, { acao: "ordinacao" }>, "acao">;

async function criarOrdem(
  db: DbContrato,
  processoId: string,
  data: OrdemInput,
  exigirFiscal = true,
) {
  const contrato = await db.instrumentoFornecedor.findFirst({
    where: { id: data.contratoId, processoId, archivedAt: null },
    include: {
      lotes: {
        select: {
          id: true,
          unidades: { select: { id: true } },
        },
      },
      coberturas: {
        include: {
          itensOrdem: { select: { quantidade: true } },
        },
      },
    },
  });
  exigir(contrato, "Contrato não encontrado neste processo.", 404);
  exigir(
    data.inicio >= diaISO(contrato.inicioVigencia) && data.inicio <= diaISO(contrato.fimVigencia),
    "O início da ordem precisa estar dentro da vigência do contrato.",
  );

  const isPorLote = contrato.modoAlocacao === "POR_LOTE";
  let loteId: string | null = null;
  let loteUnidadeId: string | null = null;

  if (isPorLote) {
    exigir(data.loteId, "Selecione o lote para emitir a ordem.");
    const lote = contrato.lotes.find((l) => l.id === data.loteId);
    exigir(lote, "Lote não encontrado neste contrato.", 404);
    exigir(data.loteUnidadeId, "Selecione a unidade de destino do lote para emitir a ordem.");
    const unidadeDestino = lote.unidades.find((u) => u.id === data.loteUnidadeId);
    exigir(unidadeDestino, "Unidade de destino não pertence a este lote.", 400);
    loteId = lote.id;
    loteUnidadeId = unidadeDestino.id;
  }

  const coberturasMap = new Map(contrato.coberturas.map((row) => [row.id, row]));

  const itensSolicitados: { coberturaId: string; quantidade: Prisma.Decimal }[] = [];
  if (data.itens && data.itens.length > 0) {
    const vistos = new Set<string>();
    for (const item of data.itens) {
      exigir(!vistos.has(item.coberturaId), "Um item foi repetido na mesma ordem.");
      vistos.add(item.coberturaId);
      itensSolicitados.push({
        coberturaId: item.coberturaId,
        quantidade: new Prisma.Decimal(item.quantidade),
      });
    }
  } else if (data.coberturaIds && data.coberturaIds.length > 0) {
    for (const coberturaId of [...new Set(data.coberturaIds)]) {
      const cob = coberturasMap.get(coberturaId);
      exigir(cob, "Confira os itens selecionados para a ordem.");
      const ordenada = cob.itensOrdem.reduce(
        (acc, row) => acc.add(row.quantidade),
        new Prisma.Decimal(0),
      );
      const saldo = cob.quantidade.sub(ordenada);
      exigir(
        saldo.gt(0),
        `O item "${cob.descricaoObjeto ?? cob.id}" não possui saldo disponível para nova ordem.`,
      );
      itensSolicitados.push({ coberturaId, quantidade: saldo });
    }
  } else {
    throw new ErroContratacao("Selecione ao menos um item para a ordem.");
  }

  const linhaIds: string[] = [];
  const itensParaCriar: Prisma.ItemOrdemInstrumentoCreateWithoutOrdemInput[] = [];

  for (const { coberturaId, quantidade } of itensSolicitados) {
    const cob = coberturasMap.get(coberturaId);
    exigir(cob, "Confira os itens selecionados para a ordem.");
    if (isPorLote) {
      exigir(cob.loteId === loteId, `O item "${cob.descricaoObjeto ?? cob.id}" não pertence ao lote selecionado.`);
    }
    const ordenada = cob.itensOrdem.reduce(
      (acc, row) => acc.add(row.quantidade),
      new Prisma.Decimal(0),
    );
    const saldo = cob.quantidade.sub(ordenada);
    exigir(
      quantidade.lte(saldo),
      `A quantidade informada (${quantidade.toNumber()}) excede o saldo contratual disponível (${saldo.toNumber()}) para "${cob.descricaoObjeto ?? cob.id}".`,
    );

    const valorUnitario =
      cob.valorUnitario !== null
        ? cob.valorUnitario.toDecimalPlaces(2)
        : cob.valorContrato !== null && cob.quantidade.gt(0)
          ? cob.valorContrato.div(cob.quantidade).toDecimalPlaces(2)
          : null;
    const valorTotal = valorUnitario !== null ? quantidade.mul(valorUnitario).toDecimalPlaces(2) : null;

    if (cob.linhaId) linhaIds.push(cob.linhaId);
    itensParaCriar.push({
      cobertura: { connect: { id: cob.id } },
      quantidade,
      valorUnitario,
      valorTotal,
    });
  }

  if (linhaIds.length > 0) {
    await linhasAtivas(db, linhaIds);
  }

  const distinctFiscalIds = [...new Set((data.fiscalIds ?? []).filter(Boolean))];
  if (exigirFiscal) {
    exigir(
      distinctFiscalIds.length >= 1,
      "Selecione pelo menos 1 fiscal responsável pela ordem.",
    );
  }
  let fiscaisNomes: string[] = [];
  if (distinctFiscalIds.length > 0) {
    const fiscaisEncontrados = await db.fiscal.findMany({
      where: { id: { in: distinctFiscalIds }, archivedAt: null },
      select: { id: true, nomeCompleto: true },
    });
    exigir(
      fiscaisEncontrados.length === distinctFiscalIds.length,
      "Um dos fiscais selecionados para a ordem não foi encontrado no cadastro de fiscais.",
    );
    fiscaisNomes = fiscaisEncontrados
      .map((f) => f.nomeCompleto)
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
  }

  const ordemCriada = await db.ordemInstrumento.create({
    data: {
      contratoId: contrato.id,
      loteId,
      loteUnidadeId,
      justificativaTetoPdt: data.justificativaTetoPdt?.trim() || null,
      tipo: data.tipo,
      numero: data.numero,
      inicio: diaBanco(data.inicio),
      itens: { create: itensParaCriar },
      ...(distinctFiscalIds.length > 0
        ? { fiscais: { create: distinctFiscalIds.map((fiscalId) => ({ fiscalId })) } }
        : {}),
    },
    include: { itens: true },
  });
  return { ordem: ordemCriada, fiscaisNomes };
}

type AtualizarUnidadesLoteInput = Omit<Extract<ContractAction, { acao: "atualizarUnidadesLote" }>, "acao">;

function chaveUnidadeLote(u: {
  sedeEmserh: boolean;
  unidadeId: string | null;
  linhaId: string | null;
  foraDoPlano: boolean;
  descricaoObjeto: string | null;
}): string {
  if (u.linhaId) return `linha:${u.linhaId}`;
  if (u.sedeEmserh) return `sede:${(u.descricaoObjeto ?? "").toLowerCase()}`;
  return `outro:${u.unidadeId ?? ""}:${(u.descricaoObjeto ?? "").toLowerCase()}`;
}

async function atualizarUnidadesLote(
  db: DbContrato,
  processoId: string,
  data: AtualizarUnidadesLoteInput,
) {
  const lote = await db.loteInstrumento.findFirst({
    where: {
      id: data.loteId,
      contratoId: data.contratoId,
      contrato: { processoId, archivedAt: null },
    },
    include: {
      unidades: {
        include: { _count: { select: { ordens: true } } },
      },
    },
  });
  exigir(lote, "Lote não encontrado neste contrato.", 404);

  const novas = await resolverUnidadesLote(db, data.unidades);
  const chavesNovas = new Set(novas.map(chaveUnidadeLote));
  const chavesPreservadas = new Set<string>();
  const removerIds: string[] = [];

  for (const existente of lote.unidades) {
    const chave = chaveUnidadeLote(existente);
    if (existente._count.ordens > 0 || chavesNovas.has(chave)) {
      chavesPreservadas.add(chave);
    } else {
      removerIds.push(existente.id);
    }
  }

  if (removerIds.length > 0) {
    await db.loteUnidadeInstrumento.deleteMany({ where: { id: { in: removerIds } } });
  }

  const paraCriar = novas.filter((u) => {
    const chave = chaveUnidadeLote(u);
    if (chavesPreservadas.has(chave)) return false;
    chavesPreservadas.add(chave);
    return true;
  });

  if (paraCriar.length > 0) {
    await db.loteUnidadeInstrumento.createMany({
      data: paraCriar.map((u) => ({ ...u, loteId: lote.id })),
    });
  }
}

type AditivoInput = Omit<Extract<ContractAction, { acao: "aditivo" }>, "acao">;

async function registrarAditivo(db: DbContrato, processoId: string, data: AditivoInput) {
  const contrato = await db.instrumentoFornecedor.findFirst({
    where: { id: data.contratoId, processoId, archivedAt: null },
    include: {
      coberturas: true,
      aditivos: {
        select: { id: true, aditivoPrazo: true, aditivoQuantidade: true },
      },
    },
  });
  exigir(contrato, "Contrato não encontrado neste processo.", 404);
  exigir(
    data.aditivoPrazo || data.aditivoQuantidade || data.aditivoValor,
    "Selecione ao menos um tipo de aditivo (prazo, quantidade ou valor).",
  );

  const coberturasMap = new Map(contrato.coberturas.map((c) => [c.id, c]));
  const vistos = new Set<string>();
  for (const item of data.itens) {
    exigir(!vistos.has(item.coberturaId), "Um item foi repetido no aditivo.");
    vistos.add(item.coberturaId);
    exigir(coberturasMap.has(item.coberturaId), "Item contratual não pertence a este contrato.");
  }

  if (data.aditivoPrazo) {
    const prazosExistentes = contrato.aditivos.filter((a) => a.aditivoPrazo).length;
    exigir(prazosExistentes < 5, "Limite máximo de 5 aditivos de prazo atingido.");
    exigir(data.novoFimVigencia, "Informe a nova data de fim da vigência.");
    exigir(
      data.novoFimVigencia > diaISO(contrato.fimVigencia),
      "A nova data de fim da vigência deve ser posterior ao término atual.",
    );
  }

  if (data.aditivoQuantidade) {
    const qtdExistentes = contrato.aditivos.filter((a) => a.aditivoQuantidade).length;
    exigir(qtdExistentes < 1, "O aditivo de quantidade pode ocorrer apenas uma única vez por contrato.");
    const itensComQtd = data.itens.filter((i) => i.novaQuantidade !== undefined);
    exigir(itensComQtd.length > 0, "Informe a nova quantidade para ao menos um item.");
    const fatorMax = new Prisma.Decimal("1.25");
    for (const item of itensComQtd) {
      const cob = coberturasMap.get(item.coberturaId)!;
      const novaQtd = new Prisma.Decimal(item.novaQuantidade!);
      const maxPermitido = cob.quantidade.mul(fatorMax);
      exigir(
        novaQtd.gt(cob.quantidade),
        `A nova quantidade de "${cob.descricaoObjeto ?? cob.id}" deve ser maior que a quantidade atual (${cob.quantidade.toNumber()}).`,
      );
      exigir(
        novaQtd.lte(maxPermitido),
        `O acréscimo de quantidade de "${cob.descricaoObjeto ?? cob.id}" não pode ultrapassar 25% (máximo ${maxPermitido.toDecimalPlaces(4).toNumber()}).`,
      );
    }
    exigir(data.novoValorGlobal !== undefined, "Informe o novo valor global do contrato.");
  }

  if (data.aditivoValor) {
    exigir(
      data.motivoValor && data.motivoValor.trim().length >= 3,
      "Informe o motivo do aditivo de valor (mínimo 3 caracteres).",
    );
    const itensComValor = data.itens.filter((i) => i.novoValorUnitario !== undefined);
    exigir(itensComValor.length > 0, "Informe o novo valor unitário para ao menos um item.");
    for (const item of itensComValor) {
      exigir(item.novoValorUnitario! > 0, "O novo valor unitário deve ser maior que zero.");
    }
    exigir(data.novoValorGlobal !== undefined, "Informe o novo valor global do contrato.");
  }

  const itensAditivoCreate: Prisma.ItemAditivoInstrumentoCreateWithoutAditivoInput[] = [];
  const coberturaUpdates: Array<Promise<unknown>> = [];
  for (const item of data.itens) {
    const alteraQtd = data.aditivoQuantidade && item.novaQuantidade !== undefined;
    const alteraVu = data.aditivoValor && item.novoValorUnitario !== undefined;
    if (!alteraQtd && !alteraVu) continue;

    const cob = coberturasMap.get(item.coberturaId)!;
    const qtdAnterior = cob.quantidade;
    const vuAnterior =
      cob.valorUnitario ??
      (cob.valorContrato !== null && cob.quantidade.gt(0)
        ? cob.valorContrato.div(cob.quantidade).toDecimalPlaces(2)
        : null);
    const vcAnterior =
      cob.valorContrato ??
      (vuAnterior !== null ? cob.quantidade.mul(vuAnterior).toDecimalPlaces(2) : null);

    const finalQtd = alteraQtd ? new Prisma.Decimal(item.novaQuantidade!) : qtdAnterior;
    const finalVu = alteraVu ? new Prisma.Decimal(item.novoValorUnitario!) : vuAnterior;
    const finalVc = finalVu !== null ? finalQtd.mul(finalVu).toDecimalPlaces(2) : vcAnterior;

    coberturaUpdates.push(
      db.coberturaInstrumento.update({
        where: { id: cob.id },
        data: {
          quantidade: finalQtd,
          valorUnitario: finalVu,
          valorContrato: finalVc,
        },
      }),
    );

    itensAditivoCreate.push({
      cobertura: { connect: { id: cob.id } },
      quantidadeAnterior: qtdAnterior,
      novaQuantidade: alteraQtd ? finalQtd : null,
      valorUnitarioAnterior: vuAnterior,
      novoValorUnitario: alteraVu ? finalVu : null,
      valorContratoAnterior: vcAnterior,
      novoValorContrato: finalVc,
    });
  }
  if (coberturaUpdates.length > 0) {
    await Promise.all(coberturaUpdates);
  }

  const numero = data.numero?.trim() || `${contrato.aditivos.length + 1}º Aditivo`;

  const contratoUpdate: Prisma.InstrumentoFornecedorUpdateInput = {
    numeroAditivo: numero,
  };
  if (data.aditivoPrazo && data.novoFimVigencia) {
    contratoUpdate.fimVigencia = diaBanco(data.novoFimVigencia);
  }
  if (data.novoValorGlobal !== undefined) {
    contratoUpdate.valorGlobal = data.novoValorGlobal;
  }

  await db.instrumentoFornecedor.update({
    where: { id: contrato.id },
    data: contratoUpdate,
  });

  return db.aditivoInstrumento.create({
    data: {
      contratoId: contrato.id,
      numero,
      aditivoPrazo: data.aditivoPrazo,
      aditivoQuantidade: data.aditivoQuantidade,
      aditivoValor: data.aditivoValor,
      fimVigenciaAnterior: data.aditivoPrazo ? contrato.fimVigencia : null,
      novoFimVigencia: data.aditivoPrazo && data.novoFimVigencia ? diaBanco(data.novoFimVigencia) : null,
      valorGlobalAnterior: data.novoValorGlobal !== undefined ? contrato.valorGlobal : null,
      novoValorGlobal: data.novoValorGlobal !== undefined ? data.novoValorGlobal : null,
      motivoValor: data.aditivoValor ? data.motivoValor?.trim() ?? null : null,
      observacao: data.observacao?.trim() ?? null,
      itens: { create: itensAditivoCreate },
    },
    include: { itens: true },
  });
}

async function resolverItensLegado(
  db: DbContrato,
  rawLinhas: Extract<ContractAction, { acao: "legado" }>["contrato"]["linhas"],
): Promise<{ coberturas: CoberturaInput[]; linhaIds: string[] }> {
  const linhaIds: string[] = [];
  const unidadeIds: string[] = [];

  for (const item of rawLinhas) {
    if (item.sedeEmserh) {
      exigir(!item.unidadeId && !item.linhaId, "Item da Sede EMSERH não deve ser vinculado a unidade nem linha do PDT.");
      exigir(item.descricaoObjeto?.trim(), "Informe a descrição do item para a Sede EMSERH.");
      exigir(item.custeio, "Selecione o custeio do item.");
    } else if (item.foraDoPlano) {
      exigir(item.unidadeId, "Selecione a unidade para o item fora do PDT.");
      exigir(!item.linhaId, "Item fora do PDT (OUTRO) não deve ter linha do PDT vinculada.");
      exigir(item.descricaoObjeto?.trim(), "Informe a descrição do item fora do PDT.");
      exigir(item.custeio, "Selecione o custeio do item.");
      unidadeIds.push(item.unidadeId);
    } else {
      exigir(item.linhaId, "Selecione uma linha do PDT, marque OUTRO ou selecione Sede EMSERH.");
      linhaIds.push(item.linhaId);
    }
  }

  exigir(
    new Set(linhaIds).size === linhaIds.length,
    "Informe cada linha do PDT uma única vez no contrato existente.",
  );

  const [linhasMap, unidadesMap] = await Promise.all([
    linhasAtivas(db, linhaIds),
    unidadesAtivas(db, unidadeIds),
  ]);

  const coberturas: CoberturaInput[] = rawLinhas.map((item) => {
    const valores = resolverValoresCobertura(item.quantidade, item.valorContrato, item.valorUnitario);

    if (item.sedeEmserh) {
      const custeio = item.custeio!;
      const base = item.base ?? (custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL");
      return {
        sedeEmserh: true,
        unidadeId: null,
        linhaId: null,
        foraDoPlano: false,
        descricaoObjeto: item.descricaoObjeto!.trim(),
        custeio,
        valorPdt: null,
        base,
        quantidade: item.quantidade,
        valorContrato: valores.valorContrato,
        valorUnitario: valores.valorUnitario,
      };
    }

    if (item.foraDoPlano) {
      exigir(unidadesMap.has(item.unidadeId!), "Unidade não encontrada.");
      const custeio = item.custeio!;
      const base = item.base ?? (custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL");
      return {
        sedeEmserh: false,
        unidadeId: item.unidadeId!,
        linhaId: null,
        foraDoPlano: true,
        descricaoObjeto: item.descricaoObjeto!.trim(),
        custeio,
        valorPdt: null,
        base,
        quantidade: item.quantidade,
        valorContrato: valores.valorContrato,
        valorUnitario: valores.valorUnitario,
      };
    }

    const linha = linhasMap.get(item.linhaId!)!;
    if (item.unidadeId) {
      exigir(linha.unidadeId === item.unidadeId, "A linha do PDT selecionada não pertence à unidade informada.");
    }
    const base = item.base ?? (linha.custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL");
    return {
      sedeEmserh: false,
      unidadeId: linha.unidadeId,
      linhaId: linha.id,
      foraDoPlano: false,
      descricaoObjeto: linha.descricao,
      custeio: linha.custeio,
      valorPdt: linha.valorAtual,
      base,
      quantidade: item.quantidade,
      valorContrato: valores.valorContrato,
      valorUnitario: valores.valorUnitario,
    };
  });

  return { coberturas, linhaIds };
}

async function cadastrarLegado(
  db: DbContrato,
  data: Extract<ContractAction, { acao: "legado" }>,
  hoje: string,
  processoExistenteId?: string,
  exigirFiscais = true,
) {
  const processo = processoExistenteId
    ? await db.processoContratacao.findFirst({ where: { id: processoExistenteId, archivedAt: null, legado: true } })
    : await criarProcesso(db, data, hoje);
  exigir(processo, "Processo de cadastro direto não encontrado.", 404);

  const objetoInstrumento = data.contrato.objeto?.trim() || data.objeto?.trim() || processo.objeto;
  const seiKitContrato = data.contrato.seiKitContrato ?? data.sei ?? undefined;
  const modoAlocacao = data.contrato.modoAlocacao ?? "POR_UNIDADE";

  if (modoAlocacao === "POR_LOTE") {
    const rawLotes = data.contrato.lotes ?? [];
    exigir(rawLotes.length > 0, "Informe ao menos um lote com itens e unidades elegíveis.");
    const contrato = await criarInstrumento(
      db,
      processo.id,
      { ...data.contrato, objeto: objetoInstrumento, seiKitContrato, modoAlocacao: "POR_LOTE" },
      [],
      hoje,
    );
    await criarLotesContrato(db, contrato.id, rawLotes);
    await salvarFiscaisContrato(db, contrato.id, data.contrato.fiscais, exigirFiscais);
    return { processo, contrato };
  }

  exigir(data.contrato.linhas.length > 0, "Adicione ao menos um item ao contrato.");
  const { coberturas, linhaIds } = await resolverItensLegado(db, data.contrato.linhas);

  if (linhaIds.length > 0 && data.contrato.inicioVigencia > hoje && data.contrato.fimVigencia >= hoje) {
    await conferirSucessor(db, processo.id, linhaIds, hoje);
    await conferirContratoPendente(db, linhaIds, hoje);
  }

  const contrato = await criarInstrumento(
    db,
    processo.id,
    { ...data.contrato, objeto: objetoInstrumento, seiKitContrato, modoAlocacao: "POR_UNIDADE" },
    coberturas,
    hoje,
  );
  await salvarFiscaisContrato(db, contrato.id, data.contrato.fiscais, exigirFiscais);
  for (const ordem of data.contrato.ordens) {
    const coberturaIds = ordem.linhaIds.map((linhaId) => {
      const cobertura = contrato.coberturas.find((row) => row.linhaId === linhaId);
      exigir(cobertura, "Uma das linhas da ordem não faz parte do contrato.");
      return cobertura.id;
    });
    await criarOrdem(db, processo.id, { ...ordem, contratoId: contrato.id, coberturaIds }, false);
  }
  return { processo, contrato };
}

export async function executarAcao(
  db: DbContrato,
  actor: ContractActor,
  action: ContractAction,
  id?: string,
  hoje = hojeSaoPaulo(),
  options?: { exigirFiscais?: boolean },
) {
  const exigirFiscais = options?.exigirFiscais ?? true;

  if (action.acao === "criar") {
    exigir(!action.legado, "Use cadastro de contrato existente para instrumentos assinados.");
    const processo = await criarProcesso(db, action, hoje);
    await auditar(db, processo.id, actor, "CRIAR_PROCESSO", action);
    return { id: processo.id };
  }
  if (action.acao === "legado") {
    const { processo, contrato } = await cadastrarLegado(db, action, hoje, id, exigirFiscais);
    await auditar(db, processo.id, actor, "CADASTRAR_CONTRATO_EXISTENTE", { ...action, contratoId: contrato.id });
    return { id: processo.id, contratoId: contrato.id };
  }
  exigir(id, "Informe o processo de contratação.");
  const processo = await db.processoContratacao.findFirst({ where: { id, archivedAt: null } });
  exigir(processo, "Processo não encontrado.", 404);

  let auditBefore: unknown = undefined;
  let auditAfter: unknown = action;

  switch (action.acao) {
    case "editar": {
      const aberto = !!processo.dataAbertura;
      const updateData: Prisma.ProcessoContratacaoUpdateInput = {};
      let nextObjeto = processo.objeto;
      let nextAgrupamento = processo.agrupamento;
      let nextQuantidadeLotes = processo.quantidadeLotes;

      if (action.objeto !== undefined && action.objeto !== processo.objeto) {
        exigir(
          !aberto,
          "Após a abertura do processo licitatório, o objeto do processo não pode ser alterado.",
        );
        updateData.objeto = action.objeto;
        nextObjeto = action.objeto;
      }

      if (action.agrupamento && action.agrupamento !== processo.agrupamento) {
        exigir(
          modalidadeComDisputa(processo.modalidade),
          "O agrupamento só pode ser alterado em processos licitatórios ou atas de registro de preço.",
        );
        updateData.agrupamento = action.agrupamento;
        nextAgrupamento = action.agrupamento;
      }

      if (nextAgrupamento === "POR_LOTE") {
        const qtd = action.quantidadeLotes ?? processo.quantidadeLotes ?? 2;
        if (qtd !== processo.quantidadeLotes) {
          updateData.quantidadeLotes = qtd;
          nextQuantidadeLotes = qtd;
        }
      } else if (processo.quantidadeLotes !== null) {
        updateData.quantidadeLotes = null;
        nextQuantidadeLotes = null;
      }

      auditBefore = {
        objeto: processo.objeto,
        agrupamento: processo.agrupamento,
        quantidadeLotes: processo.quantidadeLotes,
      };
      auditAfter = {
        objeto: nextObjeto,
        agrupamento: nextAgrupamento,
        quantidadeLotes: nextQuantidadeLotes,
      };

      await db.processoContratacao.update({ where: { id }, data: updateData });

      if (nextAgrupamento === "POR_LOTE" && nextQuantidadeLotes !== null) {
        await db.disputaContratacao.updateMany({
          where: {
            processoId: id,
            loteNumero: { gt: nextQuantidadeLotes },
          },
          data: { loteNumero: null },
        });
      }
      break;
    }
    case "configurarLotes": {
      exigir(
        modalidadeComDisputa(processo.modalidade) && processo.agrupamento === "POR_LOTE",
        "A configuração de lotes está disponível apenas para processos agrupados Por Lote.",
      );
      const disputas = await db.disputaContratacao.findMany({
        where: { processoId: id },
        include: {
          tentativas: { orderBy: { rodada: "desc" }, take: 1, select: { resultado: true } },
        },
      });
      const disputasMap = new Map(disputas.map((d) => [d.id, d]));
      const mudancasLotes: Array<{ codigo: string; antes: number | null; depois: number | null }> = [];

      for (const aloc of action.alocacoes) {
        const disputa = disputasMap.get(aloc.disputaId);
        exigir(disputa, "Item não encontrado neste processo.", 404);
        if (aloc.loteNumero !== null) {
          exigir(
            aloc.loteNumero >= 1 && aloc.loteNumero <= action.quantidadeLotes,
            `O Lote ${aloc.loteNumero} excede a quantidade configurada (${action.quantidadeLotes}).`,
          );
        }
        if (disputa.loteNumero !== aloc.loteNumero) {
          const ultima = disputa.tentativas[0];
          exigir(
            !ultima || ultima.resultado === "PENDENTE",
            `O Item ${disputa.codigo} já possui resultado registrado e não pode mudar de lote.`,
          );
          mudancasLotes.push({
            codigo: disputa.codigo,
            antes: disputa.loteNumero,
            depois: aloc.loteNumero,
          });
        }
      }

      // Garantir que nenhum item já julgado fique acima da nova quantidade de lotes
      const alocMap = new Map(action.alocacoes.map((a) => [a.disputaId, a.loteNumero]));
      const clearLoteIds: string[] = [];
      for (const disputa of disputas) {
        const nextLote = alocMap.has(disputa.id) ? alocMap.get(disputa.id)! : disputa.loteNumero;
        if (nextLote !== null && nextLote > action.quantidadeLotes) {
          const ultima = disputa.tentativas[0];
          exigir(
            !ultima || ultima.resultado === "PENDENTE",
            `O Item ${disputa.codigo} está no Lote ${nextLote} com resultado registrado; aumente a quantidade de lotes.`,
          );
          clearLoteIds.push(disputa.id);
          mudancasLotes.push({ codigo: disputa.codigo, antes: disputa.loteNumero, depois: null });
        }
      }

      auditBefore = { quantidadeLotes: processo.quantidadeLotes };
      const loteOps: Array<Promise<unknown>> = [
        db.processoContratacao.update({
          where: { id },
          data: { quantidadeLotes: action.quantidadeLotes },
        }),
      ];
      if (clearLoteIds.length > 0) {
        loteOps.push(
          db.disputaContratacao.updateMany({
            where: { id: { in: clearLoteIds } },
            data: { loteNumero: null },
          }),
        );
      }
      for (const aloc of action.alocacoes) {
        const disputa = disputasMap.get(aloc.disputaId)!;
        if (disputa.loteNumero !== aloc.loteNumero) {
          loteOps.push(
            db.disputaContratacao.update({
              where: { id: disputa.id },
              data: { loteNumero: aloc.loteNumero },
            }),
          );
        }
      }
      await Promise.all(loteOps);

      auditAfter = {
        quantidadeLotes: action.quantidadeLotes,
        mudancasLotes,
      };
      break;
    }
    case "editarContrato": {
      const contrato = await db.instrumentoFornecedor.findFirst({
        where: { id: action.contratoId, processoId: id, archivedAt: null },
        select: {
          id: true,
          numero: true,
          objeto: true,
          seiKitContrato: true,
          fiscais: {
            select: {
              fiscalId: true,
              tipo: true,
              fiscal: { select: { nomeCompleto: true } },
            },
          },
        },
      });
      exigir(contrato, "Contrato não encontrado neste processo.", 404);
      const fiscaisAntes = ordenarFiscaisContrato(
        contrato.fiscais.map((f) => ({
          fiscalId: f.fiscalId,
          nomeCompleto: f.fiscal.nomeCompleto,
          tipo: f.tipo,
        })),
      );
      const updateData: Prisma.InstrumentoFornecedorUpdateInput = {};
      if (action.seiKitContrato !== undefined) {
        updateData.seiKitContrato = action.seiKitContrato;
      }
      if (action.objeto !== undefined) {
        updateData.objeto = action.objeto;
      }
      await db.instrumentoFornecedor.update({ where: { id: contrato.id }, data: updateData });

      let fiscaisDepois = fiscaisAntes;
      if (action.fiscais !== undefined) {
        fiscaisDepois = await salvarFiscaisContrato(db, contrato.id, action.fiscais, true);
      }

      auditBefore = {
        contratoNumero: contrato.numero,
        objeto: contrato.objeto,
        seiKitContrato: contrato.seiKitContrato,
        fiscaisResumo: fiscaisAntes,
      };
      auditAfter = {
        contratoId: contrato.id,
        contratoNumero: contrato.numero,
        objeto: action.objeto !== undefined ? action.objeto : contrato.objeto,
        seiKitContrato:
          action.seiKitContrato !== undefined ? action.seiKitContrato : contrato.seiKitContrato,
        fiscaisResumo: fiscaisDepois,
      };
      break;
    }
    case "abrir":
      exigir(!processo.legado && !processo.dataAbertura, "Este processo já está aberto ou foi cadastrado como existente.");
      exigir(action.data <= hoje, "A data de abertura não pode estar no futuro.");
      await db.processoContratacao.update({
        where: { id },
        data: { sei: action.sei, dataAbertura: diaBanco(action.data) },
      });
      break;
    case "autorizar":
      exigir(
        !modalidadeComDisputa(processo.modalidade) && processo.dataAbertura && !processo.dataAutorizacao,
        "Somente processos emergenciais ou indenizatórios abertos podem ser autorizados.",
      );
      exigir(
        action.data >= diaISO(processo.dataAbertura) && action.data <= hoje,
        "Confira a data de autorização.",
      );
      await db.processoContratacao.update({ where: { id }, data: { dataAutorizacao: diaBanco(action.data) } });
      break;
    case "incluirDisputa":
    case "editarDisputa": {
      const res = await gravarDisputa(
        db,
        processo,
        action,
        hoje,
        action.acao === "editarDisputa" ? action.disputaId : undefined,
      );
      if (action.acao === "editarDisputa" && res.beforeSnapshot && res.afterSnapshot) {
        auditBefore = res.beforeSnapshot;
        auditAfter = res.afterSnapshot;
      }
      break;
    }
    case "atualizarValoresItem": {
      const item = await db.itemDisputa.findFirst({
        where: { id: action.itemId, disputa: { processoId: id } },
        select: {
          id: true,
          objeto: true,
          quantidade: true,
          valorMapaApuracao: true,
          valorUnitarioLicitado: true,
          valorLicitado: true,
          disputa: { select: { codigo: true } },
        },
      });
      exigir(item, "Item não encontrado neste processo.", 404);

      const qtdAnterior = item.quantidade.toNumber();
      const mapaAnterior = item.valorMapaApuracao?.toNumber() ?? null;
      const vuAnterior = item.valorUnitarioLicitado?.toNumber() ?? null;
      const vlAnterior = item.valorLicitado?.toNumber() ?? null;

      const nextQtd = action.quantidade !== undefined ? action.quantidade : qtdAnterior;
      const updateData: Prisma.ItemDisputaUpdateInput = {};
      if (action.quantidade !== undefined) {
        updateData.quantidade = action.quantidade;
      }
      if (action.valorMapaApuracao !== undefined) {
        updateData.valorMapaApuracao = action.valorMapaApuracao;
      }

      let nextVu = vuAnterior;
      let nextVl = vlAnterior;
      if (action.valorUnitarioLicitado !== undefined || action.valorLicitado !== undefined) {
        const res = resolverValoresLicitados(
          nextQtd,
          action.valorUnitarioLicitado !== undefined ? action.valorUnitarioLicitado : undefined,
          action.valorLicitado !== undefined ? action.valorLicitado : undefined,
        );
        if (action.valorUnitarioLicitado === null && action.valorLicitado === null) {
          nextVu = null;
          nextVl = null;
        } else {
          nextVu = res.valorUnitarioLicitado;
          nextVl = res.valorLicitado;
        }
        updateData.valorUnitarioLicitado = nextVu;
        updateData.valorLicitado = nextVl;
      } else if (action.quantidade !== undefined && vuAnterior !== null) {
        nextVl = round2(nextQtd * vuAnterior);
        updateData.valorLicitado = nextVl;
      }

      auditBefore = {
        quantidade: qtdAnterior,
        valorMapaApuracao: mapaAnterior,
        valorUnitarioLicitado: vuAnterior,
        valorLicitado: vlAnterior,
      };
      auditAfter = {
        itemId: item.id,
        itemLabel: `Item ${item.disputa.codigo} (${item.objeto})`,
        quantidade: nextQtd,
        valorMapaApuracao:
          action.valorMapaApuracao !== undefined ? action.valorMapaApuracao : mapaAnterior,
        valorUnitarioLicitado: nextVu,
        valorLicitado: nextVl,
      };

      await db.itemDisputa.update({ where: { id: item.id }, data: updateData });
      break;
    }
    case "atualizarValorCobertura": {
      throw new ErroContratacao(
        "Valores de contrato assinado não podem ser alterados diretamente. Utilize a opção de Registrar aditivo.",
        400,
      );
    }
    case "registrarResultado": {
      exigir(
        modalidadeComDisputa(processo.modalidade) && processo.dataAbertura,
        "Registre a abertura do processo primeiro.",
      );
      exigir(action.data >= diaISO(processo.dataAbertura) && action.data <= hoje, "Confira a data do resultado.");

      const targetIds = [
        ...new Set(
          action.tentativaIds && action.tentativaIds.length > 0
            ? action.tentativaIds
            : action.tentativaId
              ? [action.tentativaId]
              : [],
        ),
      ];
      exigir(targetIds.length > 0, "Selecione ao menos um item ou lote para registrar o resultado.");

      const tentativas = await db.tentativaDisputa.findMany({
        where: { id: { in: targetIds }, disputa: { processoId: id } },
        include: {
          disputa: {
            include: {
              itens: { select: { id: true, quantidade: true } },
              tentativas: { orderBy: { rodada: "desc" }, take: 2 },
            },
          },
        },
      });
      exigir(tentativas.length === targetIds.length, "Uma ou mais tentativas não foram encontradas neste processo.");

      const itemIdsPermitidos = new Map<string, number>();
      for (const tentativa of tentativas) {
        exigir(
          tentativa.resultado === "PENDENTE" && tentativa.disputa.tentativas[0]?.id === tentativa.id,
          `O Item ${tentativa.disputa.codigo} não está com tentativa pendente mais recente.`,
        );
        const previo = tentativa.disputa.tentativas[1]?.data;
        exigir(
          !previo || action.data >= diaISO(previo),
          `O resultado do Item ${tentativa.disputa.codigo} não pode anteceder a tentativa anterior.`,
        );
        for (const it of tentativa.disputa.itens) {
          itemIdsPermitidos.set(it.id, it.quantidade.toNumber());
        }
      }

      await db.tentativaDisputa.updateMany({
        where: { id: { in: targetIds } },
        data: {
          resultado: action.resultado,
          data: diaBanco(action.data),
          observacao: action.observacao,
        },
      });

      if (action.itensValores && action.itensValores.length > 0) {
        const itemUpdates: Array<Promise<unknown>> = [];
        for (const iv of action.itensValores) {
          if (!itemIdsPermitidos.has(iv.itemId)) continue;
          const nextQtd = iv.quantidade ?? itemIdsPermitidos.get(iv.itemId)!;
          const updateItem: Prisma.ItemDisputaUpdateInput = {};
          if (iv.quantidade !== undefined) {
            updateItem.quantidade = iv.quantidade;
          }
          if (iv.valorUnitarioLicitado !== undefined || iv.valorLicitado !== undefined) {
            const res = resolverValoresLicitados(
              nextQtd,
              iv.valorUnitarioLicitado,
              iv.valorLicitado,
            );
            updateItem.valorUnitarioLicitado = res.valorUnitarioLicitado;
            updateItem.valorLicitado = res.valorLicitado;
          }
          if (Object.keys(updateItem).length > 0) {
            itemUpdates.push(db.itemDisputa.update({ where: { id: iv.itemId }, data: updateItem }));
          }
        }
        if (itemUpdates.length > 0) {
          await Promise.all(itemUpdates);
        }
      }

      const escopoLabel =
        processo.agrupamento === "LOTE_UNICO"
          ? "Lote único"
          : processo.agrupamento === "POR_LOTE" && action.loteNumero
            ? `Lote ${action.loteNumero}`
            : tentativas.length === 1
              ? `Item ${tentativas[0].disputa.codigo}`
              : `${tentativas.length} itens`;
      auditAfter = {
        ...action,
        escopoLabel,
      };
      break;
    }
    case "repetir": {
      exigir(
        modalidadeComDisputa(processo.modalidade) && processo.dataAbertura,
        "O processo precisa estar aberto.",
      );
      const targetDisputaIds = [
        ...new Set(
          action.disputaIds && action.disputaIds.length > 0
            ? action.disputaIds
            : action.disputaId
              ? [action.disputaId]
              : [],
        ),
      ];
      exigir(targetDisputaIds.length > 0, "Selecione a disputa para abrir nova tentativa.");

      const disputas = await db.disputaContratacao.findMany({
        where: { id: { in: targetDisputaIds }, processoId: id },
        include: { itens: true, tentativas: { orderBy: { rodada: "desc" }, take: 1 } },
      });
      exigir(disputas.length === targetDisputaIds.length, "Disputa não encontrada neste processo.");

      const todosLinhaIds: string[] = [];
      for (const disputa of disputas) {
        const ultima = disputa.tentativas[0];
        exigir(
          ultima?.resultado === "FRACASSADA",
          `Somente itens fracassados podem ser repetidos (Item ${disputa.codigo}).`,
        );
        for (const item of disputa.itens) {
          if (item.linhaId) todosLinhaIds.push(item.linhaId);
        }
      }
      await linhasAtivas(db, todosLinhaIds);
      await conferirSucessor(db, id, todosLinhaIds, hoje);
      await db.tentativaDisputa.createMany({
        data: disputas.map((disputa) => ({
          disputaId: disputa.id,
          rodada: disputa.tentativas[0]!.rodada + 1,
        })),
      });
      break;
    }
    case "assinar": {
      exigir(!processo.legado, "Use o cadastro de contratos existentes neste processo.");
      exigir(processo.dataAbertura, "Registre a abertura do processo primeiro.");
      const comDisputa = modalidadeComDisputa(processo.modalidade);
      if (!comDisputa) {
        exigir(processo.dataAutorizacao, "Autorize o processo antes de assinar o contrato.");
        if (action.assinatura) {
          exigir(
            action.assinatura >= diaISO(processo.dataAutorizacao),
            "A assinatura precisa ocorrer após a autorização do processo.",
          );
        }
      }
      if (action.modoAlocacao === "POR_LOTE") {
        const rawLotes = action.lotes ?? [];
        exigir(rawLotes.length > 0, "Informe ao menos um lote com itens e unidades elegíveis.");
        const contrato = await criarInstrumento(
          db,
          id,
          {
            ...action,
            modoAlocacao: "POR_LOTE",
            objeto: action.objeto?.trim() || processo.objeto,
            seiKitContrato: action.seiKitContrato,
          },
          [],
          hoje,
        );
        await criarLotesContrato(db, contrato.id, rawLotes);
        await salvarFiscaisContrato(db, contrato.id, action.fiscais, exigirFiscais);
        break;
      }

      exigir(action.coberturas.length > 0, "Selecione ao menos um item para compor o contrato.");
      const ids = action.coberturas.map((row) => row.itemId);
      exigir(new Set(ids).size === ids.length, "Um item foi repetido no instrumento.");
      const itens = await db.itemDisputa.findMany({
        where: { id: { in: ids }, disputa: { processoId: id } },
        include: {
          disputa: { include: { tentativas: { orderBy: { rodada: "desc" }, take: 1 } } },
          coberturas: { where: { contrato: { archivedAt: null } }, select: { id: true } },
        },
      });
      const porId = new Map(itens.map((item) => [item.id, item]));
      const coberturas: CoberturaInput[] = action.coberturas.map(({ itemId, tentativaId, ...valores }) => {
        const item = porId.get(itemId);
        const ultima = item?.disputa.tentativas[0];
        exigir(
          item && ultima?.id === tentativaId && item.coberturas.length === 0,
          "O item não está disponível para assinatura ou já foi incluído em um contrato.",
        );
        if (comDisputa) {
          exigir(
            ultima.resultado === "HOMOLOGADA" && ultima.data,
            "Somente itens ou lotes homologados podem seguir para contrato.",
          );
          if (action.assinatura) {
            exigir(
              action.assinatura >= diaISO(ultima.data),
              "A assinatura precisa ocorrer após a homologação.",
            );
          }
        }
        const base = valores.base ?? (item.custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL");
        const valoresResolvidos = resolverValoresCobertura(
          valores.quantidade,
          valores.valorContrato,
          valores.valorUnitario,
        );
        return {
          itemId,
          tentativaId,
          linhaId: item.linhaId,
          unidadeId: item.unidadeId,
          sedeEmserh: item.sedeEmserh,
          foraDoPlano: item.foraDoPlano,
          descricaoObjeto: item.objeto,
          custeio: item.custeio,
          valorPdt: item.valorPdt,
          base,
          quantidade: valores.quantidade,
          valorContrato: valoresResolvidos.valorContrato,
          valorUnitario: valoresResolvidos.valorUnitario,
        };
      });

      const linhaIds = coberturas
        .map((c) => c.linhaId)
        .filter((linhaId): linhaId is string => typeof linhaId === "string" && linhaId.length > 0);
      if (action.fimVigencia >= hoje && linhaIds.length > 0) {
        await conferirContratoPendente(db, linhaIds, hoje);
      }
      const contratoCriado = await criarInstrumento(
        db,
        id,
        {
          ...action,
          objeto: action.objeto?.trim() || processo.objeto,
          seiKitContrato: action.seiKitContrato,
        },
        coberturas,
        hoje,
      );
      await salvarFiscaisContrato(db, contratoCriado.id, action.fiscais, exigirFiscais);
      break;
    }
    case "ordinacao": {
      const { fiscaisNomes } = await criarOrdem(db, id, action, exigirFiscais);
      auditAfter = { ...action, fiscaisNomes };
      break;
    }
    case "atualizarUnidadesLote":
      await atualizarUnidadesLote(db, id, action);
      break;
    case "aditivo":
      await registrarAditivo(db, id, action);
      break;
    case "indenizatorio": {
      exigir(
        action.processoId === id && modalidadeComDisputa(processo.modalidade) && processo.dataAbertura,
        "Selecione o processo em tramitação.",
      );
      const linha = (await linhasAtivas(db, [action.linhaId])).get(action.linhaId);
      exigir(linha?.custeio === "REGULAR", "O valor mensal do indenizatório exige uma linha de custeio regular.");
      const item = await db.itemDisputa.findFirst({
        where: { linhaId: action.linhaId, disputa: { processoId: id } },
        select: { id: true },
      });
      exigir(item, "Vincule a linha ao processo primeiro.");
      const [cobertura, existente] = await Promise.all([
        db.coberturaInstrumento.findFirst({
          where: {
            linhaId: action.linhaId,
            OR: [
              { itensOrdem: { some: { ordem: { inicio: { lte: diaBanco(action.inicio) } } } } },
              { ordem: { inicio: { lte: diaBanco(action.inicio) } } },
            ],
            contrato: { archivedAt: null, fimVigencia: { gte: diaBanco(action.inicio) } },
          },
        }),
        db.atendimentoIndenizatorio.findFirst({
          where: { linhaId: action.linhaId, archivedAt: null },
          orderBy: { inicio: "desc" },
        }),
      ]);
      exigir(
        !cobertura && (!existente || diaISO(existente.inicio) < action.inicio),
        "Já existe atendimento vigente ou um indenizatório nesta data.",
      );
      await db.atendimentoIndenizatorio.create({
        data: {
          processoId: id,
          linhaId: action.linhaId,
          fornecedor: action.fornecedor,
          quantidade: action.quantidade,
          valorUnitario: action.valorUnitario,
          inicio: diaBanco(action.inicio),
          tipoOrdem: action.tipoOrdem,
          numeroOrdem: action.numeroOrdem,
        },
      });
      break;
    }
    case "arquivar": {
      exigir(canManageUnit(actor), "Somente Analista e Diretor podem arquivar.", 403);
      if (action.contratoId) {
        const contrato = await db.instrumentoFornecedor.findFirst({
          where: { id: action.contratoId, processoId: id, archivedAt: null },
          include: {
            ordens: { select: { inicio: true } },
            coberturas: { include: { ordem: true } },
          },
        });
        exigir(contrato, "Contrato não encontrado.", 404);
        const temOrdemAtiva =
          contrato.ordens.some((ordem) => diaISO(ordem.inicio) <= hoje) ||
          contrato.coberturas.some(({ ordem }) => ordem && diaISO(ordem.inicio) <= hoje);
        exigir(diaISO(contrato.fimVigencia) < hoje || !temOrdemAtiva, "O contrato tem uma ordem em execução.");
        await db.instrumentoFornecedor.update({ where: { id: contrato.id }, data: { archivedAt: new Date() } });
      } else {
        const [contratos, indenizatorios] = await Promise.all([
          db.instrumentoFornecedor.count({ where: { processoId: id, archivedAt: null } }),
          db.atendimentoIndenizatorio.count({ where: { processoId: id, archivedAt: null } }),
        ]);
        exigir(!contratos && !indenizatorios, "O processo possui contratos ou atendimentos vinculados.");
        await db.processoContratacao.update({ where: { id }, data: { archivedAt: new Date() } });
      }
      break;
    }
  }

  await auditar(
    db,
    id,
    actor,
    action.acao,
    auditAfter,
    action.acao === "arquivar" ? action.motivo : undefined,
    auditBefore,
  );
  return { id };
}
