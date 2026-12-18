import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { formatDateTime, timeLeft } from "@/lib/dates";
import { needsMyAnswer, statusClass, statusLabel, type Side } from "@/lib/negotiation-ui";
import { pageUser } from "@/server/http/guards";
import { myNegotiations } from "@/server/services/negotiation";
import type { NegotiationDetail } from "@/server/repositories/negotiations";

export const metadata: Metadata = { title: "Negociações" };
export const dynamic = "force-dynamic";

function List({ items, side, empty }: { items: NegotiationDetail[]; side: Side; empty: string }) {
  if (!items.length) return <p className="mt-3 text-azulcinza">{empty}</p>;
  return (
    <ul className="mt-3 space-y-3">
      {items.map((n) => {
        const mine = needsMyAnswer(n.status, side);
        const open = n.status === "pending" || n.status === "countered";
        return (
          <li key={n.id}>
            <Link href={`/negociacoes/${n.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 transition-shadow hover:shadow-md">
              <div className="min-w-0">
                <p className="truncate font-semibold text-tinta">{n.product_title}</p>
                <p className="text-sm text-azulcinza">{side === "seller" ? n.customer_name : n.store_name} · {n.quantity} un. · {formatDateTime(n.updated_at)}</p>
              </div>
              <div className="text-right">
                <p className="num font-display text-lg font-extrabold text-noite">{formatBRL(n.status === "accepted" && n.agreed_price_cents ? n.agreed_price_cents : n.current_price_cents)}</p>
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass(n.status, mine)}`}>{statusLabel(n.status, side)}</span>
                {open && <p className="mt-1 text-xs text-azulcinza">prazo: {timeLeft(n.expires_at)}</p>}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function Negociacoes() {
  const user = await pageUser("cliente", "vendedor", "admin");
  const { mine, received } = myNegotiations(getDb(), user);
  const isSeller = user.roles.includes("vendedor");
  return (
    <section className="mx-auto max-w-4xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Negociações</h1>
      {isSeller && (
        <>
          <h2 className="mt-8 text-xl font-bold text-noite">Propostas recebidas</h2>
          <List items={received} side="seller" empty="Nenhum cliente enviou propostas aos seus produtos ainda." />
        </>
      )}
      <h2 className="mt-10 text-xl font-bold text-noite">{isSeller ? "Minhas propostas como cliente" : "Minhas propostas"}</h2>
      <List items={mine} side="customer" empty="Você ainda não enviou propostas. Abra um produto e diga quanto quer pagar." />
    </section>
  );
}
