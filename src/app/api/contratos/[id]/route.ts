import { NextResponse } from "next/server";
import { CACHE_TAGS, invalidateCacheTags, processoTag } from "@/lib/cache-tags";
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

const METADATA_ONLY_ACTIONS = new Set([
  "editar",
  "editarContrato",
  "configurarLotes",
  "abrir",
  "autorizar",
]);

const READ_COMMITTED_ACTIONS = new Set([
  "editar",
  "editarContrato",
  "abrir",
  "autorizar",
  "arquivar",
  "atualizarValoresItem",
]);

export async function POST(request: Request, { params }: Context) {
  const { user, errorResponse } = await autorizarContratos(request);
  if (errorResponse) return errorResponse;
  const { id } = await params;
  const data = actionSchema.safeParse(await parseJsonBody(request));
  if (!data.success || data.data.acao === "criar") {
    return NextResponse.json({ error: "Confira os campos do formulário.", campos: data.error?.flatten() }, { status: 400 });
  }
  try {
    const isolation = READ_COMMITTED_ACTIONS.has(data.data.acao) ? "ReadCommitted" : "Serializable";
    const result = await transacaoContratos((db) => executarAcao(db, user, data.data, id), 30000, isolation);
    if (METADATA_ONLY_ACTIONS.has(data.data.acao)) {
      invalidateCacheTags(CACHE_TAGS.CONTRATOS, processoTag(id));
    } else {
      invalidateCacheTags(
        CACHE_TAGS.CONTRATOS,
        processoTag(id),
        CACHE_TAGS.LINHAS,
        CACHE_TAGS.UNIDADES,
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    return erroContratos(error);
  }
}
