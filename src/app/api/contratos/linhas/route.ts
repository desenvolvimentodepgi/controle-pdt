import { NextResponse } from "next/server";
import { listarCatalogoContratacao } from "@/lib/contratos/consultas";
import { autorizarContratos, erroContratos } from "../_helpers";

export async function GET(request: Request) {
  const { errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  try {
    return NextResponse.json(await listarCatalogoContratacao());
  } catch (error) {
    return erroContratos(error);
  }
}
