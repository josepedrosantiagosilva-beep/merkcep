import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { resetPassword } from "@/server/services/auth";
import { assertSameOrigin, clientCtx, handleError, readJson } from "@/server/http/api";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await resetPassword(getDb(), await readJson(req), clientCtx(req));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
