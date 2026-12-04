import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canManageUnit } from "@/lib/permissions";
import {
  diaBanco, diaISO, hojeSaoPaulo, type ContractAction, type ContractActor,
} from "./domain";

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

export async function transacaoContratos<T>(run: (db: DbContrato) => Promise<T>, timeout = 30000) {
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await prisma.$transaction(run, { isolationLevel: "Serializable", timeout, maxWait: 10000 });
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
  db: DbContrato, processoId: string, actor: ContractActor, action: string, data: unknown,
  motivo?: string,
) {
  await db.auditLog.create({
    data: {
      entityType: "PROCESSO_CONTRATACAO",
      entityId: processoId,
      action,
      afterJson: JSON.stringify(data),
      motivo,
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
    },
  });
}

export async function linhasAtivas(db: DbContrato, ids: string[]) {
  const distinct = [...new Set(ids)];
  const linhas = await db.linhaPdt.findMany({
    where: { id: { in: distinct }, ativa: true, archivedAt: null, unidade: { ativa: true, archivedAt: null } },
    select: { id: true, descricao: true, custeio: true },
  });
  exigir(linhas.length === distinct.length, "Uma das linhas do PDT está inativa, arquivada ou não existe.");
  return new Map(linhas.map((linha) => [linha.id, linha]));
}

