import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { AppError, forbidden } from "../errors";
import * as repo from "../repositories/catalog";
import { audit } from "../repositories/security-logs";
import { removeImageFile, saveImage } from "./uploads";
import type { Ctx, SessionUser } from "./auth";

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
export const storeSchema = z.object({
  name: z.string().trim().min(3, "O nome da loja precisa ter ao menos 3 caracteres.").max(80),
  description: opt(1000),
  city: opt(80),
  uf: z.string().trim().length(2, "Use a sigla do estado (ex.: CE).").toUpperCase().optional().or(z.literal("").transform(() => undefined)).transform((v) => v ?? null),
});

export function createStore(db: Db, user: SessionUser, input: unknown, ctx: Ctx = {}) {
  if (!user.permissions.includes("store:manage_own")) throw forbidden();
  const d = storeSchema.parse(input);
  if (repo.getStoreByOwner(db, user.id)) throw new AppError(409, "store_exists", "Você já possui uma loja.");
  const s = repo.insertStore(db, { ownerId: user.id, ...d });
  audit(db, { actorUserId: user.id, action: "store.create", entity: "store", entityId: s.id, ip: ctx.ip });
  return s;
}

export function ownStore(db: Db, user: SessionUser) {
  if (!user.permissions.includes("store:manage_own")) throw forbidden();
  const s = repo.getStoreByOwner(db, user.id);
  if (!s) throw new AppError(404, "no_store", "Crie sua loja primeiro.");
  if (s.status === "blocked") throw new AppError(403, "store_blocked", "Sua loja está bloqueada. Entre em contato com o suporte.");
  return s;
}

export function updateOwnStore(db: Db, user: SessionUser, input: unknown) {
  const s = ownStore(db, user);
  repo.updateStore(db, s.id, storeSchema.parse(input));
  return repo.getStoreById(db, s.id)!;
}

export function setStoreMedia(db: Db, user: SessionUser, kind: "logo" | "cover", buf: Buffer) {
  const s = ownStore(db, user);
  const file = saveImage(buf);
  repo.updateStore(db, s.id, kind === "logo" ? { logoFile: file } : { coverFile: file });
  removeImageFile(kind === "logo" ? s.logo_file : s.cover_file);
  return file;
}

/** Admin: aprovar ou bloquear loja. */
export function moderateStore(db: Db, admin: SessionUser, storeId: number, status: unknown, ctx: Ctx = {}) {
  if (!admin.permissions.includes("stores:approve")) throw forbidden();
  const st = z.enum(["approved", "blocked", "pending"]).parse(status);
  if (!repo.setStoreStatus(db, storeId, st)) throw new AppError(404, "not_found", "Loja não encontrada.");
  audit(db, { actorUserId: admin.id, action: `store.${st}`, entity: "store", entityId: storeId, ip: ctx.ip });
}
