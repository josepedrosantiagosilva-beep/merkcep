import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { currentUser, handleError } from "@/server/http/api";
import { requireUser } from "@/server/services/rbac";
import { listNotifications, unreadNotificationCount } from "@/server/repositories/notifications";

export async function GET() {
  try {
    const db = getDb(); const u = requireUser(await currentUser());
    return NextResponse.json({ unread: unreadNotificationCount(db, u.id), items: listNotifications(db, u.id) });
  } catch (e) { return handleError(e); }
}
