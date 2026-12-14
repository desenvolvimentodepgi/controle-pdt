import type ExcelJS from "exceljs";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { actionSchema, diaISO, hojeSaoPaulo, type ContractAction, type ContractActor } from "./domain";
import { listarLinhasPdt } from "./consultas";
import { ErroContratacao, executarAcao, transacaoContratos, type DbContrato } from "./operacoes";

const colunas = {
  Processos: ["Chave", "Modalidade", "Agrupamento", "Objeto", "SEI", "Abertura", "Autorização", "Cadastro direto"],
  Disputas: ["Processo", "Código", "Objeto", "Linha PDT", "Item"],
  Resultados: ["Processo", "Código", "Rodada", "Resultado", "Data", "Observação"],
  Contratos: ["Processo", "Número", "Fornecedor", "CNPJ", "Assinatura", "Início vigência", "Fim vigência", "Valor global"],
  Vínculos: ["Processo", "Contrato", "CNPJ", "Código disputa", "Linha PDT", "Item", "Base", "Quantidade", "Valor unitário"],
  Ordens: ["Processo", "Contrato", "CNPJ", "Tipo", "Número", "Início", "Linha PDT"],
  Indenizatórios: ["Processo", "Linha PDT", "Fornecedor", "Quantidade", "Valor unitário", "Início", "Tipo ordem", "Número ordem"],
} as const;
type Aba = keyof typeof colunas;
type Registro = { aba: Aba; linha: number; cells: (string | number | null)[] };
type Mensagem = { aba: string; linha: number; mensagem: string };
type Resumo = { chave: string; novos: Mensagem[]; existentes: Mensagem[]; erros: Mensagem[] };

const versao = "Contratos PDT v1";
const maxRows = 3500;

function formatarCabecalho(sheet: ExcelJS.Worksheet, headers: readonly string[]) {
  sheet.addRow([...headers]);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF163456" } };
  headers.forEach((header, index) => {
    const column = sheet.getColumn(index + 1);
    column.width = /Objeto|Item|Observação|Fornecedor/.test(header) ? 34 : Math.max(17, header.length + 5);
    column.numFmt = /Valor|Quantidade|Rodada/.test(header) ? "#,##0.00##" : "@";
  });
}

export async function gerarModelo() {
  const [{ default: ExcelJS }, lines] = await Promise.all([
    import("exceljs"),
    listarLinhasPdt(),
  ]);
  const book = new ExcelJS.Workbook();
  const instructions = book.addWorksheet("Instruções");
  instructions.columns = [{ width: 120 }];
  instructions.addRows([
    [versao],
    ["Use as chaves da aba Processos para os vínculos entre abas. A chave é local ao arquivo."],
    ["Use o ID da Linha PDT da aba Linhas PDT. Essa aba é apenas para consulta."],
    ["Processos: LICITATORIO, EMERGENCIAL, INDENIZATORIO ou ATA_REGISTRO_PRECO. Agrupamento: LOTE_UNICO, POR_ITEM ou POR_LOTE. Emergencial e Indenizatório usam LOTE_UNICO."],
    ["Cadastro direto: SIM para contratos existentes. Nesse caso, deixe Disputas e Resultados em branco e use Vínculos sem código de disputa."],
    ["Disputas: use uma linha por objeto e linha do PDT. Repita código e objeto do lote em várias linhas. Por item, repita o mesmo item se ele atender mais de uma unidade."],
    ["Resultados: HOMOLOGADA ou FRACASSADA. Use rodada 1, 2, 3… e informe a data. Omitir resultado mantém a rodada pendente."],
    ["Vínculos: use MENSAL para custeio regular e PONTUAL para investimento. Para processo novo, informe código e nome do item como na aba Disputas."],
    ["Ordens: repita tipo, número e início em cada linha PDT abrangida pela ordem. Tipos: SERVICO ou FORNECIMENTO."],
    ["Indenizatórios: vincule a linha a uma licitação aberta e registre o número da ordem. O sistema calcula o valor mensal."],
    ["Datas: AAAA-MM-DD, DD/MM/AAAA ou célula de data do Excel. Use números em valores e quantidades. Mantenha CNPJ, SEI e números de instrumentos como texto."],
    ["Envie a planilha, confira a prévia e confirme a gravação. Você pode enviar o mesmo arquivo novamente para conferir os registros já importados."],
  ]);
  instructions.getRow(1).font = { bold: true, size: 14 };
  instructions.getColumn(1).alignment = { vertical: "middle", wrapText: true };
  const catalogo = book.addWorksheet("Linhas PDT");
  formatarCabecalho(catalogo, ["Linha PDT", "Unidade", "Código da linha", "Objeto", "Custeio", "Valor aprovado"]);
  catalogo.addRows(lines.map((l) => [l.id, l.unidade.nome, l.codigoLinha, l.descricao, l.custeio, l.valorAtual]));
  for (const [sheet, headers] of Object.entries(colunas)) {
    formatarCabecalho(book.addWorksheet(sheet), headers);
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}

function cellValue(value: ExcelJS.CellValue): string | number | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value instanceof Date) return diaISO(value);
  throw new Error("Use valores digitados, sem fórmulas, links ou objetos.");
}

