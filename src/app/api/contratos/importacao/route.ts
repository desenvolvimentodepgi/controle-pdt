import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { canManageUnit } from "@/lib/permissions";
import { gerarModelo, lerPlanilha, processarPlanilha } from "@/lib/contratos/planilha";
import { autorizarContratos, erroContratos } from "../_helpers";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(request: Request) {
  const { errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  try {
    const bytes = await gerarModelo();
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Modelo_Contratos_PDT.xlsx"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return erroContratos(error);
  }
}

export async function POST(request: Request) {
  const { user, errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  if (!canManageUnit(user)) {
    return NextResponse.json({ error: "Somente Analista e Diretor podem importar contratos." }, { status: 403 });
  }
  const limite = 3 * 1024 * 1024;
  const tamanho = Number(request.headers.get("content-length"));
  if (Number.isFinite(tamanho) && tamanho > limite + 8192) {
    return NextResponse.json({ error: "Envie um arquivo XLSX de até 3 MB." }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("arquivo");
  const modo = form?.get("modo");
  if (!file || typeof file === "string" || !file.name.toLowerCase().endsWith(".xlsx") ||
    file.size > limite || !["previa", "confirmar"].includes(String(modo))) {
    return NextResponse.json({ error: "Envie um arquivo XLSX de até 3 MB e indique a operação." }, { status: 400 });
  }

  try {
    const dados = await lerPlanilha(Buffer.from(await file.arrayBuffer()));
    if (modo === "confirmar" && form?.get("chave") !== dados.chave) {
      return NextResponse.json({ error: "O arquivo mudou. Gere uma nova prévia." }, { status: 409 });
    }
    const resultado = await processarPlanilha(user, dados, modo === "confirmar");
    if (modo === "confirmar" && resultado.erros.length === 0) {
      invalidateCacheTags(CACHE_TAGS.CONTRATOS, CACHE_TAGS.LINHAS, CACHE_TAGS.UNIDADES);
    }
    return NextResponse.json(resultado, { status: resultado.erros.length && modo === "confirmar" ? 422 : 200 });
  } catch (error) {
    return erroContratos(error);
  }
}
