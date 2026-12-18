import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { formatDateTime } from "@/lib/dates";
import { pageUser } from "@/server/http/guards";
import { myOrders } from "@/server/services/orders";
import { StatusPill } from "@/components/commerce/OrderView";

export const metadata: Metadata = { title: "Meus pedidos" };
export const dynamic = "force-dynamic";

export default async function Pedidos() {
  const user = await pageUser("cliente", "vendedor", "admin");
  const orders = myOrders(getDb(), user);
  return (
    <section className="mx-auto max-w-4xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Meus pedidos</h1>
      {orders.length === 0 ? <div className="card mt-6"><p className="text-azulcinza">Você ainda não fez nenhuma compra.</p><Link href="/buscar" className="btn-primary mt-4">Encontrar produtos</Link></div> : (
        <ul className="mt-6 space-y-3">
          {orders.map((o) => (
            <li key={o.id}><Link href={`/pedidos/${o.id}`} className="card flex flex-wrap items-center justify-between gap-3 hover:shadow-md">
              <div><p className="num font-bold text-noite">{o.code}</p><p className="text-sm text-azulcinza">{o.store_name} · {formatDateTime(o.created_at)}</p></div>
              <div className="flex items-center gap-4"><StatusPill status={o.status} /><span className="num font-semibold">{formatBRL(o.total_cents)}</span></div>
            </Link></li>))}
        </ul>)}
    </section>
  );
}