function mensagem(row: Registro, mensagem: string): Mensagem {
  return { aba: row.aba, linha: row.linha, mensagem };
}

export async function lerPlanilha(bytes: Buffer) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes as unknown as Parameters<typeof workbook.xlsx.load>[0], {
      ignoreNodes: ["dataValidations", "conditionalFormatting", "drawing", "picture", "hyperlinks"],
    });
  } catch {
    throw new ErroContratacao("Não foi possível abrir o arquivo XLSX.");
  }
  if (workbook.getWorksheet("Instruções")?.getCell("A1").text !== versao) {
    throw new ErroContratacao("Baixe o modelo atualizado na tela de Gestão de Contratos.");
  }

  const linhas: Registro[] = [];
  const erros: Mensagem[] = [];
  for (const [aba, headers] of Object.entries(colunas) as [Aba, readonly string[]][]) {
    const sheet = workbook.getWorksheet(aba);
    if (!sheet || headers.some((header, index) => sheet.getRow(1).getCell(index + 1).text !== header)) {
      erros.push({ aba, linha: 1, mensagem: "A aba ou os cabeçalhos do modelo foram alterados." });
      continue;
    }
    if (sheet.rowCount > maxRows + 1 || sheet.columnCount > headers.length) {
      erros.push({ aba, linha: 1, mensagem: "A aba excede a quantidade de linhas ou colunas do modelo." });
      continue;
    }
    sheet.eachRow((row, linha) => {
      if (linha === 1) return;
      try {
        const cells = headers.map((_, index) => cellValue(row.getCell(index + 1).value));
        if (cells.some((value) => value !== null)) linhas.push({ aba, linha, cells });
      } catch (error) {
        erros.push({ aba, linha, mensagem: (error as Error).message });
      }
    });
  }
  if (!linhas.length || linhas.length > maxRows) {
    erros.push({ aba: "Arquivo", linha: 0, mensagem: "Preencha pelo menos uma linha e use até 3.500 linhas por envio." });
  }
  const chave = createHash("sha256").update(JSON.stringify(linhas.map(({ aba, cells }) => [aba, cells]))).digest("hex");
  return { linhas, erros, chave };
}

const str = (row: Registro, i: number) => String(row.cells[i] ?? "").trim();
const optional = (row: Registro, i: number) => str(row, i) || undefined;
const token = (row: Registro, i: number) => str(row, i).toUpperCase();
const cnpj = (row: Registro, i: number) => token(row, i).replace(/[./\s-]/g, "");
const valor = (row: Registro, i: number) => {
  const raw = row.cells[i];
  if (typeof raw === "number") return raw;
  if (!raw) return NaN;
  const text = raw.trim();
  return /^\d+(?:\.\d+)?$/.test(text) ? Number(text) :
    /^\d+(?:\.\d{3})*,\d+$/.test(text) ? Number(text.replaceAll(".", "").replace(",", ".")) : NaN;
};
function data(row: Registro, i: number) {
  const raw = str(row, i);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  return br ? [br[3], br[2], br[1]].join("-") : raw;
}
const chaveComposta = (...parts: string[]) => JSON.stringify(parts);
const chaveDisputa = (row: Registro) => chaveComposta(str(row, 0), str(row, 1));
const chaveContrato = (row: Registro) => chaveComposta(str(row, 0), str(row, 1), cnpj(row, 2));
const chaveContratoNoCadastro = (row: Registro) => chaveComposta(str(row, 0), str(row, 1), cnpj(row, 3));

