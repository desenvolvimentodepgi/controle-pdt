import type { jsPDF } from "jspdf";
import type { RowInput, UserOptions } from "jspdf-autotable";
import {
  formatCurrencyBRL,
  formatDateTimeBR,
  formatQuantityBR,
  roundCurrency,
} from "@/lib/format";
import type { ParetoLinhaDetalhe } from "@/components/dashboard-gerencial/types";

type AutoTableFn = (doc: jsPDF, options: UserOptions) => void;
type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY?: number;
  };
};
type RgbTuple = [number, number, number];

const COLORS = {
  headerBg: [15, 23, 42] as RgbTuple,
  headerText: [255, 255, 255] as RgbTuple,
  sectionBg: [226, 232, 240] as RgbTuple,
  sectionText: [15, 23, 42] as RgbTuple,
  zebraBg: [248, 250, 252] as RgbTuple,
  subtotalBg: [241, 245, 249] as RgbTuple,
  border: [203, 213, 225] as RgbTuple,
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
  return cleaned.slice(0, maxLength) || "pareto";
}

export interface GenerateParetoPdfParams {
  titulo: string;
  modoAgrupamento: "Por Grupo" | "Por Objeto" | "Por Serviço";
  subcategoria?: string;
  linhas: ParetoLinhaDetalhe[];
  valorTotalAnualizado: number;
  pctTotal: number;
}

