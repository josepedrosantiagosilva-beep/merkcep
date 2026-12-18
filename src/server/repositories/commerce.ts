import type { Db } from "@/lib/db/client";

const now = () => new Date().toISOString();

// ---------- tipos ----------
export type OrderStatus = "pending_payment" | "paid" | "processing" | "shipped" | "delivered" | "cancelled";
export type PaymentMethod = "pix" | "boleto" | "cartao";
export type OrderRow = {
  id: number; code: string; checkout_group: string; customer_user_id: number; store_id: number; status: OrderStatus;
  subtotal_cents: number; shipping_cents: number; total_cents: number; commission_bps: number; commission_cents: number;
  delivery_days: number; payment_expires_at: string; ship_name: string; ship_cep: string; ship_street: string; ship_number: string;
  ship_complement: string | null; ship_district: string; ship_city: string; ship_uf: string; cancel_reason: string | null; created_at: string; updated_at: string;
};
export type OrderDetail = OrderRow & { store_name: string; store_slug: string; store_owner_user_id: number; customer_name: string };
export type OrderItemRow = { id: number; order_id: number; product_id: number | null; title: string; unit_price_cents: number; list_price_cents: number; quantity: number; negotiation_id: number | null; reviewed: number };
export type PaymentRow = { id: number; order_id: number; method: PaymentMethod; provider: string; provider_ref: string | null; status: string; amount_cents: number; paid_at: string | null };
export type ShipmentRow = { order_id: number; carrier: string | null; tracking_code: string | null; status: string; shipped_at: string | null; delivered_at: string | null };

// ---------- carrinho ----------
export type CartLine = {
  item_id: number; product_id: number; quantity: number; negotiation_id: number | null;
  title: string; price_cents: number; shipping_cents: number; delivery_days: number; stock: number; status: string;
  store_id: number; store_name: string; store_slug: string; store_status: string; owner_status: string; owner_user_id: number; image: string | null;
  deal_agreed_cents: number | null; deal_status: string | null; deal_valid_until: string | null; deal_used_at: string | null; deal_customer: number | null; deal_quantity: number | null;
};

export function getOrCreateCartId(db: Db, userId: number): number {
  const c = db.$client.prepare("SELECT id FROM carts WHERE user_id = ?").get(userId) as { id: number } | undefined;
  if (c) return c.id;
  return Number(db.$client.prepare("INSERT INTO carts (user_id, updated_at) VALUES (?, ?)").run(userId, now()).lastInsertRowid);
}
export const touchCart = (db: Db, cartId: number) => db.$client.prepare("UPDATE carts SET updated_at = ? WHERE id = ?").run(now(), cartId);

export const cartLines = (db: Db, userId: number) =>
  db.$client.prepare(
    `SELECT ci.id AS item_id, ci.product_id, ci.quantity, ci.negotiation_id,
       p.title, p.price_cents, p.shipping_cents, p.delivery_days, p.stock, p.status,
       s.id AS store_id, s.name AS store_name, s.slug AS store_slug, s.status AS store_status, u.status AS owner_status, s.owner_user_id,
       (SELECT file_name FROM product_images i WHERE i.product_id = p.id ORDER BY position, id LIMIT 1) AS image,
       n.agreed_price_cents AS deal_agreed_cents, n.status AS deal_status, n.valid_until AS deal_valid_until, n.used_at AS deal_used_at,
       n.customer_user_id AS deal_customer, n.quantity AS deal_quantity
     FROM carts c JOIN cart_items ci ON ci.cart_id = c.id JOIN products p ON p.id = ci.product_id
       JOIN stores s ON s.id = p.store_id JOIN users u ON u.id = s.owner_user_id LEFT JOIN negotiations n ON n.id = ci.negotiation_id
     WHERE c.user_id = ? ORDER BY s.id, ci.id`,
  ).all(userId) as CartLine[];

export const cartCount = (db: Db, userId: number) =>
  (db.$client.prepare("SELECT COALESCE(SUM(ci.quantity),0) AS n FROM carts c JOIN cart_items ci ON ci.cart_id = c.id WHERE c.user_id = ?").get(userId) as { n: number }).n;

export const findCartItem = (db: Db, cartId: number, productId: number) =>
  db.$client.prepare("SELECT id, quantity, negotiation_id FROM cart_items WHERE cart_id = ? AND product_id = ?").get(cartId, productId) as { id: number; quantity: number; negotiation_id: number | null } | undefined;
export const upsertCartItem = (db: Db, cartId: number, productId: number, quantity: number, negotiationId: number | null) =>
  db.$client.prepare(
    `INSERT INTO cart_items (cart_id, product_id, quantity, negotiation_id, created_at) VALUES (?,?,?,?,?)
     ON CONFLICT(cart_id, product_id) DO UPDATE SET quantity = excluded.quantity, negotiation_id = excluded.negotiation_id`,
  ).run(cartId, productId, quantity, negotiationId, now());