function agrupar(rows: Registro[], key: (row: Registro) => string) {
  const grupos = new Map<string, Registro[]>();
  for (const row of rows) {
    const id = key(row);
    const grupo = grupos.get(id) ?? [];
    grupo.push(row);
    grupos.set(id, grupo);
  }
  return grupos;
}

class Previa extends Error {}

function parseAcao(payload: unknown): ContractAction {
  const parsed = actionSchema.safeParse(payload);
  if (parsed.success) return parsed.data;
  const erros = parsed.error.issues.map((issue) => issue.path.join(".") + " — " + issue.message);
  throw new ErroContratacao(erros.join(" | "));
}

function conferirEstrutura(linhas: Registro[], resumo: Resumo) {
  const rows = (aba: Aba) => linhas.filter((row) => row.aba === aba);
  const processos = agrupar(rows("Processos"), (row) => str(row, 0));
  const disputas = agrupar(rows("Disputas"), chaveDisputa);
  const resultados = agrupar(rows("Resultados"), chaveDisputa);
  const contratos = agrupar(rows("Contratos"), chaveContratoNoCadastro);
  const vinculos = agrupar(rows("Vínculos"), chaveContrato);
  const ordens = agrupar(rows("Ordens"), chaveContrato);

  const invalidar = (row: Registro, error: string) => resumo.erros.push(mensagem(row, error));
  for (const [id, group] of processos) {
    if (!id || group.length !== 1) for (const row of group) invalidar(row, "Informe uma chave de processo única.");
    for (const row of group) {
      if (token(row, 7) && !["SIM", "NÃO", "NAO"].includes(token(row, 7))) invalidar(row, "Cadastro direto deve ser SIM ou NÃO.");
    }
  }
  for (const row of linhas) {
    if (row.aba !== "Processos" && !processos.has(str(row, 0))) invalidar(row, "A chave não existe em Processos.");
    if (row.aba === "Resultados" && !disputas.has(chaveDisputa(row))) invalidar(row, "O código não existe nas disputas deste processo.");
    if (["Vínculos", "Ordens"].includes(row.aba) && !contratos.has(chaveContrato(row))) invalidar(row, "Não foi encontrado o contrato com este número e CNPJ.");
    if (row.aba === "Contratos" && !(vinculos.get(chaveContratoNoCadastro(row))?.length)) invalidar(row, "Informe pelo menos uma linha do PDT em Vínculos.");
    if (row.aba === "Disputas" && (!str(row, 1) || !str(row, 2))) invalidar(row, "Informe o código e o objeto da disputa.");
    if (row.aba === "Resultados" && (!Number.isInteger(valor(row, 2)) || valor(row, 2) < 1)) invalidar(row, "Informe uma rodada inteira a partir de 1.");
    if (row.aba === "Vínculos") {
      const cadastroDireto = processos.get(str(row, 0))?.some((p) => token(p, 7) === "SIM");
      const grupo = disputas.get(chaveComposta(str(row, 0), str(row, 3)));
      if (!cadastroDireto && !grupo?.some((item) => str(item, 3) === str(row, 4) && str(item, 4) === str(row, 5))) {
        invalidar(row, "Confira se o código, a linha e o nome do item constam em Disputas.");
      }
    }
  }
  const numeros = agrupar(rows("Contratos"), (row) => chaveComposta(str(row, 1), cnpj(row, 3)));
  for (const group of numeros.values()) {
    if (group.length > 1) for (const row of group) invalidar(row, "Número e CNPJ do contrato repetidos no arquivo.");
  }
  for (const [key, group] of disputas) {
    for (const row of group) {
      if (str(row, 2) !== str(group[0], 2)) invalidar(row, "Use o mesmo objeto em todas as linhas deste lote.");
    }
    const groupResults = resultados.get(key) ?? [];
    const rounds = new Set(groupResults.map((r) => valor(r, 2)));
    if (rounds.size !== groupResults.length) {
      for (const row of groupResults) invalidar(row, "Registre um resultado por rodada.");
    }
  }
  return { rows, processos, disputas, resultados, contratos, vinculos, ordens };
}

