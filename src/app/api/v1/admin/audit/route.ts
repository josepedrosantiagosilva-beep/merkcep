import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { auditLog } from "@/server/services/dashboards";

export async function GET(req: NextRequest) {
  try {
    const admin = requirePermission(await currentUser(), "audit:view");
    return NextResponse.json(auditLog(getDb(), admin, { action: req.nextUrl.searchParams.get("action") ?? undefined }));
  } catch (e) { return handleError(e); }
}
