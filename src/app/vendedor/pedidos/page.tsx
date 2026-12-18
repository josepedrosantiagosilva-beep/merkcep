import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { formatDateTime } from "@/lib/dates";
import { pageUser } from "@/server/http/guards";
import { storeOrders } from "@/server/services/orders";
import { StatusPill } from "@/components/commerce/OrderView";

export const metadata: Metadata = { title: "Pedidos da loja" };
export const dynamic = "force-dynamic";

export default async function PedidosLoja() {
  const user = await pageUser("vendedor");
  const orders = storeOrders(getDb(), user);
  return (
    <section className="mx-auto max-w-5xl px-4 pt-10">
      <Link href="/vendedor" className="text-sm text-cep underline">← Painel do vendedor</Link>
      <h1 className="mt-2 text-3xl font-extrabold text-noite">Pedidos da loja</h1>
      {orders.length === 0 ? <p className="card mt-6 text-azulcinza">Nenhum pedido ainda.</p> : (
        <div className="mt-6 overflow-x-auto rounded-card border border-linha bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-linha text-azulcinza"><tr><th className="p-3 font-medium">Pedido</th><th className="p-3 font-medium">Cliente</th><th className="p-3 font-medium">Data</th><th className="p-3 font-medium">Situação</th><th className="p-3 text-right font-medium">Total</th></tr></thead>
            <tbody>{orders.map((o) => (
              <tr key={o.id} className="border-b border-linha last:border-0">
                <td className="p-3"><Link className="num font-semibold text-cep underline" href={`/vendedor/pedidos/${o.id}`}>{o.code}</Link></td>
                <td className="p-3">{o.customer_name}</td><td className="num p-3">{formatDateTime(o.created_at)}</td><td className="p-3"><StatusPill status={o.status} /></td><td className="num p-3 text-right">{formatBRL(o.total_cents)}</td>
              </tr>))}</tbody>
          </table>
        </div>)}
    </section>
  );
}