async function conferirSucessor(db: DbContrato, processoId: string, ids: string[], hoje: string) {
  const [itens, contratos] = await Promise.all([
    db.itemDisputa.findMany({
      where: {
        linhaId: { in: ids },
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
          where: { ordem: { inicio: { lte: diaBanco(hoje) } } },
          select: { id: true },
        },
      },
    }),
    db.coberturaInstrumento.findFirst({
      where: {
        linhaId: { in: ids },
        contrato: { processoId: { not: processoId }, archivedAt: null, fimVigencia: { gte: diaBanco(hoje) } },
        OR: [{ ordemId: null }, { ordem: { inicio: { gt: diaBanco(hoje) } } }],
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
  exigir(
    data.modalidade === "LICITATORIO" || data.agrupamento === "LOTE_UNICO",
    "Para dispensa, use um único conjunto de itens.",
  );
  const origem = data.origemTentativaId && await db.tentativaDisputa.findUnique({
    where: { id: data.origemTentativaId },
    include: { disputa: { include: { itens: true, tentativas: { orderBy: { rodada: "desc" }, take: 1 } } } },
  });
  if (data.origemTentativaId) {
    exigir(origem && origem.resultado === "FRACASSADA", "A origem deve ser uma tentativa fracassada.");
    exigir(origem.disputa.tentativas[0]?.id === origem.id, "A disputa de origem já tem uma nova tentativa.");
  }
  const processo = await db.processoContratacao.create({
    data: {
      modalidade: data.modalidade, agrupamento: data.agrupamento, objeto: data.objeto,
      sei: data.sei, origemTentativaId: data.origemTentativaId, legado: data.acao === "legado",
    },
  });
  if (origem) {
    const itens = origem.disputa.itens.map(({ linhaId, objeto }) => ({ linhaId, objeto }));
    if (data.agrupamento === "POR_ITEM") {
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

type DisputaInput = Pick<Extract<ContractAction, { acao: "incluirDisputa" }>, "codigo" | "objeto" | "itens">;

async function gravarDisputa(
  db: DbContrato, processo: { id: string; agrupamento: string; legado: boolean },
  data: DisputaInput, hoje: string, disputaId?: string,
) {
  exigir(!processo.legado, "Contratos cadastrados diretamente usam as linhas do instrumento.");
  if (processo.agrupamento === "POR_ITEM") {
    exigir(new Set(data.itens.map(({ objeto }) => objeto.toLowerCase())).size === 1,
      "Cada disputa por item deve conter um único item, que pode atender várias linhas do PDT.");
  }
  const ids = data.itens.map((item) => item.linhaId);
  const registros = new Set(data.itens.map(({ linhaId, objeto }) => JSON.stringify([linhaId, objeto.toLowerCase()])));
  exigir(registros.size === data.itens.length, "O mesmo objeto está repetido na mesma linha da disputa.");
  await linhasAtivas(db, ids);
  await conferirSucessor(db, processo.id, ids, hoje);

  if (disputaId) {
    const atual = await db.disputaContratacao.findFirst({
      where: { id: disputaId, processoId: processo.id },
      include: {
        tentativas: { select: { rodada: true, resultado: true } },
        itens: { select: { _count: { select: { coberturas: true } } } },
      },
    });
    exigir(atual, "Disputa não encontrada.", 404);
    exigir(atual.tentativas.length === 1 && atual.tentativas[0].resultado === "PENDENTE",
      "A estrutura da disputa fica vinculada ao histórico depois do primeiro resultado.");
    exigir(atual.itens.every((item) => item._count.coberturas === 0),
      "Uma disputa com itens vinculados a um contrato preserva os vínculos do instrumento.");
    await db.itemDisputa.deleteMany({ where: { disputaId } });
    return db.disputaContratacao.update({
      where: { id: disputaId },
      data: { codigo: data.codigo, objeto: data.objeto, itens: { create: data.itens } },
    });
  }
  if (processo.agrupamento === "LOTE_UNICO") {
    const count = await db.disputaContratacao.count({ where: { processoId: processo.id } });
    exigir(count === 0, "Já existe um lote único neste processo.");
  }
  return db.disputaContratacao.create({
    data: {
      processoId: processo.id, codigo: data.codigo, objeto: data.objeto,
      itens: { create: data.itens }, tentativas: { create: { rodada: 1 } },
    },
  });
}

async function conferirContratoPendente(db: DbContrato, ids: string[], hoje: string) {
  const conflito = await db.coberturaInstrumento.findFirst({
    where: {
      linhaId: { in: ids },
      OR: [{ ordemId: null }, { ordem: { inicio: { gt: diaBanco(hoje) } } }],
      contrato: { archivedAt: null, fimVigencia: { gte: diaBanco(hoje) } },
    },
    select: { id: true },
  });
  exigir(!conflito, "Uma linha já tem outro contrato assinado aguardando entrada em execução.", 409);
}

type ContratoInput = Pick<Extract<ContractAction, { acao: "assinar" }>,
  "numero" | "fornecedor" | "cnpj" | "assinatura" | "inicioVigencia" | "fimVigencia" | "valorGlobal">;
type CoberturaInput = Prisma.CoberturaInstrumentoUncheckedCreateWithoutContratoInput;

async function criarInstrumento(
  db: DbContrato, processoId: string, data: ContratoInput,
  coberturas: CoberturaInput[], hoje: string,
) {
  exigir(data.assinatura <= hoje, "A data de assinatura não pode estar no futuro.");
  exigir(data.assinatura <= data.inicioVigencia && data.inicioVigencia <= data.fimVigencia,
    "Confira a ordem das datas de assinatura e vigência.");
  const linhas = await linhasAtivas(db, coberturas.map(({ linhaId }) => linhaId));
  for (const cobertura of coberturas) {
    const linha = linhas.get(cobertura.linhaId)!;
    exigir(cobertura.base === (linha.custeio === "REGULAR" ? "MENSAL" : "PONTUAL"),
      "A base de cobrança deve ser mensal no custeio regular e pontual no investimento.");
  }

  const { numero, fornecedor, cnpj, assinatura, inicioVigencia, fimVigencia, valorGlobal } = data;
  return db.instrumentoFornecedor.create({
    data: {
      processoId, numero, fornecedor, cnpj, valorGlobal,
      assinatura: diaBanco(assinatura), inicioVigencia: diaBanco(inicioVigencia),
      fimVigencia: diaBanco(fimVigencia), coberturas: { create: coberturas },
    },
    include: { coberturas: true },
  });
}

type OrdemInput = Omit<Extract<ContractAction, { acao: "ordinacao" }>, "acao">;

async function criarOrdem(db: DbContrato, processoId: string, data: OrdemInput) {
  const contrato = await db.instrumentoFornecedor.findFirst({
    where: { id: data.contratoId, processoId, archivedAt: null }, include: { coberturas: true },
  });
  exigir(contrato, "Contrato não encontrado neste processo.", 404);
  exigir(data.inicio >= diaISO(contrato.inicioVigencia) && data.inicio <= diaISO(contrato.fimVigencia),
    "O início da ordem precisa estar dentro da vigência do contrato.");
  const selecionadas = contrato.coberturas.filter((row) => data.coberturaIds.includes(row.id));
  exigir(selecionadas.length === data.coberturaIds.length, "Confira as linhas selecionadas para a ordem.");
  const linhaIds = [...new Set(selecionadas.map((row) => row.linhaId))];
  const itensDaLinha = contrato.coberturas.filter((row) => linhaIds.includes(row.linhaId));
  exigir(itensDaLinha.length === selecionadas.length, "Selecione todos os itens contratuais das linhas abrangidas pela ordem.");
  exigir(selecionadas.every((row) => !row.ordemId), "Uma das linhas já faz parte de outra ordem deste contrato.");
  await linhasAtivas(db, linhaIds);

  const conflito = await db.coberturaInstrumento.findFirst({
    where: {
      linhaId: { in: linhaIds }, contratoId: { not: contrato.id },
      contrato: { archivedAt: null },
      ordem: { inicio: diaBanco(data.inicio) },
    },
  });
  exigir(!conflito, "Uma linha já tem uma ordem de outro contrato com a mesma data de início. Confira a sucessão.", 409);
  const empateIndenizatorio = await db.atendimentoIndenizatorio.findFirst({
    where: { linhaId: { in: linhaIds }, archivedAt: null, inicio: { equals: diaBanco(data.inicio) } },
  });
  exigir(!empateIndenizatorio, "Uma linha possui indenizatório com a mesma data de início.");
  return db.ordemInstrumento.create({
    data: { contratoId: contrato.id, tipo: data.tipo, numero: data.numero, inicio: diaBanco(data.inicio),
      coberturas: { connect: selecionadas.map(({ id }) => ({ id })) } },
  });
}

async function cadastrarLegado(
  db: DbContrato, data: Extract<ContractAction, { acao: "legado" }>, hoje: string, processoExistenteId?: string,
) {
  const processo = processoExistenteId
    ? await db.processoContratacao.findFirst({ where: { id: processoExistenteId, archivedAt: null, legado: true } })
    : await criarProcesso(db, data, hoje);
  exigir(processo, "Processo de cadastro direto não encontrado.", 404);
  exigir(new Set(data.contrato.linhas.map(({ linhaId }) => linhaId)).size === data.contrato.linhas.length,
    "Informe o custo de cada linha do PDT uma única vez no contrato existente.");
  const linhasComOrdem = new Set(data.contrato.ordens.filter(({ inicio }) => inicio <= hoje).flatMap(({ linhaIds }) => linhaIds));
  const pendentes = data.contrato.linhas.filter(({ linhaId }) => !linhasComOrdem.has(linhaId));
  if (pendentes.length && data.contrato.fimVigencia >= hoje) {
    const ids = pendentes.map(({ linhaId }) => linhaId);
    await conferirSucessor(db, processo.id, ids, hoje);
    await conferirContratoPendente(db, ids, hoje);
  }
  const contrato = await criarInstrumento(db, processo.id, data.contrato, data.contrato.linhas, hoje);
  for (const ordem of data.contrato.ordens) {
    const coberturaIds = ordem.linhaIds.map((linhaId) => {
      const cobertura = contrato.coberturas.find((row) => row.linhaId === linhaId);
      exigir(cobertura, "Uma das linhas da ordem não faz parte do contrato.");
      return cobertura.id;
    });
    await criarOrdem(db, processo.id, { ...ordem, contratoId: contrato.id, coberturaIds });
  }
  return { processo, contrato };
}

export async function executarAcao(
  db: DbContrato, actor: ContractActor, action: ContractAction, id?: string, hoje = hojeSaoPaulo(),
) {
  if (action.acao === "criar") {
    exigir(!action.legado, "Use cadastro de contrato existente para instrumentos assinados.");
    const processo = await criarProcesso(db, action, hoje);
    await auditar(db, processo.id, actor, "CRIAR_PROCESSO", action);
    return { id: processo.id };
  }
  if (action.acao === "legado") {
    const { processo, contrato } = await cadastrarLegado(db, action, hoje, id);
    await auditar(db, processo.id, actor, "CADASTRAR_CONTRATO_EXISTENTE", { ...action, contratoId: contrato.id });
    return { id: processo.id, contratoId: contrato.id };
  }
  exigir(id, "Informe o processo de contratação.");
  const processo = await db.processoContratacao.findFirst({ where: { id, archivedAt: null } });
  exigir(processo, "Processo não encontrado.", 404);

  switch (action.acao) {
    case "editar":
      await db.processoContratacao.update({ where: { id }, data: { objeto: action.objeto } });
      break;
    case "abrir":
      exigir(!processo.legado && !processo.dataAbertura, "Este processo já está aberto ou foi cadastrado como existente.");
      exigir(action.data <= hoje, "A data de abertura não pode estar no futuro.");
      await db.processoContratacao.update({
        where: { id }, data: { sei: action.sei, dataAbertura: diaBanco(action.data) },
      });
      break;
    case "autorizar":
      exigir(processo.modalidade === "DISPENSA_LICITACAO" && processo.dataAbertura && !processo.dataAutorizacao,
        "Somente uma dispensa aberta pode ser autorizada.");
      exigir(action.data >= diaISO(processo.dataAbertura) && action.data <= hoje, "Confira a data de autorização.");
      await db.processoContratacao.update({ where: { id }, data: { dataAutorizacao: diaBanco(action.data) } });
      break;
    case "incluirDisputa":
    case "editarDisputa":
      await gravarDisputa(db, processo, action, hoje, action.acao === "editarDisputa" ? action.disputaId : undefined);
      break;
    case "registrarResultado": {
      exigir(processo.modalidade === "LICITATORIO" && processo.dataAbertura, "Registre a abertura da licitação primeiro.");
      exigir(action.data >= diaISO(processo.dataAbertura) && action.data <= hoje, "Confira a data do resultado.");
      const tentativa = await db.tentativaDisputa.findFirst({
        where: { id: action.tentativaId, disputa: { processoId: id } },
        include: { disputa: { include: { tentativas: { orderBy: { rodada: "desc" }, take: 2 } } } },
      });
      exigir(tentativa && tentativa.resultado === "PENDENTE" && tentativa.disputa.tentativas[0]?.id === tentativa.id,
        "Selecione a tentativa pendente mais recente.");
      const previo = tentativa.disputa.tentativas[1]?.data;
      exigir(!previo || action.data >= diaISO(previo), "O resultado não pode anteceder a tentativa anterior.");
      await db.tentativaDisputa.update({
        where: { id: tentativa.id },
        data: { resultado: action.resultado, data: diaBanco(action.data), observacao: action.observacao },
      });
      break;
    }
    case "repetir": {
      exigir(processo.modalidade === "LICITATORIO" && processo.dataAbertura, "A licitação precisa estar aberta.");
      const disputa = await db.disputaContratacao.findFirst({
        where: { id: action.disputaId, processoId: id },
        include: { itens: true, tentativas: { orderBy: { rodada: "desc" }, take: 1 } },
      });
      const ultima = disputa?.tentativas[0];
      exigir(disputa && ultima?.resultado === "FRACASSADA", "Somente uma tentativa fracassada pode ser repetida.");
      const ids = disputa.itens.map((item) => item.linhaId);
      await linhasAtivas(db, ids);
      await conferirSucessor(db, id, ids, hoje);
      await db.tentativaDisputa.create({ data: { disputaId: disputa.id, rodada: ultima.rodada + 1 } });
      break;
    }
    case "assinar": {
      exigir(!processo.legado, "Use o cadastro de contratos existentes neste processo.");
      exigir(processo.dataAbertura, "Registre a abertura do processo primeiro.");
      if (processo.modalidade === "DISPENSA_LICITACAO") {
        exigir(processo.dataAutorizacao && action.assinatura >= diaISO(processo.dataAutorizacao),
          "A assinatura precisa ocorrer após a autorização da dispensa.");
      }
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
      const coberturas = action.coberturas.map(({ itemId, tentativaId, ...valores }) => {
        const item = porId.get(itemId);
        const ultima = item?.disputa.tentativas[0];
        exigir(item && ultima?.id === tentativaId && item.coberturas.length === 0,
          "O item não está disponível para assinatura ou já foi incluído em um contrato.");
        if (processo.modalidade === "LICITATORIO") {
          exigir(ultima.resultado === "HOMOLOGADA" && ultima.data && action.assinatura >= diaISO(ultima.data),
            "Somente itens ou lotes homologados podem seguir para contrato.");
        }
        return { ...valores, itemId, tentativaId, linhaId: item.linhaId };
      });
      if (action.fimVigencia >= hoje) await conferirContratoPendente(db, coberturas.map(({ linhaId }) => linhaId), hoje);
      await criarInstrumento(db, id, action, coberturas, hoje);
      break;
    }
    case "ordinacao":
      await criarOrdem(db, id, action);
      break;
    case "indenizatorio": {
      exigir(action.processoId === id && processo.modalidade === "LICITATORIO" && processo.dataAbertura,
        "Selecione o processo licitatório em tramitação.");
      const linha = (await linhasAtivas(db, [action.linhaId])).get(action.linhaId);
      exigir(linha?.custeio === "REGULAR", "O valor mensal do indenizatório exige uma linha de custeio regular.");
      const item = await db.itemDisputa.findFirst({
        where: { linhaId: action.linhaId, disputa: { processoId: id } }, select: { id: true },
      });
      exigir(item, "Vincule a linha ao processo licitatório primeiro.");
      const [cobertura, existente] = await Promise.all([
        db.coberturaInstrumento.findFirst({
          where: { linhaId: action.linhaId, ordem: { inicio: { lte: diaBanco(action.inicio) } },
            contrato: { archivedAt: null, fimVigencia: { gte: diaBanco(action.inicio) } } },
        }),
        db.atendimentoIndenizatorio.findFirst({
          where: { linhaId: action.linhaId, archivedAt: null }, orderBy: { inicio: "desc" },
        }),
      ]);
      exigir(!cobertura && (!existente || diaISO(existente.inicio) < action.inicio),
        "Já existe atendimento vigente ou um indenizatório nesta data.");
      await db.atendimentoIndenizatorio.create({
        data: { processoId: id, linhaId: action.linhaId, fornecedor: action.fornecedor,
          quantidade: action.quantidade, valorUnitario: action.valorUnitario,
          inicio: diaBanco(action.inicio), tipoOrdem: action.tipoOrdem, numeroOrdem: action.numeroOrdem },
      });
      break;
    }
    case "arquivar": {
      exigir(canManageUnit(actor), "Somente Analista e Diretor podem arquivar.", 403);
      if (action.contratoId) {
        const contrato = await db.instrumentoFornecedor.findFirst({
          where: { id: action.contratoId, processoId: id, archivedAt: null },
          include: { coberturas: { include: { ordem: true } } },
        });
        exigir(contrato, "Contrato não encontrado.", 404);
        exigir(diaISO(contrato.fimVigencia) < hoje || contrato.coberturas.every(({ ordem }) => !ordem || diaISO(ordem.inicio) > hoje),
          "O contrato tem uma ordem em execução.");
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

  await auditar(db, id, actor, action.acao, action, action.acao === "arquivar" ? action.motivo : undefined);
  return { id };
}