export async function generateParetoDetalhePdf({
  titulo,
  modoAgrupamento,
  subcategoria,
  linhas,
  valorTotalAnualizado,
  pctTotal,
}: GenerateParetoPdfParams): Promise<void> {
  const [{ jsPDF: JsPDFCtor }, { default: autoTableFn }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new JsPDFCtor({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });
  const autoTable = autoTableFn as AutoTableFn;
  const contentWidth = doc.internal.pageSize.getWidth() - PAGE_MARGIN_X * 2;
  const generatedAt = formatDateTimeBR(new Date());

  // Header Banner
  const bannerHeight = 10;
  doc.setFillColor(...COLORS.headerBg);
  doc.rect(PAGE_MARGIN_X, PAGE_MARGIN_TOP, contentWidth, bannerHeight, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.headerText);
  doc.text(
    "CONCENTRAÇÃO DE GASTOS (CURVA DE PARETO) — UNIDADES",
    PAGE_MARGIN_X + 3,
    PAGE_MARGIN_TOP + 6.4
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(
    `Agrupamento: ${modoAgrupamento}`,
    PAGE_MARGIN_X + contentWidth - 3,
    PAGE_MARGIN_TOP + 6.4,
    { align: "right" }
  );

  const distinctUnidades = new Set(linhas.map((l) => l.unidadeId)).size;
  const totalMensalRegular = roundCurrency(
    linhas
      .filter((l) => l.custeio !== "INVESTIMENTO")
      .reduce((acc, l) => acc + l.valorTotal, 0)
  );
  const totalInvestimento = roundCurrency(
    linhas
      .filter((l) => l.custeio === "INVESTIMENTO")
      .reduce((acc, l) => acc + l.valorTotal, 0)
  );
  const linhasComContratado = linhas.filter((l) => l.valorTotalContratado !== null);
  const totalContratadoAnualizado = roundCurrency(
    linhasComContratado.reduce(
      (acc, l) =>
        acc +
        (l.custeio === "INVESTIMENTO"
          ? l.valorTotalContratado ?? 0
          : (l.valorTotalContratado ?? 0) * 12),
      0
    )
  );

  const metaBody: RowInput[] = [
    [
      {
        colSpan: 2,
        content: `Item / Linha de Gasto\n${titulo}${subcategoria ? ` (${subcategoria})` : ""}`,
        styles: { fontSize: 7.8, textColor: COLORS.bodyText, fillColor: COLORS.white },
      },
      {
        content: `Escopo\n${distinctUnidades} ${distinctUnidades === 1 ? "unidade" : "unidades"} · ${linhas.length} ${linhas.length === 1 ? "linha" : "linhas"}`,
        styles: { fontSize: 7.8, textColor: COLORS.bodyText, fillColor: COLORS.white },
      },
      {
        content: `Orçamento Anualizado\n${formatCurrencyBRL(valorTotalAnualizado)} (${pctTotal.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%)`,
        styles: { fontSize: 7.8, textColor: COLORS.bodyText, fillColor: COLORS.white, fontStyle: "bold" },
      },
    ],
  ];

  autoTable(doc, {
    startY: PAGE_MARGIN_TOP + bannerHeight + 1.5,
    margin: {
      left: PAGE_MARGIN_X,
      right: PAGE_MARGIN_X,
      top: PAGE_MARGIN_TOP,
      bottom: PAGE_MARGIN_BOTTOM,
    },
    theme: "grid",
    body: metaBody,
    styles: {
      font: "helvetica",
      fontSize: 7.8,
      cellPadding: 2,
      lineColor: COLORS.border,
      lineWidth: 0.25,
      overflow: "linebreak",
    },
    columnStyles: {
      0: { cellWidth: 75 },
      1: { cellWidth: 75 },
      2: { cellWidth: 60 },
      3: { cellWidth: 67 },
    },
  });

  const metaEndY =
    ((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? PAGE_MARGIN_TOP + 26) + 3.5;

  const showDescricaoColumn = modoAgrupamento !== "Por Serviço";

  const head = showDescricaoColumn
    ? [
        [
          "Unidade",
          "Serviço / Objeto",
          "Custeio",
          "Qtd.",
          "Valor Unit.",
          "Valor Total (PDT)",
          "Valor Total Contratado",
          "Status do Contrato",
          "Tipo de Contrato",
        ],
      ]
    : [
        [
          "Unidade",
          "Custeio",
          "Qtd.",
          "Valor Unit.",
          "Valor Total (PDT)",
          "Valor Total Contratado",
          "Status do Contrato",
          "Tipo de Contrato",
        ],
      ];

  const body: RowInput[] = linhas.map((linha) => {
    const custeioLabel = linha.custeio === "INVESTIMENTO" ? "Investimento" : "Regular";
    const periodo = linha.custeio === "INVESTIMENTO" ? "Invest." : "Mensal";
    const valorPdtLabel = `${formatCurrencyBRL(linha.valorTotal)}\n(${periodo})`;
    const valorContratadoLabel =
      linha.valorTotalContratado !== null
        ? `${formatCurrencyBRL(linha.valorTotalContratado)}${
            linha.diferencaContratado !== null
              ? `\n(${linha.diferencaContratado > 0 ? "+" : ""}${formatCurrencyBRL(linha.diferencaContratado)})`
              : ""
          }`
        : "—";
    if (showDescricaoColumn) {
      return [
        linha.unidadeNome,
        linha.descricao,
        custeioLabel,
        formatQuantityBR(linha.quantidade),
        formatCurrencyBRL(linha.valorUnitario),
        valorPdtLabel,
        valorContratadoLabel,
        linha.statusContratoLabel,
        linha.tipoContratoLabel,
      ];
    }
    return [
      linha.unidadeNome,
      custeioLabel,
      formatQuantityBR(linha.quantidade),
      formatCurrencyBRL(linha.valorUnitario),
      valorPdtLabel,
      valorContratadoLabel,
      linha.statusContratoLabel,
      linha.tipoContratoLabel,
    ];
  });

  const resumoParts: string[] = [];
  if (totalMensalRegular > 0) {
    resumoParts.push(`PDT Regular Mensal: ${formatCurrencyBRL(totalMensalRegular)}`);
  }
  if (totalInvestimento > 0) {
    resumoParts.push(`PDT Investimento: ${formatCurrencyBRL(totalInvestimento)}`);
  }
  resumoParts.push(`PDT Anualizado: ${formatCurrencyBRL(valorTotalAnualizado)}`);
  if (linhasComContratado.length > 0) {
    resumoParts.push(
      `Contratado Anualizado (${linhasComContratado.length} ${linhasComContratado.length === 1 ? "linha" : "linhas"}): ${formatCurrencyBRL(totalContratadoAnualizado)}`
    );
  }

  body.push([
    {
      colSpan: showDescricaoColumn ? 9 : 8,
      content: resumoParts.join("   |   "),
      styles: {
        halign: "right",
        fontStyle: "bold",
        fillColor: COLORS.subtotalBg,
        textColor: COLORS.sectionText,
        fontSize: 7.4,
      },
    },
  ]);

  autoTable(doc, {
    startY: metaEndY,
    margin: {
      left: PAGE_MARGIN_X,
      right: PAGE_MARGIN_X,
      top: PAGE_MARGIN_TOP,
      bottom: PAGE_MARGIN_BOTTOM,
    },
    theme: "grid",
    showHead: "everyPage",
    head,
    body,
    styles: {
      font: "helvetica",
      fontSize: 7.4,
      cellPadding: 1.8,
      lineColor: COLORS.border,
      lineWidth: 0.2,
      textColor: COLORS.bodyText,
      overflow: "linebreak",
      valign: "middle",
    },
    headStyles: {
      fillColor: COLORS.headerBg,
      textColor: COLORS.headerText,
      fontStyle: "bold",
      fontSize: 7.4,
    },
    alternateRowStyles: {
      fillColor: COLORS.zebraBg,
    },
    columnStyles: showDescricaoColumn
      ? {
          0: { cellWidth: 46 },
          1: { cellWidth: 50 },
          2: { cellWidth: 21 },
          3: { cellWidth: 16, halign: "right" },
          4: { cellWidth: 24, halign: "right" },
          5: { cellWidth: 29, halign: "right" },
          6: { cellWidth: 31, halign: "right" },
          7: { cellWidth: 33 },
          8: { cellWidth: 27 },
        }
      : {
          0: { cellWidth: 66 },
          1: { cellWidth: 24 },
          2: { cellWidth: 20, halign: "right" },
          3: { cellWidth: 29, halign: "right" },
          4: { cellWidth: 35, halign: "right" },
          5: { cellWidth: 37, halign: "right" },
          6: { cellWidth: 36 },
          7: { cellWidth: 30 },
        },
  });

  // Page footers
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
      `Gerado em ${generatedAt} (Horário de Brasília)  •  Curva de Pareto — ${titulo.slice(0, 70)}`,
      PAGE_MARGIN_X,
      textY
    );
    doc.text(`Página ${page} de ${totalPages}`, pageWidth - PAGE_MARGIN_X, textY, {
      align: "right",
    });
  }

  const filename = `pareto-unidades-${sanitizeFilenamePart(titulo, 50)}.pdf`;
  doc.save(filename);
}
