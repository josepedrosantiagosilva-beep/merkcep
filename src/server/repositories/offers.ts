import type { Db } from "@/lib/db/client";

export type OfferRow = {
  id: number; title: string; price_cents: number; shipping_cents: number; delivery_days: number; stock: number;
  condition: string; store_id: number; store_name: string; store_slug: string; store_city: string | null; store_uf: string | null;
  image: string | null;
};

const VISIBLE = `p.status = 'active' AND s.status = 'approved' AND u.status = 'active'`;

/**
 * Ofertas equivalentes ao produto: mesma chave de equivalência (GTIN ou marca/modelo/versão) E mesma condição.
 * Produto sem chave nunca é comparado automaticamente: a lista traz só ele mesmo.
 * Ordenadas pelo menor preço total; ofertas sem estoque vão para o fim.
 */
export function listOffers(db: Db, productId: number): OfferRow[] {
  const base = db.$client.prepare("SELECT match_key, condition FROM products WHERE id = ?").get(productId) as
    | { match_key: string | null; condition: string } | undefined;
  if (!base) return [];
  const select = `SELECT p.id, p.title, p.price_cents, p.shipping_cents, p.delivery_days, p.stock, p.condition,
      s.id AS store_id, s.name AS store_name, s.slug AS store_slug, s.city AS store_city, s.uf AS store_uf,
      (SELECT file_name FROM product_images i WHERE i.product_id = p.id ORDER BY position, id LIMIT 1) AS image
    FROM products p JOIN stores s ON s.id = p.store_id JOIN users u ON u.id = s.owner_user_id`;
  if (!base.match_key) {
    return db.$client.prepare(`${select} WHERE p.id = ? AND ${VISIBLE}`).all(productId) as OfferRow[];
  }
  return db.$client.prepare(
    `${select} WHERE p.match_key = ? AND p.condition = ? AND ${VISIBLE}
     ORDER BY (p.stock > 0) DESC, (p.price_cents + p.shipping_cents) ASC, p.delivery_days ASC, p.id ASC`,
  ).all(base.match_key, base.condition) as OfferRow[];
}

export const priceHistory = (db: Db, productId: number) =>
  db.$client.prepare("SELECT price_cents, shipping_cents, changed_at FROM offer_price_history WHERE product_id = ? ORDER BY id").all(productId) as
    { price_cents: number; shipping_cents: number; changed_at: string }[];
