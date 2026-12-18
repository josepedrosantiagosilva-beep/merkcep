import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { currentUser, handleError } from "@/server/http/api";
import { requirePermission } from "@/server/services/rbac";
import * as users from "@/server/repositories/users";

export async function GET(req: NextRequest) {
  try {
    requirePermission(await currentUser(), "users:manage");
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? 1));
    const db = getDb();
    return NextResponse.json({ total: users.countUsers(db), items: users.listUsers(db, 50, (page - 1) * 50) });
  } catch (e) {
    return handleError(e);
  }
}
