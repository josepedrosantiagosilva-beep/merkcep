import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { requestPasswordReset } from "@/server/services/auth";
import { assertSameOrigin, clientCtx, handleError, readJson } from "@/server/http/api";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await requestPasswordReset(getDb(), await readJson(req), clientCtx(req));
    return NextResponse.json({ ok: true, message: "Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha." });
  } catch (e) {
    return handleError(e);
  }
}
