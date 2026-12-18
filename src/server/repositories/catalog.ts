import type { Db } from "@/lib/db/client";
import { normalize, slugify } from "@/lib/text";

export type StoreRow = {
  id: number; owner_user_id: number; name: string; slug: string; description: string | null;
  logo_file: string | null; cover_file: string | null; city: string | null; uf: string | null;
  status: "pending" | "approved" | "blocked"; created_at: string;
};
export type ProductRow = {
  id: number; store_id: number; category_id: number; brand_id: number | null; title: string; description: string | null;
  model: string | null; version: string | null; sku: string | null; gtin: string | null; match_key: string | null;
  condition: "novo" | "usado" | "recondicionado"; price_cents: number; shipping_cents: number; delivery_days: number;
  stock: number; sold_count: number; status: "active" | "inactive" | "archived" | "blocked"; created_at: string; updated_at: string;
};
export type ProductInput = {
  categoryId: number; brandName?: string | null; title: string; description?: string | null; model?: string | null;
  version?: string | null; sku?: string | null; gtin?: string | null; condition: ProductRow["condition"];
  priceCents: number; shippingCents: number; deliveryDays: number; stock: number;
  attributes: { name: string; value: string }[];
};

const now = () => new Date().toISOString();

// ---------- lojas ----------
export const getStoreByOwner = (db: Db, userId: number) =>
  db.$client.prepare("SELECT * FROM stores WHERE owner_user_id = ?").get(userId) as StoreRow | undefined;
export const getStoreBySlug = (db: Db, slug: string) =>
  db.$client.prepare("SELECT * FROM stores WHERE slug = ?").get(slug) as StoreRow | undefined;
export const getStoreById = (db: Db, id: number) =>
  db.$client.prepare("SELECT * FROM stores WHERE id = ?").get(id) as StoreRow | undefined;

export function uniqueStoreSlug(db: Db, name: string): string {
  const base = slugify(name) || "loja";
  let slug = base;
  for (let i = 2; db.$client.prepare("SELECT 1 FROM stores WHERE slug = ?").get(slug); i++) slug = `${base}-${i}`;
  return slug;
}

export function insertStore(db: Db, s: { ownerId: number; name: string; description?: string | null; city?: string | null; uf?: string | null }) {
  const slug = uniqueStoreSlug(db, s.name);
  const id = db.$client
    .prepare("INSERT INTO stores (owner_user_id,name,slug,description,city,uf,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)")
    .run(s.ownerId, s.name, slug, s.description ?? null, s.city ?? null, s.uf ?? null, now(), now()).lastInsertRowid;
  return getStoreById(db, Number(id))!;
}

export function updateStore(db: Db, id: number, d: { name?: string; description?: string | null; city?: string | null; uf?: string | null; logoFile?: string | null; coverFile?: string | null }) {
  const sets: string[] = []; const vals: unknown[] = [];
  const map: [string, unknown][] = [["name", d.name], ["description", d.description], ["city", d.city], ["uf", d.uf], ["logo_file", d.logoFile], ["cover_file", d.coverFile]];
  for (const [col, v] of map) if (v !== undefined) { sets.push(`${col} = ?`); vals.push(v); }
  if (!sets.length) return;
  db.$client.prepare(`UPDATE stores SET ${sets.join(", ")}, updated_at = ? WHERE id = ?`).run(...vals, now(), id);
}

export const setStoreStatus = (db: Db, id: number, status: StoreRow["status"]) =>
  db.$client.prepare("UPDATE stores SET status = ?, updated_at = ? WHERE id = ?").run(status, now(), id).changes;

export const listStores = (db: Db) =>
  db.$client.prepare(
    `SELECT s.*, u.email AS owner_email, (SELECT count(*) FROM products p WHERE p.store_id = s.id AND p.status <> 'archived') AS product_count
     FROM stores s JOIN users u ON u.id = s.owner_user_id ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.created_at DESC`,
  ).all() as (StoreRow & { owner_email: string; product_count: number })[];

// ---------- categorias e marcas ----------
export type CategoryRow = { id: number; parent_id: number | null; name: string; slug: string; position: number; active: number };
export const listCategories = (db: Db) =>
  db.$client.prepare("SELECT * FROM categories WHERE active = 1 ORDER BY position, name").all() as CategoryRow[];
