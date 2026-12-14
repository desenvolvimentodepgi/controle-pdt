import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, revisaoTag } from "@/lib/cache-tags";
import { getRevisaoDetalheData } from "@/lib/data/revisoes";
import {
  canEditOpenRevision,
  canEditRevisionHeader,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { UpdateRevisaoSchema } from "@/types/domain";
import {
  parseRevisaoDateUpdates,
  readJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
} from "../_helpers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const data = await getRevisaoDetalheData(auth.user, id);

  if (!data) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  return NextResponse.json(data);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { id } = await context.params;
  const existing = await prisma.revisaoPdt.findFirst({
    where: { id, archivedAt: null },
  });

  if (!existing) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  if (!canEditOpenRevision(user, existing.statusRevisao)) {
    return NextResponse.json(
      { error: "Revisão travada. Somente o Analista pode corrigir ou devolver após o envio." },
      { status: 409 }
    );
  }

  if (!canEditRevisionHeader(user, existing.statusRevisao)) {
    return NextResponse.json(
      {
        error:
          "Acesso restrito: apenas Analista ou Diretor podem editar o cabeçalho da revisão.",
      },
      { status: 403 }
    );
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = UpdateRevisaoSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Dados inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const dateParseResult = parseRevisaoDateUpdates(data);
  if (dateParseResult.error) {
    return NextResponse.json({ error: dateParseResult.error }, { status: 400 });
  }

  const updateData: {
    tituloReferencia?: string;
    processoSei?: string;
    contratoGestao?: string;
    aditivoAlvo?: string;
    tipoCusteio?: string | null;
    observacaoGeral?: string | null;
    dataChegada?: Date | null;
    dataEnvio?: Date | null;
    prazoRespostaSei?: Date | null;
    dataEnvioCorrecao?: Date | null;
    dataRetornoCorrecao?: Date | null;
    dataEnvioGcg?: Date | null;
    dataRetorno?: Date | null;
  } = {
    ...dateParseResult.updates,
  };

  if (data.tituloReferencia !== undefined) updateData.tituloReferencia = data.tituloReferencia;
  if (data.processoSei !== undefined) updateData.processoSei = data.processoSei;
  if (data.contratoGestao !== undefined) updateData.contratoGestao = data.contratoGestao;
  if (data.aditivoAlvo !== undefined) updateData.aditivoAlvo = data.aditivoAlvo;
  if (data.tipoCusteio !== undefined) updateData.tipoCusteio = data.tipoCusteio;
  if (data.observacaoGeral !== undefined) updateData.observacaoGeral = data.observacaoGeral;

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json(
      { error: "Nenhum campo válido enviado para atualização." },
      { status: 400 }
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const revisao = await tx.revisaoPdt.update({
      where: { id },
      data: updateData,
      include: {
        criadoPor: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    await recordAuditLog(tx, {
      entityType: "REVISAO_PDT",
      entityId: id,
      revisaoId: id,
      action: "UPDATE",
      user,
      before: existing,
      after: revisao,
    });

    return revisao;
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json({ revisao: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { id } = await context.params;
  const existing = await prisma.revisaoPdt.findFirst({
    where: { id, archivedAt: null },
  });

  if (!existing) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  const canArchive =
    existing.statusRevisao === "EM_ELABORACAO" || user.role === "ANALISTA";

  if (!canArchive) {
    return NextResponse.json(
      {
        error:
          "Apenas revisões em elaboração podem ser arquivadas por este perfil. Solicite ao Analista.",
      },
      { status: 409 }
    );
  }

  const archivedAt = new Date();
  await prisma.$transaction(async (tx) => {
    const archived = await tx.revisaoPdt.update({
      where: { id },
      data: { archivedAt },
    });

    await recordAuditLog(tx, {
      entityType: "REVISAO_PDT",
      entityId: id,
      revisaoId: id,
      action: "ARCHIVE",
      user,
      before: existing,
      after: archived,
    });
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json({ ok: true, id, archivedAt });
}
