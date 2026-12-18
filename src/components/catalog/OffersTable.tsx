import Link from "next/link";
import { formatBRL } from "@/lib/money";
import { totalCents, type OfferFlags } from "@/lib/offers";
import type { OfferRow } from "@/server/repositories/offers";

type Offer = OfferRow & { flags: OfferFlags };

export function OfferBadges({ flags }: { flags: OfferFlags }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {flags.cheapest && <span className="rounded-full bg-oferta-soft px-2 py-0.5 text-xs font-semibold text-oferta-deep">Menor preço total</span>}
      {flags.fastest && <span className="rounded-full bg-cep-soft px-2 py-0.5 text-xs font-semibold text-cep-dark">Entrega mais rápida</span>}
      {flags.bestValue && <span className="rounded-full bg-pechincha-soft px-2 py-0.5 text-xs font-semibold text-[#9A4A00]">Melhor custo-benefício</span>}
    </span>
  );
}

/** Lista de ofertas (uma linha por loja). Em telas pequenas a tabela rola na horizontal. */
export function OffersTable({ offers, currentId }: { offers: Offer[]; currentId?: number }) {
  return (
    <div className="overflow-x-auto rounded-card border border-linha bg-white">
      <table className="w-full min-w-[680px] text-left text-sm">
        <thead className="border-b border-linha text-azulcinza">
          <tr><th className="p-3 font-medium">Loja</th><th className="p-3 font-medium">Preço</th><th className="p-3 font-medium">Frete</th><th className="p-3 font-medium">Total</th><th className="p-3 font-medium">Prazo</th><th className="p-3 font-medium">Destaques</th></tr>
        </thead>
        <tbody>
          {offers.map((o) => (
            <tr key={o.id} className={`border-b border-linha last:border-0 ${o.id === currentId ? "bg-cep-soft/50" : ""}`}>
              <td className="p-3">
                <Link href={`/produto/${o.id}`} className="font-semibold text-cep hover:underline">{o.store_name}</Link>
                {o.store_city && <span className="block text-xs text-azulcinza">{o.store_city}{o.store_uf ? `/${o.store_uf}` : ""}</span>}
                {o.id === currentId && <span className="block text-xs font-medium text-azulcinza">Você está vendo esta oferta</span>}
              </td>
              <td className="num p-3">{formatBRL(o.price_cents)}</td>
              <td className="num p-3">{o.shipping_cents === 0 ? <span className="font-medium text-oferta-deep">Grátis</span> : formatBRL(o.shipping_cents)}</td>
              <td className="num p-3 font-bold text-noite">{formatBRL(totalCents(o))}</td>
              <td className="p-3">{o.delivery_days} {o.delivery_days === 1 ? "dia" : "dias"}</td>
              <td className="p-3">{o.stock === 0 ? <span className="font-semibold text-erro">Indisponível</span> : <OfferBadges flags={o.flags} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
