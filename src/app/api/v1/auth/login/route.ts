import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { getSessionUser, login } from "@/server/services/auth";
import { assertSameOrigin, clientCtx, handleError, readJson, setSessionCookie } from "@/server/http/api";
import { homeFor } from "@/server/services/rbac";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const db = getDb();
    const { token, expiresAt } = await login(db, await readJson(req), clientCtx(req));
    const user = getSessionUser(db, token)!;
    const res = NextResponse.json({ ok: true, redirect: homeFor(user) });
    setSessionCookie(res, token, expiresAt);
    return res;
  } catch (e) {
    return handleError(e);
  }
}
