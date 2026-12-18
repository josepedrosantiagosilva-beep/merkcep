import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { formatDateTime } from "@/lib/dates";
import { pageUser } from "@/server/http/guards";
import { allNegotiations, allOrders } from "@/server/services/dashboards";
import { expireDue } from "@/server/services/negotiation";
import { expireUnpaidOrders } from "@/server/services/orders";
import { AdminNav } from "@/components/admin/AdminNav";
import { StatusPill } from "@/components/commerce/OrderView";
import Link from "next/link";

export const metadata: Metadata = { title: "Admin · Pedidos e negociações" };
export const dynamic = "force-dynamic";
const NEG: Record<string, string> = { pending: "Pendente", countered: "Contraproposta", accepted: "Aceita", rejected: "Recusada", expired: "Expirada", cancelled: "Cancelada" };

export default async function Operacao() {
  const me = await pageUser("admin");
  const db = getDb();
  expireDue(db); expireUnpaidOrders(db);
  const orders = allOrders(db, me);
  const negs = allNegotiations(db, me);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Pedidos e negociações</h1>
      <AdminNav current="/admin/operacao" />
      <p className="mt-4 text-sm text-azulcinza">Monitoramento somente leitura. Conversas privadas não são exibidas.</p>
      <h2 className="mt-6 text-xl font-bold text-noite">Pedidos (100 mais recentes)</h2>
      <div className="mt-3 overflow-x-auto rounded-card border border-linha bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-linha text-azulcinza"><tr><th className="p-3 font-medium">Pedido</th><th className="p-3 font-medium">Loja</th><th className="p-3 font-medium">Cliente</th><th className="p-3 font-medium">Data</th><th className="p-3 font-medium">Situação</th><th className="p-3 text-right font-medium">Total</th></tr></thead>
          <tbody>{orders.length === 0 && <tr><td colSpan={6} className="p-3 text-azulcinza">Nenhum pedido ainda.</td></tr>}
            {orders.map((o) => <tr key={o.id} className="border-b border-linha last:border-0"><td className="num p-3 font-semibold"><Link className="text-cep underline" href={`/pedidos/${o.id}`}>{o.code}</Link></td><td className="p-3">{o.store_name}</td><td className="p-3">{o.customer_name}</td><td className="num p-3">{formatDateTime(o.created_at)}</td><td className="p-3"><StatusPill status={o.status} /></td><td className="num p-3 text-right">{formatBRL(o.total_cents)}</td></tr>)}</tbody>
        </table>
      </div>
      <h2 className="mt-10 text-xl font-bold text-noite">Negociações (100 mais recentes)</h2>
      <div className="mt-3 overflow-x-auto rounded-card border border-linha bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-linha text-azulcinza"><tr><th className="p-3 font-medium">Produto</th><th className="p-3 font-medium">Loja</th><th className="p-3 font-medium">Cliente</th><th className="p-3 font-medium">Tabela</th><th className="p-3 font-medium">Acordo</th><th className="p-3 font-medium">Situação</th></tr></thead>
          <tbody>{negs.length === 0 && <tr><td colSpan={6} className="p-3 text-azulcinza">Nenhuma negociação ainda.</td></tr>}
            {negs.map((n) => <tr key={n.id} className="border-b border-linha last:border-0"><td className="p-3">{n.product_title}</td><td className="p-3">{n.store_name}</td><td className="p-3">{n.customer_name}</td><td className="num p-3">{formatBRL(n.list_price_cents)}</td><td className="num p-3">{n.agreed_price_cents ? formatBRL(n.agreed_price_cents) : "—"}</td><td className="p-3">{NEG[n.status]}{n.used_at && " · usada"}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
