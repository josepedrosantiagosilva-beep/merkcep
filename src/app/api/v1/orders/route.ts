import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { myOrders, storeOrders } from "@/server/services/orders";

/** `?as=seller` lista os pedidos da minha loja; sem parâmetro, minhas compras. */
export async function GET(req: NextRequest) {
  try {
    const u = requireUser(await currentUser());
    const seller = req.nextUrl.searchParams.get("as") === "seller";
    return NextResponse.json(seller ? storeOrders(getDb(), u) : myOrders(getDb(), u));
  } catch (e) { return handleError(e); }
}
