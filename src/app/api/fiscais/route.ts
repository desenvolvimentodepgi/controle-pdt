import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { listarFiscais } from "@/lib/contratos/consultas";
import {
  fiscalInputSchema,
  formatarUnidadeFiscal,
} from "@/lib/contratos/fiscais";
import { prisma } from "@/lib/prisma";
import { parseJsonBody } from "../auth/_session";
import { autorizarContratos, erroContratos } from "../contratos/_helpers";

export async function GET(request: Request) {
  const { errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const incluirInativos = searchParams.get("incluirInativos") === "1";

  try {
    const rows = await listarFiscais(incluirInativos);
    return NextResponse.json({ rows });
  } catch (error) {
    return erroContratos(error);
  }
}

export async function POST(request: Request) {
  const { errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;

  const parsed = fiscalInputSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Confira os campos do cadastro de fiscal.", campos: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (!data.sedeEmserh && !data.unidadeId) {
    return NextResponse.json(
      { error: "Selecione uma Unidade ou marque Sede EMSERH." },
      { status: 400 }
    );
  }

  try {
    if (!data.sedeEmserh && data.unidadeId) {
      const unidade = await prisma.unidade.findFirst({
        where: { id: data.unidadeId, ativa: true, archivedAt: null },
        select: { id: true },
      });
      if (!unidade) {
        return NextResponse.json(
          { error: "Unidade selecionada não encontrada ou inativa." },
          { status: 400 }
        );
      }
    }

    const created = await prisma.fiscal.create({
      data: {
        nomeCompleto: data.nomeCompleto,
        matricula: data.matricula,
        cargo: data.cargo,
        sedeEmserh: data.sedeEmserh,
        unidadeId: data.sedeEmserh ? null : data.unidadeId ?? null,
        setorSede: data.sedeEmserh ? data.setorSede ?? null : null,
        ativo: true,
      },
      select: {
        id: true,
        nomeCompleto: true,
        matricula: true,
        cargo: true,
        unidadeId: true,
        sedeEmserh: true,
        setorSede: true,
        ativo: true,
        createdAt: true,
        unidade: { select: { nome: true } },
        _count: { select: { contratos: true } },
      },
    });

    invalidateCacheTags(CACHE_TAGS.FISCAIS, CACHE_TAGS.CONTRATOS);

    return NextResponse.json(
      {
        fiscal: {
          id: created.id,
          nomeCompleto: created.nomeCompleto,
          matricula: created.matricula,
          cargo: created.cargo,
          unidadeId: created.unidadeId,
          unidadeNome: formatarUnidadeFiscal(created),
          sedeEmserh: created.sedeEmserh,
          setorSede: created.setorSede,
          ativo: created.ativo,
          totalContratos: created._count.contratos,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "Já existe um fiscal cadastrado com esta matrícula." },
        { status: 409 }
      );
    }
    return erroContratos(error);
  }
}
