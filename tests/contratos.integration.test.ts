import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import ExcelJS from "exceljs";
import { prisma } from "../src/lib/prisma";
import { compararValores, actionSchema } from "../src/lib/contratos/domain";
import { detalharProcesso, situacaoContratualLinhas } from "../src/lib/contratos/consultas";
import { executarAcao, transacaoContratos } from "../src/lib/contratos/operacoes";
import { gerarModelo, lerPlanilha, processarPlanilha } from "../src/lib/contratos/planilha";

const database = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const local = database?.hostname === "127.0.0.1" || database?.hostname === "localhost";
const dbTest = { skip: !local && "Requer um banco PostgreSQL local descartável com o schema aplicado." };
const ator = { id: "teste-integracao", name: "Teste de contratos", role: "ANALISTA" };

function executar(payload: unknown, processoId?: string, hoje = "2026-12-04") {
  return transacaoContratos((db) => executarAcao(db, ator, actionSchema.parse(payload), processoId, hoje));
}

async function criarLinha(nome: string, valorAtual = 1000) {
  const unidade = await prisma.unidade.create({
    data: {
      nome: "Teste " + nome + " " + randomUUID(), categoria: "UPA",
      contratoGestao: "123/2026", aditivoAtual: "1", vigenciaContratoGestao: new Date("2027-12-31"),
    },
  });
  return prisma.linhaPdt.create({
    data: { unidadeId: unidade.id, codigoLinha: "01", descricao: nome, custeio: "REGULAR", valorAtual },
  });
}

async function licitacao(agrupamento: string) {
  const { id } = await executar({ acao: "criar", modalidade: "LICITATORIO", agrupamento, objeto: "Equipamentos" });
  await executar({ acao: "abrir", sei: randomUUID(), data: "2026-09-10" }, id);
  return id;
}

async function disputa(id: string, codigo: string, linhas: Awaited<ReturnType<typeof criarLinha>>[]) {
  await executar({
    acao: "incluirDisputa", codigo, objeto: "Disputa " + codigo,
    itens: linhas.map(({ id: linhaId, descricao: objeto }) => ({ linhaId, objeto })),
  }, id);
  return prisma.disputaContratacao.findFirstOrThrow({
    where: { processoId: id, codigo }, include: { itens: true, tentativas: true },
  });
}

async function resultado(processoId: string, tentativaId: string, estado: string) {
  await executar({ acao: "registrarResultado", tentativaId, resultado: estado, data: "2026-10-01" }, processoId);
}

function instrumento() {
  return {
    numero: randomUUID(), fornecedor: "Fornecedor do teste", cnpj: "12345678000195",
    assinatura: "2026-10-02", inicioVigencia: "2026-10-02", fimVigencia: "2027-10-01", valorGlobal: 10000,
  };
}

function custo(itemId: string, tentativaId: string, valorUnitario = 800) {
  return { itemId, tentativaId, quantidade: 1, valorUnitario, base: "MENSAL" };
}

after(async () => { if (local) await prisma.$disconnect(); });

test("compara economia, sobrecusto, igualdade e base zero", () => {
  assert.deepEqual(compararValores(1000, 800), { aprovado: 1000, contratado: 800, diferenca: -200, percentual: -20 });
  assert.equal(compararValores(1000, 1100).percentual, 10);
  assert.equal(compararValores(1000, 1000).percentual, 0);
  assert.equal(compararValores(0, 100).percentual, null);
});

test("lote único fracassado bloqueia assinatura e permite uma nova rodada ou um processo sucessor", dbTest, async () => {
  const linha = await criarLinha("Lote único");
  const id = await licitacao("LOTE_UNICO");
  const lot = await disputa(id, "L1", [linha]);
  const tentativa = lot.tentativas[0];
  await assert.rejects(() => disputa(id, "L2", [linha]), /lote único/);
  await resultado(id, tentativa.id, "FRACASSADA");
  assert.equal((await detalharProcesso(id)).etapa, "FRACASSADA");
  await assert.rejects(() => executar({
    acao: "assinar", ...instrumento(), coberturas: [custo(lot.itens[0].id, tentativa.id)],
  }, id), /Somente itens ou lotes homologados/);
  await executar({ acao: "repetir", disputaId: lot.id }, id);
  const tentativa2 = await prisma.tentativaDisputa.findFirstOrThrow({ where: { disputaId: lot.id, rodada: 2 } });
  await resultado(id, tentativa2.id, "FRACASSADA");
  const successor = await executar({
    acao: "criar", modalidade: "LICITATORIO", agrupamento: "LOTE_UNICO", objeto: "Sucessor", origemTentativaId: tentativa2.id,
  });
  assert.equal((await detalharProcesso(successor.id)).origemTentativa?.id, tentativa2.id);
  assert.equal((await detalharProcesso(id)).disputas[0].tentativas.length, 2);
  assert.equal((await situacaoContratualLinhas([linha])).get(linha.id)?.sucessor?.processoId, successor.id);
  await assert.rejects(() => executar({ acao: "repetir", disputaId: lot.id }, id), /outro processo/);
});

