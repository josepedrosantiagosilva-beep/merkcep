import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requirePermission } from "@/server/services/rbac";
import { createStore, updateOwnStore } from "@/server/services/store";
import { getStoreByOwner } from "@/server/repositories/catalog";

export async function GET() {
  try {
    const u = requirePermission(await currentUser(), "store:manage_own");
    return NextResponse.json({ store: getStoreByOwner(getDb(), u.id) ?? null });
  } catch (e) { return handleError(e); }
}
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const u = requirePermission(await currentUser(), "store:manage_own");
    return NextResponse.json({ store: createStore(getDb(), u, await readJson(req), clientCtx(req)), redirect: "/vendedor" }, { status: 201 });
  } catch (e) { return handleError(e); }
}
export async function PATCH(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const u = requirePermission(await currentUser(), "store:manage_own");
    return NextResponse.json({ store: updateOwnStore(getDb(), u, await readJson(req)), message: "Loja atualizada." });
  } catch (e) { return handleError(e); }
}
