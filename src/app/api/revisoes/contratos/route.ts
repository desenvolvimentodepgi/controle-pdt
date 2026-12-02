import { NextResponse } from "next/server";
import { roundCurrency } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "../_helpers";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const unidades = await prisma.unidade.findMany({
    where: {
      archivedAt: null,
      ativa: true,
    },
    orderBy: [{ contratoGestao: "asc" }, { nome: "asc" }],
    select: {
      id: true,
      nome: true,
      categoria: true,
      contratoGestao: true,
      aditivoAtual: true,
      vigenciaContratoGestao: true,
      _count: {
        select: {
          linhas: {
            where: { archivedAt: null, ativa: true },
          },
        },
      },
      linhas: {
        where: { archivedAt: null, ativa: true },
        orderBy: [{ codigoLinha: "asc" }, { descricao: "asc" }],
        select: {
          id: true,
          codigoLinha: true,
          area: true,
          descricao: true,
          custeio: true,
          valorAtual: true,
          observacao: true,
        },
      },
      fatosRelevantes: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          unidadeId: true,
          descricao: true,
          userId: true,
          userName: true,
          userRole: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  const gruposMap = new Map<
    string,
    {
      contratoGestao: string;
      totalUnidades: number;
      totalLinhasAtivas: number;
      valorTotalVigente: number;
      aditivosAtuaisSet: Set<string>;
      unidades: Array<{
        id: string;
        nome: string;
        categoria: string;
        contratoGestao: string;
        aditivoAtual: string;
        vigenciaContratoGestao: Date;
        _count: { linhas: number };
        totalLinhas: number;
        totalLinhasRegular: number;
        totalLinhasInvestimento: number;
        valorTotalVigente: number;
        fatosRelevantes: typeof unidades[number]["fatosRelevantes"];
        linhasComObservacao: Array<{
          id: string;
          codigoLinha: string | null;
          area: string | null;
          descricao: string;
          custeio: string;
          observacao: string;
        }>;
      }>;
    }
  >();

  for (const unidade of unidades) {
    let grupo = gruposMap.get(unidade.contratoGestao);
    if (!grupo) {
      grupo = {
        contratoGestao: unidade.contratoGestao,
        totalUnidades: 0,
        totalLinhasAtivas: 0,
        valorTotalVigente: 0,
        aditivosAtuaisSet: new Set<string>(),
        unidades: [],
      };
      gruposMap.set(unidade.contratoGestao, grupo);
    }

    let totalLinhasRegular = 0;
    let totalLinhasInvestimento = 0;
    let valorUnidade = 0;
    const linhasComObservacao: Array<{
      id: string;
      codigoLinha: string | null;
      area: string | null;
      descricao: string;
      custeio: string;
      observacao: string;
    }> = [];

    for (const linha of unidade.linhas) {
      valorUnidade += linha.valorAtual;
      if (linha.custeio === "INVESTIMENTO") {
        totalLinhasInvestimento += 1;
      } else {
        totalLinhasRegular += 1;
      }
      const obsTrimmed = linha.observacao?.trim();
      if (obsTrimmed) {
        linhasComObservacao.push({
          id: linha.id,
          codigoLinha: linha.codigoLinha,
          area: linha.area,
          descricao: linha.descricao,
          custeio: linha.custeio,
          observacao: obsTrimmed,
        });
      }
    }

    const totalLinhas = unidade._count.linhas;
    const valorUnidadeRounded = roundCurrency(valorUnidade);

    grupo.totalUnidades += 1;
    grupo.totalLinhasAtivas += totalLinhas;
    grupo.valorTotalVigente = roundCurrency(grupo.valorTotalVigente + valorUnidadeRounded);
    if (unidade.aditivoAtual) {
      grupo.aditivosAtuaisSet.add(unidade.aditivoAtual);
    }

    grupo.unidades.push({
      id: unidade.id,
      nome: unidade.nome,
      categoria: unidade.categoria,
      contratoGestao: unidade.contratoGestao,
      aditivoAtual: unidade.aditivoAtual,
      vigenciaContratoGestao: unidade.vigenciaContratoGestao,
      _count: { linhas: totalLinhas },
      totalLinhas,
      totalLinhasRegular,
      totalLinhasInvestimento,
      valorTotalVigente: valorUnidadeRounded,
      fatosRelevantes: unidade.fatosRelevantes,
      linhasComObservacao,
    });
  }

  const contratos = Array.from(gruposMap.values())
    .map((grupo) => ({
      contratoGestao: grupo.contratoGestao,
      totalUnidades: grupo.totalUnidades,
      totalLinhasAtivas: grupo.totalLinhasAtivas,
      valorTotalVigente: grupo.valorTotalVigente,
      aditivosAtuais: Array.from(grupo.aditivosAtuaisSet).sort((a, b) =>
        a.localeCompare(b, "pt-BR", { numeric: true })
      ),
      unidades: [...grupo.unidades].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    }))
    .sort((a, b) => a.contratoGestao.localeCompare(b.contratoGestao, "pt-BR", { numeric: true }));

  return NextResponse.json({ contratos });
}