test("lotes independentes e ordens parciais substituem o indenizatório por linha sem alterar o PDT", dbTest, async () => {
  const notebook = await criarLinha("Notebook");
  const pc = await criarLinha("Computador");
  const impressora = await criarLinha("Impressora");
  const webcam = await criarLinha("Webcam");
  const id = await licitacao("POR_LOTE");
  const primeiro = await disputa(id, "1", [notebook, pc]);
  const segundo = await disputa(id, "2", [impressora]);
  await executar({
    acao: "indenizatorio", processoId: id, linhaId: notebook.id, fornecedor: "Fornecedor anterior",
    quantidade: 2, valorUnitario: 550, inicio: "2026-09-15", tipoOrdem: "SERVICO", numeroOrdem: "OS/12",
  }, id);
  await resultado(id, primeiro.tentativas[0].id, "HOMOLOGADA");
  const dados = instrumento();
  await executar({
    acao: "assinar", ...dados, coberturas: primeiro.itens.map((i) => custo(i.id, primeiro.tentativas[0].id)),
  }, id);
  assert.equal((await detalharProcesso(id)).resultados.pendentes, 1);
  await resultado(id, segundo.tentativas[0].id, "FRACASSADA");
  assert.equal((await detalharProcesso(id)).etapa, "PARCIAL");
  const terceiro = await disputa(id, "3", [webcam]);
  await resultado(id, terceiro.tentativas[0].id, "HOMOLOGADA");
  await executar({
    acao: "assinar", ...instrumento(), fornecedor: "Segundo fornecedor",
    coberturas: [custo(terceiro.itens[0].id, terceiro.tentativas[0].id)],
  }, id);
  assert.equal((await detalharProcesso(id)).contratos.length, 2);
  const contrato = await prisma.instrumentoFornecedor.findFirstOrThrow({
    where: { numero: dados.numero }, include: { coberturas: true },
  });
  for (const [linha, inicio] of [[notebook, "2026-11-10"], [pc, "2026-12-10"]] as const) {
    const ids = contrato.coberturas.filter((c) => c.linhaId === linha.id).map((c) => c.id);
    await executar({
      acao: "ordinacao", contratoId: contrato.id, tipo: "FORNECIMENTO", numero: inicio, inicio, coberturaIds: ids,
    }, id);
  }
  const antes = await situacaoContratualLinhas([notebook, pc], "2026-11-09");
  assert.equal(antes.get(notebook.id)?.vigente?.tipo, "INDENIZATORIO");
  assert.equal(antes.get(notebook.id)?.vigente?.comparativo?.percentual, 10);
  const depois = await situacaoContratualLinhas([notebook, pc, impressora], "2026-11-10");
  assert.equal(depois.get(notebook.id)?.vigente?.comparativo?.percentual, -20);
  assert.equal(depois.get(notebook.id)?.historico[0]?.tipo, "INDENIZATORIO");
  assert.equal(depois.get(pc.id)?.vigente, null);
  assert.equal(depois.get(pc.id)?.sucessor?.inicio, "2026-12-10");
  assert.equal(depois.get(impressora.id), undefined);
  assert.equal((await situacaoContratualLinhas([notebook], "2027-10-02")).get(notebook.id)?.vigente, null);
  assert.equal((await prisma.linhaPdt.findUniqueOrThrow({ where: { id: notebook.id } })).valorAtual, 1000);
});

