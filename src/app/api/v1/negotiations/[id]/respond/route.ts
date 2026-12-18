import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { respond } from "@/server/services/negotiation";

/** `action`: accept | reject | cancel | counter (`unitPriceCents`, `message?`). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const n = respond(getDb(), requireUser(await currentUser()), Number((await params).id), await readJson(req), clientCtx(req));
    return NextResponse.json({ negotiation: n, message: "Resposta registrada." });
  } catch (e) { return handleError(e); }
}
