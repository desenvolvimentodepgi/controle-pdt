import { NextResponse } from "next/server";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { ErroContratacao } from "@/lib/contratos/operacoes";
import { requireActiveUser } from "../auth/_session";

export async function autorizarContratos(request: Request) {
  if (!contratosHabilitados) {
    return { user: null, errorResponse: NextResponse.json({ error: "Módulo indisponível." }, { status: 404 }) };
  }
  return requireActiveUser(request);
}

export function erroContratos(error: unknown) {
  if (error instanceof ErroContratacao) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("Erro no módulo de contratos", error instanceof Error ? error.name : typeof error);
  return NextResponse.json({ error: "Não foi possível concluir a operação." }, { status: 500 });
}