export const getCategoryBySlug = (db: Db, slug: string) =>
  db.$client.prepare("SELECT * FROM categories WHERE slug = ?").get(slug) as CategoryRow | undefined;
export const getCategory = (db: Db, id: number) =>
  db.$client.prepare("SELECT * FROM categories WHERE id = ? AND active = 1").get(id) as CategoryRow | undefined;

export function categoryWithDescendants(db: Db, id: number): number[] {
  return (db.$client.prepare(
    `WITH RECURSIVE t(id) AS (SELECT ? UNION ALL SELECT c.id FROM categories c JOIN t ON c.parent_id = t.id) SELECT id FROM t`,
  ).all(id) as { id: number }[]).map((r) => r.id);
}

export function insertCategory(db: Db, c: { name: string; parentId?: number | null }) {
  let slug = slugify(c.name) || "categoria";
  for (let i = 2; getCategoryBySlug(db, slug); i++) slug = `${slugify(c.name)}-${i}`;
  const pos = (db.$client.prepare("SELECT coalesce(max(position),0)+1 AS p FROM categories").get() as { p: number }).p;
  const id = db.$client.prepare("INSERT INTO categories (parent_id,name,slug,position) VALUES (?,?,?,?)").run(c.parentId ?? null, c.name, slug, pos).lastInsertRowid;
  return getCategory(db, Number(id))!;
}

export const listBrands = (db: Db) =>
  db.$client.prepare(
    `SELECT b.id, b.name, b.slug FROM brands b WHERE EXISTS (SELECT 1 FROM products p JOIN stores s ON s.id = p.store_id WHERE p.brand_id = b.id AND p.status='active' AND s.status='approved') ORDER BY b.name`,
  ).all() as { id: number; name: string; slug: string }[];

function brandId(db: Db, name?: string | null): number | null {
  const n = name?.trim();
  if (!n) return null;
  const found = db.$client.prepare("SELECT id FROM brands WHERE name = ?").get(n) as { id: number } | undefined;
  if (found) return found.id;
  let slug = slugify(n) || "marca";
  for (let i = 2; db.$client.prepare("SELECT 1 FROM brands WHERE slug = ?").get(slug); i++) slug = `${slugify(n)}-${i}`;
  return Number(db.$client.prepare("INSERT INTO brands (name, slug) VALUES (?,?)").run(n, slug).lastInsertRowid);
}

// ---------- produtos ----------
function derived(db: Db, i: ProductInput, brandIdValue: number | null) {
  const brand = i.brandName?.trim() ?? "";
  const cat = getCategory(db, i.categoryId)?.name ?? "";
  const searchText = normalize([i.title, brand, i.model, i.version, i.sku, i.gtin, cat, i.description?.slice(0, 400), ...i.attributes.map((a) => a.value)].filter(Boolean).join(" "));
  const matchKey = i.gtin ? `gtin:${i.gtin}` : brand && i.model ? `bmv:${normalize(brand)}|${normalize(i.model)}|${normalize(i.version ?? "")}` : null;
  return { searchText, matchKey, titleNorm: normalize(i.title), brandIdValue };
}

function saveAttributes(db: Db, productId: number, attrs: ProductInput["attributes"]) {
  db.$client.prepare("DELETE FROM product_attributes WHERE product_id = ?").run(productId);
  const ins = db.$client.prepare("INSERT INTO product_attributes (product_id,name,value,position) VALUES (?,?,?,?)");
  attrs.forEach((a, idx) => ins.run(productId, a.name, a.value, idx));
}

