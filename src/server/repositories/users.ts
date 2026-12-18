import { and, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { nowIso } from "../security";

export function findUserByEmail(db: Db, email: string) {
  return db.select().from(t.users).where(eq(t.users.email, email)).get();
}

export function getRoles(db: Db, userId: number): t.Role[] {
  return db
    .select({ name: t.roles.name })
    .from(t.userRoles)
    .innerJoin(t.roles, eq(t.roles.id, t.userRoles.roleId))
    .where(eq(t.userRoles.userId, userId))
    .all()
    .map((r) => r.name);
}

export function getPermissions(db: Db, userId: number): string[] {
  return db
    .selectDistinct({ code: t.permissions.code })
    .from(t.userRoles)
    .innerJoin(t.rolePermissions, eq(t.rolePermissions.roleId, t.userRoles.roleId))
    .innerJoin(t.permissions, eq(t.permissions.id, t.rolePermissions.permissionId))
    .where(eq(t.userRoles.userId, userId))
    .all()
    .map((r) => r.code);
}

export function createUser(
  db: Db,
  input: { email: string; passwordHash: string; fullName: string; roles: t.Role[]; phone?: string | null },
) {
  return db.transaction((tx) => {
    const now = nowIso();
    const user = tx
      .insert(t.users)
      .values({ email: input.email, passwordHash: input.passwordHash, status: "active", createdAt: now, updatedAt: now })
      .returning()
      .get();
    tx.insert(t.userProfiles).values({ userId: user.id, fullName: input.fullName, phone: input.phone ?? null, updatedAt: now }).run();
    for (const name of input.roles) {
      const role = tx.select().from(t.roles).where(eq(t.roles.name, name)).get();
      if (!role) throw new Error(`Papel inexistente: ${name}`);
      tx.insert(t.userRoles).values({ userId: user.id, roleId: role.id }).run();
    }
    return user;
  });
}

export function setPassword(db: Db, userId: number, passwordHash: string) {
  db.update(t.users).set({ passwordHash, updatedAt: nowIso() }).where(eq(t.users.id, userId)).run();
}

export function getProfile(db: Db, userId: number) {
  return db.select().from(t.userProfiles).where(eq(t.userProfiles.userId, userId)).get();
}

export function updateProfile(db: Db, userId: number, data: { fullName?: string; phone?: string | null }) {
  db.update(t.userProfiles).set({ ...data, updatedAt: nowIso() }).where(eq(t.userProfiles.userId, userId)).run();
}

export function listUsers(db: Db, limit = 50, offset = 0) {
  return db
    .select({
      id: t.users.id,
      email: t.users.email,
      status: t.users.status,
      createdAt: t.users.createdAt,
      fullName: t.userProfiles.fullName,
    })
    .from(t.users)
    .innerJoin(t.userProfiles, eq(t.userProfiles.userId, t.users.id))
    .orderBy(t.users.id)
    .limit(limit)
    .offset(offset)
    .all();
}

export function countUsers(db: Db): number {
  return db.select({ n: sql<number>`count(*)` }).from(t.users).get()?.n ?? 0;
}

export function setStatus(db: Db, userId: number, status: "active" | "blocked") {
  db.update(t.users).set({ status, updatedAt: nowIso() }).where(eq(t.users.id, userId)).run();
}

export { and, gt };
