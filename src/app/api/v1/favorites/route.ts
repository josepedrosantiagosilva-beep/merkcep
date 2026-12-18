import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { z } from "zod";
import { toggleFavorite } from "@/server/services/community";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const { productId } = z.object({ productId: z.coerce.number().int().positive() }).parse(await readJson(req));
    return NextResponse.json(toggleFavorite(getDb(), requireUser(await currentUser()), productId));
  } catch (e) { return handleError(e); }
}
