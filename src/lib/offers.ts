/** Regras puras do comparador de ofertas (sem acesso ao banco, fáceis de testar). */

export type OfferLike = {
  price_cents: number;
  shipping_cents: number;
  delivery_days: number;
  stock: number;
};

export type OfferFlags = { cheapest: boolean; fastest: boolean; bestValue: boolean };

export const totalCents = (o: Pick<OfferLike, "price_cents" | "shipping_cents">) => o.price_cents + o.shipping_cents;

/**
 * Custo-benefício = menor "custo ajustado": preço total + 0,5% do total por dia de entrega.
 * É uma heurística simples e transparente. Ainda não considera avaliações (entram com os pedidos verificados).
 */
export const DELIVERY_PENALTY_PER_DAY = 0.005;
export const adjustedCost = (o: OfferLike) => totalCents(o) * (1 + DELIVERY_PENALTY_PER_DAY * o.delivery_days);

/**
 * Destaques entre ofertas com estoque. Só marca quando há pelo menos 2 ofertas disponíveis:
 * com uma só, "a melhor" não diz nada. Empates marcam todas as ofertas empatadas.
 */
export function highlightOffers<T extends OfferLike>(offers: T[]): (T & { flags: OfferFlags })[] {
  const available = offers.filter((o) => o.stock > 0);
  const none: OfferFlags = { cheapest: false, fastest: false, bestValue: false };
  if (available.length < 2) return offers.map((o) => ({ ...o, flags: none }));
  const minTotal = Math.min(...available.map(totalCents));
  const minDays = Math.min(...available.map((o) => o.delivery_days));
  const minAdj = Math.min(...available.map(adjustedCost));
  return offers.map((o) => {
    const ok = o.stock > 0;
    return {
      ...o,
      flags: {
        cheapest: ok && totalCents(o) === minTotal,
        fastest: ok && o.delivery_days === minDays,
        bestValue: ok && adjustedCost(o) === minAdj,
      },
    };
  });
}
