import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { sandboxPay } from "@/server/services/payments";

/** Pagamento de TESTE: só responde com PAYMENT_PROVIDER=sandbox. Com gateway real a confirmação vem pelo webhook. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    sandboxPay(getDb(), requireUser(await currentUser()), Number((await params).id));
    return NextResponse.json({ message: "Pagamento de teste confirmado." });
  } catch (e) { return handleError(e); }
}
