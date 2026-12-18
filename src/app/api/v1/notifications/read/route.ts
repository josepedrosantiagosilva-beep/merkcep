import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { markAllRead, markOneRead } from "@/server/repositories/notifications";

/** `{ id }` marca um aviso; sem `id` marca todos. Só afeta avisos do próprio usuário. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const u = requireUser(await currentUser());
    const body = (await readJson(req)) as { id?: unknown };
    if (body.id != null) markOneRead(getDb(), u.id, Number(body.id)); else markAllRead(getDb(), u.id);
    return NextResponse.json({ message: "Avisos atualizados." });
  } catch (e) { return handleError(e); }
}
