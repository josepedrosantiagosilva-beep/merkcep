import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { handleError } from "@/server/http/api";
import { AppError } from "@/server/errors";
import { getPublicProduct } from "@/server/repositories/search";
import { listOffers } from "@/server/repositories/offers";
import { highlightOffers, totalCents } from "@/lib/offers";

/** Ofertas equivalentes ao produto, com destaques (menor preço total, entrega mais rápida, custo-benefício). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const id = Number((await params).id);
    if (!Number.isInteger(id) || !getPublicProduct(db, id)) throw new AppError(404, "not_found", "Produto não encontrado.");
    const offers = highlightOffers(listOffers(db, id)).map((o) => ({ ...o, total_cents: totalCents(o) }));
    return NextResponse.json({ items: offers });
  } catch (e) { return handleError(e); }
}
