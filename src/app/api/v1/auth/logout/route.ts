import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { logout } from "@/server/services/auth";
import { SESSION_COOKIE, assertSameOrigin, clearSessionCookie, clientCtx, handleError } from "@/server/http/api";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    logout(getDb(), req.cookies.get(SESSION_COOKIE)?.value, clientCtx(req));
    const res = NextResponse.json({ ok: true });
    clearSessionCookie(res);
    return res;
  } catch (e) {
    return handleError(e);
  }
}
