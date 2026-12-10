import { NextResponse } from "next/server";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { situacaoContratualLinhas } from "@/lib/contratos/consultas";
import { derivarCamposContratuais } from "@/lib/contratos/situacao";
import { parseDateBR, roundCurrency } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { CreateUnidadeSchema } from "@/types/domain";
import { parseJsonBody, requireActiveUser } from "../auth/_session";
import {
  buildLatestRevisionByUnitMap,
  computeLinhaTotals,
  normalizeSearch,
} from "./_helpers";

function custeioSortRank(custeio: string): number {
  if (custeio === "REGULAR") return 0;
  if (custeio === "INVESTIMENTO") return 1;
  return 2;
}

function comparePlanoLinhas<
  T extends { custeio: string; descricao: string; codigoLinha: string | null },
>(a: T, b: T): number {
  const rankDiff = custeioSortRank(a.custeio) - custeioSortRank(b.custeio);
  if (rankDiff !== 0) return rankDiff;

  const descDiff = a.descricao.localeCompare(b.descricao, "pt-BR", {
    sensitivity: "base",
  });
  if (descDiff !== 0) return descDiff;

  const codeA = a.codigoLinha?.trim() ?? "";
  const codeB = b.codigoLinha?.trim() ?? "";
  if (codeA && !codeB) return -1;
  if (!codeA && codeB) return 1;
  return codeA.localeCompare(codeB, "pt-BR", { numeric: true });
}

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const categoria = searchParams.get("categoria")?.trim() ?? "";
  const contratoGestao = searchParams.get("contratoGestao")?.trim() ?? "";
  const statusRevisao = searchParams.get("statusRevisao")?.trim() ?? "";
  const servico = searchParams.get("servico")?.trim() ?? "";
  const rawCusteio = searchParams.get("custeio")?.trim().toUpperCase() ?? "";
  const custeioFilter =
    rawCusteio === "REGULAR" || rawCusteio === "INVESTIMENTO"
      ? rawCusteio
      : "";
  const incluirInativas =
    searchParams.get("incluirInativas") === "true" && canManageUnit(auth.user);

  const [unidadesDb, latestRevMap] = await Promise.all([
    prisma.unidade.findMany({
      where: incluirInativas ? undefined : { ativa: true, archivedAt: null },
      include: {
        linhas: {
          where: { ativa: true, archivedAt: null },
          orderBy: [
            { custeio: "asc" },
            { descricao: "asc" },
            { codigoLinha: "asc" },
          ],
          select: {
            id: true,
            codigoLinha: true,
            area: true,
            descricao: true,
            custeio: true,
            quantidade: true,
            valorUnitario: true,
            valorAtual: true,
            statusContratoAtual: true,
            tipoContratoAtual: true,
            fornecedorNome: true,
            processoSeiContratacao: true,
            ativa: true,
            archivedAt: true,
          },
        },
      },
    }),
    buildLatestRevisionByUnitMap(),
  ]);

  const situacoes = contratosHabilitados
    ? await situacaoContratualLinhas(unidadesDb.flatMap((u) => u.linhas))
    : null;

  const categoriasSet = new Set<string>();
  const contratosSet = new Set<string>();
  const servicosMap = new Map<string, string>();
  const normalizedServico = normalizeSearch(servico);

  const enriched = unidadesDb.map((u) => {
    categoriasSet.add(u.categoria);
    contratosSet.add(u.contratoGestao);

    const isActiveUnit = u.ativa && u.archivedAt === null;
    const sortedLinhas = [...u.linhas].sort(comparePlanoLinhas);

    if (isActiveUnit) {
      for (const linha of sortedLinhas) {
        const trimmedDesc = linha.descricao.trim();
        if (!trimmedDesc) continue;
        const key = normalizeSearch(trimmedDesc);
        if (key && !servicosMap.has(key)) {
          servicosMap.set(key, trimmedDesc);
        }
      }
    }

    const effectiveLinhas = custeioFilter
      ? sortedLinhas.filter((l) => l.custeio === custeioFilter)
      : sortedLinhas;

    const totals = computeLinhaTotals(effectiveLinhas);
    const valorRegularAnual = roundCurrency(totals.valorRegular * 12);
    const valorTotalAnualizado = roundCurrency(
      totals.valorRegular * 12 + totals.valorInvestimento
    );
    const latestRev = latestRevMap.get(u.id);

    const linhasPayload = effectiveLinhas.map((l) => {
      const situacao = situacoes?.get(l.id);
      const campos = derivarCamposContratuais(l, situacao);
      const matchServico = normalizedServico
        ? normalizeSearch(l.descricao).includes(normalizedServico)
        : false;

      return {
        id: l.id,
        codigoLinha: l.codigoLinha,
        area: l.area,
        descricao: l.descricao,
        custeio: l.custeio,
        quantidade: l.quantidade,
        valorUnitario: l.valorUnitario,
        valorAtual: l.valorAtual,
        statusContratoAtual: campos.statusContratoAtual,
        tipoContratoAtual: campos.tipoContratoAtual,
        fornecedorNome: campos.fornecedorNome,
        processoSeiContratacao: campos.processoSeiContratacao,
        ...(situacao ? { contratacao: situacao } : {}),
        matchServico,
      };
    });

    const linhasMatchCount = normalizedServico
      ? linhasPayload.filter((l) => l.matchServico).length
      : 0;

    return {
      unit: {
        id: u.id,
        nome: u.nome,
        categoria: u.categoria,
        contratoGestao: u.contratoGestao,
        aditivoAtual: u.aditivoAtual,
        vigenciaContratoGestao: u.vigenciaContratoGestao,
        ativa: u.ativa,
        archivedAt: u.archivedAt,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        totalLinhas: totals.totalLinhas,
        valorTotalVigente: totals.valorTotalVigente,
        valorRegular: totals.valorRegular,
        valorRegularAnual,
        valorInvestimento: totals.valorInvestimento,
        valorTotalAnualizado,
        statusRevisaoMaisRecente: latestRev?.statusRevisao ?? null,
        ultimaRevisaoId: latestRev?.id ?? null,
        ultimaRevisaoTitulo: latestRev?.tituloReferencia ?? null,
        linhasMatchCount,
        linhas: linhasPayload,
      },
      linhasParaBusca: linhasPayload,
    };
  });

  const normalizedQuery = normalizeSearch(q);

  const filtered = enriched
    .filter(({ unit, linhasParaBusca }) => {
      if (categoria && categoria !== "TODAS" && unit.categoria !== categoria) {
        return false;
      }
      if (
        contratoGestao &&
        contratoGestao !== "TODOS" &&
        unit.contratoGestao !== contratoGestao
      ) {
        return false;
      }
      if (statusRevisao && statusRevisao !== "TODOS") {
        if (statusRevisao === "SEM_REVISAO") {
          if (unit.statusRevisaoMaisRecente !== null) return false;
        } else if (unit.statusRevisaoMaisRecente !== statusRevisao) {
          return false;
        }
      }
      if (custeioFilter && unit.totalLinhas === 0) {
        return false;
      }
      if (normalizedServico && unit.linhasMatchCount === 0) {
        return false;
      }
      if (normalizedQuery) {
        const matchesUnit =
          normalizeSearch(unit.nome).includes(normalizedQuery) ||
          normalizeSearch(unit.contratoGestao).includes(normalizedQuery);
        if (matchesUnit) return true;

        const matchesLine = linhasParaBusca.some(
          (l) =>
            normalizeSearch(l.descricao).includes(normalizedQuery) ||
            normalizeSearch(l.fornecedorNome ?? "").includes(normalizedQuery) ||
            normalizeSearch(l.processoSeiContratacao ?? "").includes(normalizedQuery) ||
            normalizeSearch(l.contratacao?.sucessor?.sei ?? "").includes(normalizedQuery) ||
            normalizeSearch(l.contratacao?.sucessor?.nome ?? "").includes(normalizedQuery) ||
            normalizeSearch(l.contratacao?.vigente?.nome ?? "").includes(normalizedQuery) ||
            normalizeSearch(l.codigoLinha ?? "").includes(normalizedQuery) ||
            normalizeSearch(l.area ?? "").includes(normalizedQuery)
        );
        if (!matchesLine) return false;
      }
      return true;
    })
    .map(({ unit }) => unit)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const categoriasDisponiveis = Array.from(categoriasSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  );
  const contratosGestaoDisponiveis = Array.from(contratosSet).sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  );
  const servicosDisponiveis = Array.from(servicosMap.values()).sort((a, b) =>
    a.localeCompare(b, "pt-BR", { sensitivity: "base" })
  );

  return NextResponse.json(
    {
      unidades: filtered,
      categoriasDisponiveis,
      contratosGestaoDisponiveis,
      servicosDisponiveis,
    },
    { status: 200 }
  );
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
    const firstError = parsed.error.issues[0]?.message ?? "Dados da unidade inválidos.";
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

  return NextResponse.json({ unidade: created }, { status: 201 });
}