export const removeCartItem = (db: Db, cartId: number, productId: number) =>
  db.$client.prepare("DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?").run(cartId, productId).changes;
export const clearCart = (db: Db, cartId: number) => db.$client.prepare("DELETE FROM cart_items WHERE cart_id = ?").run(cartId);

// ---------- endereços ----------
export type AddressRow = { id: number; user_id: number; label: string | null; cep: string; street: string; number: string; complement: string | null; district: string; city: string; uf: string; is_default: number };
export const listAddresses = (db: Db, userId: number) =>
  db.$client.prepare("SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, id").all(userId) as AddressRow[];
export const getAddress = (db: Db, userId: number, id: number) =>
  db.$client.prepare("SELECT * FROM user_addresses WHERE id = ? AND user_id = ?").get(id, userId) as AddressRow | undefined;
export function insertAddress(db: Db, userId: number, a: Omit<AddressRow, "id" | "user_id" | "is_default">) {
  const first = listAddresses(db, userId).length === 0;
  const id = db.$client.prepare(
    "INSERT INTO user_addresses (user_id,label,cep,street,number,complement,district,city,uf,is_default,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
  ).run(userId, a.label, a.cep, a.street, a.number, a.complement, a.district, a.city, a.uf, first ? 1 : 0, now()).lastInsertRowid;
  return Number(id);
}
export function setDefaultAddress(db: Db, userId: number, id: number) {
  db.$client.transaction(() => {
    db.$client.prepare("UPDATE user_addresses SET is_default = 0 WHERE user_id = ?").run(userId);
    db.$client.prepare("UPDATE user_addresses SET is_default = 1 WHERE user_id = ? AND id = ?").run(userId, id);
  })();
}
export const deleteAddress = (db: Db, userId: number, id: number) => db.$client.prepare("DELETE FROM user_addresses WHERE id = ? AND user_id = ?").run(id, userId).changes;

