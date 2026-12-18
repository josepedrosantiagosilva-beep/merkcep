import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { getPublicProduct } from "@/server/repositories/search";
import { getStoreById, listAttributes, listImages } from "@/server/repositories/catalog";
import { listOffers } from "@/server/repositories/offers";
import { liveForProduct } from "@/server/repositories/negotiations";
import { highlightOffers } from "@/lib/offers";
import { currentUser } from "@/server/http/api";
import { minOfferCents } from "@/server/services/negotiation";
import { OffersTable } from "@/components/catalog/OffersTable";
import { ProposalForm } from "@/components/negotiation/ProposalForm";
import { ApiForm } from "@/components/ui/Form";
import { AddToCart, FavoriteButton, ReportButton } from "@/components/commerce/Actions";
import { isFavorite, productRating, productReviews, storeRating } from "@/server/repositories/community";
import { formatDateTime } from "@/lib/dates";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = getPublicProduct(getDb(), Number((await params).id));
  return { title: p?.title ?? "Produto" };
}

export default async function Produto({ params }: P) {
  const db = getDb();
  const id = Number((await params).id);
  const p = Number.isInteger(id) ? getPublicProduct(db, id) : undefined;
  if (!p) notFound();
  const imgs = listImages(db, p.id);
  const attrs = listAttributes(db, p.id);
  const total = p.price_cents + p.shipping_cents;
  const offers = highlightOffers(listOffers(db, p.id));
  const user = await currentUser();
  const store = getStoreById(db, p.store_id)!;
  const isOwner = user?.id === store.owner_user_id;
  const live = user && !isOwner ? liveForProduct(db, user.id, p.id) : undefined;
  const fav = user ? isFavorite(db, user.id, p.id) : false;
  const rating = productRating(db, p.id);
  const sRating = storeRating(db, p.store_id);
  const reviews = productReviews(db, p.id, 10);
  const specs: [string, string | null][] = [["Marca", p.brand_name], ["Modelo", p.model], ["Versão", p.version], ["Condição", p.condition], ["SKU", p.sku], ["Código de barras", p.gtin]];
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <nav className="text-sm text-azulcinza" aria-label="Você está em"><Link href="/" className="hover:underline">Início</Link> / <Link href={`/buscar?categoria=${p.category_slug}`} className="hover:underline">{p.category_name}</Link></nav>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <div>
          <div className="aspect-square overflow-hidden rounded-card border border-linha bg-white">
            {imgs[0] ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/v1/uploads/${imgs[0].file_name}`} alt={p.title} className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-azulcinza">Sem foto</div>}
          </div>
          {imgs.length > 1 && <ul className="mt-3 flex gap-2 overflow-x-auto">{imgs.map((i) => (
            <li key={i.id}><a href={`/api/v1/uploads/${i.file_name}`} target="_blank" rel="noreferrer"><img src={`/api/v1/uploads/${i.file_name}`} alt="" className="h-16 w-16 rounded-ctl border border-linha object-cover" /></a></li>))}</ul>}
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-noite md:text-3xl">{p.title}</h1>
          <div className="mt-4 card space-y-1">
            <p className="num font-display text-3xl font-extrabold text-noite">{formatBRL(p.price_cents)}</p>
            <p className="text-azulcinza">{p.shipping_cents === 0 ? <span className="font-medium text-oferta-deep">Frete grátis</span> : <>Frete: <span className="num">{formatBRL(p.shipping_cents)}</span></>}</p>
            <p className="num font-semibold text-tinta">Total: {formatBRL(total)}</p>
            <p className="text-sm text-azulcinza">Entrega em até {p.delivery_days} {p.delivery_days === 1 ? "dia" : "dias"}</p>
            <p className={p.stock > 0 ? "text-sm font-medium text-oferta-deep" : "text-sm font-semibold text-erro"}>{p.stock > 0 ? `${p.stock} em estoque` : "Indisponível no momento"}</p>
            {rating.n > 0 && <p className="num pt-1 text-sm text-azulcinza"><span aria-hidden>★</span> <strong className="text-tinta">{rating.avg!.toFixed(1).replace(".", ",")}</strong> · {rating.n} {rating.n === 1 ? "avaliação verificada" : "avaliações verificadas"}</p>}
          </div>
          {!isOwner && p.stock > 0 && (
            <div className="mt-4 card">
              {user ? <AddToCart productId={p.id} stock={p.stock} /> : <p className="text-sm"><Link href="/entrar" className="font-semibold text-cep underline">Entre</Link> para comprar.</p>}
            </div>
          )}
          <div className="mt-4 card space-y-4">
            {isOwner ? (
              <p className="text-sm text-azulcinza">Este é um produto da sua loja. Propostas e mensagens chegam em <Link href="/negociacoes" className="font-semibold text-cep underline">Negociações</Link> e <Link href="/mensagens" className="font-semibold text-cep underline">Mensagens</Link>.</p>
            ) : !user ? (
              <p className="text-sm"><Link href="/entrar" className="font-semibold text-cep underline">Entre</Link> ou <Link href="/cadastrar" className="font-semibold text-cep underline">crie sua conta</Link> para enviar uma proposta ou conversar com o vendedor.</p>
            ) : p.stock === 0 ? (
              <p className="text-sm text-azulcinza">Produto indisponível: não é possível enviar propostas agora. Você ainda pode perguntar ao vendedor quando volta ao estoque.</p>
            ) : live ? (
              <p className="text-sm">Você já tem {live.status === "accepted" ? "uma condição negociada" : "uma negociação em andamento"} para este produto. <Link href={`/negociacoes/${live.id}`} className="font-semibold text-cep underline">Abrir negociação</Link></p>
            ) : (
              <ProposalForm productId={p.id} listCents={p.price_cents} minCents={minOfferCents(p.price_cents)} stock={p.stock} />
            )}
            {user && !isOwner && (
              <div className="border-t border-linha pt-4">
                <h2 className="text-base font-bold text-noite">Tire uma dúvida com o vendedor</h2>
                <div className="mt-3"><ApiForm action="/api/v1/conversations" extra={{ productId: String(p.id) }} fields={[{ name: "message", label: "Sua mensagem", type: "textarea" }]} submitLabel="Enviar mensagem" /></div>
              </div>
            )}
          </div>
          {user && !isOwner && <div className="mt-4 flex flex-wrap items-start gap-4"><FavoriteButton productId={p.id} initial={fav} /><ReportButton targetType="product" targetId={p.id} /></div>}
          <p className="mt-4 text-sm">Vendido por <Link href={`/loja/${p.store_slug}`} className="font-semibold text-cep underline">{p.store_name}</Link>{p.store_city && <> · {p.store_city}{p.store_uf ? `/${p.store_uf}` : ""}</>}{sRating.n > 0 && <span className="num"> · loja <span aria-hidden>★</span> {sRating.avg!.toFixed(1).replace(".", ",")} ({sRating.n})</span>}</p>
        </div>
      </div>
      {offers.length > 1 && (
        <div className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-lg font-bold text-noite">Compare com outras lojas ({offers.length} ofertas)</h2>
            <Link href={`/comparar/${p.id}`} className="text-sm font-semibold text-cep underline">Ver lado a lado</Link>
          </div>
          <div className="mt-3"><OffersTable offers={offers} currentId={p.id} /></div>
        </div>
      )}
      {p.description && <div className="mt-8 card"><h2 className="text-lg font-bold text-noite">Descrição</h2><p className="mt-2 whitespace-pre-line text-tinta">{p.description}</p></div>}
      <div className="mt-4 card"><h2 className="text-lg font-bold text-noite">Ficha técnica</h2>
        <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          {[...specs.filter(([, v]) => v), ...attrs.map((a) => [a.name, a.value] as [string, string])].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-linha py-1.5"><dt className="text-azulcinza">{k}</dt><dd className="text-right">{v}</dd></div>)}
        </dl></div>
      <div className="mt-4 card"><h2 className="text-lg font-bold text-noite">Avaliações de compradores</h2>
        {reviews.length === 0 ? <p className="mt-2 text-sm text-azulcinza">Este produto ainda não tem avaliações. Elas aparecem aqui depois que compradores recebem o pedido.</p> : (
          <ul className="mt-3 divide-y divide-linha">{reviews.map((r) => (
            <li key={r.id} className="py-3 text-sm">
              <p><span aria-label={`${r.product_rating} de 5 estrelas`} className="text-ambar">{"★".repeat(r.product_rating)}<span className="text-linha">{"★".repeat(5 - r.product_rating)}</span></span> <strong>{r.author}</strong> <span className="rounded-full bg-oferta-soft px-2 py-0.5 text-xs font-semibold text-oferta-deep">Compra verificada</span> <span className="text-xs text-azulcinza">{formatDateTime(r.created_at)}</span></p>
              {r.comment && <p className="mt-1 whitespace-pre-line text-tinta">{r.comment}</p>}
              {user && <div className="mt-1"><ReportButton targetType="review" targetId={r.id} /></div>}
            </li>))}</ul>)}
      </div>
    </section>
  );
}
