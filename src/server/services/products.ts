import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { AppError, forbidden } from "../errors";
import * as repo from "../repositories/catalog";
import { audit } from "../repositories/security-logs";
import { removeImageFile, saveImage } from "./uploads";
import { ownStore } from "./store";
import type { Ctx, SessionUser } from "./auth";

const text = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const productSchema = z.object({
  categoryId: z.number().int().positive("Escolha uma categoria."),
  title: z.string().trim().min(3, "O título precisa ter ao menos 3 caracteres.").max(150),
  brandName: text(60), description: text(4000), model: text(80), version: text(80), sku: text(60),
  gtin: z.string().trim().regex(/^\d{8,14}$/, "O código de barras (GTIN/EAN) deve ter de 8 a 14 dígitos.").optional().nullable().or(z.literal("").transform(() => null)).transform((v) => v ?? null),
  condition: z.enum(["novo", "usado", "recondicionado"]).default("novo"),
  priceCents: z.number().int("O preço deve estar em centavos inteiros.").min(1, "Informe um preço maior que zero.").max(100_000_000_00),
  shippingCents: z.number().int().min(0, "O frete não pode ser negativo.").max(10_000_00).default(0),
  deliveryDays: z.number().int().min(1, "Prazo mínimo de 1 dia.").max(90).default(7),
  stock: z.number().int().min(0, "O estoque não pode ser negativo.").max(1_000_000),
  attributes: z.array(z.object({ name: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(200) })).max(20).default([]),
});

function checkCategory(db: Db, id: number) {
  if (!repo.getCategory(db, id)) throw new AppError(422, "validation", "Categoria inválida.", { categoryId: "Escolha uma categoria válida." });
}

export function createProduct(db: Db, user: SessionUser, input: unknown, ctx: Ctx = {}) {
  const store = ownStore(db, user);
  const d = productSchema.parse(input);
  checkCategory(db, d.categoryId);
  try {
    const p = repo.insertProduct(db, store.id, d);
    audit(db, { actorUserId: user.id, action: "product.create", entity: "product", entityId: p.id, ip: ctx.ip });
    return p;
  } catch (e) { throw skuConflict(e); }
}

export function updateProduct(db: Db, user: SessionUser, id: number, input: unknown, ctx: Ctx = {}) {
  const store = ownStore(db, user);
  const d = productSchema.parse(input);
  checkCategory(db, d.categoryId);
  try {
    const p = repo.updateProduct(db, store.id, id, d);
    if (!p) throw new AppError(404, "not_found", "Produto não encontrado.");
    audit(db, { actorUserId: user.id, action: "product.update", entity: "product", entityId: id, ip: ctx.ip });
    return p;
  } catch (e) { throw skuConflict(e); }
}

function skuConflict(e: unknown) {
  if (e instanceof Error && /UNIQUE constraint failed: products\.store_id, products\.sku/.test(e.message))
    return new AppError(409, "sku_taken", "Você já tem um produto com este SKU.", { sku: "SKU já utilizado na sua loja." });
  return e;
}

/** Vendedor: ativar/desativar/excluir (arquivar) o próprio produto. */
export function setOwnStatus(db: Db, user: SessionUser, id: number, status: unknown, ctx: Ctx = {}) {
  const store = ownStore(db, user);
  const st = z.enum(["active", "inactive", "archived"]).parse(status);
  const p = repo.getOwnProduct(db, store.id, id);
  if (!p) throw new AppError(404, "not_found", "Produto não encontrado.");
  if (p.status === "blocked") throw new AppError(403, "blocked", "Este produto foi bloqueado pela moderação.");
  repo.setProductStatus(db, id, st, store.id);
  audit(db, { actorUserId: user.id, action: `product.${st}`, entity: "product", entityId: id, ip: ctx.ip });
}

export function uploadProductImage(db: Db, user: SessionUser, productId: number, buf: Buffer) {
  const store = ownStore(db, user);
  if (!repo.getOwnProduct(db, store.id, productId)) throw new AppError(404, "not_found", "Produto não encontrado.");
  const file = saveImage(buf);
  if (!repo.addImage(db, productId, file)) {
    removeImageFile(file);
    throw new AppError(422, "too_many_images", "Cada produto pode ter no máximo 6 imagens.");
  }
  return file;
}

export function removeProductImage(db: Db, user: SessionUser, productId: number, imageId: number) {
  const store = ownStore(db, user);
  if (!repo.getOwnProduct(db, store.id, productId)) throw new AppError(404, "not_found", "Produto não encontrado.");
  const file = repo.deleteImage(db, productId, imageId);
  if (!file) throw new AppError(404, "not_found", "Imagem não encontrada.");
  removeImageFile(file);
}

/** Admin: moderação de produtos de qualquer loja. */
export function moderateProduct(db: Db, admin: SessionUser, id: number, status: unknown, ctx: Ctx = {}) {
  if (!admin.permissions.includes("products:moderate")) throw forbidden();
  const st = z.enum(["blocked", "inactive"]).parse(status);
  if (!repo.setProductStatus(db, id, st)) throw new AppError(404, "not_found", "Produto não encontrado.");
  audit(db, { actorUserId: admin.id, action: `product.moderate.${st}`, entity: "product", entityId: id, ip: ctx.ip });
}

export function createCategory(db: Db, admin: SessionUser, input: unknown) {
  if (!admin.permissions.includes("categories:manage")) throw forbidden();
  const d = z.object({ name: z.string().trim().min(2).max(60), parentId: z.number().int().positive().nullable().optional() }).parse(input);
  if (d.parentId && !repo.getCategory(db, d.parentId)) throw new AppError(422, "validation", "Categoria pai inválida.");
  const c = repo.insertCategory(db, d);
  audit(db, { actorUserId: admin.id, action: "category.create", entity: "category", entityId: c.id });
  return c;
}
