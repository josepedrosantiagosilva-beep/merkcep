import Link from "next/link";
import { formatBRL } from "@/lib/money";
import { formatDateTime, timeLeft } from "@/lib/dates";
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS } from "@/lib/order-ui";
import type { getOrderFor } from "@/server/services/orders";
import { isSandbox } from "@/server/services/payments";
import { OrderActions } from "./OrderActions";
import { ReviewForm } from "./ReviewForm";

export function StatusPill({ status }: { status: string }) {
  const s = ORDER_STATUS[status] ?? { label: status, tone: "bg-nevoa" };
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.tone}`}>{s.label}</span>;
}

export function OrderView({ d, back }: { d: ReturnType<typeof getOrderFor>; back: { href: string; label: string } }) {
  const { order: o, items, payment, shipment, history, allowed, side } = d;
  return (
    <section className="mx-auto max-w-4xl px-4 pt-8">
      <Link href={back.href} className="text-sm text-cep underline">← {back.label}</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-noite">Pedido <span className="num">{o.code}</span></h1>
        <StatusPill status={o.status} />
      </div>
      <p className="mt-1 text-sm text-azulcinza">Feito em {formatDateTime(o.created_at)} · {side === "seller" ? <>Cliente: {o.customer_name}</> : <>Loja: <Link className="text-cep underline" href={`/loja/${o.store_slug}`}>{o.store_name}</Link></>}</p>
      {o.status === "pending_payment" && <p className="alert-warn mt-4">Aguardando pagamento. O pedido é cancelado automaticamente em <strong>{timeLeft(o.payment_expires_at)}</strong> ({formatDateTime(o.payment_expires_at)}) e o estoque volta para a loja.</p>}
      {o.status === "cancelled" && o.cancel_reason && <p className="alert-error mt-4">Cancelado: {o.cancel_reason}</p>}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="card"><h2 className="text-lg font-bold text-noite">Entrega</h2>
          <p className="mt-2 text-sm">{o.ship_name}<br />{o.ship_street}, {o.ship_number}{o.ship_complement ? ` · ${o.ship_complement}` : ""}<br />{o.ship_district} · {o.ship_city}/{o.ship_uf}<br />CEP {o.ship_cep.replace(/(\d{5})(\d{3})/, "$1-$2")}</p>
          <p className="mt-2 text-sm text-azulcinza">Prazo estimado: até {o.delivery_days} {o.delivery_days === 1 ? "dia" : "dias"} após a postagem.</p>
          {shipment?.tracking_code && <p className="mt-2 text-sm">Rastreio: <strong className="num">{shipment.carrier} · {shipment.tracking_code}</strong></p>}
        </div>
        <div className="card"><h2 className="text-lg font-bold text-noite">Pagamento</h2>
          <p className="mt-2 text-sm">{payment ? `${PAYMENT_METHOD[payment.method]} · ${PAYMENT_STATUS[payment.status] ?? payment.status}` : "—"}</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-azulcinza">Produtos</dt><dd className="num">{formatBRL(o.subtotal_cents)}</dd></div>
            <div className="flex justify-between"><dt className="text-azulcinza">Frete</dt><dd className="num">{o.shipping_cents ? formatBRL(o.shipping_cents) : "Grátis"}</dd></div>
            <div className="flex justify-between border-t border-linha pt-1 font-bold"><dt>Total</dt><dd className="num">{formatBRL(o.total_cents)}</dd></div>
            {side === "seller" && <div className="flex justify-between text-azulcinza"><dt>Comissão merkCep ({(o.commission_bps / 100).toLocaleString("pt-BR")}%)</dt><dd className="num">− {formatBRL(o.commission_cents)}</dd></div>}
          </dl>
        </div>
      </div>
      <div className="card mt-4">
        <h2 className="text-lg font-bold text-noite">Itens</h2>
        <ul className="mt-3 divide-y divide-linha">
          {items.map((i) => (
            <li key={i.id} className="py-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span>{i.product_id ? <Link className="font-medium text-cep underline" href={`/produto/${i.product_id}`}>{i.title}</Link> : i.title} <span className="text-azulcinza">× {i.quantity}</span></span>
                <span className="num font-semibold">{formatBRL(i.unit_price_cents * i.quantity)}</span>
              </div>
              {i.unit_price_cents < i.list_price_cents && <p className="text-xs text-oferta-deep">Preço negociado: {formatBRL(i.unit_price_cents)} a unidade (tabela {formatBRL(i.list_price_cents)})</p>}
              {side === "customer" && o.status === "delivered" && (i.reviewed ? <p className="mt-1 text-xs text-azulcinza">Você já avaliou este item.</p> : <ReviewForm orderItemId={i.id} title={i.title} />)}
            </li>))}
        </ul>
      </div>
      <div className="mt-4"><OrderActions orderId={o.id} allowed={allowed} side={side} sandbox={isSandbox()} /></div>
      <div className="card mt-4">
        <h2 className="text-lg font-bold text-noite">Acompanhamento</h2>
        <ol className="mt-3 space-y-2 text-sm">
          {history.map((h, i) => <li key={i} className="flex flex-wrap gap-x-3"><span className="num text-azulcinza">{formatDateTime(h.created_at)}</span><span><StatusPill status={h.to_status} />{h.note && <span className="ml-2 text-azulcinza">{h.note}</span>}</span></li>)}
        </ol>
      </div>
    </section>
  );
}
