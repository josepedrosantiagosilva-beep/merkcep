import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { pageUser } from "@/server/http/guards";
import { getCart } from "@/server/services/cart";
import { myAddresses } from "@/server/services/checkout";
import { ApiForm } from "@/components/ui/Form";
import { CheckoutForm } from "@/components/commerce/CheckoutForm";

export const metadata: Metadata = { title: "Finalizar compra" };
export const dynamic = "force-dynamic";

export default async function Checkout() {
  const user = await pageUser("cliente", "vendedor", "admin");
  const db = getDb();
  const cart = getCart(db, user);
  if (cart.empty) redirect("/carrinho");
  if (cart.issues) redirect("/carrinho");
  const addresses = myAddresses(db, user);
  return (
    <section className="mx-auto grid max-w-5xl gap-6 px-4 pt-10 md:grid-cols-[1fr_320px]">
      <div>
        <h1 className="text-3xl font-extrabold text-noite">Finalizar compra</h1>
        {addresses.length > 0 && <div className="mt-6"><CheckoutForm addresses={addresses} /></div>}
        <div className="card mt-6">
          <h2 className="text-lg font-bold text-noite">{addresses.length ? "Novo endereço" : "Para começar, cadastre o endereço de entrega"}</h2>
          <div className="mt-3">
            <ApiForm action="/api/v1/addresses" submitLabel="Salvar endereço" fields={[
              { name: "label", label: "Apelido (casa, trabalho...)", required: false },
              { name: "cep", label: "CEP", autoComplete: "postal-code" },
              { name: "street", label: "Rua", autoComplete: "address-line1" }, { name: "number", label: "Número" }, { name: "complement", label: "Complemento", required: false },
              { name: "district", label: "Bairro" }, { name: "city", label: "Cidade", autoComplete: "address-level2" }, { name: "uf", label: "UF", hint: "Sigla do estado, ex.: CE" },
            ]} />
          </div>
        </div>
      </div>
      <aside className="card h-fit md:mt-[3.25rem]">
        <h2 className="text-lg font-bold text-noite">Resumo</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {cart.groups.map((g) => (
            <li key={g.store_id}><p className="font-semibold">{g.lines[0].store_name}</p>
              <p className="text-azulcinza">{g.lines.reduce((a, l) => a + l.quantity, 0)} item(ns) · frete {g.shipping_cents ? formatBRL(g.shipping_cents) : "grátis"}</p>
              <p className="num font-semibold">{formatBRL(g.total_cents)}</p></li>))}
        </ul>
        <p className="mt-4 flex justify-between border-t border-linha pt-3 font-bold"><span>Total</span><span className="num">{formatBRL(cart.total_cents)}</span></p>
        <Link href="/carrinho" className="mt-3 block text-sm text-cep underline">Voltar ao carrinho</Link>
      </aside>
    </section>
  );
}
