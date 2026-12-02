import { NextResponse } from "next/server";
import {
  CUSTEIO_LABELS,
  formatDateBR,
  getEnumLabel,
  roundCurrency,
  STATUS_CONTRATO_LABELS,
  TIPO_CONTRATO_LABELS,
} from "@/lib/format";
import { canManageBackups } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "../../auth/_session";
import { compareLinhas } from "../../unidades/_helpers";

function escapeCsvCell(value: string | null | undefined): string {
  const text = value ?? "";
  if (
    text.includes(";") ||
    text.includes('"') ||
    text.includes("\n") ||
    text.includes("\r")
  ) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageBackups(auth.user)) {
    return NextResponse.json(
      { error: "Acesso restrito ao Analista Administrativo." },
      { status: 403 }
    );
  }

  const unidades = await prisma.unidade.findMany({
    where: { ativa: true, archivedAt: null },
    include: {
      linhas: {
        where: { ativa: true, archivedAt: null },
      },
    },
  });

  unidades.sort((a, b) => {
    const ctCmp = a.contratoGestao.localeCompare(b.contratoGestao, "pt-BR");
    if (ctCmp !== 0) return ctCmp;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });

  const headers = [
    "CT Gestão",
    "Aditivo",
    "Vigência",
    "Unidade",
    "Categoria",
    "Código",
    "Área",
    "Descrição",
    "Custeio",
    "Valor Atual",
    "Status Contrato",
    "Tipo Contrato",
    "SEI Contratação",
    "Fornecedor",
    "Observação",
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(";")];

  for (const unidade of unidades) {
    const vigenciaStr = formatDateBR(unidade.vigenciaContratoGestao, "");
    const linhasOrdenadas = [...unidade.linhas].sort(compareLinhas);

    if (linhasOrdenadas.length === 0) {
      rows.push(
        [
          unidade.contratoGestao,
          unidade.aditivoAtual,
          vigenciaStr,
          unidade.nome,
          unidade.categoria,
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
        ]
          .map(escapeCsvCell)
          .join(";")
      );
      continue;
    }

    for (const linha of linhasOrdenadas) {
      const valorFormatted = roundCurrency(linha.valorAtual)
        .toFixed(2)
        .replace(".", ",");

      rows.push(
        [
          unidade.contratoGestao,
          unidade.aditivoAtual,
          vigenciaStr,
          unidade.nome,
          unidade.categoria,
          linha.codigoLinha ?? "",
          linha.area ?? "",
          linha.descricao,
          getEnumLabel(CUSTEIO_LABELS, linha.custeio, linha.custeio),
          valorFormatted,
          getEnumLabel(STATUS_CONTRATO_LABELS, linha.statusContratoAtual, ""),
          getEnumLabel(TIPO_CONTRATO_LABELS, linha.tipoContratoAtual, ""),
          linha.processoSeiContratacao ?? "",
          linha.fornecedorNome ?? "",
          linha.observacao ?? "",
        ]
          .map(escapeCsvCell)
          .join(";")
      );
    }
  }

  const csvPayload = `\uFEFF${rows.join("\r\n")}`;
  const bytes = new TextEncoder().encode(csvPayload);

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="plano-trabalho-pdt-vigente.csv"',
      "Cache-Control": "no-store",
    },
  });
}
