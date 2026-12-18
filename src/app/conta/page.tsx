import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { pageUser } from "@/server/http/guards";
import Link from "next/link";
import { getProfile } from "@/server/repositories/users";
import { customerOpenNegotiations } from "@/server/repositories/negotiations";
import { listNotifications, unreadNotificationCount } from "@/server/repositories/notifications";
import { unreadMessageCount } from "@/server/repositories/chat";
import { expireDue } from "@/server/services/negotiation";
import { formatDateTime } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { myOrders } from "@/server/services/orders";
import { listFavorites } from "@/server/repositories/community";
import { StatusPill } from "@/components/commerce/OrderView";

export const metadata: Metadata = { title: "Minha conta" };
export const dynamic = "force-dynamic";

export default async function Conta() {
  const user = await pageUser("cliente", "vendedor", "admin");
  const db = getDb();
  expireDue(db);
  const profile = getProfile(db, user.id);
  const open = customerOpenNegotiations(db, user.id);
  const unreadMsgs = unreadMessageCount(db, user.id);
  const unreadNotes = unreadNotificationCount(db, user.id);
  const recent = listNotifications(db, user.id, 5);
  const orders = myOrders(db, user).slice(0, 5);
  const favorites = listFavorites(db, user.id);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Olá, {user.fullName.split(" ")[0]}</h1>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="text-lg font-bold text-noite">Seus dados</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div><dt className="text-azulcinza">Nome</dt><dd>{user.fullName}</dd></div>
            <div><dt className="text-azulcinza">E-mail</dt><dd>{user.email}</dd></div>
            <div><dt className="text-azulcinza">Telefone</dt><dd>{profile?.phone ?? "Não informado"}</dd></div>
          </dl>
        </div>
        <div className="card">
          <h2 className="text-lg font-bold text-noite">Negociações e mensagens</h2>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Link href="/negociacoes" className="rounded-ctl bg-nevoa p-3 hover:bg-cep-soft"><dd className="num font-display text-2xl font-extrabold text-noite">{open}</dd><dt className="text-xs text-azulcinza">propostas em andamento</dt></Link>
            <Link href="/mensagens" className="rounded-ctl bg-nevoa p-3 hover:bg-cep-soft"><dd className="num font-display text-2xl font-extrabold text-noite">{unreadMsgs}</dd><dt className="text-xs text-azulcinza">mensagens novas</dt></Link>
            <Link href="/notificacoes" className="rounded-ctl bg-nevoa p-3 hover:bg-cep-soft"><dd className="num font-display text-2xl font-extrabold text-noite">{unreadNotes}</dd><dt className="text-xs text-azulcinza">avisos novos</dt></Link>
          </dl>
        </div>
        <div className="card">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold text-noite">Pedidos recentes</h2><Link href="/pedidos" className="text-sm text-cep underline">Ver todos</Link></div>
          {orders.length === 0 ? <p className="mt-2 text-azulcinza">Você ainda não comprou nada.</p> : (
            <ul className="mt-3 divide-y divide-linha">{orders.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-sm"><Link href={`/pedidos/${o.id}`} className="num font-semibold text-cep hover:underline">{o.code}</Link><StatusPill status={o.status} /><span className="num">{formatBRL(o.total_cents)}</span></li>))}</ul>)}
        </div>
        <div className="card">
          <h2 className="text-lg font-bold text-noite">Favoritos</h2>
          {favorites.length === 0 ? <p className="mt-2 text-azulcinza">Toque em “Favoritar” na página de um produto para guardá-lo aqui.</p> : (
            <ul className="mt-3 divide-y divide-linha">{favorites.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2 text-sm"><Link href={`/produto/${f.id}`} className="font-medium text-cep hover:underline">{f.title}</Link><span className="num">{formatBRL(f.price_cents)}</span></li>))}</ul>)}
        </div>
        <div className="card md:col-span-2">
          <h2 className="text-lg font-bold text-noite">Últimos avisos</h2>
          {recent.length === 0 ? <p className="mt-2 text-azulcinza">Nada por aqui ainda.</p> : (
            <ul className="mt-3 divide-y divide-linha">
              {recent.map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  {n.link ? <Link href={n.link} className={`${n.read_at ? "" : "font-bold"} text-cep hover:underline`}>{n.title}</Link> : <span>{n.title}</span>}
                  <span className="shrink-0 text-xs text-azulcinza">{formatDateTime(n.created_at)}</span>
                </li>))}
            </ul>)}
        </div>
      </div>
    </section>
  );
}
