import type { Db } from "@/lib/db/client";

const now = () => new Date().toISOString();
export type ReviewRow = { id: number; product_rating: number; store_rating: number; comment: string | null; created_at: string; status: string; author: string; product_id: number | null; store_id: number; product_title: string | null; store_name: string };
export type ReportRow = { id: number; reporter_user_id: number; reporter_name: string; target_type: "product" | "store" | "review"; target_id: number; reason: string; status: string; resolution_note: string | null; created_at: string; target_label: string | null };

export const insertReview = (db: Db, r: { orderItemId: number; customerId: number; productId: number | null; storeId: number; productRating: number; storeRating: number; comment: string | null }) =>
  db.$client.prepare("INSERT INTO reviews (order_item_id,customer_user_id,product_id,store_id,product_rating,store_rating,comment,created_at) VALUES (?,?,?,?,?,?,?,?)")
    .run(r.orderItemId, r.customerId, r.productId, r.storeId, r.productRating, r.storeRating, r.comment, now()).lastInsertRowid;

const REVIEW = `SELECT r.id, r.product_rating, r.store_rating, r.comment, r.created_at, r.status, r.product_id, r.store_id,
    substr(cp.full_name, 1, instr(cp.full_name || ' ', ' ') - 1) AS author, p.title AS product_title, s.name AS store_name
  FROM reviews r JOIN user_profiles cp ON cp.user_id = r.customer_user_id LEFT JOIN products p ON p.id = r.product_id JOIN stores s ON s.id = r.store_id`;
export const productReviews = (db: Db, productId: number, limit = 20) =>
  db.$client.prepare(`${REVIEW} WHERE r.product_id = ? AND r.status = 'published' ORDER BY r.id DESC LIMIT ?`).all(productId, limit) as ReviewRow[];
export const storeReviews = (db: Db, storeId: number, limit = 20) =>
  db.$client.prepare(`${REVIEW} WHERE r.store_id = ? AND r.status = 'published' ORDER BY r.id DESC LIMIT ?`).all(storeId, limit) as ReviewRow[];
export const recentReviews = (db: Db, limit = 50) => db.$client.prepare(`${REVIEW} ORDER BY r.id DESC LIMIT ?`).all(limit) as ReviewRow[];
export const getReview = (db: Db, id: number) => db.$client.prepare(`${REVIEW} WHERE r.id = ?`).get(id) as ReviewRow | undefined;
export const setReviewStatus = (db: Db, id: number, status: "published" | "hidden") => db.$client.prepare("UPDATE reviews SET status = ? WHERE id = ?").run(status, id).changes;

export const productRating = (db: Db, productId: number) =>
  db.$client.prepare("SELECT avg(product_rating) AS avg, count(*) AS n FROM reviews WHERE product_id = ? AND status = 'published'").get(productId) as { avg: number | null; n: number };
export const storeRating = (db: Db, storeId: number) =>
  db.$client.prepare("SELECT avg(store_rating) AS avg, count(*) AS n FROM reviews WHERE store_id = ? AND status = 'published'").get(storeId) as { avg: number | null; n: number };

export const reviewableItem = (db: Db, itemId: number) =>
  db.$client.prepare(
    `SELECT i.id, i.product_id, o.customer_user_id, o.store_id, o.status, (SELECT count(*) FROM reviews r WHERE r.order_item_id = i.id) AS reviewed
     FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.id = ?`,
  ).get(itemId) as { id: number; product_id: number | null; customer_user_id: number; store_id: number; status: string; reviewed: number } | undefined;

// favoritos
export const isFavorite = (db: Db, userId: number, productId: number) => !!db.$client.prepare("SELECT 1 FROM favorites WHERE user_id=? AND product_id=?").get(userId, productId);
export const addFavorite = (db: Db, userId: number, productId: number) => db.$client.prepare("INSERT OR IGNORE INTO favorites (user_id,product_id,created_at) VALUES (?,?,?)").run(userId, productId, now());
export const removeFavorite = (db: Db, userId: number, productId: number) => db.$client.prepare("DELETE FROM favorites WHERE user_id=? AND product_id=?").run(userId, productId);
export const listFavorites = (db: Db, userId: number) =>
  db.$client.prepare(
    `SELECT p.id, p.title, p.price_cents, p.shipping_cents, p.stock, p.status, s.name AS store_name,
       (SELECT file_name FROM product_images i WHERE i.product_id = p.id ORDER BY position, id LIMIT 1) AS image
     FROM favorites f JOIN products p ON p.id = f.product_id JOIN stores s ON s.id = p.store_id WHERE f.user_id = ? AND p.status = 'active' ORDER BY f.created_at DESC`,
  ).all(userId) as { id: number; title: string; price_cents: number; shipping_cents: number; stock: number; status: string; store_name: string; image: string | null }[];

// denúncias
export const insertReport = (db: Db, r: { reporterId: number; type: string; targetId: number; reason: string }) =>
  Number(db.$client.prepare("INSERT INTO reports (reporter_user_id,target_type,target_id,reason,created_at) VALUES (?,?,?,?,?)").run(r.reporterId, r.type, r.targetId, r.reason, now()).lastInsertRowid);
export const getReport = (db: Db, id: number) => db.$client.prepare("SELECT * FROM reports WHERE id = ?").get(id) as (ReportRow & { resolved_by: number | null }) | undefined;
export const listReports = (db: Db, status: string | null = null, limit = 100) =>
  db.$client.prepare(
    `SELECT r.*, up.full_name AS reporter_name,
       CASE r.target_type WHEN 'product' THEN (SELECT title FROM products WHERE id = r.target_id)
         WHEN 'store' THEN (SELECT name FROM stores WHERE id = r.target_id)
         ELSE (SELECT substr(comment, 1, 80) FROM reviews WHERE id = r.target_id) END AS target_label
     FROM reports r JOIN user_profiles up ON up.user_id = r.reporter_user_id WHERE (? IS NULL OR r.status = ?) ORDER BY (r.status = 'open') DESC, r.id DESC LIMIT ?`,
  ).all(status, status, limit) as ReportRow[];
export const resolveReport = (db: Db, id: number, status: "resolved" | "dismissed", note: string | null, adminId: number) =>
  db.$client.prepare("UPDATE reports SET status=?, resolution_note=?, resolved_by=?, resolved_at=? WHERE id=? AND status='open'").run(status, note, adminId, now(), id).changes;
