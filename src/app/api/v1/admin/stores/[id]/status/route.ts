import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { moderateStore } from "@/server/services/store";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const body = (await readJson(req)) as { status?: unknown };
    moderateStore(getDb(), requireUser(await currentUser()), Number((await params).id), body.status, clientCtx(req));
    return NextResponse.json({ message: "Loja atualizada." });
  } catch (e) { return handleError(e); }
}
