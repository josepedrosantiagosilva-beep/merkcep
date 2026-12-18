import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { ISSUE_TEXT } from "@/lib/cart";
import { timeLeft } from "@/lib/dates";
import { pageUser } from "@/server/http/guards";
import { getCart } from "@/server/services/cart";
import { QtyControl, ActionButton } from "@/components/commerce/Actions";

export const metadata: Metadata = { title: "Carrinho" };
export const dynamic = "force-dynamic";

export default async function Carrinho() {
  const user = await pageUser("cliente", "vendedor", "admin");
  const cart = getCart(getDb(), user);
  if (cart.empty) {
    return (
      <section className="mx-auto max-w-3xl px-4 pt-10">
        <h1 className="text-3xl font-extrabold text-noite">Carrinho</h1>
        <div className="card mt-6"><p className="text-azulcinza">Seu carrinho está vazio.</p><Link href="/buscar" className="btn-primary mt-4">Encontrar produtos</Link></div>
      </section>
    );
  }
  return (
    <section className="mx-auto max-w-4xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Carrinho</h1>
      <p className="mt-1 text-sm text-azulcinza">Cada loja entrega separado: você receberá um pedido por loja.</p>
      <div className="mt-6 space-y-4">
        {cart.groups.map((g) => (
          <div key={g.store_id} className="card">
            <h2 className="text-lg font-bold text-noite">{g.lines[0].store_name}</h2>
            <ul className="mt-2 divide-y divide-linha">
              {g.lines.map((l) => (
                <li key={l.item_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/produto/${l.product_id}`} className="font-medium text-tinta hover:underline">{l.title}</Link>
                    <p className="num text-sm text-azulcinza">{formatBRL(l.unit_cents)} a unidade{l.is_deal && <span className="ml-2 rounded-full bg-oferta-soft px-2 py-0.5 text-xs font-semibold text-oferta-deep">preço negociado{l.deal_valid_until ? ` · vale por ${timeLeft(l.deal_valid_until)}` : ""}</span>}</p>
                    {l.issue && <p role="alert" className="mt-1 text-sm font-medium text-erro">{ISSUE_TEXT[l.issue]}</p>}
                  </div>
                  {l.is_deal || l.negotiation_id ? <span className="num text-sm">{l.quantity} un.</span> : <QtyControl productId={l.product_id} quantity={l.quantity} max={l.stock} />}
                  <span className="num w-28 text-right font-semibold">{formatBRL(l.line_cents)}</span>
                  <ActionButton url={`/api/v1/cart/items/${l.product_id}`} method="DELETE" className="text-sm text-azulcinza underline">Remover</ActionButton>
                </li>))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-linha pt-3 text-sm">
              <div className="flex justify-between"><dt className="text-azulcinza">Subtotal</dt><dd className="num">{formatBRL(g.subtotal_cents)}</dd></div>
              <div className="flex justify-between"><dt className="text-azulcinza">Frete (entrega em até {g.delivery_days} dias)</dt><dd className="num">{g.shipping_cents ? formatBRL(g.shipping_cents) : "Grátis"}</dd></div>
              <div className="flex justify-between font-bold"><dt>Total da loja</dt><dd className="num">{formatBRL(g.total_cents)}</dd></div>
            </dl>
          </div>))}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-card border border-linha bg-white p-6">
        <div><p className="text-sm text-azulcinza">Total da compra</p><p className="num font-display text-3xl font-extrabold text-noite">{formatBRL(cart.total_cents)}</p></div>
        {cart.issues ? <p className="alert-error">Resolva os avisos acima para continuar.</p> : <Link href="/checkout" className="btn-offer px-8 text-base">Ir para o checkout</Link>}
      </div>
    </section>
  );
}
