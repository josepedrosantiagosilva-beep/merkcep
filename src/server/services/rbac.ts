import type { Role } from "@/lib/db/schema";
import { forbidden, unauthorized } from "../errors";
import type { SessionUser } from "./auth";

export function requireUser(user: SessionUser | null): SessionUser {
  if (!user) throw unauthorized();
  return user;
}

export function requireRole(user: SessionUser | null, ...allowed: Role[]): SessionUser {
  const u = requireUser(user);
  if (!u.roles.some((r) => allowed.includes(r))) throw forbidden();
  return u;
}

export function requirePermission(user: SessionUser | null, code: string): SessionUser {
  const u = requireUser(user);
  if (!u.permissions.includes(code)) throw forbidden();
  return u;
}

/** Área inicial de cada perfil. */
export function homeFor(user: SessionUser): string {
  if (user.roles.includes("admin")) return "/admin";
  if (user.roles.includes("vendedor")) return "/vendedor";
  return "/conta";
}
