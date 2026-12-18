import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/commerce/Actions";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { formatDateTime, timeLeft } from "@/lib/dates";
import { needsMyAnswer, statusClass, statusLabel } from "@/lib/negotiation-ui";
import { pageUser } from "@/server/http/guards";
import { AppError } from "@/server/errors";
import { DEAL_TTL_HOURS, getNegotiationFor } from "@/server/services/negotiation";
import { NegotiationActions } from "@/components/negotiation/NegotiationActions";

export const metadata: Metadata = { title: "Negociação" };
export const dynamic = "force-dynamic";

export default async function Negociacao({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser("cliente", "vendedor", "admin");
  let d: ReturnType<typeof getNegotiationFor>;
  try { d = getNegotiationFor(getDb(), user, Number((await params).id)); }
  catch (e) { if (e instanceof AppError && e.status === 404) notFound(); throw e; }
  const { negotiation: n, side, proposals, allowed, bounds, conversationId } = d;
  const mine = needsMyAnswer(n.status, side);
  const open = n.status === "pending" || n.status === "countered";
  const other = side === "seller" ? n.customer_name : n.store_name;
  const priceNow = n.status === "accepted" && n.agreed_price_cents ? n.agreed_price_cents : n.current_price_cents;
  return (
    <section className="mx-auto max-w-4xl px-4 pt-8">
      <nav className="text-sm text-azulcinza" aria-label="Você está em"><Link href="/negociacoes" className="hover:underline">← Negociações</Link></nav>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-noite md:text-3xl">{n.product_title}</h1>
          <p className="text-azulcinza">{side === "seller" ? "Cliente" : "Loja"}: <strong className="text-tinta">{other}</strong> · {n.quantity} {n.quantity === 1 ? "unidade" : "unidades"}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${statusClass(n.status, mine)}`}>{statusLabel(n.status, side)}</span>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="text-sm text-azulcinza">Preço anunciado (na proposta)</p><p className="num font-display text-2xl font-extrabold text-noite">{formatBRL(n.list_price_cents)}</p></div>
        <div className="card"><p className="text-sm text-azulcinza">{n.status === "accepted" ? "Valor acordado por unidade" : "Valor em negociação por unidade"}</p><p className="num font-display text-2xl font-extrabold text-oferta-deep">{formatBRL(priceNow)}</p></div>
        <div className="card"><p className="text-sm text-azulcinza">Total ({n.quantity} un.)</p><p className="num font-display text-2xl font-extrabold text-noite">{formatBRL(priceNow * n.quantity)}</p><p className="text-xs text-azulcinza">sem frete</p></div>
      </div>

      {open && <p className={`mt-4 ${mine ? "alert-warn" : "alert"} border-linha bg-white`}>{mine ? "É a sua vez de responder. " : "Aguardando a outra parte. "}Prazo restante: <strong>{timeLeft(n.expires_at)}</strong> ({formatDateTime(n.expires_at)}).</p>}
      {n.status === "accepted" && !n.used_at && n.valid_until && (
        <p className="alert-ok mt-4">
          Condição válida até <strong>{formatDateTime(n.valid_until)}</strong> ({timeLeft(n.valid_until)}), uma única vez, por {formatBRL(n.agreed_price_cents!)} a unidade.
          {side === "customer" ? ` Você tem ${DEAL_TTL_HOURS}h para concluir a compra.` : " O cliente tem esse prazo para concluir a compra."}
          {side === "customer" && <span className="mt-3 block"><ActionButton url="/api/v1/cart/deal" body={{ negotiationId: n.id }} className="btn-offer">Comprar com este preço</ActionButton></span>}
        </p>
      )}
      {n.status === "accepted" && n.used_at && <p className="alert-ok mt-4">Condição utilizada em {formatDateTime(n.used_at)}. Veja seus <Link href="/pedidos" className="font-semibold underline">pedidos</Link>.</p>}
      {n.status === "expired" && <p className="alert-warn mt-4">Esta negociação expirou. {side === "customer" && <Link href={`/produto/${n.product_id}`} className="font-semibold underline">Fazer uma nova proposta</Link>}</p>}

      <div className="mt-6"><NegotiationActions id={n.id} allowed={allowed} bounds={bounds} side={side} /></div>

      <div className="mt-6 card">
        <h2 className="text-lg font-bold text-noite">Histórico de propostas</h2>
        <ol className="mt-3 space-y-3">
          {proposals.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 border-b border-linha pb-3 last:border-0 last:pb-0">
              <div>
                <p className="text-sm font-semibold text-tinta">{p.author_side === "customer" ? (side === "customer" ? "Você (cliente)" : n.customer_name) : (side === "seller" ? "Você (loja)" : n.store_name)}</p>
                {p.message && <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-azulcinza">“{p.message}”</p>}
                <p className="text-xs text-azulcinza">{formatDateTime(p.created_at)}</p>
              </div>
              <p className="num font-display text-lg font-extrabold text-noite">{formatBRL(p.unit_price_cents)}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        {conversationId && <Link href={`/mensagens/${conversationId}`} className="btn-ghost">Conversar com {side === "seller" ? "o cliente" : "o vendedor"}</Link>}
        <Link href={`/produto/${n.product_id}`} className="btn-ghost">Ver produto</Link>
      </div>
    </section>
  );
}
