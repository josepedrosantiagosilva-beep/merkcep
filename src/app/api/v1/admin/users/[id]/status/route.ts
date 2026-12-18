import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requirePermission } from "@/server/services/rbac";
import { changeUserStatus } from "@/server/services/admin";

const body = z.object({ status: z.enum(["active", "blocked"]) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const actor = requirePermission(await currentUser(), "users:manage");
    const { id } = await params;
    changeUserStatus(getDb(), actor, Number(id), body.parse(await readJson(req)).status, clientCtx(req).ip);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
