import type { Db } from "@/lib/db/client";

export type NegStatus = "pending" | "accepted" | "rejected" | "countered" | "expired" | "cancelled";
export type NegotiationRow = {
  id: number; product_id: number; store_id: number; customer_user_id: number; quantity: number; list_price_cents: number;
  status: NegStatus; current_price_cents: number; round: number; expires_at: string; agreed_price_cents: number | null;
  accepted_at: string | null; valid_until: string | null; used_at: string | null; created_at: string; updated_at: string;
};
export type NegotiationDetail = NegotiationRow & {
  product_title: string; product_status: string; product_price_cents: number; product_stock: number; image: string | null;
  store_name: string; store_slug: string; store_owner_user_id: number; customer_name: string;
};
export type ProposalRow = { id: number; author_user_id: number; author_side: "customer" | "seller"; unit_price_cents: number; quantity: number; message: string | null; created_at: string };
export type EventRow = { id: number; actor_user_id: number | null; type: string; metadata: string | null; created_at: string };

const now = () => new Date().toISOString();
const DETAIL = `SELECT n.*, p.title AS product_title, p.status AS product_status, p.price_cents AS product_price_cents, p.stock AS product_stock,
    (SELECT file_name FROM product_images i WHERE i.product_id = p.id ORDER BY position, id LIMIT 1) AS image,
    s.name AS store_name, s.slug AS store_slug, s.owner_user_id AS store_owner_user_id, cp.full_name AS customer_name
  FROM negotiations n JOIN products p ON p.id = n.product_id JOIN stores s ON s.id = n.store_id JOIN user_profiles cp ON cp.user_id = n.customer_user_id`;

export const getNegotiation = (db: Db, id: number) =>
  db.$client.prepare("SELECT * FROM negotiations WHERE id = ?").get(id) as NegotiationRow | undefined;
export const getNegotiationDetail = (db: Db, id: number) =>
  db.$client.prepare(`${DETAIL} WHERE n.id = ?`).get(id) as NegotiationDetail | undefined;

export function insertNegotiation(db: Db, n: { productId: number; storeId: number; customerId: number; quantity: number; listPriceCents: number; priceCents: number; expiresAt: string }) {
  const id = db.$client.prepare(
    `INSERT INTO negotiations (product_id,store_id,customer_user_id,quantity,list_price_cents,current_price_cents,expires_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)`,
  ).run(n.productId, n.storeId, n.customerId, n.quantity, n.listPriceCents, n.priceCents, n.expiresAt, now(), now()).lastInsertRowid;
  return Number(id);
}

export const insertProposal = (db: Db, p: { negotiationId: number; userId: number; side: "customer" | "seller"; priceCents: number; quantity: number; message?: string | null }) =>
  db.$client.prepare("INSERT INTO negotiation_proposals (negotiation_id,author_user_id,author_side,unit_price_cents,quantity,message,created_at) VALUES (?,?,?,?,?,?,?)")
    .run(p.negotiationId, p.userId, p.side, p.priceCents, p.quantity, p.message ?? null, now());

export const insertEvent = (db: Db, negotiationId: number, actorUserId: number | null, type: string, metadata?: unknown) =>
  db.$client.prepare("INSERT INTO negotiation_events (negotiation_id,actor_user_id,type,metadata,created_at) VALUES (?,?,?,?,?)")
    .run(negotiationId, actorUserId, type, metadata ? JSON.stringify(metadata) : null, now());

export const listProposals = (db: Db, id: number) =>
  db.$client.prepare("SELECT id,author_user_id,author_side,unit_price_cents,quantity,message,created_at FROM negotiation_proposals WHERE negotiation_id=? ORDER BY id").all(id) as ProposalRow[];
export const countProposals = (db: Db, id: number) =>
  (db.$client.prepare("SELECT count(*) AS n FROM negotiation_proposals WHERE negotiation_id=?").get(id) as { n: number }).n;
export const lastProposalBySide = (db: Db, id: number, side: "customer" | "seller") =>
  db.$client.prepare("SELECT unit_price_cents FROM negotiation_proposals WHERE negotiation_id=? AND author_side=? ORDER BY id DESC LIMIT 1").get(id, side) as { unit_price_cents: number } | undefined;
