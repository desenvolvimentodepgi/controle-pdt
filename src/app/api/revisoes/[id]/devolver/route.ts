import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, revisaoTag } from "@/lib/cache-tags";
import { canPostLockReturnToSector } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { DevolverSetorSchema } from "@/types/domain";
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
          "Acesso restrito: apenas o Analista pode devolver uma revisão travada para o setor.",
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

  if (existing.dataEnvioGcg !== null) {
    return NextResponse.json(
      {
        error:
          "Esta revisão já foi enviada para a GCG e não pode mais ser devolvida ao setor.",
      },
      { status: 409 }
    );
  }

  if (!canPostLockReturnToSector(user, existing.statusRevisao, existing.dataEnvioGcg)) {
    return NextResponse.json(
      { error: "Operação não permitida para o status atual da revisão." },
      { status: 403 }
    );
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.errorResponse) return bodyResult.errorResponse;

  const parsed = DevolverSetorSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message ?? "Dados inválidos para devolução ao setor.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { itensDevolucao, motivoGeral } = parsed.data;
  const devolucaoMap = new Map<string, string>();
  for (const entry of itensDevolucao) {
    devolucaoMap.set(entry.itemId, entry.motivo);
  }
  const uniqueItemIds = Array.from(devolucaoMap.keys());

  const targetItems = await prisma.itemRevisaoPdt.findMany({
    where: {
      id: { in: uniqueItemIds },
      revisaoId: id,
      archivedAt: null,
    },
    select: {
      id: true,
      codigoItem: true,
      descricao: true,
    },
  });

  if (targetItems.length !== uniqueItemIds.length) {
    return NextResponse.json(
      {
        error:
          "Um ou mais itens selecionados não pertencem a esta revisão ou estão arquivados.",
      },
      { status: 400 }
    );
  }

  const itemById = new Map(targetItems.map((item) => [item.id, item]));
  const resumoItens = uniqueItemIds.map((itemId) => {
    const info = itemById.get(itemId)!;
    const motivoItem = devolucaoMap.get(itemId)!;
    const label = info.codigoItem ? `${info.codigoItem} - ${info.descricao}` : info.descricao;
    return `${label}: ${motivoItem}`;
  });

  const motivoResumo = [
    motivoGeral?.trim() ? `Observação geral: ${motivoGeral.trim()}` : null,
    `Itens devolvidos (${uniqueItemIds.length}): ${resumoItens.join(" | ")}`,
  ]
    .filter(Boolean)
    .join(" — ");

  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const revisao = await tx.revisaoPdt.update({
      where: { id },
      data: {
        statusRevisao: "DEVOLVIDA_SETOR",
        dataEnvioCorrecao: now,
      },
      include: {
        criadoPor: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    await tx.itemRevisaoPdt.updateMany({
      where: { revisaoId: id, archivedAt: null },
      data: {
        precisaCorrecao: false,
        motivoDevolucao: null,
      },
    });

    const entries = Array.from(devolucaoMap.entries());
    const CHUNK_SIZE = 10;
    for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
      await Promise.all(
        entries.slice(i, i + CHUNK_SIZE).map(([itemId, motivoItem]) =>
          tx.itemRevisaoPdt.update({
            where: { id: itemId },
            data: {
              precisaCorrecao: true,
              motivoDevolucao: motivoItem,
            },
          })
        )
      );
    }

    await recordAuditLog(tx, {
      entityType: "REVISAO_PDT",
      entityId: id,
      revisaoId: id,
      action: "RETURN_TO_SECTOR",
      motivo: motivoResumo,
      user,
      before: {
        statusRevisao: existing.statusRevisao,
        dataEnvioCorrecao: existing.dataEnvioCorrecao,
      },
      after: {
        statusRevisao: revisao.statusRevisao,
        dataEnvioCorrecao: revisao.dataEnvioCorrecao,
        motivoGeral: motivoGeral?.trim() || null,
        itensDevolucao: uniqueItemIds.map((itemId) => ({
          itemId,
          codigoItem: itemById.get(itemId)?.codigoItem ?? null,
          descricao: itemById.get(itemId)?.descricao ?? "",
          motivo: devolucaoMap.get(itemId)!,
        })),
      },
    });

    return revisao;
  }, { timeout: 15000 });

  invalidateCacheTags(CACHE_TAGS.REVISOES, revisaoTag(id));

  return NextResponse.json({ revisao: updated });
}
