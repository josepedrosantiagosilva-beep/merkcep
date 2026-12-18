import { z } from "zod";
import type { Db } from "@/lib/db/client";
import type { Role } from "@/lib/db/schema";
import { AppError } from "../errors";
import * as users from "../repositories/users";
import * as sessions from "../repositories/sessions";
import * as resets from "../repositories/resets";
import * as logs from "../repositories/security-logs";
import { addDays, addMinutes, hashPassword, hashToken, newToken, nowIso, verifyPassword } from "../security";
import { sendMail } from "./mail";

export const MAX_EMAIL_FAILURES = 5;
export const MAX_IP_FAILURES = 20;
export const LOCK_WINDOW_MINUTES = 15;

const email = z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(254);
const password = z
  .string()
  .min(10, "A senha precisa ter pelo menos 10 caracteres.")
  .max(128, "A senha pode ter no máximo 128 caracteres.");

export const registerSchema = z.object({
  fullName: z.string().trim().min(3, "Informe seu nome completo.").max(120),
  email,
  password,
  phone: z.string().trim().max(20).optional(),
  accountType: z.enum(["cliente", "vendedor"]).default("cliente"),
});
export const loginSchema = z.object({ email, password: z.string().min(1, "Informe sua senha.").max(128) });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20).max(100), password });

export type Ctx = { ip?: string | null; userAgent?: string | null };
export type SessionUser = {
  id: number;
  email: string;
  fullName: string;
  roles: Role[];
  permissions: string[];
};

const sessionTtlDays = () => Number(process.env.SESSION_TTL_DAYS ?? 14);

function issueSession(db: Db, userId: number, ctx: Ctx) {
  const token = newToken();
  const expiresAt = addDays(sessionTtlDays());
  sessions.insertSession(db, { userId, tokenHash: hashToken(token), expiresAt, ip: ctx.ip, userAgent: ctx.userAgent });
  return { token, expiresAt };
}

export async function register(db: Db, input: unknown, ctx: Ctx = {}) {
  const data = registerSchema.parse(input);
  if (users.findUserByEmail(db, data.email)) {
    throw new AppError(409, "email_in_use", "Já existe uma conta com este e-mail.", { email: "E-mail já cadastrado." });
  }
  const passwordHash = await hashPassword(data.password);
  let user;
  try {
    user = users.createUser(db, {
      email: data.email,
      passwordHash,
      fullName: data.fullName,
      phone: data.phone || null,
      roles: [data.accountType],
    });
  } catch (e) {
    if (e instanceof Error && /UNIQUE/.test(e.message)) {
      throw new AppError(409, "email_in_use", "Já existe uma conta com este e-mail.", { email: "E-mail já cadastrado." });
    }
    throw e;
  }
  logs.audit(db, { actorUserId: user.id, action: "auth.register", entity: "user", entityId: user.id, metadata: { accountType: data.accountType }, ip: ctx.ip });
  return { userId: user.id, ...issueSession(db, user.id, ctx) };
}

export async function login(db: Db, input: unknown, ctx: Ctx = {}) {
  const data = loginSchema.parse(input);
  const since = addMinutes(-LOCK_WINDOW_MINUTES);
  const emailKey = `email:${data.email}`;
  const ipKey = `ip:${ctx.ip ?? "desconhecido"}`;

  if (logs.countRecentFailures(db, emailKey, since) >= MAX_EMAIL_FAILURES || logs.countRecentFailures(db, ipKey, since) >= MAX_IP_FAILURES) {
    logs.audit(db, { action: "auth.login_locked", metadata: { email: data.email }, ip: ctx.ip });
    throw new AppError(429, "too_many_attempts", `Muitas tentativas. Aguarde ${LOCK_WINDOW_MINUTES} minutos e tente de novo.`);
  }

  const user = users.findUserByEmail(db, data.email);
  const ok = await verifyPassword(user?.passwordHash ?? null, data.password);
  if (!user || !ok) {
    logs.recordAttempt(db, emailKey, false);
    logs.recordAttempt(db, ipKey, false);
    logs.audit(db, { actorUserId: user?.id, action: "auth.login_failed", ip: ctx.ip });
    throw new AppError(401, "invalid_credentials", "E-mail ou senha incorretos.");
  }
  if (user.status !== "active") {
    throw new AppError(403, "account_blocked", "Sua conta está bloqueada. Entre em contato com o suporte.");
  }
  logs.clearAttempts(db, emailKey);
  logs.audit(db, { actorUserId: user.id, action: "auth.login", ip: ctx.ip });
  return { userId: user.id, ...issueSession(db, user.id, ctx) };
}

export function logout(db: Db, token: string | undefined | null, ctx: Ctx = {}) {
  if (!token) return;
  const found = sessions.findSessionByHash(db, hashToken(token));
  sessions.deleteSessionByHash(db, hashToken(token));
  if (found) logs.audit(db, { actorUserId: found.user.id, action: "auth.logout", ip: ctx.ip });
}

/** Resolve o usuário da sessão a partir do token do cookie. Retorna null se inválida/expirada/bloqueada. */
export function getSessionUser(db: Db, token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const row = sessions.findSessionByHash(db, hashToken(token));
  if (!row) return null;
  if (row.expiresAt <= nowIso()) {
    sessions.deleteSessionByHash(db, hashToken(token));
    return null;
  }
  if (row.user.status !== "active") return null;
  const profile = users.getProfile(db, row.user.id);
  return {
    id: row.user.id,
    email: row.user.email,
    fullName: profile?.fullName ?? row.user.email,
    roles: users.getRoles(db, row.user.id),
    permissions: users.getPermissions(db, row.user.id),
  };
}

/** Resposta sempre genérica: não revela se o e-mail existe. */
export async function requestPasswordReset(db: Db, input: unknown, ctx: Ctx = {}) {
  const { email: addr } = forgotSchema.parse(input);
  const key = `reset:${addr}`;
  if (logs.countRecentFailures(db, key, addMinutes(-LOCK_WINDOW_MINUTES)) >= 3) return;
  logs.recordAttempt(db, key, false);
  const user = users.findUserByEmail(db, addr);
  if (!user || user.status !== "active") return;
  const token = newToken();
  resets.insertReset(db, user.id, hashToken(token), addMinutes(60));
  logs.audit(db, { actorUserId: user.id, action: "auth.reset_requested", ip: ctx.ip });
  const base = process.env.APP_URL ?? "http://localhost:3000";
  await sendMail({
    to: user.email,
    subject: "Redefinir sua senha na merkCep",
    text: `Use o link abaixo para criar uma nova senha. Ele vale por 1 hora.\n\n${base}/redefinir-senha?token=${token}\n\nSe você não pediu isso, ignore este e-mail.`,
  });
}

export async function resetPassword(db: Db, input: unknown, ctx: Ctx = {}) {
  const data = resetSchema.parse(input);
  const reset = resets.findReset(db, hashToken(data.token));
  if (!reset || reset.usedAt || reset.expiresAt <= nowIso()) {
    throw new AppError(400, "invalid_token", "Este link expirou ou já foi usado. Peça um novo.");
  }
  const passwordHash = await hashPassword(data.password);
  db.transaction(() => {
    users.setPassword(db, reset.userId, passwordHash);
    resets.markResetUsed(db, reset.id);
    sessions.deleteSessionsOfUser(db, reset.userId);
    logs.audit(db, { actorUserId: reset.userId, action: "auth.password_reset", ip: ctx.ip });
  });
}
