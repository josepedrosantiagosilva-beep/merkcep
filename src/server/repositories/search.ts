import type { Db } from "@/lib/db/client";
import { distance, normalize } from "@/lib/text";
import { categoryWithDescendants, getCategoryBySlug } from "./catalog";

export const SORTS = ["relevancia", "menor-preco", "maior-preco", "recentes", "mais-vendidos", "melhor-avaliacao"] as const;
export type Sort = (typeof SORTS)[number];
export type SearchParams = {
  q?: string; categoria?: string; marca?: string; loja?: string; min?: number; max?: number; condicao?: string;
  disponivel?: boolean; prazoMax?: number; freteGratis?: boolean; avaliacaoMin?: number; ordem?: Sort; pagina?: number;
};
export const PAGE_SIZE = 12;

export type ProductCard = {
  id: number; title: string; price_cents: number; shipping_cents: number; delivery_days: number; stock: number; condition: string;
  store_name: string; store_slug: string; brand_name: string | null; image: string | null;
  /** Quantas lojas vendem o mesmo produto (mesma chave de equivalência e condição). */
  offer_count: number;
  /** Média de avaliações verificadas publicadas (null = ainda sem avaliações). */
  rating_avg: number | null; rating_count: number;
};

const esc = (s: string) => s.replace(/[\\%_]/g, "\\$&");
const VISIBLE = `p.status = 'active' AND s.status = 'approved' AND u.status = 'active'`;
const FROM = `FROM products p JOIN stores s ON s.id = p.store_id JOIN users u ON u.id = s.owner_user_id LEFT JOIN brands b ON b.id = p.brand_id`;

export function searchProducts(db: Db, sp: SearchParams) {
  const where: string[] = [VISIBLE]; const args: unknown[] = [];
  const tokens = normalize(sp.q ?? "").split(" ").filter(Boolean).slice(0, 8);
  for (const t of tokens) { where.push(`p.search_text LIKE ? ESCAPE '\\'`); args.push(`%${esc(t)}%`); }
  if (sp.categoria) {
    const c = getCategoryBySlug(db, sp.categoria);
    const ids = c ? categoryWithDescendants(db, c.id) : [-1];
    where.push(`p.category_id IN (${ids.map(() => "?").join(",")})`); args.push(...ids);
  }
  if (sp.marca) { where.push("b.slug = ?"); args.push(sp.marca); }
  if (sp.loja) { where.push("s.slug = ?"); args.push(sp.loja); }
  if (sp.min != null) { where.push("p.price_cents >= ?"); args.push(sp.min); }
  if (sp.max != null) { where.push("p.price_cents <= ?"); args.push(sp.max); }
  if (sp.condicao) { where.push("p.condition = ?"); args.push(sp.condicao); }
  if (sp.disponivel) where.push("p.stock > 0");
  if (sp.prazoMax != null) { where.push("p.delivery_days <= ?"); args.push(sp.prazoMax); }
  if (sp.freteGratis) where.push("p.shipping_cents = 0");
  if (sp.avaliacaoMin != null) { where.push(`(SELECT avg(product_rating) FROM reviews r WHERE r.product_id = p.id AND r.status = 'published') >= ?`); args.push(sp.avaliacaoMin); }

  const ordem: Sort = sp.ordem && SORTS.includes(sp.ordem) ? sp.ordem : "relevancia";
  let relevance = "0"; const relArgs: unknown[] = [];
  if (tokens.length) {
    relevance = tokens.map(() => `(CASE WHEN p.title_norm LIKE ? ESCAPE '\\' THEN 3 ELSE 0 END + CASE WHEN b.name LIKE ? ESCAPE '\\' THEN 2 ELSE 0 END)`).join(" + ");
    for (const t of tokens) relArgs.push(`%${esc(t)}%`, `%${esc(t)}%`);
  }
  const order = {
    relevancia: `relevance DESC, p.stock > 0 DESC, p.created_at DESC`,
    "menor-preco": "p.price_cents ASC, p.id ASC",
    "maior-preco": "p.price_cents DESC, p.id ASC",
    recentes: "p.created_at DESC, p.id DESC",
    "mais-vendidos": "p.sold_count DESC, p.id ASC",
    "melhor-avaliacao": "(SELECT avg(product_rating) FROM reviews r WHERE r.product_id = p.id AND r.status = 'published') DESC NULLS LAST, p.sold_count DESC, p.id ASC",
  }[ordem];
  const page = Math.max(1, Math.floor(sp.pagina ?? 1));
  const w = where.join(" AND ");
  const total = (db.$client.prepare(`SELECT count(*) AS n ${FROM} WHERE ${w}`).get(...args) as { n: number }).n;
  const items = db.$client.prepare(
    `SELECT p.id, p.title, p.price_cents, p.shipping_cents, p.delivery_days, p.stock, p.condition, s.name AS store_name, s.slug AS store_slug, b.name AS brand_name,
       (SELECT file_name FROM product_images i WHERE i.product_id=p.id ORDER BY position,id LIMIT 1) AS image,
       CASE WHEN p.match_key IS NULL THEN 1 ELSE (SELECT count(*) FROM products q JOIN stores qs ON qs.id = q.store_id JOIN users qu ON qu.id = qs.owner_user_id
         WHERE q.match_key = p.match_key AND q.condition = p.condition AND q.status = 'active' AND qs.status = 'approved' AND qu.status = 'active') END AS offer_count,
       (SELECT avg(product_rating) FROM reviews r WHERE r.product_id = p.id AND r.status = 'published') AS rating_avg,
       (SELECT count(*) FROM reviews r WHERE r.product_id = p.id AND r.status = 'published') AS rating_count,
       (${relevance}) AS relevance
     ${FROM} WHERE ${w} ORDER BY ${order} LIMIT ? OFFSET ?`,
  ).all(...relArgs, ...args, PAGE_SIZE, (page - 1) * PAGE_SIZE) as ProductCard[];
  return { total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), items };
}

