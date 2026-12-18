import type { jsPDF } from "jspdf";
import type { CellDef, RowInput, UserOptions } from "jspdf-autotable";
import {
  CUSTEIO_LABELS,
  RESULTADO_RETORNO_LABELS,
  STATUS_REVISAO_LABELS,
  formatCurrencyBRL,
  formatDateBR,
  formatDateTimeBR,
  formatQuantityBR,
  getEnumLabel,
  roundCurrency,
} from "@/lib/format";
import { formatAlteracoesSolicitadas, parseAlteracoesSolicitadas } from "@/types/constants";

export interface PdfRevisaoInput {
  id: string;
  tituloReferencia: string;
  processoSei: string;
  contratoGestao: string;
  aditivoAlvo: string;
  statusRevisao: string;
  dataChegada?: string | null;
  prazoRespostaSei?: string | null;
  dataEnvio?: string | null;
  dataEnvioCorrecao?: string | null;
  dataRetornoCorrecao?: string | null;
  dataEnvioGcg?: string | null;
  dataRetorno?: string | null;
  observacaoGeral?: string | null;
  criadoPor?: { name: string } | null;
}

export interface PdfItemRevisaoInput {
  id: string;
  unidadeId: string;
  origemItem: string;
  codigoItem?: string | null;
  area: string;
  custeio: string;
  descricao: string;
  novaNomenclatura?: string | null;
  quantidade?: number | null;
  valorUnitario?: number | null;
  valorVigente?: number | null;
  valorProposto?: number | null;
  diferencaSolicitada?: number | null;
  alteracaoSolicitada: string;
  justificativaTecnica?: string | null;
  memoriaCalculo?: string | null;
  resultadoRetorno: string;
  valorAprovado?: number | null;
  notaQuestionamento?: string | null;
  unidade: {
    id: string;
    nome: string;
    aditivoAtual?: string;
    vigenciaContratoGestao?: string;
  };
}

export interface GenerateRevisaoPdfParams {
  revisao: PdfRevisaoInput;
  itens: PdfItemRevisaoInput[];
  unidadeFiltroId?: string;
}

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY?: number;
  };
};

type AutoTableFn = (doc: jsPDF, options: UserOptions) => void;

type RgbTuple = [number, number, number];

const COLORS = {
  headerBg: [15, 23, 42] as RgbTuple, // #0F172A
  headerText: [255, 255, 255] as RgbTuple,
  sectionBg: [226, 232, 240] as RgbTuple, // #E2E8F0
  sectionText: [15, 23, 42] as RgbTuple, // #0F172A
  zebraBg: [248, 250, 252] as RgbTuple, // #F8FAFC
  subtotalBg: [241, 245, 249] as RgbTuple, // #F1F5F9
  border: [203, 213, 225] as RgbTuple, // #CBD5E1
  bodyText: [15, 23, 42] as RgbTuple,
  mutedText: [71, 85, 105] as RgbTuple,
  white: [255, 255, 255] as RgbTuple,
};

const PAGE_MARGIN_X = 10;
const PAGE_MARGIN_TOP = 10;
const PAGE_MARGIN_BOTTOM = 15;

function sanitizeFilenamePart(value: string, maxLength = 48): string {
  const cleaned = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return cleaned.slice(0, maxLength) || "documento";
}

function buildPdfFilename(
  revisao: PdfRevisaoInput,
  unitLabel: string | null,
  prefix = "revisao-pdt"
): string {
  const titlePart = sanitizeFilenamePart(revisao.tituloReferencia, 50);
  const scopePart = unitLabel
    ? sanitizeFilenamePart(unitLabel, 40)
    : "todas-unidades";
  return `${prefix}-${titlePart}-${scopePart}.pdf`;
}

function formatAlteracoesLabel(raw: string): string {
  const formatted = formatAlteracoesSolicitadas(parseAlteracoesSolicitadas(raw));
  return formatted || "—";
}

function computeItemDiferenca(item: PdfItemRevisaoInput): number | null {
  if (item.diferencaSolicitada !== null && item.diferencaSolicitada !== undefined) {
    return roundCurrency(item.diferencaSolicitada);
  }
  if (item.valorProposto !== null && item.valorProposto !== undefined) {
    return roundCurrency(item.valorProposto - (item.valorVigente ?? 0));
  }
  return null;
}

