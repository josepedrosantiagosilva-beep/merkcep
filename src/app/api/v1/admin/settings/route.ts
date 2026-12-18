import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { getSettings, updateSettings } from "@/server/services/dashboards";

export async function GET() {
  try { requirePermission(await currentUser(), "settings:manage"); return NextResponse.json(getSettings(getDb())); } catch (e) { return handleError(e); }
}
/** `commissionPercent?` (0–30), `paymentWindowHours?` (1–168). Vale para pedidos novos. */
export async function PATCH(req: NextRequest) {
  try {
    assertSameOrigin(req);
    updateSettings(getDb(), requirePermission(await currentUser(), "settings:manage"), await readJson(req), clientCtx(req));
    return NextResponse.json({ message: "Configurações salvas." });
  } catch (e) { return handleError(e); }
}
