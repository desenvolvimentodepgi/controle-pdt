import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { fiscalInputSchema, formatarUnidadeFiscal } from "@/lib/contratos/fiscais";
import { prisma } from "@/lib/prisma";
import { parseJsonBody } from "../../auth/_session";
import { autorizarContratos, erroContratos } from "../../contratos/_helpers";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const { errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;

  const { id } = await params;
  const body = await parseJsonBody(request);
  const parsed = fiscalInputSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Confira os dados informados para o fiscal.", campos: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.fiscal.findFirst({
      where: { id, archivedAt: null },
      select: { id: true, sedeEmserh: true, unidadeId: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Fiscal não encontrado." }, { status: 404 });
    }

    const data = parsed.data;
    const nextSede = data.sedeEmserh !== undefined ? data.sedeEmserh : existing.sedeEmserh;
    const nextUnidadeId =
      nextSede
        ? null
        : data.unidadeId !== undefined
          ? data.unidadeId
          : existing.unidadeId;

    if (!nextSede && !nextUnidadeId) {
      return NextResponse.json(
        { error: "Selecione uma Unidade ou marque Sede EMSERH." },
        { status: 400 }
      );
    }

    if (!nextSede && nextUnidadeId) {
      const unidade = await prisma.unidade.findFirst({
        where: { id: nextUnidadeId, ativa: true, archivedAt: null },
        select: { id: true },
      });
      if (!unidade) {
        return NextResponse.json(
          { error: "Unidade selecionada não encontrada ou inativa." },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.fiscal.update({
      where: { id },
      data: {
        ...(data.nomeCompleto !== undefined ? { nomeCompleto: data.nomeCompleto } : {}),
        ...(data.matricula !== undefined ? { matricula: data.matricula } : {}),
        ...(data.cargo !== undefined ? { cargo: data.cargo } : {}),
        ...(data.sedeEmserh !== undefined ? { sedeEmserh: data.sedeEmserh } : {}),
        unidadeId: nextUnidadeId,
        setorSede: nextSede ? (data.setorSede !== undefined ? data.setorSede : undefined) : null,
        ...(data.ativo !== undefined ? { ativo: data.ativo } : {}),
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

    return NextResponse.json({
      fiscal: {
        id: updated.id,
        nomeCompleto: updated.nomeCompleto,
        matricula: updated.matricula,
        cargo: updated.cargo,
        unidadeId: updated.unidadeId,
        unidadeNome: formatarUnidadeFiscal(updated),
        sedeEmserh: updated.sedeEmserh,
        setorSede: updated.setorSede,
        ativo: updated.ativo,
        totalContratos: updated._count.contratos,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "Já existe outro fiscal cadastrado com esta matrícula." },
        { status: 409 }
      );
    }
    return erroContratos(error);
  }
}
