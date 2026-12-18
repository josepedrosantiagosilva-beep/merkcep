import { eq, lt } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { nowIso } from "../security";

export function insertSession(db: Db, v: { userId: number; tokenHash: string; expiresAt: string; ip?: string | null; userAgent?: string | null }) {
  db.insert(t.userSessions)
    .values({ userId: v.userId, tokenHash: v.tokenHash, expiresAt: v.expiresAt, ip: v.ip ?? null, userAgent: v.userAgent?.slice(0, 255) ?? null, createdAt: nowIso() })
    .run();
}

export function findSessionByHash(db: Db, tokenHash: string) {
  return db
    .select({ expiresAt: t.userSessions.expiresAt, user: t.users })
    .from(t.userSessions)
    .innerJoin(t.users, eq(t.users.id, t.userSessions.userId))
    .where(eq(t.userSessions.tokenHash, tokenHash))
    .get();
}

export const deleteSessionByHash = (db: Db, tokenHash: string) =>
  db.delete(t.userSessions).where(eq(t.userSessions.tokenHash, tokenHash)).run();

export const deleteSessionsOfUser = (db: Db, userId: number) =>
  db.delete(t.userSessions).where(eq(t.userSessions.userId, userId)).run();

export const deleteExpiredSessions = (db: Db) =>
  db.delete(t.userSessions).where(lt(t.userSessions.expiresAt, nowIso())).run();
