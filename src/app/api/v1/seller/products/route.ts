import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requirePermission } from "@/server/services/rbac";
import { createProduct } from "@/server/services/products";
import { ownStore } from "@/server/services/store";
import { listStoreProducts } from "@/server/repositories/catalog";

export async function GET() {
  try {
    const db = getDb();
    const u = requirePermission(await currentUser(), "products:manage_own");
    return NextResponse.json({ items: listStoreProducts(db, ownStore(db, u).id) });
  } catch (e) { return handleError(e); }
}
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const u = requirePermission(await currentUser(), "products:manage_own");
    const p = createProduct(getDb(), u, await readJson(req), clientCtx(req));
    return NextResponse.json({ product: p, redirect: `/vendedor/produtos/${p.id}` }, { status: 201 });
  } catch (e) { return handleError(e); }
}
