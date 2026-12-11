import { NextResponse } from "next/server";
import { getPainelInicialData } from "@/lib/data/dashboard";
import { requireActiveUser } from "../auth/_session";

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const data = await getPainelInicialData();
  return NextResponse.json(data, { status: 200 });
}
