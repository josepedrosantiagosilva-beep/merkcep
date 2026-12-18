import { and, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { nowIso } from "../security";

export function recordAttempt(db: Db, key: string, success: boolean) {
  db.insert(t.loginAttempts).values({ key, success: success ? 1 : 0, createdAt: nowIso() }).run();
}

export function countRecentFailures(db: Db, key: string, sinceIso: string): number {
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(t.loginAttempts)
      .where(and(eq(t.loginAttempts.key, key), eq(t.loginAttempts.success, 0), gt(t.loginAttempts.createdAt, sinceIso)))
      .get()?.n ?? 0
  );
}

export function clearAttempts(db: Db, key: string) {
  db.delete(t.loginAttempts).where(eq(t.loginAttempts.key, key)).run();
}

export function audit(
  db: Db,
  e: { actorUserId?: number | null; action: string; entity?: string; entityId?: string | number; metadata?: unknown; ip?: string | null },
) {
  db.insert(t.auditLogs)
    .values({
      actorUserId: e.actorUserId ?? null,
      action: e.action,
      entity: e.entity ?? null,
      entityId: e.entityId != null ? String(e.entityId) : null,
      metadata: e.metadata ? JSON.stringify(e.metadata) : null,
      ip: e.ip ?? null,
      createdAt: nowIso(),
    })
    .run();
}
