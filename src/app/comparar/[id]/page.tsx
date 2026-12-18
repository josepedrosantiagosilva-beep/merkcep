import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { highlightOffers, totalCents } from "@/lib/offers";
import { getPublicProduct } from "@/server/repositories/search";
import { listOffers } from "@/server/repositories/offers";
import { OfferBadges } from "@/components/catalog/OffersTable";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Comparar ofertas" };

/** Ofertas lado a lado: uma coluna por loja. */
export default async function Comparar({ params }: P) {
  const db = getDb();
  const id = Number((await params).id);
  const p = Number.isInteger(id) ? getPublicProduct(db, id) : undefined;
  if (!p) notFound();
  const offers = highlightOffers(listOffers(db, p.id));
  const rows: [string, (o: (typeof offers)[number]) => React.ReactNode][] = [
    ["Preço do produto", (o) => <span className="num">{formatBRL(o.price_cents)}</span>],
    ["Frete", (o) => o.shipping_cents === 0 ? <span className="font-medium text-oferta-deep">Grátis</span> : <span className="num">{formatBRL(o.shipping_cents)}</span>],
    ["Total da compra", (o) => <span className="num text-lg font-extrabold text-noite">{formatBRL(totalCents(o))}</span>],
    ["Prazo de entrega", (o) => `${o.delivery_days} ${o.delivery_days === 1 ? "dia" : "dias"}`],
    ["Condição", (o) => o.condition],
    ["Disponibilidade", (o) => o.stock > 0 ? <span className="text-oferta-deep">{o.stock} em estoque</span> : <span className="font-semibold text-erro">Indisponível</span>],
    ["Destaques", (o) => o.stock > 0 ? <OfferBadges flags={o.flags} /> : "—"],
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <nav className="text-sm text-azulcinza" aria-label="Você está em"><Link href={`/produto/${p.id}`} className="hover:underline">← Voltar ao produto</Link></nav>
      <h1 className="mt-3 text-2xl font-extrabold text-noite md:text-3xl">Comparar ofertas</h1>
      <p className="mt-1 text-azulcinza">{p.title}{p.brand_name ? ` · ${p.brand_name}` : ""}{p.model ? ` ${p.model}` : ""}{p.version ? ` ${p.version}` : ""}</p>
      {offers.length < 2 && <p className="alert-warn mt-4">Ainda não há outras lojas vendendo este mesmo produto. Só comparamos produtos idênticos (mesmo código de barras, ou mesma marca, modelo, versão e condição).</p>}
      <div className="mt-6 overflow-x-auto rounded-card border border-linha bg-white">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-linha">
            <tr>
              <th className="w-40 p-3 font-medium text-azulcinza"><span className="sr-only">Item</span></th>
              {offers.map((o) => (
                <th key={o.id} className={`p-3 align-top ${o.id === p.id ? "bg-cep-soft/50" : ""}`}>
                  <Link href={`/produto/${o.id}`} className="font-bold text-cep hover:underline">{o.store_name}</Link>
                  {o.store_city && <span className="block text-xs font-normal text-azulcinza">{o.store_city}{o.store_uf ? `/${o.store_uf}` : ""}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label} className="border-b border-linha last:border-0">
                <th scope="row" className="p-3 text-left font-medium text-azulcinza">{label}</th>
                {offers.map((o) => <td key={o.id} className={`p-3 ${o.id === p.id ? "bg-cep-soft/50" : ""}`}>{cell(o)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-azulcinza">Custo-benefício = menor valor entre preço total e prazo de entrega (cada dia de espera pesa 0,5% do total). Avaliações dos vendedores entram quando houver compras verificadas.</p>
    </section>
  );
}
