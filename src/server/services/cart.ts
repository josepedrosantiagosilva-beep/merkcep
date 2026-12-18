import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { groupByStore, ISSUE_TEXT } from "@/lib/cart";
import { AppError } from "../errors";
import * as repo from "../repositories/commerce";
import { getNegotiationDetail } from "../repositories/negotiations";
import { getPublicProduct } from "../repositories/search";
import { getStoreById } from "../repositories/catalog";
import { requirePermission } from "./rbac";
import type { SessionUser } from "./auth";

export const MAX_ITEM_QTY = 20;
const qtySchema = z.coerce.number().int("Quantidade inválida.").min(1, "Quantidade mínima: 1.").max(MAX_ITEM_QTY, `Quantidade máxima por item: ${MAX_ITEM_QTY}.`);
const addSchema = z.object({ productId: z.coerce.number().int().positive(), quantity: qtySchema.default(1) });

const buyer = (user: SessionUser | null) => requirePermission(user, "orders:view_own");

function visibleProduct(db: Db, user: SessionUser, productId: number) {
  const p = getPublicProduct(db, productId);
  if (!p) throw new AppError(404, "not_found", "Produto não encontrado.");
  const store = getStoreById(db, p.store_id);
  if (store?.owner_user_id === user.id) throw new AppError(403, "own_store", ISSUE_TEXT.own_store);
  return p;
}

export function getCart(db: Db, user: SessionUser) {
  const u = buyer(user);
  const lines = repo.cartLines(db, u.id);
  const g = groupByStore(lines, u.id);
  return { ...g, count: lines.reduce((a, l) => a + l.quantity, 0), empty: lines.length === 0 };
}

export function addToCart(db: Db, user: SessionUser, input: unknown) {
  const u = buyer(user);
  const { productId, quantity } = addSchema.parse(input);
  const p = visibleProduct(db, u, productId);
  if (p.stock < 1) throw new AppError(409, "out_of_stock", "Produto sem estoque.");
  return db.$client.transaction(() => {
    const cartId = repo.getOrCreateCartId(db, u.id);
    const cur = repo.findCartItem(db, cartId, productId);
    if (cur?.negotiation_id) throw new AppError(409, "deal_item", "Este item está no carrinho com preço negociado. Remova-o para comprar pelo preço de tabela.");
    const next = Math.min((cur?.quantity ?? 0) + quantity, MAX_ITEM_QTY);
    if (next > p.stock) throw new AppError(409, "stock", `Estoque insuficiente: restam ${p.stock}.`);
    repo.upsertCartItem(db, cartId, productId, next, null);
    repo.touchCart(db, cartId);
    return { quantity: next };
  })();
}

export function setCartQuantity(db: Db, user: SessionUser, productId: number, input: unknown) {
  const u = buyer(user);
  const quantity = qtySchema.parse((input as { quantity?: unknown })?.quantity);
  const cartId = repo.getOrCreateCartId(db, u.id);
  const cur = repo.findCartItem(db, cartId, productId);
  if (!cur) throw new AppError(404, "not_found", "Item não está no carrinho.");
  if (cur.negotiation_id) throw new AppError(409, "deal_item", "A quantidade de um item negociado não pode ser alterada.");
  const p = visibleProduct(db, u, productId);
  if (quantity > p.stock) throw new AppError(409, "stock", `Estoque insuficiente: restam ${p.stock}.`);
  repo.upsertCartItem(db, cartId, productId, quantity, null);
  repo.touchCart(db, cartId);
}

export function removeFromCart(db: Db, user: SessionUser, productId: number) {
  const u = buyer(user);
  const cartId = repo.getOrCreateCartId(db, u.id);
  if (!repo.removeCartItem(db, cartId, productId)) throw new AppError(404, "not_found", "Item não está no carrinho.");
  repo.touchCart(db, cartId);
}

/** Leva a condição negociada aceita para o carrinho. O valor só é "gasto" (uso único) no checkout. */
export function addDealToCart(db: Db, user: SessionUser, negotiationId: number) {
  const u = buyer(user);
  const n = getNegotiationDetail(db, negotiationId);
  if (!n || n.customer_user_id !== u.id) throw new AppError(404, "not_found", "Negociação não encontrada.");
  const now = new Date().toISOString();
  if (n.status !== "accepted" || n.used_at || !n.valid_until || n.valid_until <= now)
    throw new AppError(409, "deal_invalid", "Esta condição negociada não está mais válida.");
  const p = visibleProduct(db, u, n.product_id);
  if (p.stock < n.quantity) throw new AppError(409, "stock", `Estoque insuficiente para a quantidade negociada: restam ${p.stock}.`);
  return db.$client.transaction(() => {
    const cartId = repo.getOrCreateCartId(db, u.id);
    repo.upsertCartItem(db, cartId, n.product_id, n.quantity, n.id);
    repo.touchCart(db, cartId);
  })();
}
