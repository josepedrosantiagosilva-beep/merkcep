import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { resolveReportAsAdmin } from "@/server/services/community";

/** `resolution` (`resolved`|`dismissed`), `note?`, `action?` (`block_product`|`block_store`|`hide_review`). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    resolveReportAsAdmin(getDb(), requirePermission(await currentUser(), "reports:manage"), Number((await params).id), await readJson(req), clientCtx(req));
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}
