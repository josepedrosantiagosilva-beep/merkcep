import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { placeOrder } from "@/server/services/checkout";

/** `addressId`, `paymentMethod` (`pix`|`boleto`|`cartao`). Cria um pedido por loja. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const orders = placeOrder(getDb(), requireUser(await currentUser()), await readJson(req), clientCtx(req));
    return NextResponse.json({ orders, message: "Pedido criado.", redirect: orders.length === 1 ? `/pedidos/${orders[0].id}` : "/pedidos" }, { status: 201 });
  } catch (e) { return handleError(e); }
}