// ---------- pedidos ----------
export function insertOrder(db: Db, o: {
  code: string; group: string; customerId: number; storeId: number; subtotal: number; shipping: number; commissionBps: number; commission: number;
  deliveryDays: number; paymentExpiresAt: string; addr: { name: string; cep: string; street: string; number: string; complement: string | null; district: string; city: string; uf: string };
}) {
  const id = db.$client.prepare(
    `INSERT INTO orders (code,checkout_group,customer_user_id,store_id,subtotal_cents,shipping_cents,total_cents,commission_bps,commission_cents,delivery_days,payment_expires_at,
       ship_name,ship_cep,ship_street,ship_number,ship_complement,ship_district,ship_city,ship_uf,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(o.code, o.group, o.customerId, o.storeId, o.subtotal, o.shipping, o.subtotal + o.shipping, o.commissionBps, o.commission, o.deliveryDays, o.paymentExpiresAt,
    o.addr.name, o.addr.cep, o.addr.street, o.addr.number, o.addr.complement, o.addr.district, o.addr.city, o.addr.uf, now(), now()).lastInsertRowid;
  return Number(id);
}
export const insertOrderItem = (db: Db, i: { orderId: number; productId: number; title: string; unit: number; list: number; quantity: number; negotiationId: number | null }) =>
  db.$client.prepare("INSERT INTO order_items (order_id,product_id,title,unit_price_cents,list_price_cents,quantity,negotiation_id) VALUES (?,?,?,?,?,?,?)")
    .run(i.orderId, i.productId, i.title, i.unit, i.list, i.quantity, i.negotiationId);
export const insertPayment = (db: Db, p: { orderId: number; method: PaymentMethod; provider: string; providerRef: string | null; amount: number }) =>
  db.$client.prepare("INSERT INTO payments (order_id,method,provider,provider_ref,amount_cents,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
    .run(p.orderId, p.method, p.provider, p.providerRef, p.amount, now(), now());
export const insertHistory = (db: Db, orderId: number, from: OrderStatus | null, to: OrderStatus, actor: number | null, note?: string | null) =>
  db.$client.prepare("INSERT INTO order_status_history (order_id,from_status,to_status,actor_user_id,note,created_at) VALUES (?,?,?,?,?,?)").run(orderId, from, to, actor, note ?? null, now());

const ORDER_DETAIL = `SELECT o.*, s.name AS store_name, s.slug AS store_slug, s.owner_user_id AS store_owner_user_id, cp.full_name AS customer_name
  FROM orders o JOIN stores s ON s.id = o.store_id JOIN user_profiles cp ON cp.user_id = o.customer_user_id`;
export const getOrderDetail = (db: Db, id: number) => db.$client.prepare(`${ORDER_DETAIL} WHERE o.id = ?`).get(id) as OrderDetail | undefined;
export const getOrderByCode = (db: Db, code: string) => db.$client.prepare(`${ORDER_DETAIL} WHERE o.code = ?`).get(code) as OrderDetail | undefined;
export const listOrdersForCustomer = (db: Db, userId: number) => db.$client.prepare(`${ORDER_DETAIL} WHERE o.customer_user_id = ? ORDER BY o.id DESC`).all(userId) as OrderDetail[];
export const listOrdersForStore = (db: Db, storeId: number) => db.$client.prepare(`${ORDER_DETAIL} WHERE o.store_id = ? ORDER BY o.id DESC`).all(storeId) as OrderDetail[];
export const listOrdersAll = (db: Db, limit = 100) => db.$client.prepare(`${ORDER_DETAIL} ORDER BY o.id DESC LIMIT ?`).all(limit) as OrderDetail[];
export const orderItems = (db: Db, orderId: number) =>
  db.$client.prepare("SELECT i.*, (SELECT count(*) FROM reviews r WHERE r.order_item_id = i.id) AS reviewed FROM order_items i WHERE i.order_id = ? ORDER BY i.id").all(orderId) as OrderItemRow[];
export const orderPayment = (db: Db, orderId: number) => db.$client.prepare("SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1").get(orderId) as PaymentRow | undefined;
export const orderShipment = (db: Db, orderId: number) => db.$client.prepare("SELECT * FROM shipments WHERE order_id = ?").get(orderId) as ShipmentRow | undefined;
export const orderHistory = (db: Db, orderId: number) =>
  db.$client.prepare("SELECT from_status, to_status, note, created_at FROM order_status_history WHERE order_id = ? ORDER BY id").all(orderId) as { from_status: string | null; to_status: string; note: string | null; created_at: string }[];

/** Transição condicional de status (só se o pedido ainda está no estado que o chamador viu). */
export const transitionOrder = (db: Db, id: number, from: OrderStatus, to: OrderStatus, cancelReason?: string | null) =>
  db.$client.prepare("UPDATE orders SET status = ?, cancel_reason = COALESCE(?, cancel_reason), updated_at = ? WHERE id = ? AND status = ?").run(to, cancelReason ?? null, now(), id, from).changes > 0;
export const setPaymentStatus = (db: Db, orderId: number, status: string, providerRef?: string | null) =>
  db.$client.prepare("UPDATE payments SET status = ?, provider_ref = COALESCE(?, provider_ref), paid_at = CASE WHEN ? = 'approved' THEN ? ELSE paid_at END, updated_at = ? WHERE order_id = ? AND status IN ('pending','approved')")
    .run(status, providerRef ?? null, status, now(), now(), orderId).changes;
export const upsertShipment = (db: Db, orderId: number, s: { carrier: string | null; trackingCode: string | null; status: "pending" | "shipped" | "delivered" }) =>
  db.$client.prepare(
    `INSERT INTO shipments (order_id,carrier,tracking_code,status,shipped_at,delivered_at) VALUES (?,?,?,?,?,?)
     ON CONFLICT(order_id) DO UPDATE SET carrier = COALESCE(excluded.carrier, carrier), tracking_code = COALESCE(excluded.tracking_code, tracking_code), status = excluded.status,
       shipped_at = COALESCE(shipped_at, excluded.shipped_at), delivered_at = COALESCE(excluded.delivered_at, delivered_at)`,
  ).run(orderId, s.carrier, s.trackingCode, s.status, s.status === "shipped" ? now() : null, s.status === "delivered" ? now() : null);
export const expiredUnpaid = (db: Db) =>
  db.$client.prepare("SELECT id FROM orders WHERE status = 'pending_payment' AND payment_expires_at < ?").all(now()) as { id: number }[];

// ---------- estoque ----------
/** Baixa de estoque atômica: só passa se ainda há saldo. */
export const takeStock = (db: Db, productId: number, qty: number) =>
  db.$client.prepare("UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?").run(qty, now(), productId, qty).changes > 0;
export const giveStock = (db: Db, productId: number, qty: number) =>
  db.$client.prepare("UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?").run(qty, now(), productId);
export const addSold = (db: Db, productId: number, qty: number, sign: 1 | -1 = 1) =>
  db.$client.prepare("UPDATE products SET sold_count = MAX(0, sold_count + ?) WHERE id = ?").run(sign * qty, productId);

// ---------- configurações ----------
export const getSetting = (db: Db, key: string) => (db.$client.prepare("SELECT value FROM platform_settings WHERE key = ?").get(key) as { value: string } | undefined)?.value;
export const setSetting = (db: Db, key: string, value: string) =>
  db.$client.prepare("INSERT INTO platform_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").run(key, value, now());
