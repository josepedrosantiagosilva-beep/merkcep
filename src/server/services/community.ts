import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { AppError } from "../errors";
import * as repo from "../repositories/community";
import { getProduct, getStoreById } from "../repositories/catalog";
import { getPublicProduct } from "../repositories/search";
import { audit } from "../repositories/security-logs";
import { notify } from "../repositories/notifications";
import { requirePermission, requireUser } from "./rbac";
import { moderateProduct } from "./products";
import { moderateStore } from "./store";
import type { Ctx, SessionUser } from "./auth";

// ---------- avaliações ----------
const stars = (label: string) => z.coerce.number().int(`${label}: use uma nota de 1 a 5.`).min(1, `${label}: use uma nota de 1 a 5.`).max(5, `${label}: use uma nota de 1 a 5.`);
const reviewSchema = z.object({
  orderItemId: z.coerce.number().int().positive(),
  productRating: stars("Produto"), storeRating: stars("Loja"),
  comment: z.string().trim().max(1000, "O comentário pode ter no máximo 1000 caracteres.").optional().transform((v) => v || null),
});

/** Só o comprador, e só de item de pedido ENTREGUE, uma vez por item: toda avaliação é "compra verificada". */
export function createReview(db: Db, user: SessionUser, input: unknown) {
  const u = requirePermission(user, "reviews:create");
  const d = reviewSchema.parse(input);
  return db.$client.transaction(() => {
    const it = repo.reviewableItem(db, d.orderItemId);
    if (!it || it.customer_user_id !== u.id) throw new AppError(404, "not_found", "Item de pedido não encontrado.");
    if (it.status !== "delivered") throw new AppError(409, "not_delivered", "Você só pode avaliar depois de confirmar o recebimento.");
    if (it.reviewed) throw new AppError(409, "already_reviewed", "Você já avaliou este item.");
    const id = Number(repo.insertReview(db, { orderItemId: it.id, customerId: u.id, productId: it.product_id, storeId: it.store_id, productRating: d.productRating, storeRating: d.storeRating, comment: d.comment ?? null }));
    const store = getStoreById(db, it.store_id);
    if (store) notify(db, store.owner_user_id, { type: "review", title: "Nova avaliação recebida", body: `Loja ${d.storeRating}★ · Produto ${d.productRating}★`, link: `/loja/${store.slug}` });
    return id;
  })();
}

export function setReviewVisibility(db: Db, admin: SessionUser, id: number, status: unknown, ctx: Ctx = {}) {
  requirePermission(admin, "reviews:moderate");
  const s = z.enum(["published", "hidden"]).parse(status);
  if (!repo.setReviewStatus(db, id, s)) throw new AppError(404, "not_found", "Avaliação não encontrada.");
  audit(db, { actorUserId: admin.id, action: `review.${s}`, entity: "review", entityId: id, ip: ctx.ip });
}

// ---------- favoritos ----------
export function toggleFavorite(db: Db, user: SessionUser, productId: number) {
  const u = requireUser(user);
  if (!getPublicProduct(db, productId)) throw new AppError(404, "not_found", "Produto não encontrado.");
  if (repo.isFavorite(db, u.id, productId)) { repo.removeFavorite(db, u.id, productId); return { favorite: false }; }
  repo.addFavorite(db, u.id, productId);
  return { favorite: true };
}

// ---------- denúncias ----------
const reportSchema = z.object({
  targetType: z.enum(["product", "store", "review"]),
  targetId: z.coerce.number().int().positive(),
  reason: z.string().trim().min(5, "Conte em poucas palavras o que há de errado.").max(500),
});

export function createReport(db: Db, user: SessionUser, input: unknown, ctx: Ctx = {}) {
  const u = requireUser(user);
  const d = reportSchema.parse(input);
  const exists = d.targetType === "product" ? !!getProduct(db, d.targetId) : d.targetType === "store" ? !!getStoreById(db, d.targetId) : !!repo.getReview(db, d.targetId);
  if (!exists) throw new AppError(404, "not_found", "Item denunciado não encontrado.");
  if (d.targetType === "store" && getStoreById(db, d.targetId)?.owner_user_id === u.id) throw new AppError(403, "own", "Você não pode denunciar a própria loja.");
  try {
    const id = repo.insertReport(db, { reporterId: u.id, type: d.targetType, targetId: d.targetId, reason: d.reason });
    audit(db, { actorUserId: u.id, action: "report.create", entity: d.targetType, entityId: d.targetId, ip: ctx.ip });
    return id;
  } catch (e) {
    if (String(e).includes("UNIQUE")) throw new AppError(409, "duplicate", "Você já denunciou este item e a denúncia está em análise.");
    throw e;
  }
}

const resolveSchema = z.object({
  resolution: z.enum(["resolved", "dismissed"]),
  note: z.string().trim().max(500).optional().transform((v) => v || null),
  /** Ação opcional aplicada ao alvo junto com a resolução. */
  action: z.enum(["block_product", "block_store", "hide_review"]).optional(),
});

export function resolveReportAsAdmin(db: Db, admin: SessionUser, id: number, input: unknown, ctx: Ctx = {}) {
  requirePermission(admin, "reports:manage");
  const d = resolveSchema.parse(input);
  return db.$client.transaction(() => {
    const r = repo.getReport(db, id);
    if (!r) throw new AppError(404, "not_found", "Denúncia não encontrada.");
    if (r.status !== "open") throw new AppError(409, "closed", "Esta denúncia já foi tratada.");
    if (d.action === "block_product" && r.target_type === "product") moderateProduct(db, admin, r.target_id, "blocked", ctx);
    else if (d.action === "block_store" && r.target_type === "store") moderateStore(db, admin, r.target_id, "blocked", ctx);
    else if (d.action === "hide_review" && r.target_type === "review") setReviewVisibility(db, admin, r.target_id, "hidden", ctx);
    else if (d.action) throw new AppError(422, "validation", "Esta ação não se aplica ao tipo de item denunciado.");
    repo.resolveReport(db, id, d.resolution, d.note ?? null, admin.id);
    audit(db, { actorUserId: admin.id, action: `report.${d.resolution}`, entity: "report", entityId: id, metadata: { action: d.action ?? null }, ip: ctx.ip });
    notify(db, r.reporter_user_id, { type: "report", title: "Sua denúncia foi analisada", body: "Obrigado por ajudar a manter a merkCep confiável." });
  })();
}
