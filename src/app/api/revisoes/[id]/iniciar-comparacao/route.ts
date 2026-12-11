import { NextResponse } from "next/server";
import { z } from "zod";
import { CACHE_TAGS, invalidateCacheTags, revisaoTag } from "@/lib/cache-tags";
import { canRegisterReturn } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  parseOptionalDateInput,
  readOptionalJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
} from "../../_helpers";

const IniciarComparacaoSchema = z.object({
  dataRetorno: z.union([z.string(), z.date()]).nullable().optional(),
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
          "A revisão precisa estar com status Aguardando Resposta para iniciar a comparação.",
      },
      { status: 409 }
    );
  }

  if (!existing.dataEnvioGcg) {
    return NextResponse.json(
      {
        error:
          "Registre o envio para a GCG antes de iniciar a comparação do retorno.",
      },
      { status: 409 }
    );
  }

  if (!canRegisterReturn(user, existing.statusRevisao, existing.dataEnvioGcg)) {
    return NextResponse.json(
      { error: "Você não tem permissão para registrar retorno nesta revisão." },
      { status: 403 }
    );
  }

  const bodyResult = await readOptionalJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = IniciarComparacaoSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data de retorno inválida.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const dateResult = parseOptionalDateInput(parsed.data.dataRetorno, "Data de retorno");
  if (dateResult.error) {
    return NextResponse.json({ error: dateResult.error }, { status: 400 });
  }

  const dataRetorno = dateResult.date ?? new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const revisao = await tx.revisaoPdt.update({
      where: { id },
      data: {
        statusRevisao: "EM_COMPARACAO",
        dataRetorno,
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
      action: "REGISTER_RETURN",
      user,
      before: {
        statusRevisao: existing.statusRevisao,
        dataRetorno: existing.dataRetorno,
      },
      after: {
        statusRevisao: revisao.statusRevisao,
        dataRetorno: revisao.dataRetorno,
      },
    });

    return revisao;
  });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json({ revisao: updated });
}