export const listEvents = (db: Db, id: number) =>
  db.$client.prepare("SELECT id,actor_user_id,type,metadata,created_at FROM negotiation_events WHERE negotiation_id=? ORDER BY id").all(id) as EventRow[];

/**
 * Transição condicional: só aplica se a negociação ainda está no status e no valor que o chamador viu.
 * Duas respostas simultâneas à mesma proposta nunca passam as duas (a segunda recebe changes = 0).
 */
export function transition(db: Db, id: number, expect: { status: NegStatus; priceCents: number }, set: Partial<{
  status: NegStatus; current_price_cents: number; round: number; expires_at: string;
  agreed_price_cents: number; accepted_at: string; valid_until: string;
}>): boolean {
  const cols = Object.keys(set);
  const sql = `UPDATE negotiations SET ${cols.map((c) => `${c} = ?`).join(", ")}${cols.length ? ", " : ""}updated_at = ? WHERE id = ? AND status = ? AND current_price_cents = ?`;
  return db.$client.prepare(sql).run(...cols.map((c) => (set as Record<string, unknown>)[c]), now(), id, expect.status, expect.priceCents).changes === 1;
}

export function markExpired(db: Db, id: number, from: "open" | "deal"): boolean {
  const sql = from === "open"
    ? "UPDATE negotiations SET status='expired', updated_at=? WHERE id=? AND status IN ('pending','countered') AND expires_at <= ?"
    : "UPDATE negotiations SET status='expired', updated_at=? WHERE id=? AND status='accepted' AND used_at IS NULL AND valid_until <= ?";
  return db.$client.prepare(sql).run(now(), id, now()).changes === 1;
}
export const dueOpen = (db: Db) =>
  db.$client.prepare("SELECT * FROM negotiations WHERE status IN ('pending','countered') AND expires_at <= ?").all(now()) as NegotiationRow[];
export const dueDeals = (db: Db) =>
  db.$client.prepare("SELECT * FROM negotiations WHERE status='accepted' AND used_at IS NULL AND valid_until <= ?").all(now()) as NegotiationRow[];

/** Uso único da condição aceita (será chamado pelo checkout da Fase 4). */
export const markUsed = (db: Db, id: number) =>
  db.$client.prepare("UPDATE negotiations SET used_at=?, updated_at=? WHERE id=? AND status='accepted' AND used_at IS NULL AND valid_until > ?").run(now(), now(), id, now()).changes === 1;

export const listForCustomer = (db: Db, userId: number) =>
  db.$client.prepare(`${DETAIL} WHERE n.customer_user_id = ? ORDER BY n.updated_at DESC, n.id DESC LIMIT 100`).all(userId) as NegotiationDetail[];
export const listForStore = (db: Db, storeId: number) =>
  db.$client.prepare(`${DETAIL} WHERE n.store_id = ? ORDER BY n.updated_at DESC, n.id DESC LIMIT 100`).all(storeId) as NegotiationDetail[];

export function sellerNegotiationStats(db: Db, storeId: number) {
  return db.$client.prepare(
    `SELECT count(*) AS received,
       coalesce(sum(status IN ('pending','countered')),0) AS open,
       coalesce(sum(status = 'pending'),0) AS awaiting_reply,
       coalesce(sum(accepted_at IS NOT NULL),0) AS accepted
     FROM negotiations WHERE store_id = ?`,
  ).get(storeId) as { received: number; open: number; awaiting_reply: number; accepted: number };
}
export const customerOpenNegotiations = (db: Db, userId: number) =>
  (db.$client.prepare("SELECT count(*) AS n FROM negotiations WHERE customer_user_id=? AND status IN ('pending','countered')").get(userId) as { n: number }).n;

/** Negociação "viva" do cliente para o produto: em andamento, ou aceita e ainda não usada. */
export const liveForProduct = (db: Db, customerId: number, productId: number) =>
  db.$client.prepare(
    `SELECT * FROM negotiations WHERE customer_user_id = ? AND product_id = ? AND (status IN ('pending','countered') OR (status = 'accepted' AND used_at IS NULL)) LIMIT 1`,
  ).get(customerId, productId) as NegotiationRow | undefined;
