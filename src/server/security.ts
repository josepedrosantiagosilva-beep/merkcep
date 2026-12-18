import crypto from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

export function newToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function hashPassword(password: string): Promise<string> {
  return hash(password); // Argon2id por padrão
}

let dummyHash: Promise<string> | null = null;

/** Verifica a senha; se o hash não existe, gasta o mesmo tempo para não revelar se o e-mail existe. */
export async function verifyPassword(stored: string | null, password: string): Promise<boolean> {
  if (!stored) {
    dummyHash ??= hash("senha-inexistente-para-equalizar-tempo");
    await verify(await dummyHash, password).catch(() => false);
    return false;
  }
  return verify(stored, password).catch(() => false);
}

export const nowIso = () => new Date().toISOString();
export const addMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
export const addDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
