import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { createNegotiation, myNegotiations } from "@/server/services/negotiation";

export async function GET() {
  try {
    return NextResponse.json(myNegotiations(getDb(), requireUser(await currentUser())));
  } catch (e) { return handleError(e); }
}

/** Cliente envia uma proposta: `productId`, `unitPriceCents`, `quantity?`, `message?`. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const n = createNegotiation(getDb(), requireUser(await currentUser()), await readJson(req), clientCtx(req));
    return NextResponse.json({ negotiation: n, message: "Proposta enviada.", redirect: `/negociacoes/${n.id}` }, { status: 201 });
  } catch (e) { return handleError(e); }
}
