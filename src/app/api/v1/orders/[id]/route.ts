import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { getOrderFor } from "@/server/services/orders";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try { return NextResponse.json(getOrderFor(getDb(), requireUser(await currentUser()), Number((await params).id))); } catch (e) { return handleError(e); }
}
