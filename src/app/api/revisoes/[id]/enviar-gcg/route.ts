import { NextResponse } from "next/server";
import { z } from "zod";
import { CACHE_TAGS, invalidateCacheTags, revisaoTag } from "@/lib/cache-tags";
import { canSendToGcg } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  parseOptionalDateInput,
  readOptionalJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
} from "../../_helpers";

const EnviarGcgSchema = z.object({
  dataEnvioGcg: z.union([z.string(), z.date()]).nullable().optional(),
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

  if (existing.statusRevisao !== "AGUARDANDO_RESPOSTA") {
    return NextResponse.json(
      {
        error:
          "A revisão precisa estar com status Aguardando Resposta para registrar o envio para a GCG.",
      },
      { status: 409 }
    );
  }

  if (existing.dataEnvioGcg !== null) {
    return NextResponse.json(
      { error: "O envio desta revisão para a GCG já foi registrado." },
      { status: 409 }
    );
  }

  if (!canSendToGcg(user, existing.statusRevisao, existing.dataEnvioGcg)) {
    return NextResponse.json(
      { error: "Apenas o Analista ou Diretor podem registrar o envio para a GCG." },
      { status: 403 }
    );
  }

  const bodyResult = await readOptionalJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = EnviarGcgSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data de envio para GCG inválida.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const dateResult = parseOptionalDateInput(
    parsed.data.dataEnvioGcg,
    "Data de envio para GCG"
  );
  if (dateResult.error) {
    return NextResponse.json({ error: dateResult.error }, { status: 400 });
  }

  const dataEnvioGcg = dateResult.date ?? new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const revisao = await tx.revisaoPdt.update({
      where: { id },
      data: {
        dataEnvioGcg,
      },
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
      action: "SEND_TO_GCG",
      user,
      before: {
        dataEnvioGcg: existing.dataEnvioGcg,
      },
      after: {
        dataEnvioGcg: revisao.dataEnvioGcg,
      },
    });

    return revisao;
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json({ revisao: updated });
}
