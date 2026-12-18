import Link from "next/link";
import { formatBRL } from "@/lib/money";
import type { ProductCard as Card } from "@/server/repositories/search";

export function ProductCard({ p }: { p: Card }) {
  const total = p.price_cents + p.shipping_cents;
  return (
    <Link href={`/produto/${p.id}`} className="card flex flex-col gap-3 p-4 transition-shadow hover:shadow-md">
      <div className="aspect-square overflow-hidden rounded-ctl bg-nevoa">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/v1/uploads/${p.image}`} alt={p.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-azulcinza">Sem foto</div>
        )}
      </div>
      <h3 className="line-clamp-2 min-h-[2.5rem] text-[15px] font-semibold text-tinta">{p.title}</h3>
      <div>
        <p className="num font-display text-xl font-extrabold text-noite">{formatBRL(p.price_cents)}</p>
        <p className="text-sm text-azulcinza">
          {p.shipping_cents === 0 ? <span className="font-medium text-oferta-deep">Frete grátis</span> : <>+ {formatBRL(p.shipping_cents)} de frete</>}
          {p.shipping_cents > 0 && <span className="num"> · total {formatBRL(total)}</span>}
        </p>
      </div>
      {p.rating_avg != null && <p className="num text-xs text-azulcinza"><span aria-hidden>★</span> <span className="font-semibold text-tinta">{p.rating_avg.toFixed(1).replace(".", ",")}</span> ({p.rating_count} {p.rating_count === 1 ? "avaliação" : "avaliações"})</p>}
      {p.offer_count > 1 && <p className="w-fit rounded-full bg-cep-soft px-2.5 py-0.5 text-xs font-semibold text-cep-dark">{p.offer_count} lojas vendem · compare</p>}
      <p className="mt-auto text-xs text-azulcinza">
        {p.store_name} · {p.delivery_days} {p.delivery_days === 1 ? "dia" : "dias"}{p.stock === 0 && <span className="ml-1 font-semibold text-erro">· Indisponível</span>}
      </p>
    </Link>
  );
}