/** Sugestões de digitação: títulos, marcas e categorias que começam/contêm o termo. */
export function suggest(db: Db, q: string, limit = 8): string[] {
  const t = normalize(q);
  if (t.length < 2) return [];
  const like = `%${esc(t)}%`;
  const rows = db.$client.prepare(
    `SELECT title AS label FROM products p JOIN stores s ON s.id=p.store_id JOIN users u ON u.id=s.owner_user_id WHERE ${VISIBLE} AND p.title_norm LIKE ? ESCAPE '\\'
     UNION SELECT name FROM brands WHERE name LIKE ? ESCAPE '\\' UNION SELECT name FROM categories WHERE active=1 AND slug LIKE ? ESCAPE '\\' LIMIT ?`,
  ).all(like, like, like, limit) as { label: string }[];
  return rows.map((r) => r.label);
}

/** "Você quis dizer…": troca palavras sem resultado pela palavra mais próxima do catálogo (até 2 erros). */
export function didYouMean(db: Db, q: string): string | null {
  const tokens = normalize(q).split(" ").filter((t) => t.length >= 4);
  if (!tokens.length) return null;
  const rows = db.$client.prepare(`SELECT p.search_text AS t ${FROM} WHERE ${VISIBLE} LIMIT 3000`).all() as { t: string }[];
  const vocab = new Set<string>();
  for (const r of rows) for (const w of r.t.split(" ")) if (w.length >= 4) vocab.add(w);
  let changed = false;
  const out = normalize(q).split(" ").map((w) => {
    if (w.length < 4 || vocab.has(w)) return w;
    let best = w; let bd = 3;
    for (const v of vocab) { if (Math.abs(v.length - w.length) > 2) continue; const d = distance(w, v); if (d < bd) { bd = d; best = v; } }
    if (best !== w) changed = true;
    return best;
  });
  return changed ? out.join(" ") : null;
}

export function getPublicProduct(db: Db, id: number) {
  return db.$client.prepare(
    `SELECT p.*, s.name AS store_name, s.slug AS store_slug, s.city AS store_city, s.uf AS store_uf, b.name AS brand_name, c.name AS category_name, c.slug AS category_slug
     ${FROM} JOIN categories c ON c.id = p.category_id WHERE p.id = ? AND ${VISIBLE}`,
  ).get(id) as (import("./catalog").ProductRow & { store_name: string; store_slug: string; store_city: string | null; store_uf: string | null; brand_name: string | null; category_name: string; category_slug: string }) | undefined;
}