export function insertProduct(db: Db, storeId: number, i: ProductInput): ProductRow {
  return db.$client.transaction(() => {
    const d = derived(db, i, brandId(db, i.brandName));
    const id = db.$client.prepare(
      `INSERT INTO products (store_id,category_id,brand_id,title,description,model,version,sku,gtin,match_key,condition,price_cents,shipping_cents,delivery_days,stock,title_norm,search_text,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(storeId, i.categoryId, d.brandIdValue, i.title, i.description ?? null, i.model ?? null, i.version ?? null, i.sku ?? null, i.gtin ?? null, d.matchKey,
      i.condition, i.priceCents, i.shippingCents, i.deliveryDays, i.stock, d.titleNorm, d.searchText, now(), now()).lastInsertRowid;
    saveAttributes(db, Number(id), i.attributes);
    return getProduct(db, Number(id))!;
  })();
}

/** Atualiza só se o produto pertence à loja (isolamento entre vendedores). */
export function updateProduct(db: Db, storeId: number, id: number, i: ProductInput): ProductRow | null {
  return db.$client.transaction(() => {
    if (!db.$client.prepare("SELECT 1 FROM products WHERE id=? AND store_id=? AND status <> 'archived'").get(id, storeId)) return null;
    const d = derived(db, i, brandId(db, i.brandName));
    db.$client.prepare(
      `UPDATE products SET category_id=?,brand_id=?,title=?,description=?,model=?,version=?,sku=?,gtin=?,match_key=?,condition=?,price_cents=?,shipping_cents=?,delivery_days=?,stock=?,title_norm=?,search_text=?,updated_at=? WHERE id=? AND store_id=?`,
    ).run(i.categoryId, d.brandIdValue, i.title, i.description ?? null, i.model ?? null, i.version ?? null, i.sku ?? null, i.gtin ?? null, d.matchKey,
      i.condition, i.priceCents, i.shippingCents, i.deliveryDays, i.stock, d.titleNorm, d.searchText, now(), id, storeId);
    saveAttributes(db, id, i.attributes);
    return getProduct(db, id)!;
  })();
}

export const getProduct = (db: Db, id: number) =>
  db.$client.prepare("SELECT * FROM products WHERE id = ?").get(id) as ProductRow | undefined;
export const getOwnProduct = (db: Db, storeId: number, id: number) =>
  db.$client.prepare("SELECT * FROM products WHERE id = ? AND store_id = ? AND status <> 'archived'").get(id, storeId) as ProductRow | undefined;

export function setProductStatus(db: Db, id: number, status: ProductRow["status"], storeId?: number) {
  const q = storeId === undefined
    ? db.$client.prepare("UPDATE products SET status=?, updated_at=? WHERE id=?").run(status, now(), id)
    : db.$client.prepare("UPDATE products SET status=?, updated_at=? WHERE id=? AND store_id=? AND status NOT IN ('archived','blocked')").run(status, now(), id, storeId);
  return q.changes;
}

export const listAttributes = (db: Db, productId: number) =>
  db.$client.prepare("SELECT name, value FROM product_attributes WHERE product_id=? ORDER BY position").all(productId) as { name: string; value: string }[];
export const listImages = (db: Db, productId: number) =>
  db.$client.prepare("SELECT id, file_name FROM product_images WHERE product_id=? ORDER BY position, id").all(productId) as { id: number; file_name: string }[];

export function addImage(db: Db, productId: number, fileName: string, max = 6): boolean {
  return db.$client.transaction(() => {
    const n = (db.$client.prepare("SELECT count(*) AS n FROM product_images WHERE product_id=?").get(productId) as { n: number }).n;
    if (n >= max) return false;
    db.$client.prepare("INSERT INTO product_images (product_id,file_name,position,created_at) VALUES (?,?,?,?)").run(productId, fileName, n, now());
    return true;
  })();
}
export function deleteImage(db: Db, productId: number, imageId: number): string | null {
  const row = db.$client.prepare("SELECT file_name FROM product_images WHERE id=? AND product_id=?").get(imageId, productId) as { file_name: string } | undefined;
  if (!row) return null;
  db.$client.prepare("DELETE FROM product_images WHERE id=?").run(imageId);
  return row.file_name;
}

export function sellerStats(db: Db, storeId: number) {
  return db.$client.prepare(
    `SELECT count(*) AS total, coalesce(sum(status='active'),0) AS active, coalesce(sum(status='active' AND stock=0),0) AS out_of_stock
     FROM products WHERE store_id=? AND status <> 'archived'`,
  ).get(storeId) as { total: number; active: number; out_of_stock: number };
}
export const listStoreProducts = (db: Db, storeId: number) =>
  db.$client.prepare(
    `SELECT p.*, (SELECT file_name FROM product_images i WHERE i.product_id=p.id ORDER BY position,id LIMIT 1) AS image
     FROM products p WHERE store_id=? AND status <> 'archived' ORDER BY updated_at DESC`,
  ).all(storeId) as (ProductRow & { image: string | null })[];
