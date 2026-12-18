import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { z } from "zod";
import { setReviewVisibility } from "@/server/services/community";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const admin = requirePermission(await currentUser(), "reviews:moderate");
    setReviewVisibility(getDb(), admin, Number((await params).id), z.object({ status: z.enum(["published", "hidden"]) }).parse(await readJson(req)).status, clientCtx(req));
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}
