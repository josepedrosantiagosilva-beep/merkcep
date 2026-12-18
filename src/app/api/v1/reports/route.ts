import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { createReport } from "@/server/services/community";

/** `targetType` (`product`|`store`|`review`), `targetId`, `reason` (5–500). */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const id = createReport(getDb(), requireUser(await currentUser()), await readJson(req), clientCtx(req));
    return NextResponse.json({ id, message: "Denúncia enviada. Vamos analisar." }, { status: 201 });
  } catch (e) { return handleError(e); }
}
