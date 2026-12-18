import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { handleError } from "@/server/http/api";
import { handlePaymentWebhook } from "@/server/services/payments";

/** Aviso do gateway. Sem sessão e sem verificação de origem: a autenticidade vem da assinatura HMAC (`x-signature`). */
export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    if (raw.length > 10_000) return NextResponse.json({ error: { code: "too_large", message: "Corpo grande demais." } }, { status: 413 });
    const r = handlePaymentWebhook(getDb(), raw, req.headers.get("x-signature"));
    return NextResponse.json({ ok: true, changed: r.changed });
  } catch (e) { return handleError(e); }
}
