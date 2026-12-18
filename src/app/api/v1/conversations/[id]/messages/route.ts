import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { readMessages, sendMessage } from "@/server/services/chat";

type P = { params: Promise<{ id: string }> };

/** `?after=<id>` devolve só as mensagens novas (usado pelo chat da interface). */
export async function GET(req: NextRequest, { params }: P) {
  try {
    const after = Math.max(0, Number(req.nextUrl.searchParams.get("after")) || 0);
    const r = readMessages(getDb(), requireUser(await currentUser()), Number((await params).id), after);
    return NextResponse.json({ messages: r.messages });
  } catch (e) { return handleError(e); }
}

export async function POST(req: NextRequest, { params }: P) {
  try {
    assertSameOrigin(req);
    const m = sendMessage(getDb(), requireUser(await currentUser()), Number((await params).id), await readJson(req));
    return NextResponse.json({ message: m }, { status: 201 });
  } catch (e) { return handleError(e); }
}
