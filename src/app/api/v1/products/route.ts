import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { handleError } from "@/server/http/api";
import { parseSearch } from "@/server/http/search-params";
import { didYouMean, searchProducts } from "@/server/repositories/search";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const sp = parseSearch((k) => req.nextUrl.searchParams.get(k) ?? undefined);
    const r = searchProducts(db, sp);
    return NextResponse.json({ ...r, didYouMean: r.total === 0 && sp.q ? didYouMean(db, sp.q) : null });
  } catch (e) { return handleError(e); }
}
