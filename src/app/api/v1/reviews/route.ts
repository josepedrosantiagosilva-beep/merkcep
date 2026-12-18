import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { createReview } from "@/server/services/community";

/** `orderItemId`, `productRating` (1–5), `storeRating` (1–5), `comment?`. Só itens de pedidos entregues. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const id = createReview(getDb(), requireUser(await currentUser()), await readJson(req));
    return NextResponse.json({ id, message: "Avaliação publicada. Obrigado!" }, { status: 201 });
  } catch (e) { return handleError(e); }
}