function dadosContrato(row: Registro) {
  return {
    numero: str(row, 1), fornecedor: str(row, 2), cnpj: cnpj(row, 3),
    assinatura: data(row, 4), inicioVigencia: data(row, 5), fimVigencia: data(row, 6), valorGlobal: valor(row, 7),
  };
}

const custo = (row: Registro) => ({
  linhaId: str(row, 4), base: token(row, 6), quantidade: valor(row, 7), valorUnitario: valor(row, 8),
});

export async function processarPlanilha(
  actor: ContractActor,
  planilha: Awaited<ReturnType<typeof lerPlanilha>>,
  confirmar: boolean,
): Promise<Resumo> {
  const resumo: Resumo = { chave: planilha.chave, novos: [], existentes: [], erros: [...planilha.erros] };
  const grupos = conferirEstrutura(planilha.linhas, resumo);
  if (resumo.erros.length) return resumo;
  let atual = planilha.linhas[0];

  async function aplicar(db: DbContrato) {
    resumo.novos = [];
    resumo.existentes = [];
    const lote = await db.auditLog.findFirst({
      where: { entityType: "IMPORTACAO_CONTRATOS", entityId: planilha.chave },
      select: { id: true },
    });
    if (lote) {
      resumo.existentes = planilha.linhas.map((row) => mensagem(row, "Já faz parte deste lote importado."));
      return;
    }

    const hoje = hojeSaoPaulo();
    const processIds = new Map<string, string>();
    const itens = new Map<string, { id: string; tentativaId: string }>();
    const executar = (payload: unknown, id?: string) => executarAcao(db, actor, parseAcao(payload), id, hoje, { exigirFiscais: false });
    const novo = (row: Registro, label: string) => resumo.novos.push(mensagem(row, label));
    const existe = (row: Registro, label: string) => resumo.existentes.push(mensagem(row, label));
    const processoDireto = (row: Registro) => token(row, 7) === "SIM";

    const processosReportados = new Set<string>();
    for (const [key, [row]] of grupos.processos) {
      atual = row;
      const legado = processoDireto(row);
      const rawModalidade = token(row, 1);
      const modalidade = rawModalidade === "DISPENSA_LICITACAO" ? "EMERGENCIAL" : rawModalidade;
      const campos = { modalidade, agrupamento: token(row, 2), objeto: str(row, 3), sei: optional(row, 4) };
      parseAcao({ acao: "criar", ...campos });
      const encontrados = campos.sei
        ? await db.processoContratacao.findMany({
          where: { sei: campos.sei, modalidade: campos.modalidade, archivedAt: null, legado },
          select: { id: true, agrupamento: true, objeto: true, dataAbertura: true, dataAutorizacao: true },
        }) : [];
      if (encontrados.length > 1) throw new ErroContratacao("Há mais de um processo com este SEI e modalidade. Confira antes de importar.");
      const existente = encontrados[0];
      if (existente && (existente.agrupamento !== campos.agrupamento || existente.objeto !== campos.objeto)) {
        throw new ErroContratacao("O processo existente tem objeto ou agrupamento diferente.");
      }
      if (legado) {
        if (grupos.rows("Disputas").some((r) => str(r, 0) === key) || !grupos.rows("Contratos").some((r) => str(r, 0) === key)) {
          throw new ErroContratacao("Cadastro direto exige contrato preenchido e deixa Disputas e Resultados em branco.");
        }
        if (existente) {
          processIds.set(key, existente.id);
          existe(row, "Processo identificado pelo SEI.");
          processosReportados.add(key);
        }
        continue;
      }
      const processoId = existente?.id ?? (await executar({ acao: "criar", ...campos })).id;
      processIds.set(key, processoId);
      if (existente) existe(row, "Processo identificado pelo SEI.");
      else novo(row, "Processo cadastrado.");
      if (str(row, 5)) {
        if (existente?.dataAbertura && diaISO(existente.dataAbertura) !== data(row, 5)) {
          throw new ErroContratacao("A data de abertura diverge do processo existente.");
        }
        if (!existente?.dataAbertura) {
          await executar({ acao: "abrir", sei: campos.sei, data: data(row, 5) }, processoId);
          if (existente) novo(row, "Abertura registrada.");
        }
      }
      if (str(row, 6)) {
        if (existente?.dataAutorizacao && diaISO(existente.dataAutorizacao) !== data(row, 6)) {
          throw new ErroContratacao("A data de autorização diverge do processo existente.");
        }
        if (!existente?.dataAutorizacao) {
          await executar({ acao: "autorizar", data: data(row, 6) }, processoId);
          if (existente) novo(row, "Autorização registrada.");
        }
      }
    }

    for (const [key, rows] of grupos.disputas) {
      const row = atual = rows[0];
      const processoId = processIds.get(str(row, 0));
      const codigo = str(row, 1);
      const objeto = str(row, 2);
      const itensPlanilha = rows.map((r) => ({ linhaId: str(r, 3), objeto: str(r, 4) }));
      const consulta = () => db.disputaContratacao.findFirst({
        where: { processoId, codigo }, include: { itens: true, tentativas: { orderBy: { rodada: "desc" } } },
      });
      let grupo = await consulta();
      if (grupo) {
        const sameItems = grupo.itens.length === itensPlanilha.length && itensPlanilha.every((item) =>
          grupo!.itens.some((r) => r.linhaId === item.linhaId && r.objeto === item.objeto));
        if (!sameItems || grupo.objeto !== objeto) throw new ErroContratacao("A disputa existente tem objeto ou itens diferentes.");
        rows.forEach((r) => existe(r, "Disputa e item já cadastrados."));
      } else {
        await executar({ acao: "incluirDisputa", codigo, objeto, itens: itensPlanilha }, processoId);
        grupo = await consulta();
        rows.forEach((r) => novo(r, "Disputa e item cadastrados."));
      }
      if (!grupo) throw new ErroContratacao("Disputa não localizada.");
      let ultima = grupo.tentativas[0];
      for (const resultado of [...(grupos.resultados.get(key) ?? [])].sort((a, b) => valor(a, 2) - valor(b, 2))) {
        atual = resultado;
        const rodada = valor(resultado, 2);
        const destino = token(resultado, 3);
        const anterior = grupo.tentativas.find((r) => r.rodada === rodada);
        if (anterior && anterior.resultado !== "PENDENTE") {
          if (anterior.resultado !== destino || !anterior.data || diaISO(anterior.data) !== data(resultado, 4)) {
            throw new ErroContratacao("O resultado diverge da rodada já cadastrada.");
          }
          existe(resultado, "Resultado da rodada já cadastrado.");
          continue;
        }
        if (rodada === ultima.rodada + 1 && ultima.resultado === "FRACASSADA") {
          await executar({ acao: "repetir", disputaId: grupo.id }, processoId);
          ultima = (await consulta())!.tentativas[0];
        }
        if (rodada !== ultima.rodada) throw new ErroContratacao("As rodadas devem seguir a sequência da disputa.");
        await executar({ acao: "registrarResultado", tentativaId: ultima.id, resultado: destino,
          data: data(resultado, 4), observacao: optional(resultado, 5) }, processoId);
        ultima = (await consulta())!.tentativas[0];
        novo(resultado, "Resultado registrado.");
      }
      for (const item of grupo.itens) {
        if (item.linhaId) {
          itens.set(chaveComposta(str(row, 0), codigo, item.linhaId, item.objeto), { id: item.id, tentativaId: ultima.id });
        }
      }
    }

    const contratosIds = new Map<string, string>();
    for (const [key, [row]] of grupos.contratos) {
      atual = row;
      const processoKey = str(row, 0);
      const processo = grupos.processos.get(processoKey)![0];
      const campos = dadosContrato(row);
      const vinculos = grupos.vinculos.get(key)!;
      const ordens = grupos.ordens.get(key) ?? [];
      const legado = processoDireto(processo);
      const refOrdem = (r: Registro) => chaveComposta(token(r, 3), str(r, 4));
      const ordensAgrupadas = [...agrupar(ordens, refOrdem).values()];
      const ordensInput = ordensAgrupadas.map((group) => {
        const [first] = group;
        if (group.some((r) => data(r, 5) !== data(first, 5))) {
          atual = first;
          throw new ErroContratacao("A mesma ordem tem datas de início diferentes.");
        }
        return { tipo: token(first, 3), numero: str(first, 4), inicio: data(first, 5), linhaIds: group.map((r) => str(r, 6)) };
      });
      const existente = await db.instrumentoFornecedor.findUnique({
        where: { numero_cnpj: { numero: campos.numero, cnpj: campos.cnpj } },
        include: { coberturas: { include: { item: true } }, processo: true },
      });
      const processoId = processIds.get(processoKey);
      const rawModalidade = token(processo, 1);
      const modalidadeProcesso = rawModalidade === "DISPENSA_LICITACAO" ? "EMERGENCIAL" : rawModalidade;
      if (existente) {
        const same = !existente.archivedAt && !existente.processo.archivedAt &&
          (processoId ? processoId === existente.processoId :
            legado && existente.processo.legado && existente.processo.sei === (optional(processo, 4) ?? null) &&
            existente.processo.objeto === str(processo, 3) && existente.processo.modalidade === modalidadeProcesso) &&
          existente.fornecedor === campos.fornecedor &&
          (existente.assinatura ? diaISO(existente.assinatura) : "") === campos.assinatura &&
          diaISO(existente.inicioVigencia) === campos.inicioVigencia && diaISO(existente.fimVigencia) === campos.fimVigencia &&
          existente.valorGlobal.equals(campos.valorGlobal) &&
          existente.coberturas.length === vinculos.length && vinculos.every((r) => {
            const v = custo(r);
            return existente.coberturas.some((x) => x.linhaId === v.linhaId && x.base === v.base &&
              x.quantidade.equals(v.quantidade) && (x.valorUnitario?.equals(v.valorUnitario) ?? false) &&
              (legado || x.itemId === itens.get(chaveComposta(processoKey, str(r, 3), str(r, 4), str(r, 5)))?.id));
          });
        if (!same) throw new ErroContratacao("O contrato já existe e os dados ou vínculos divergem.");
        processIds.set(processoKey, existente.processoId);
        if (legado && !processosReportados.has(processoKey)) {
          existe(processo, "Processo identificado pelo contrato.");
          processosReportados.add(processoKey);
        }
        contratosIds.set(key, existente.id);
        existe(row, "Contrato já cadastrado.");
        vinculos.forEach((r) => existe(r, "Vínculo contratual já cadastrado."));
      } else if (legado) {
        const primeiro = !processoId;
        const resultado = await executar({
          acao: "legado", modalidade: modalidadeProcesso, agrupamento: token(processo, 2), objeto: str(processo, 3),
          sei: optional(processo, 4), contrato: { ...campos, linhas: vinculos.map(custo), ordens: ordensInput },
        }, processoId);
        contratosIds.set(key, resultado.contratoId!);
        processIds.set(processoKey, resultado.id);
        if (primeiro) {
          novo(processo, "Processo cadastrado com contrato existente.");
          processosReportados.add(processoKey);
        }
        novo(row, "Contrato existente cadastrado.");
        vinculos.forEach((r) => novo(r, "Vínculo contratual cadastrado."));
        ordens.forEach((r) => novo(r, "Ordem cadastrada."));
        continue;
      } else {
        const coberturas = vinculos.map((r) => {
          const item = itens.get(chaveComposta(processoKey, str(r, 3), str(r, 4), str(r, 5)));
          if (!item) { atual = r; throw new ErroContratacao("Item da disputa não encontrado."); }
          return { ...custo(r), itemId: item.id, tentativaId: item.tentativaId };
        });
        await executar({ acao: "assinar", ...campos, coberturas }, processoId);
        const contrato = await db.instrumentoFornecedor.findUniqueOrThrow({
          where: { numero_cnpj: { numero: campos.numero, cnpj: campos.cnpj } }, select: { id: true },
        });
        contratosIds.set(key, contrato.id);
        novo(row, "Contrato cadastrado.");
        vinculos.forEach((r) => novo(r, "Vínculo contratual cadastrado."));
      }

      for (const [index, ordem] of ordensInput.entries()) {
        atual = ordensAgrupadas[index][0];
        if (new Set(ordem.linhaIds).size !== ordem.linhaIds.length) throw new ErroContratacao("Linha repetida na mesma ordem.");
        const contratoId = contratosIds.get(key)!;
        const cobertura = await db.coberturaInstrumento.findMany({
          where: { contratoId, linhaId: { in: ordem.linhaIds } },
          select: { id: true, linhaId: true },
        });
        if (new Set(cobertura.map((r) => r.linhaId)).size !== ordem.linhaIds.length) {
          throw new ErroContratacao("A ordem inclui linha sem vínculo com este contrato.");
        }
        const anterior = await db.ordemInstrumento.findFirst({
          where: { contratoId, tipo: ordem.tipo, numero: ordem.numero },
          include: {
            itens: { select: { coberturaId: true } },
            coberturas: { select: { id: true } },
          },
        });
        if (anterior) {
          const anteriorIds = anterior.itens.length > 0
            ? anterior.itens.map((i) => i.coberturaId)
            : anterior.coberturas.map((c) => c.id);
          if (diaISO(anterior.inicio) !== ordem.inicio || anteriorIds.length !== cobertura.length ||
            !anteriorIds.every((cid) => cobertura.some((r) => r.id === cid))) {
            throw new ErroContratacao("A ordem existente tem data ou linhas diferentes.");
          }
          ordensAgrupadas[index].forEach((r) => existe(r, "Ordem já cadastrada."));
        } else {
          await executar({ ...ordem, acao: "ordinacao", contratoId, coberturaIds: cobertura.map(({ id }) => id) }, processIds.get(processoKey));
          ordensAgrupadas[index].forEach((r) => novo(r, "Ordem cadastrada."));
        }
      }
    }

    for (const row of grupos.rows("Indenizatórios")) {
      atual = row;
      const processoId = processIds.get(str(row, 0));
      const dados = {
        acao: "indenizatorio", processoId, linhaId: str(row, 1), fornecedor: str(row, 2),
        quantidade: valor(row, 3), valorUnitario: valor(row, 4), inicio: data(row, 5),
        tipoOrdem: token(row, 6), numeroOrdem: str(row, 7),
      };
      const existente = await db.atendimentoIndenizatorio.findFirst({
        where: { linhaId: dados.linhaId, tipoOrdem: dados.tipoOrdem, numeroOrdem: dados.numeroOrdem },
      });
      if (existente) {
        if (existente.processoId !== processoId || existente.fornecedor !== dados.fornecedor ||
          diaISO(existente.inicio) !== dados.inicio || !existente.quantidade.equals(dados.quantidade) ||
          !existente.valorUnitario.equals(dados.valorUnitario)) {
          throw new ErroContratacao("O indenizatório existente tem dados diferentes.");
        }
        existe(row, "Atendimento indenizatório já cadastrado.");
      } else {
        await executar(dados, processoId);
        novo(row, "Atendimento indenizatório cadastrado.");
      }
    }

    if (!confirmar) throw new Previa();
    await db.auditLog.create({
      data: { entityType: "IMPORTACAO_CONTRATOS", entityId: planilha.chave, action: "IMPORTAR_PLANILHA",
        afterJson: JSON.stringify({ novos: resumo.novos.length, existentes: resumo.existentes.length }),
        userId: actor.id, userName: actor.name, userRole: actor.role },
    });
  }

  try {
    await transacaoContratos(aplicar, 90000);
  } catch (error) {
    if (error instanceof Previa) return resumo;
    if (error instanceof ErroContratacao || error instanceof Prisma.PrismaClientKnownRequestError) {
      resumo.novos = [];
      resumo.erros.push(mensagem(atual, error instanceof ErroContratacao ? error.message : "Não foi possível gravar esta linha."));
      return resumo;
    }
    throw error;
  }
  return resumo;
}
