import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { actionSchema } from "@/lib/contratos/domain";
import { listarContratos, listarProcessos } from "@/lib/contratos/consultas";
import { executarAcao, transacaoContratos } from "@/lib/contratos/operacoes";
import { parseJsonBody } from "../auth/_session";
import { autorizarContratos, erroContratos } from "./_helpers";

export async function GET(request: Request) {
  const { errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  const query = new URL(request.url).searchParams;
  const rawPage = Number(query.get("page"));
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const q = query.get("q") ?? "";
  const modalidade = query.get("modalidade") ?? "";
  const etapa = query.get("etapa") ?? "";
  const arquivados = query.get("arquivados") === "1";
  const escopo = query.get("escopo") ?? "";

  try {
    if (escopo === "contratos") {
      return NextResponse.json(
        await listarContratos({
          q,
          modalidade,
          etapa,
          origem: query.get("origem") ?? "",
          arquivados,
          page,
        }),
      );
    }
    return NextResponse.json(
      await listarProcessos({
        q,
        modalidade,
        etapa,
        arquivados,
        page,
        escopo,
      }),
    );
  } catch (error) {
    return erroContratos(error);
  }
}

export async function POST(request: Request) {
  const { user, errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  const data = actionSchema.safeParse(await parseJsonBody(request));
  if (!data.success || !["criar", "legado"].includes(data.data.acao)) {
    return NextResponse.json(
      { error: "Confira os dados de cadastro.", campos: data.error?.flatten() },
      { status: 400 },
    );
  }
  try {
    const result = await transacaoContratos((db) => executarAcao(db, user, data.data));
    invalidateCacheTags(CACHE_TAGS.CONTRATOS, CACHE_TAGS.LINHAS, CACHE_TAGS.UNIDADES);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return erroContratos(error);
  }
}
