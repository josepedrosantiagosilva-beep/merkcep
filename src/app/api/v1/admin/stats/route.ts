import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { platformStats } from "@/server/services/dashboards";

export async function GET() {
  try { return NextResponse.json(platformStats(getDb(), requirePermission(await currentUser(), "admin:access"))); } catch (e) { return handleError(e); }
}
