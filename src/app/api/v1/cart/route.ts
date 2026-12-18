import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { addToCart, getCart } from "@/server/services/cart";

export async function GET() {
  try { return NextResponse.json(getCart(getDb(), requireUser(await currentUser()))); } catch (e) { return handleError(e); }
}

/** `productId`, `quantity?` (1–20). Soma à quantidade já no carrinho, respeitando o estoque. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const r = addToCart(getDb(), requireUser(await currentUser()), await readJson(req));
    return NextResponse.json({ ...r, message: "Adicionado ao carrinho." }, { status: 201 });
  } catch (e) { return handleError(e); }
}
