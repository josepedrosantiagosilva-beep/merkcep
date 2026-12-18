/** Regras puras de preço do carrinho (sem banco): preço efetivo, problemas por item e agrupamento por loja. */

export type CartLineLike = {
  product_id: number; quantity: number; negotiation_id: number | null;
  title: string; price_cents: number; shipping_cents: number; delivery_days: number; stock: number; status: string;
  store_id: number; store_status: string; owner_status: string; owner_user_id: number;
  deal_agreed_cents: number | null; deal_status: string | null; deal_valid_until: string | null; deal_used_at: string | null;
  deal_customer: number | null; deal_quantity: number | null;
};

export type Issue = "unavailable" | "own_store" | "stock" | "deal_invalid";
export const ISSUE_TEXT: Record<Issue, string> = {
  unavailable: "Produto indisponível no momento.",
  own_store: "Você não pode comprar da sua própria loja.",
  stock: "Estoque insuficiente para a quantidade escolhida.",
  deal_invalid: "A condição negociada expirou ou já foi usada. Remova o item e adicione de novo.",
};

export type PricedLine<T extends CartLineLike> = T & { unit_cents: number; line_cents: number; is_deal: boolean; issue: Issue | null };

export function priceLine<T extends CartLineLike>(l: T, userId: number, nowIso = new Date().toISOString()): PricedLine<T> {
  const visible = l.status === "active" && l.store_status === "approved" && l.owner_status === "active";
  const dealOk = l.negotiation_id != null && l.deal_status === "accepted" && !l.deal_used_at && !!l.deal_valid_until && l.deal_valid_until > nowIso
    && l.deal_customer === userId && l.deal_quantity === l.quantity && l.deal_agreed_cents != null;
  let issue: Issue | null = null;
  if (!visible) issue = "unavailable";
  else if (l.owner_user_id === userId) issue = "own_store";
  else if (l.negotiation_id != null && !dealOk) issue = "deal_invalid";
  else if (l.stock < l.quantity) issue = "stock";
  const unit = dealOk ? Math.min(l.deal_agreed_cents!, l.price_cents) : l.price_cents;
  return { ...l, unit_cents: unit, line_cents: unit * l.quantity, is_deal: dealOk, issue };
}

export type StoreGroup<T extends CartLineLike> = {
  store_id: number; lines: PricedLine<T>[]; subtotal_cents: number;
  /** Frete único por loja: o maior frete entre os itens (decisão de MVP, documentada). */
  shipping_cents: number; delivery_days: number; total_cents: number;
};

export function groupByStore<T extends CartLineLike>(lines: T[], userId: number, nowIso?: string): { groups: StoreGroup<T>[]; total_cents: number; issues: number } {
  const map = new Map<number, StoreGroup<T>>();
  let issues = 0;
  for (const raw of lines) {
    const l = priceLine(raw, userId, nowIso);
    if (l.issue) issues++;
    const g = map.get(l.store_id) ?? { store_id: l.store_id, lines: [], subtotal_cents: 0, shipping_cents: 0, delivery_days: 1, total_cents: 0 };
    g.lines.push(l);
    g.subtotal_cents += l.line_cents;
    g.shipping_cents = Math.max(g.shipping_cents, l.shipping_cents);
    g.delivery_days = Math.max(g.delivery_days, l.delivery_days);
    map.set(l.store_id, g);
  }
  const groups = [...map.values()].map((g) => ({ ...g, total_cents: g.subtotal_cents + g.shipping_cents }));
  return { groups, total_cents: groups.reduce((a, g) => a + g.total_cents, 0), issues };
}

/** Comissão da plataforma sobre os produtos (não sobre o frete), arredondada ao centavo. */
export const commissionCents = (subtotalCents: number, bps: number) => Math.round((subtotalCents * bps) / 10_000);