test("dispensa exige autorização e disputa por item tem resultados independentes", dbTest, async () => {
  const linha = await criarLinha("Dispensa");
  const { id } = await executar({ acao: "criar", modalidade: "DISPENSA_LICITACAO", agrupamento: "LOTE_UNICO", objeto: "Dispensa" });
  await executar({ acao: "abrir", sei: randomUUID(), data: "2026-09-10" }, id);
  const grupo = await disputa(id, "1", [linha]);
  const assinar = () => executar({
    acao: "assinar", ...instrumento(), coberturas: [custo(grupo.itens[0].id, grupo.tentativas[0].id)],
  }, id);
  await assert.rejects(assinar, /autorização/);
  await executar({ acao: "autorizar", data: "2026-09-11" }, id);
  await assinar();
  await assert.rejects(() => executar({
    acao: "editarDisputa", disputaId: grupo.id, codigo: "1", objeto: "Alteração",
    itens: [{ linhaId: linha.id, objeto: "Outro objeto" }],
  }, id), /preserva os vínculos/);
  assert.equal((await detalharProcesso(id)).etapa, "AUTORIZADA");

  const primeiro = await criarLinha("Item 1");
  const segundo = await criarLinha("Item 2");
  const licitacaoId = await licitacao("POR_ITEM");
  await assert.rejects(() => disputa(licitacaoId, "invalida", [primeiro, segundo]), /único item/);
  const item1 = await disputa(licitacaoId, "1", [primeiro]);
  const outraUnidade = await criarLinha("Item 2 em outra unidade");
  await executar({ acao: "incluirDisputa", codigo: "2", objeto: "Item comum às unidades",
    itens: [segundo, outraUnidade].map(({ id: linhaId }) => ({ linhaId, objeto: "Mesmo objeto" })),
  }, licitacaoId);
  const item2 = await prisma.disputaContratacao.findFirstOrThrow({
    where: { processoId: licitacaoId, codigo: "2" }, include: { tentativas: true, itens: true },
  });
  await resultado(licitacaoId, item1.tentativas[0].id, "FRACASSADA");
  await resultado(licitacaoId, item2.tentativas[0].id, "HOMOLOGADA");
  await executar({ acao: "assinar", ...instrumento(),
    coberturas: item2.itens.map((item) => custo(item.id, item2.tentativas[0].id)),
  }, licitacaoId);
  const detalhe = await detalharProcesso(licitacaoId);
  assert.equal(detalhe.etapa, "PARCIAL");
  assert.equal(detalhe.contratos[0].coberturas.length, 2);
});

test("modelo XLSX, prévia reversível, importação indivisível e reenvio", dbTest, async () => {
  const linha = await criarLinha("Importação");
  const book = new ExcelJS.Workbook();
  const modelo = await gerarModelo();
  await book.xlsx.load(modelo as unknown as Parameters<typeof book.xlsx.load>[0]);
  assert.ok(book.getWorksheet("Linhas PDT")?.getColumn(1).values?.includes(linha.id));
  const sei = randomUUID();
  const numero = randomUUID();
  book.getWorksheet("Processos")!.addRow(["p1", "LICITATORIO", "LOTE_UNICO", "Contrato de importação", sei, null, null, "SIM"]);
  book.getWorksheet("Contratos")!.addRow(["p1", numero, "Fornecedor XLSX", "12345678000195", "2026-01-01", "2026-01-01", "2027-01-01", 12000]);
  const item = book.getWorksheet("Vínculos")!.addRow(["p1", numero, "12345678000195", null, linha.id, null, "MENSAL", 2, 400]);
  book.getWorksheet("Ordens")!.addRow(["p1", numero, "12345678000195", "SERVICO", "42", "2026-01-02", linha.id]);
  const ler = async () => lerPlanilha(Buffer.from(await book.xlsx.writeBuffer()));

  item.getCell(5).value = "linha-inexistente";
  const invalido = await processarPlanilha(ator, await ler(), true);
  assert.ok(invalido.erros.length);
  assert.equal(await prisma.processoContratacao.count({ where: { sei } }), 0);

  item.getCell(5).value = linha.id;
  const dados = await ler();
  const previa = await processarPlanilha(ator, dados, false);
  assert.equal(previa.erros.length, 0, previa.erros[0]?.mensagem);
  assert.equal(previa.novos.length, 4);
  assert.equal(await prisma.processoContratacao.count({ where: { sei } }), 0);
  const commit = await processarPlanilha(ator, dados, true);
  assert.equal(commit.erros.length, 0, commit.erros[0]?.mensagem);
  assert.equal(await prisma.instrumentoFornecedor.count({ where: { numero } }), 1);
  assert.equal((await processarPlanilha(ator, dados, true)).existentes.length, 4);
  assert.equal((await situacaoContratualLinhas([linha], "2026-02-01")).get(linha.id)?.vigente?.comparativo?.contratado, 800);
});
