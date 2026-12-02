import { NextResponse } from "next/server";
import { requireActiveUser } from "../_session";

export async function GET(request: Request) {
  const auth = await requireActiveUser(request);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  return NextResponse.json({ user: auth.user }, { status: 200 });
}
