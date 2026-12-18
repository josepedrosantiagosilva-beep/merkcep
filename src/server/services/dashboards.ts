import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { AppError } from "../errors";
import * as commerce from "../repositories/commerce";
import { audit } from "../repositories/security-logs";
import { requirePermission } from "./rbac";
import type { Ctx, SessionUser } from "./auth";

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
const one = <T>(db: Db, sql: string, ...args: unknown[]) => db.$client.prepare(sql).get(...args) as T;

/** "Venda" = pedido pago em diante (pagamento confirmado) e não cancelado. */
const SOLD = `status IN ('paid','processing','shipped','delivered')`;

export function sellerSales(db: Db, storeId: number) {
  const s = one<{ orders: number; revenue: number; pending: number; to_ship: number }>(db,
    `SELECT coalesce(sum(${SOLD}),0) AS orders, coalesce(sum(CASE WHEN ${SOLD} THEN subtotal_cents END),0) AS revenue,
       coalesce(sum(status='pending_payment'),0) AS pending, coalesce(sum(status IN ('paid','processing')),0) AS to_ship
     FROM orders WHERE store_id = ?`, storeId);
  const r = one<{ avg: number | null; n: number }>(db, "SELECT avg(store_rating) AS avg, count(*) AS n FROM reviews WHERE store_id = ? AND status = 'published'", storeId);
  return { orders: s.orders, revenue_cents: s.revenue, pending_payment: s.pending, to_ship: s.to_ship, rating_avg: r.avg, rating_count: r.n };
}

export function platformStats(db: Db, admin: SessionUser) {
  requirePermission(admin, "admin:access");
  const c = <T,>(sql: string, ...a: unknown[]) => one<T>(db, sql, ...a);
  const users = c<{ n: number; blocked: number }>("SELECT count(*) AS n, coalesce(sum(status='blocked'),0) AS blocked FROM users");
  const sellers = c<{ n: number }>("SELECT count(DISTINCT ur.user_id) AS n FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.name = 'vendedor'").n;
  const stores = c<{ n: number; pending: number }>("SELECT count(*) AS n, coalesce(sum(status='pending'),0) AS pending FROM stores");
  const products = c<{ n: number; active: number }>("SELECT count(*) AS n, coalesce(sum(status='active'),0) AS active FROM products WHERE status <> 'archived'");
  const orders = c<{ n: number; gmv: number; commission: number }>(`SELECT count(*) AS n, coalesce(sum(CASE WHEN ${SOLD} THEN total_cents END),0) AS gmv, coalesce(sum(CASE WHEN ${SOLD} THEN commission_cents END),0) AS commission FROM orders`);
  const negs = c<{ n: number; accepted: number }>("SELECT count(*) AS n, coalesce(sum(accepted_at IS NOT NULL),0) AS accepted FROM negotiations");
  const openReports = c<{ n: number; products: number }>("SELECT count(*) AS n, count(DISTINCT CASE WHEN target_type='product' THEN target_id END) AS products FROM reports WHERE status='open'");
  const growth = (table: string, col = "created_at", where = "1=1") => ({
    last7: c<{ n: number }>(`SELECT count(*) AS n FROM ${table} WHERE ${where} AND ${col} >= ?`, iso(7)).n,
    prev7: c<{ n: number }>(`SELECT count(*) AS n FROM ${table} WHERE ${where} AND ${col} >= ? AND ${col} < ?`, iso(14), iso(7)).n,
  });
  return {
    users: users.n, blockedUsers: users.blocked, sellers, stores: stores.n, pendingStores: stores.pending, products: products.n, activeProducts: products.active,
    orders: orders.n, gmvCents: orders.gmv, commissionCents: orders.commission, negotiations: negs.n, negotiationsAccepted: negs.accepted,
    openReports: openReports.n, reportedProducts: openReports.products,
    growth: { users: growth("users"), orders: growth("orders"), negotiations: growth("negotiations") },
  };
}

export const allOrders = (db: Db, admin: SessionUser) => (requirePermission(admin, "orders:view_all"), commerce.listOrdersAll(db));

export function allNegotiations(db: Db, admin: SessionUser, limit = 100) {
  requirePermission(admin, "orders:view_all");
  return db.$client.prepare(
    `SELECT n.id, n.status, n.quantity, n.list_price_cents, n.current_price_cents, n.agreed_price_cents, n.used_at, n.created_at, n.updated_at,
       p.title AS product_title, s.name AS store_name, cp.full_name AS customer_name
     FROM negotiations n JOIN products p ON p.id = n.product_id JOIN stores s ON s.id = n.store_id JOIN user_profiles cp ON cp.user_id = n.customer_user_id
     ORDER BY n.id DESC LIMIT ?`,
  ).all(limit) as { id: number; status: string; quantity: number; list_price_cents: number; current_price_cents: number; agreed_price_cents: number | null; used_at: string | null; created_at: string; updated_at: string; product_title: string; store_name: string; customer_name: string }[];
}

export function auditLog(db: Db, admin: SessionUser, opts: { action?: string; limit?: number } = {}) {
  requirePermission(admin, "audit:view");
  return db.$client.prepare(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.ip, a.created_at, a.metadata, u.email AS actor_email
     FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id WHERE (? IS NULL OR a.action LIKE ? ESCAPE '\\') ORDER BY a.id DESC LIMIT ?`,
  ).all(opts.action ?? null, opts.action ? `${opts.action.replace(/[\\%_]/g, "\\$&")}%` : null, Math.min(opts.limit ?? 100, 500)) as { id: number; action: string; entity: string | null; entity_id: string | null; ip: string | null; created_at: string; metadata: string | null; actor_email: string | null }[];
}

const settingsSchema = z.object({
  commissionPercent: z.coerce.number().min(0, "Mínimo 0%.").max(30, "Máximo 30%.").optional(),
  paymentWindowHours: z.coerce.number().int().min(1).max(168).optional(),
});
export const getSettings = (db: Db) => ({
  commissionBps: Number(commerce.getSetting(db, "commission_bps") ?? 0),
  paymentWindowHours: Number(commerce.getSetting(db, "payment_window_hours") ?? 24),
});
export function updateSettings(db: Db, admin: SessionUser, input: unknown, ctx: Ctx = {}) {
  requirePermission(admin, "settings:manage");
  const d = settingsSchema.parse(input);
  if (d.commissionPercent == null && d.paymentWindowHours == null) throw new AppError(422, "validation", "Nada para alterar.");
  db.$client.transaction(() => {
    if (d.commissionPercent != null) commerce.setSetting(db, "commission_bps", String(Math.round(d.commissionPercent * 100)));
    if (d.paymentWindowHours != null) commerce.setSetting(db, "payment_window_hours", String(d.paymentWindowHours));
    audit(db, { actorUserId: admin.id, action: "settings.update", entity: "platform_settings", metadata: d, ip: ctx.ip });
  })();
}
