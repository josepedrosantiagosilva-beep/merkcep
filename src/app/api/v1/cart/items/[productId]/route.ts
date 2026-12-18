import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { removeFromCart, setCartQuantity } from "@/server/services/cart";

type Ctx = { params: Promise<{ productId: string }> };
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    assertSameOrigin(req);
    setCartQuantity(getDb(), requireUser(await currentUser()), Number((await params).productId), await readJson(req));
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}
export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    assertSameOrigin(req);
    removeFromCart(getDb(), requireUser(await currentUser()), Number((await params).productId));
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}
