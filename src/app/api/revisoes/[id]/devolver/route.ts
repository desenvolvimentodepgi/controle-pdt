import { NextResponse } from "next/server";
import { canPostLockCorrectOrReturn } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PostLockActionSchema } from "@/types/domain";
import {
  readJsonBody,
  recordAuditLog,
  requireAuthenticatedUser,
} from "../../_helpers";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  if (user.role !== "ANALISTA") {
    return NextResponse.json(
      {
        error:
          "Acesso restrito: apenas o Analista Administrativo pode devolver uma revisão travada para o setor.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.revisaoPdt.findFirst({
    where: { id, archivedAt: null },
  });

  if (!existing) {
    return NextResponse.json({ error: "Revisão não encontrada." }, { status: 404 });
  }

  if (
    existing.statusRevisao !== "AGUARDANDO_RESPOSTA" &&
    existing.statusRevisao !== "EM_COMPARACAO"
  ) {
    return NextResponse.json(
      {
        error:
          "Só é possível devolver para o setor revisões que estejam Aguardando Resposta ou Em Comparação.",
      },
      { status: 409 }
    );
  }

  if (!canPostLockCorrectOrReturn(user, existing.statusRevisao)) {
    return NextResponse.json(
      { error: "Operação não permitida para o status atual da revisão." },
      { status: 403 }
    );
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = PostLockActionSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Motivo obrigatório.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { motivo } = parsed.data;

  const updated = await prisma.$transaction(async (tx) => {
    const revisao = await tx.revisaoPdt.update({
      where: { id },
      data: {
        statusRevisao: "DEVOLVIDA_SETOR",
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
      action: "RETURN_TO_SECTOR",
      motivo,
      user,
      before: { statusRevisao: existing.statusRevisao },
      after: { statusRevisao: revisao.statusRevisao },
    });

    return revisao;
  });

  return NextResponse.json({ revisao: updated });
}
