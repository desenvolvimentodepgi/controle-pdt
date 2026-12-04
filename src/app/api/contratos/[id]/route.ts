import { NextResponse } from "next/server";
import { detalharProcesso } from "@/lib/contratos/consultas";
import { actionSchema } from "@/lib/contratos/domain";
import { executarAcao, transacaoContratos } from "@/lib/contratos/operacoes";
import { parseJsonBody } from "../../auth/_session";
import { autorizarContratos, erroContratos } from "../_helpers";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const { errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  const { id } = await params;
  try {
    return NextResponse.json(await detalharProcesso(id));
  } catch (error) {
    return erroContratos(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  const { user, errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  const { id } = await params;
  const data = actionSchema.safeParse(await parseJsonBody(request));
  if (!data.success || data.data.acao === "criar") {
    return NextResponse.json({ error: "Confira os campos do formulário.", campos: data.error?.flatten() }, { status: 400 });
  }
  try {
    return NextResponse.json(await transacaoContratos((db) => executarAcao(db, user, data.data, id)));
  } catch (error) {
    return erroContratos(error);
  }
}
