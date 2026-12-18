import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { currentUser, handleError } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { getNegotiationFor } from "@/server/services/negotiation";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const d = getNegotiationFor(getDb(), requireUser(await currentUser()), Number((await params).id));
    return NextResponse.json(d);
  } catch (e) { return handleError(e); }
}
