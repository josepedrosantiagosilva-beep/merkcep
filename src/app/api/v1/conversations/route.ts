import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { myConversations, startConversation } from "@/server/services/chat";

export async function GET() {
  try {
    return NextResponse.json({ items: myConversations(getDb(), requireUser(await currentUser())) });
  } catch (e) { return handleError(e); }
}

/** Cliente inicia conversa com a loja sobre um produto: `productId`, `message`. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const c = startConversation(getDb(), requireUser(await currentUser()), await readJson(req));
    return NextResponse.json({ conversation: c, redirect: `/mensagens/${c.id}` }, { status: 201 });
  } catch (e) { return handleError(e); }
}
