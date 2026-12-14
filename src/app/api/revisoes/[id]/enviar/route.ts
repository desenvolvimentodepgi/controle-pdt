import { NextResponse } from "next/server";
import { z } from "zod";
import { CACHE_TAGS, invalidateCacheTags, revisaoTag } from "@/lib/cache-tags";
import { canSubmitRevision } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  parseOptionalDateInput,
  readOptionalJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
} from "../../_helpers";

const EnviarRevisaoSchema = z.object({
  dataEnvio: z.union([z.string(), z.date()]).nullable().optional(),
});

export async function POST(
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

  if (!canSubmitRevision(user, existing.statusRevisao)) {
    return NextResponse.json(
      {
        error:
          "A revisão só pode ser finalizada e enviada quando estiver Em Elaboração ou Devolvida ao Setor.",
      },
      { status: 409 }
    );
  }

  const activeItemsCount = await prisma.itemRevisaoPdt.count({
    where: { revisaoId: id, archivedAt: null },
  });

  if (activeItemsCount === 0) {
    return NextResponse.json(
      { error: "Adicione pelo menos um item ativo antes de finalizar e enviar a revisão." },
      { status: 400 }
    );
  }

  const bodyResult = await readOptionalJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = EnviarRevisaoSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data de envio inválida.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const dateResult = parseOptionalDateInput(parsed.data.dataEnvio, "Data de envio");
  if (dateResult.error) {
    return NextResponse.json({ error: dateResult.error }, { status: 400 });
  }

  const submittedAt = dateResult.date ?? new Date();
  const isReturningFromSector = existing.statusRevisao === "DEVOLVIDA_SETOR";

  const updated = await prisma.$transaction(async (tx) => {
    const revisao = await tx.revisaoPdt.update({
      where: { id },
      data: isReturningFromSector
        ? {
            statusRevisao: "AGUARDANDO_RESPOSTA",
            dataRetornoCorrecao: submittedAt,
            ...(existing.dataEnvio === null ? { dataEnvio: submittedAt } : {}),
          }
        : {
            statusRevisao: "AGUARDANDO_RESPOSTA",
            dataEnvio: submittedAt,
          },
      include: {
        criadoPor: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    if (isReturningFromSector) {
      await tx.itemRevisaoPdt.updateMany({
        where: { revisaoId: id, archivedAt: null },
        data: {
          precisaCorrecao: false,
          motivoDevolucao: null,
        },
      });
    }

    await recordAuditLog(tx, {
      entityType: "REVISAO_PDT",
      entityId: id,
      revisaoId: id,
      action: "SUBMIT_REVISION",
      user,
      before: {
        statusRevisao: existing.statusRevisao,
        dataEnvio: existing.dataEnvio,
        dataRetornoCorrecao: existing.dataRetornoCorrecao,
      },
      after: {
        statusRevisao: revisao.statusRevisao,
        dataEnvio: revisao.dataEnvio,
        dataRetornoCorrecao: revisao.dataRetornoCorrecao,
        totalItens: activeItemsCount,
      },
    });

    return revisao;
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json({ revisao: updated });
}
