import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, unidadeTag } from "@/lib/cache-tags";
import { getCadastroUnidadesData, getUnidadesPlanoData } from "@/lib/data/unidades";
import { parseDateBR } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { CreateUnidadeSchema } from "@/types/domain";
import { parseJsonBody, requireActiveUser } from "../auth/_session";

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const incluirInativas =
    searchParams.get("incluirInativas") === "true" && canManageUnit(auth.user);

  if (incluirInativas && searchParams.get("resumo") === "1") {
    const resumo = await getCadastroUnidadesData();
    return NextResponse.json(resumo, { status: 200 });
  }

  const data = await getUnidadesPlanoData({
    q: searchParams.get("q") ?? undefined,
    categoria: searchParams.get("categoria") ?? undefined,
    contratoGestao: searchParams.get("contratoGestao") ?? undefined,
    statusRevisao: searchParams.get("statusRevisao") ?? undefined,
    servico: searchParams.get("servico") ?? undefined,
    custeio: searchParams.get("custeio") ?? undefined,
    incluirInativas,
  });

  return NextResponse.json(data, { status: 200 });
}

export async function POST(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canManageUnit(auth.user)) {
    return NextResponse.json(
      { error: "Você não tem permissão para cadastrar unidades." },
      { status: 403 }
    );
  }

  const body = await parseJsonBody(request);
  if (body === null) {
    return NextResponse.json(
      { error: "Corpo da requisição JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = CreateUnidadeSchema.safeParse(body);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message ?? "Dados da unidade inválidos.";
    return NextResponse.json(
      { error: firstError, issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const vigenciaDate = parseDateBR(parsed.data.vigenciaContratoGestao);
  if (!vigenciaDate) {
    return NextResponse.json(
      {
        error:
          "Data de vigência do contrato de gestão inválida. Use DD/MM/AAAA ou AAAA-MM-DD.",
      },
      { status: 400 }
    );
  }

  const existing = await prisma.unidade.findUnique({
    where: { nome: parsed.data.nome },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Já existe uma unidade cadastrada com este nome." },
      { status: 409 }
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const unidade = await tx.unidade.create({
      data: {
        nome: parsed.data.nome,
        categoria: parsed.data.categoria,
        contratoGestao: parsed.data.contratoGestao,
        aditivoAtual: parsed.data.aditivoAtual,
        vigenciaContratoGestao: vigenciaDate,
        ativa: parsed.data.ativa,
        archivedAt: parsed.data.ativa ? null : new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        entityType: "UNIDADE",
        entityId: unidade.id,
        unidadeId: unidade.id,
        action: "CREATE",
        afterJson: JSON.stringify(unidade),
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role,
      },
    });

    return unidade;
  });

  invalidateCacheTags(CACHE_TAGS.UNIDADES, unidadeTag(created.id));

  return NextResponse.json({ unidade: created }, { status: 201 });
}
