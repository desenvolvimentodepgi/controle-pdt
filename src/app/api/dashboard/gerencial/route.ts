import { NextResponse } from "next/server";
import { getDashboardGerencialData } from "@/lib/data/dashboard";
import { requireActiveUser } from "../../auth/_session";

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const response = await getDashboardGerencialData({
    categoria: searchParams.get("categoria") ?? undefined,
    unidadeId: searchParams.get("unidadeId") ?? undefined,
    contratoGestao: searchParams.get("contratoGestao") ?? undefined,
    custeio: searchParams.get("custeio") ?? undefined,
    subcategoria: searchParams.get("subcategoria") ?? undefined,
    servico: searchParams.get("servico") ?? undefined,
    statusContrato: searchParams.get("statusContrato") ?? undefined,
    tipoContrato: searchParams.get("tipoContrato") ?? undefined,
  });

  return NextResponse.json(response, { status: 200 });
}
