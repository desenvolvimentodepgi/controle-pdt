import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, unidadeTag } from "@/lib/cache-tags";
import { roundCurrency } from "@/lib/format";
import { canCreateEditLinhaFull } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { CreateManualLinhaPdtSchema } from "@/types/domain";
import { parseJsonBody, requireActiveUser } from "../../../auth/_session";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canCreateEditLinhaFull(auth.user)) {
    return NextResponse.json(
      { error: "Você não tem permissão para incluir linhas no PDT." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const unidade = await prisma.unidade.findUnique({
    where: { id },
    select: { id: true, ativa: true, archivedAt: true },
  });

  if (!unidade) {
    return NextResponse.json(
      { error: "Unidade não encontrada." },
      { status: 404 }
    );
  }

  if (!unidade.ativa || unidade.archivedAt !== null) {
    return NextResponse.json(
      { error: "Não é possível incluir linhas em uma unidade arquivada." },
      { status: 400 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Corpo da requisição JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = CreateManualLinhaPdtSchema.safeParse({
    ...(body as Record<string, unknown>),
    unidadeId: id,
  });

  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados da linha inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const valorAtual = roundCurrency(parsed.data.valorAtual);

  const created = await prisma.$transaction(async (tx) => {
    const linha = await tx.linhaPdt.create({
      data: {
        unidadeId: id,
        codigoLinha: parsed.data.codigoLinha ?? null,
        area: parsed.data.area ?? null,
        descricao: parsed.data.descricao,
        custeio: parsed.data.custeio,
        valorAtual,
        statusContratoAtual: parsed.data.statusContratoAtual ?? null,
        tipoContratoAtual: parsed.data.tipoContratoAtual ?? null,
        processoSeiContratacao: parsed.data.processoSeiContratacao ?? null,
        fornecedorNome: parsed.data.fornecedorNome ?? null,
        observacao: parsed.data.observacao ?? null,
        ativa: parsed.data.ativa,
        archivedAt: parsed.data.ativa ? null : new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        entityType: "LINHA_PDT",
        entityId: linha.id,
        unidadeId: id,
        action: "CREATE",
        motivo: parsed.data.motivoInclusao,
        afterJson: JSON.stringify(linha),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return linha;
  });

  invalidateCacheTags(CACHE_TAGS.LINHAS, CACHE_TAGS.UNIDADES, unidadeTag(id));

  return NextResponse.json({ linha: created }, { status: 201 });
}
