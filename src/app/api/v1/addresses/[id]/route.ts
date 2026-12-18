import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { removeAddress } from "@/server/services/checkout";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    removeAddress(getDb(), requireUser(await currentUser()), Number((await params).id));
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}
