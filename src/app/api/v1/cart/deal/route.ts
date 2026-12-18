import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { z } from "zod";
import { addDealToCart } from "@/server/services/cart";

/** Leva a condição negociada aceita para o carrinho: `negotiationId`. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const { negotiationId } = z.object({ negotiationId: z.coerce.number().int().positive() }).parse(await readJson(req));
    addDealToCart(getDb(), requireUser(await currentUser()), negotiationId);
    return NextResponse.json({ message: "Condição negociada adicionada ao carrinho.", redirect: "/carrinho" }, { status: 201 });
  } catch (e) { return handleError(e); }
}
