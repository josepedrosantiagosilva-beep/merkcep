import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { listCategories } from "@/server/repositories/catalog";
import { createCategory } from "@/server/services/products";

export async function GET() {
  try { return NextResponse.json({ items: listCategories(getDb()) }); } catch (e) { return handleError(e); }
}
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const c = createCategory(getDb(), requireUser(await currentUser()), await readJson(req));
    return NextResponse.json(c, { status: 201 });
  } catch (e) { return handleError(e); }
}
