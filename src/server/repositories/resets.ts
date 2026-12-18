import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { nowIso } from "../security";

export function insertReset(db: Db, userId: number, tokenHash: string, expiresAt: string) {
  db.delete(t.passwordResets).where(and(eq(t.passwordResets.userId, userId), isNull(t.passwordResets.usedAt))).run();
  db.insert(t.passwordResets).values({ userId, tokenHash, expiresAt, createdAt: nowIso() }).run();
}

export const findReset = (db: Db, tokenHash: string) =>
  db.select().from(t.passwordResets).where(eq(t.passwordResets.tokenHash, tokenHash)).get();

export const markResetUsed = (db: Db, id: number) =>
  db.update(t.passwordResets).set({ usedAt: nowIso() }).where(eq(t.passwordResets.id, id)).run();
