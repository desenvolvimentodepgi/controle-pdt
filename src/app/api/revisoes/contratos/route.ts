import { NextResponse } from "next/server";
import { getRevisoesContratosData } from "@/lib/data/revisoes";
import { requireAuthenticatedUser } from "../_helpers";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.errorResponse) return auth.errorResponse;

  const data = await getRevisoesContratosData();
  return NextResponse.json(data);
}