function resolveInclusaoTotal(item: PdfItemRevisaoInput): number | null {
  if (item.valorProposto !== null && item.valorProposto !== undefined) {
    return roundCurrency(item.valorProposto);
  }
  if (
    item.quantidade !== null &&
    item.quantidade !== undefined &&
    item.valorUnitario !== null &&
    item.valorUnitario !== undefined
  ) {
    return roundCurrency(item.quantidade * item.valorUnitario);
  }
  return null;
}

function getAfterTableY(doc: jsPDF, fallbackY: number): number {
  const finalY = (doc as JsPdfWithAutoTable).lastAutoTable?.finalY;
  return typeof finalY === "number" ? finalY : fallbackY;
}

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - PAGE_MARGIN_BOTTOM) {
    doc.addPage();
    return PAGE_MARGIN_TOP;
  }
  return currentY;
}

function drawSectionBanner(doc: jsPDF, title: string, startY: number): number {
  const y = ensureSpace(doc, startY, 26);
  const contentWidth = doc.internal.pageSize.getWidth() - PAGE_MARGIN_X * 2;
  const bannerHeight = 6.5;

  doc.setFillColor(...COLORS.sectionBg);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.25);
  doc.rect(PAGE_MARGIN_X, y, contentWidth, bannerHeight, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.sectionText);
  doc.text(title, PAGE_MARGIN_X + 2.5, y + 4.4);

  return y + bannerHeight + 1.2;
}

function drawUnitInstitutionalHeader(
  doc: jsPDF,
  autoTable: AutoTableFn,
  revisao: PdfRevisaoInput,
  unidadeNome: string,
  unidadeAditivoAtual?: string,
  unidadeVigencia?: string,
  bannerTitle = "REVISÃO DE PDT — SOLICITAÇÃO DE REVISÃO"
): number {
  const contentWidth = doc.internal.pageSize.getWidth() - PAGE_MARGIN_X * 2;
  const topBannerHeight = 10;

  doc.setFillColor(...COLORS.headerBg);
  doc.rect(PAGE_MARGIN_X, PAGE_MARGIN_TOP, contentWidth, topBannerHeight, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.headerText);
  doc.text(
    bannerTitle,
    PAGE_MARGIN_X + 3,
    PAGE_MARGIN_TOP + 6.5
  );

  const statusLabel = getEnumLabel(
    STATUS_REVISAO_LABELS,
    revisao.statusRevisao,
    revisao.statusRevisao
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(
    `Status: ${statusLabel}`,
    PAGE_MARGIN_X + contentWidth - 3,
    PAGE_MARGIN_TOP + 6.5,
    { align: "right" }
  );

  const unidadeDisplay = unidadeAditivoAtual
    ? `${unidadeNome} (Aditivo Atual: ${unidadeAditivoAtual})`
    : unidadeNome;
  const dateParts: string[] = [
    `Data de recebimento (SEI): ${formatDateBR(revisao.dataChegada)}`,
    `Prazo de Resposta (SEI): ${formatDateBR(revisao.prazoRespostaSei)}`,
    `Retorno da GTIC: ${formatDateBR(revisao.dataEnvio)}`,
  ];
  if (revisao.dataEnvioCorrecao) {
    dateParts.push(`Envio para Correção: ${formatDateBR(revisao.dataEnvioCorrecao)}`);
  }
  if (revisao.dataRetornoCorrecao) {
    dateParts.push(`Retorno da Correção: ${formatDateBR(revisao.dataRetornoCorrecao)}`);
  }
  dateParts.push(`Envio para GCG: ${formatDateBR(revisao.dataEnvioGcg)}`);
  dateParts.push(`Retorno Contrato Assinado: ${formatDateBR(revisao.dataRetorno)}`);
  const datasDisplay = dateParts.join("  |  ");
  const extraParts: string[] = [];
  if (unidadeVigencia) {
    extraParts.push(`Vigência CG: ${formatDateBR(unidadeVigencia)}`);
  }
  if (revisao.criadoPor?.name) {
    extraParts.push(`Elaboração: ${revisao.criadoPor.name}`);
  }
  if (revisao.observacaoGeral?.trim()) {
    extraParts.push(`Obs.: ${revisao.observacaoGeral.trim()}`);
  }
  const obsDisplay = extraParts.length > 0 ? extraParts.join("  •  ") : "—";

  const makeMetaCell = (label: string, value: string, colSpan = 1): CellDef => ({
    colSpan,
    content: `${label}\n${value}`,
    styles: {
      fontSize: 7.5,
      textColor: COLORS.bodyText,
      fillColor: COLORS.white,
      valign: "top",
    },
  });

  const body: RowInput[] = [
    [
      makeMetaCell("Unidade", unidadeDisplay, 2),
      makeMetaCell("Revisão", revisao.tituloReferencia, 2),
    ],
    [
      makeMetaCell("Processo SEI", revisao.processoSei),
      makeMetaCell("Contrato de Gestão", revisao.contratoGestao),
      makeMetaCell("Aditivo Alvo", revisao.aditivoAlvo),
      makeMetaCell("Status", statusLabel),
    ],
    [
      makeMetaCell("Datas do Processo", datasDisplay, 2),
      makeMetaCell("Informações Complementares", obsDisplay, 2),
    ],
  ];

  autoTable(doc, {
    startY: PAGE_MARGIN_TOP + topBannerHeight + 1.5,
    margin: {
      left: PAGE_MARGIN_X,
      right: PAGE_MARGIN_X,
      top: PAGE_MARGIN_TOP,
      bottom: PAGE_MARGIN_BOTTOM,
    },
    theme: "grid",
    body,
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 1.8,
      lineColor: COLORS.border,
      lineWidth: 0.25,
      overflow: "linebreak",
    },
    columnStyles: {
      0: { cellWidth: 69 },
      1: { cellWidth: 70 },
      2: { cellWidth: 69 },
      3: { cellWidth: 69 },
    },
    didParseCell: (data) => {
      const rawText = Array.isArray(data.cell.text) ? data.cell.text : [];
      if (rawText.length > 0) {
        data.cell.styles.fontStyle = "normal";
      }
    },
  });

  return getAfterTableY(doc, PAGE_MARGIN_TOP + 38) + 4;
}

