import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requireUser, requirePermission } from "@/server/services/rbac";
import { addAddress, myAddresses } from "@/server/services/checkout";

export async function GET() {
  try { return NextResponse.json(myAddresses(getDb(), requireUser(await currentUser()))); } catch (e) { return handleError(e); }
}
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const id = addAddress(getDb(), requireUser(await currentUser()), await readJson(req));
    return NextResponse.json({ id, message: "Endereço salvo.", redirect: "/checkout" }, { status: 201 });
  } catch (e) { return handleError(e); }
}
