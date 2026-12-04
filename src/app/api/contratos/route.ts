import { NextResponse } from "next/server";
import { actionSchema } from "@/lib/contratos/domain";
import { listarProcessos } from "@/lib/contratos/consultas";
import { executarAcao, transacaoContratos } from "@/lib/contratos/operacoes";
import { parseJsonBody } from "../auth/_session";
import { autorizarContratos, erroContratos } from "./_helpers";

export async function GET(request: Request) {
  const { errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  const query = new URL(request.url).searchParams;
  const page = Number(query.get("page"));
  try {
    return NextResponse.json(await listarProcessos({
      q: query.get("q") ?? "", modalidade: query.get("modalidade") ?? "",
      etapa: query.get("etapa") ?? "", arquivados: query.get("arquivados") === "1",
      page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
    }));
  } catch (error) {
    return erroContratos(error);
  }
}

export async function POST(request: Request) {
  const { user, errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  const data = actionSchema.safeParse(await parseJsonBody(request));
  if (!data.success || !["criar", "legado"].includes(data.data.acao)) {
    return NextResponse.json({ error: "Confira os dados de cadastro.", campos: data.error?.flatten() }, { status: 400 });
  }
  try {
    return NextResponse.json(await transacaoContratos((db) => executarAcao(db, user, data.data)), { status: 201 });
  } catch (error) {
    return erroContratos(error);
  }
}
