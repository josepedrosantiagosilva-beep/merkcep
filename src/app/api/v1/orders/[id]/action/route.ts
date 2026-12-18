import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { orderAction } from "@/server/services/orders";

/** `action`: cancel (`reason?`) | process | ship (`carrier`, `trackingCode`) | confirm_delivery. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const o = orderAction(getDb(), requireUser(await currentUser()), Number((await params).id), await readJson(req), clientCtx(req));
    return NextResponse.json({ order: o, message: "Pedido atualizado." });
  } catch (e) { return handleError(e); }
}