function drawBlocoLinhasAtuais(
  doc: jsPDF,
  autoTable: AutoTableFn,
  itens: PdfItemRevisaoInput[],
  startY: number
): { nextY: number; totalVigente: number; totalProposto: number } {
  const tableStartY = drawSectionBanner(
    doc,
    `Bloco 1 — Linhas Atuais (PDT Vigente) (${itens.length} ${itens.length === 1 ? "item" : "itens"})`,
    startY
  );

  let totalVigente = 0;
  let totalProposto = 0;
  let totalDiferenca = 0;

  const sorted = [...itens].sort((a, b) => {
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

  const body: RowInput[] = sorted.map((item) => {
    const dif = computeItemDiferenca(item);
    totalVigente += item.valorVigente ?? 0;
    totalProposto += item.valorProposto ?? 0;
    totalDiferenca += dif ?? 0;

    const descricaoCompleta = item.novaNomenclatura?.trim()
      ? `${item.descricao}\nNova nomenclatura: ${item.novaNomenclatura.trim()}`
      : item.descricao;

    return [
      item.codigoItem?.trim() || "—",
      item.area?.trim() || "—",
      descricaoCompleta,
      getEnumLabel(CUSTEIO_LABELS, item.custeio, item.custeio),
      formatCurrencyBRL(item.valorVigente),
      formatCurrencyBRL(item.valorProposto),
      formatCurrencyBRL(dif),
      formatAlteracoesLabel(item.alteracaoSolicitada),
      item.justificativaTecnica?.trim() || "—",
      item.memoriaCalculo?.trim() || "—",
    ];
  });

  totalVigente = roundCurrency(totalVigente);
  totalProposto = roundCurrency(totalProposto);
  totalDiferenca = roundCurrency(totalDiferenca);

  if (body.length === 0) {
    body.push([
      {
        colSpan: 10,
        content: "Nenhuma linha atual registrada nesta revisão para esta unidade.",
        styles: {
          halign: "center",
          fontStyle: "italic",
          textColor: COLORS.mutedText,
          fillColor: COLORS.white,
        },
      },
    ]);
  } else {
    body.push([
      {
        colSpan: 4,
        content: "Subtotal — Linhas Atuais (PDT Vigente)",
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
      {
        content: formatCurrencyBRL(totalVigente),
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
      {
        content: formatCurrencyBRL(totalProposto),
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
      {
        content: formatCurrencyBRL(totalDiferenca),
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
      {
        colSpan: 3,
        content: "",
        styles: {
          fillColor: COLORS.subtotalBg,
        },
      },
    ]);
  }

  autoTable(doc, {
    startY: tableStartY,
    margin: {
      left: PAGE_MARGIN_X,
      right: PAGE_MARGIN_X,
      top: PAGE_MARGIN_TOP,
      bottom: PAGE_MARGIN_BOTTOM,
    },
    theme: "grid",
    showHead: "everyPage",
    head: [
      [
        "Código",
        "Área",
        "Descrição",
        "Custeio",
        "Valor Vigente",
        "Proposta",
        "Diferença",
        "Alterações Solicitadas",
        "Justificativa Técnica",
        "Memória de Cálculo",
      ],
    ],
    body,
    styles: {
      font: "helvetica",
      fontSize: 7.2,
      cellPadding: 1.6,
      lineColor: COLORS.border,
      lineWidth: 0.2,
      textColor: COLORS.bodyText,
      overflow: "linebreak",
      valign: "top",
    },
    headStyles: {
      fillColor: COLORS.headerBg,
      textColor: COLORS.headerText,
      fontStyle: "bold",
      fontSize: 7.2,
      valign: "middle",
    },
    alternateRowStyles: {
      fillColor: COLORS.zebraBg,
    },
    columnStyles: {
      0: { cellWidth: 14 },
      1: { cellWidth: 16 },
      2: { cellWidth: 49 },
      3: { cellWidth: 25 },
      4: { cellWidth: 24, halign: "right" },
      5: { cellWidth: 24, halign: "right" },
      6: { cellWidth: 24, halign: "right" },
      7: { cellWidth: 31 },
      8: { cellWidth: 35 },
      9: { cellWidth: 35 },
    },
  });

  return {
    nextY: getAfterTableY(doc, tableStartY + 12) + 4,
    totalVigente,
    totalProposto,
  };
}

function drawBlocoSugestoesInclusao(
  doc: jsPDF,
  autoTable: AutoTableFn,
  title: string,
  subtotalLabel: string,
  emptyMessage: string,
  itens: PdfItemRevisaoInput[],
  startY: number
): { nextY: number; totalSugerido: number } {
  const tableStartY = drawSectionBanner(
    doc,
    `${title} (${itens.length} ${itens.length === 1 ? "item" : "itens"})`,
    startY
  );

  let totalSugerido = 0;

  const sorted = [...itens].sort((a, b) => {
    const areaCmp = (a.area ?? "").localeCompare(b.area ?? "", "pt-BR");
    if (areaCmp !== 0) return areaCmp;
    return a.descricao.localeCompare(b.descricao, "pt-BR");
  });

  const body: RowInput[] = sorted.map((item) => {
    const valorSugerido = resolveInclusaoTotal(item);
    totalSugerido += valorSugerido ?? 0;

    return [
      item.area?.trim() || "—",
      item.descricao,
      formatQuantityBR(item.quantidade),
      formatCurrencyBRL(item.valorUnitario),
      formatCurrencyBRL(valorSugerido),
      formatAlteracoesLabel(item.alteracaoSolicitada),
      item.justificativaTecnica?.trim() || "—",
      item.memoriaCalculo?.trim() || "—",
    ];
  });

  totalSugerido = roundCurrency(totalSugerido);

  if (body.length === 0) {
    body.push([
      {
        colSpan: 8,
        content: emptyMessage,
        styles: {
          halign: "center",
          fontStyle: "italic",
          textColor: COLORS.mutedText,
          fillColor: COLORS.white,
        },
      },
    ]);
  } else {
    body.push([
      {
        colSpan: 4,
        content: subtotalLabel,
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
      {
        content: formatCurrencyBRL(totalSugerido),
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
      {
        colSpan: 3,
        content: "",
        styles: {
          fillColor: COLORS.subtotalBg,
        },
      },
    ]);
  }

  autoTable(doc, {
    startY: tableStartY,
    margin: {
      left: PAGE_MARGIN_X,
      right: PAGE_MARGIN_X,
      top: PAGE_MARGIN_TOP,
      bottom: PAGE_MARGIN_BOTTOM,
    },
    theme: "grid",
    showHead: "everyPage",
    head: [
      [
        "Área",
        "Descrição",
        "Qtd.",
        "Valor Unit.",
        "Valor Total Sugerido",
        "Alterações Solicitadas",
        "Justificativa Técnica",
        "Memória de Cálculo",
      ],
    ],
    body,
    styles: {
      font: "helvetica",
      fontSize: 7.2,
      cellPadding: 1.6,
      lineColor: COLORS.border,
      lineWidth: 0.2,
      textColor: COLORS.bodyText,
      overflow: "linebreak",
      valign: "top",
    },
    headStyles: {
      fillColor: COLORS.headerBg,
      textColor: COLORS.headerText,
      fontStyle: "bold",
      fontSize: 7.2,
      valign: "middle",
    },
    alternateRowStyles: {
      fillColor: COLORS.zebraBg,
    },
    columnStyles: {
      0: { cellWidth: 18 },
      1: { cellWidth: 58 },
      2: { cellWidth: 15, halign: "right" },
      3: { cellWidth: 25, halign: "right" },
      4: { cellWidth: 29, halign: "right" },
      5: { cellWidth: 34 },
      6: { cellWidth: 49 },
      7: { cellWidth: 49 },
    },
  });

  return {
    nextY: getAfterTableY(doc, tableStartY + 12) + 4,
    totalSugerido,
  };
}

function drawFinancialSummary(
  doc: jsPDF,
  autoTable: AutoTableFn,
  summary: {
    totalVigenteLinhasAtuais: number;
    totalPropostoLinhasAtuais: number;
    totalInclusoesRegular: number;
    totalInclusoesInvestimento: number;
    totalGeralProposto: number;
  },
  startY: number
): number {
  const tableStartY = drawSectionBanner(
    doc,
    "Quadro Resumo Financeiro da Unidade",
    startY
  );

  autoTable(doc, {
    startY: tableStartY,
    margin: {
      left: PAGE_MARGIN_X,
      right: PAGE_MARGIN_X,
      top: PAGE_MARGIN_TOP,
      bottom: PAGE_MARGIN_BOTTOM,
    },
    theme: "grid",
    head: [
      [
        "Total Vigente Linhas Atuais",
        "Total Proposto Linhas Atuais",
        "Total Inclusões Regular",
        "Total Inclusões Investimento",
        "Total Geral Proposto",
      ],
    ],
    body: [
      [
        {
          content: formatCurrencyBRL(summary.totalVigenteLinhasAtuais),
          styles: { halign: "right", fontStyle: "bold" },
        },
        {
          content: formatCurrencyBRL(summary.totalPropostoLinhasAtuais),
          styles: { halign: "right", fontStyle: "bold" },
        },
        {
          content: formatCurrencyBRL(summary.totalInclusoesRegular),
          styles: { halign: "right", fontStyle: "bold" },
        },
        {
          content: formatCurrencyBRL(summary.totalInclusoesInvestimento),
          styles: { halign: "right", fontStyle: "bold" },
        },
        {
          content: formatCurrencyBRL(summary.totalGeralProposto),
          styles: {
            halign: "right",
            fontStyle: "bold",
            fillColor: COLORS.subtotalBg,
            textColor: COLORS.headerBg,
          },
        },
      ],
    ],
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 2.2,
      lineColor: COLORS.border,
      lineWidth: 0.25,
      textColor: COLORS.bodyText,
    },
    headStyles: {
      fillColor: COLORS.headerBg,
      textColor: COLORS.headerText,
      fontStyle: "bold",
      fontSize: 7.5,
      halign: "right",
    },
    columnStyles: {
      0: { cellWidth: 55.4 },
      1: { cellWidth: 55.4 },
      2: { cellWidth: 55.4 },
      3: { cellWidth: 55.4 },
      4: { cellWidth: 55.4 },
    },
  });

  return getAfterTableY(doc, tableStartY + 14);
}

function drawPageFooters(doc: jsPDF, revisao: PdfRevisaoInput, generatedAt: string): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const lineY = pageHeight - 10;
  const textY = pageHeight - 5.5;

  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.line(PAGE_MARGIN_X, lineY, pageWidth - PAGE_MARGIN_X, lineY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.mutedText);
    doc.text(
      `Gerado em ${generatedAt}  •  ${revisao.tituloReferencia}`,
      PAGE_MARGIN_X,
      textY
    );
    doc.text(
      `Página ${page} de ${totalPages}`,
      pageWidth - PAGE_MARGIN_X,
      textY,
      { align: "right" }
    );
  }
}

/**
 * Generates and downloads an institutional A4 landscape PDF for a PDT revision,
 * grouped by health unit and ordered into existing lines, regular inclusions,
 * investment inclusions, and unit financial summary.
 */
export async function generateRevisaoPdf({
  revisao,
  itens,
  unidadeFiltroId,
}: GenerateRevisaoPdfParams): Promise<void> {
  const [{ jsPDF: JsPDFCtor }, { default: autoTableFn }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const filteredItens =
    unidadeFiltroId && unidadeFiltroId !== "TODAS"
      ? itens.filter((item) => item.unidadeId === unidadeFiltroId)
      : itens;

  const unitGroupsMap = new Map<
    string,
    {
      unidade: PdfItemRevisaoInput["unidade"];
      itens: PdfItemRevisaoInput[];
    }
  >();

  for (const item of filteredItens) {
    const existing = unitGroupsMap.get(item.unidadeId);
    if (existing) {
      existing.itens.push(item);
    } else {
      unitGroupsMap.set(item.unidadeId, {
        unidade: item.unidade,
        itens: [item],
      });
    }
  }

  const unitGroups = Array.from(unitGroupsMap.values()).sort((a, b) =>
    a.unidade.nome.localeCompare(b.unidade.nome, "pt-BR", { sensitivity: "base" })
  );

  const doc = new JsPDFCtor({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const generatedAt = formatDateTimeBR(new Date());

  if (unitGroups.length === 0) {
    let cursorY = drawUnitInstitutionalHeader(
      doc,
      autoTableFn,
      revisao,
      "Sem itens registrados para o filtro selecionado"
    );
    cursorY = drawSectionBanner(doc, "Itens da Revisão", cursorY);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.mutedText);
    doc.text(
      "Nenhum item encontrado para gerar as tabelas desta revisão.",
      PAGE_MARGIN_X,
      cursorY + 5
    );

    drawPageFooters(doc, revisao, generatedAt);
    doc.save(buildPdfFilename(revisao, null));
    return;
  }

  unitGroups.forEach((group, index) => {
    if (index > 0) {
      doc.addPage();
    }

    let cursorY = drawUnitInstitutionalHeader(
      doc,
      autoTableFn,
      revisao,
      group.unidade.nome,
      group.unidade.aditivoAtual,
      group.unidade.vigenciaContratoGestao
    );

    const linhasAtuais = group.itens.filter(
      (item) => item.origemItem === "LINHA_ATUAL"
    );
    const inclusoesRegular = group.itens.filter(
      (item) =>
        item.origemItem === "SUGESTAO_INCLUSAO" && item.custeio === "REGULAR"
    );
    const inclusoesInvestimento = group.itens.filter(
      (item) =>
        item.origemItem === "SUGESTAO_INCLUSAO" && item.custeio === "INVESTIMENTO"
    );

    const bloco1 = drawBlocoLinhasAtuais(doc, autoTableFn, linhasAtuais, cursorY);
    cursorY = bloco1.nextY;

    const bloco2 = drawBlocoSugestoesInclusao(
      doc,
      autoTableFn,
      "Bloco 2 — Sugestões de Inclusão — Custeio Regular (Valor Mensal)",
      "Subtotal — Sugestões de Inclusão (Custeio Regular)",
      "Nenhuma sugestão de inclusão de Custeio Regular registrada para esta unidade.",
      inclusoesRegular,
      cursorY
    );
    cursorY = bloco2.nextY;

    const bloco3 = drawBlocoSugestoesInclusao(
      doc,
      autoTableFn,
      "Bloco 3 — Sugestões de Inclusão — Investimento (Valor Único)",
      "Subtotal — Sugestões de Inclusão (Investimento)",
      "Nenhuma sugestão de inclusão de Investimento registrada para esta unidade.",
      inclusoesInvestimento,
      cursorY
    );
    cursorY = bloco3.nextY;

    const totalGeralProposto = roundCurrency(
      bloco1.totalProposto + bloco2.totalSugerido + bloco3.totalSugerido
    );

    drawFinancialSummary(
      doc,
      autoTableFn,
      {
        totalVigenteLinhasAtuais: bloco1.totalVigente,
        totalPropostoLinhasAtuais: bloco1.totalProposto,
        totalInclusoesRegular: bloco2.totalSugerido,
        totalInclusoesInvestimento: bloco3.totalSugerido,
        totalGeralProposto,
      },
      cursorY
    );
  });

  drawPageFooters(doc, revisao, generatedAt);

  const singleUnitName =
    unidadeFiltroId && unidadeFiltroId !== "TODAS" && unitGroups.length === 1
      ? unitGroups[0].unidade.nome
      : unitGroups.length === 1
        ? unitGroups[0].unidade.nome
        : null;
  doc.save(buildPdfFilename(revisao, singleUnitName));
}

function getEffectiveReturnedValueForPdf(item: PdfItemRevisaoInput): number {
  if (item.resultadoRetorno === "NEGADO") {
    return item.origemItem === "LINHA_ATUAL"
      ? roundCurrency(item.valorVigente ?? 0)
      : 0;
  }
  return roundCurrency(item.valorAprovado ?? 0);
}

/**
 * Generates and downloads a PDF containing only items with APROVADO_PARCIAL or NEGADO
 * return outcomes, keeping the same institutional header per unit.
 */
export async function generateRetornoParcialNegadoPdf({
  revisao,
  itens,
  unidadeFiltroId,
}: GenerateRevisaoPdfParams): Promise<void> {
  const [{ jsPDF: JsPDFCtor }, { default: autoTableFn }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const scopedByUnit =
    unidadeFiltroId && unidadeFiltroId !== "TODAS"
      ? itens.filter((item) => item.unidadeId === unidadeFiltroId)
      : itens;

  const filteredItens = scopedByUnit.filter(
    (item) =>
      item.resultadoRetorno === "APROVADO_PARCIAL" ||
      item.resultadoRetorno === "NEGADO"
  );

  const unitGroupsMap = new Map<
    string,
    {
      unidade: PdfItemRevisaoInput["unidade"];
      itens: PdfItemRevisaoInput[];
    }
  >();

  for (const item of filteredItens) {
    const existing = unitGroupsMap.get(item.unidadeId);
    if (existing) {
      existing.itens.push(item);
    } else {
      unitGroupsMap.set(item.unidadeId, {
        unidade: item.unidade,
        itens: [item],
      });
    }
  }

  const unitGroups = Array.from(unitGroupsMap.values()).sort((a, b) =>
    a.unidade.nome.localeCompare(b.unidade.nome, "pt-BR", { sensitivity: "base" })
  );

  const doc = new JsPDFCtor({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const generatedAt = formatDateTimeBR(new Date());
  const bannerTitle = "REVISÃO DE PDT — ITENS COM RETORNO PARCIAL E NEGADO";

  if (unitGroups.length === 0) {
    let cursorY = drawUnitInstitutionalHeader(
      doc,
      autoTableFn,
      revisao,
      "Sem itens com retorno parcial ou negado para o filtro selecionado",
      undefined,
      undefined,
      bannerTitle
    );
    cursorY = drawSectionBanner(
      doc,
      "Itens com Retorno Parcial ou Negado",
      cursorY
    );
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.mutedText);
    doc.text(
      "Nenhum item com retorno parcial ou negado encontrado para esta seleção.",
      PAGE_MARGIN_X,
      cursorY + 5
    );

    drawPageFooters(doc, revisao, generatedAt);
    doc.save(buildPdfFilename(revisao, null, "retorno-parcial-negado"));
    return;
  }

  unitGroups.forEach((group, index) => {
    if (index > 0) {
      doc.addPage();
    }

    const cursorY = drawUnitInstitutionalHeader(
      doc,
      autoTableFn,
      revisao,
      group.unidade.nome,
      group.unidade.aditivoAtual,
      group.unidade.vigenciaContratoGestao,
      bannerTitle
    );

    const tableStartY = drawSectionBanner(
      doc,
      `Itens com Retorno Parcial e Negado (${group.itens.length} ${group.itens.length === 1 ? "item" : "itens"})`,
      cursorY
    );

    const sorted = [...group.itens].sort((a, b) => {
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

    let totalProposto = 0;
    let totalRetornado = 0;

    const body: RowInput[] = sorted.map((item) => {
      const valorProposto = roundCurrency(item.valorProposto ?? 0);
      const valorRetornado = getEffectiveReturnedValueForPdf(item);
      totalProposto += valorProposto;
      totalRetornado += valorRetornado;

      const nameParts = [
        item.codigoItem?.trim() ? `[${item.codigoItem.trim()}] ${item.descricao}` : item.descricao,
      ];
      if (item.novaNomenclatura?.trim()) {
        nameParts.push(`Nova nomenclatura: ${item.novaNomenclatura.trim()}`);
      }
      if (item.notaQuestionamento?.trim()) {
        nameParts.push(`Nota: ${item.notaQuestionamento.trim()}`);
      }

      const retornoLabel = getEnumLabel(
        RESULTADO_RETORNO_LABELS,
        item.resultadoRetorno,
        item.resultadoRetorno
      );
      const custeioLabel =
        item.custeio === "INVESTIMENTO" ? "Investimento" : "Regular";
      const valorRetornadoText =
        item.resultadoRetorno === "NEGADO" && item.origemItem === "LINHA_ATUAL"
          ? `${formatCurrencyBRL(valorRetornado)}\n(Mantido vigente)`
          : formatCurrencyBRL(valorRetornado);

      return [
        nameParts.join("\n"),
        custeioLabel,
        item.valorProposto !== null && item.valorProposto !== undefined
          ? formatCurrencyBRL(valorProposto)
          : "—",
        retornoLabel,
        valorRetornadoText,
      ];
    });

    totalProposto = roundCurrency(totalProposto);
    totalRetornado = roundCurrency(totalRetornado);

    body.push([
      {
        colSpan: 2,
        content: "Subtotal da Unidade",
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
      {
        content: formatCurrencyBRL(totalProposto),
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
      {
        content: "",
        styles: {
          fillColor: COLORS.subtotalBg,
        },
      },
      {
        content: formatCurrencyBRL(totalRetornado),
        styles: {
          halign: "right",
          fontStyle: "bold",
          fillColor: COLORS.subtotalBg,
          textColor: COLORS.sectionText,
        },
      },
    ]);

    autoTableFn(doc, {
      startY: tableStartY,
      margin: {
        left: PAGE_MARGIN_X,
        right: PAGE_MARGIN_X,
        top: PAGE_MARGIN_TOP,
        bottom: PAGE_MARGIN_BOTTOM,
      },
      theme: "grid",
      showHead: "everyPage",
      head: [
        [
          "Linha / Descrição",
          "Custeio",
          "Valor Proposto",
          "Retorno",
          "Valor Retornado",
        ],
      ],
      body,
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 2,
        lineColor: COLORS.border,
        lineWidth: 0.2,
        textColor: COLORS.bodyText,
        overflow: "linebreak",
        valign: "top",
      },
      headStyles: {
        fillColor: COLORS.headerBg,
        textColor: COLORS.headerText,
        fontStyle: "bold",
        fontSize: 8,
        valign: "middle",
      },
      alternateRowStyles: {
        fillColor: COLORS.zebraBg,
      },
      columnStyles: {
        0: { cellWidth: 135 },
        1: { cellWidth: 32 },
        2: { cellWidth: 36, halign: "right" },
        3: { cellWidth: 36 },
        4: { cellWidth: 38, halign: "right" },
      },
    });
  });

  drawPageFooters(doc, revisao, generatedAt);

  const singleUnitName =
    unidadeFiltroId && unidadeFiltroId !== "TODAS" && unitGroups.length === 1
      ? unitGroups[0].unidade.nome
      : unitGroups.length === 1
        ? unitGroups[0].unidade.nome
        : null;
  doc.save(buildPdfFilename(revisao, singleUnitName, "retorno-parcial-negado"));
}
