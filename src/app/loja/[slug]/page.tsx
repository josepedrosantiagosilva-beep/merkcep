import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { getStoreBySlug } from "@/server/repositories/catalog";
import { searchProducts } from "@/server/repositories/search";
import { storeRating } from "@/server/repositories/community";
import { ProductCard } from "@/components/catalog/ProductCard";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const s = getStoreBySlug(getDb(), (await params).slug);
  return { title: s?.status === "approved" ? s.name : "Loja" };
}

export default async function Loja({ params }: P) {
  const db = getDb();
  const s = getStoreBySlug(db, (await params).slug);
  if (!s || s.status !== "approved") notFound();
  const r = searchProducts(db, { loja: s.slug, ordem: "recentes" });
  const rating = storeRating(db, s.id);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <div className="overflow-hidden rounded-card border border-linha bg-white">
        <div className="h-36 bg-cep-soft md:h-48">{s.cover_file && /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/v1/uploads/${s.cover_file}`} alt="" className="h-full w-full object-cover" />}</div>
        <div className="flex items-start gap-4 p-5">
          <div className="-mt-12 h-20 w-20 shrink-0 overflow-hidden rounded-card border-4 border-white bg-nevoa">{s.logo_file && <img src={`/api/v1/uploads/${s.logo_file}`} alt={`Logotipo de ${s.name}`} className="h-full w-full object-cover" />}</div>
          <div><h1 className="text-2xl font-extrabold text-noite">{s.name}</h1>
            {rating.n > 0 && <p className="num text-sm text-azulcinza"><span aria-hidden>★</span> <strong className="text-tinta">{rating.avg!.toFixed(1).replace(".", ",")}</strong> · {rating.n} {rating.n === 1 ? "avaliação verificada" : "avaliações verificadas"}</p>}
            {(s.city || s.uf) && <p className="text-sm text-azulcinza">{[s.city, s.uf].filter(Boolean).join(" / ")}</p>}
            {s.description && <p className="mt-2 max-w-2xl whitespace-pre-line text-tinta">{s.description}</p>}</div>
        </div>
      </div>
      <h2 className="mt-8 text-xl font-bold text-noite">Produtos ({r.total})</h2>
      {r.items.length === 0 ? <p className="mt-3 text-azulcinza">Esta loja ainda não tem produtos disponíveis.</p> :
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{r.items.map((p) => <ProductCard key={p.id} p={p} />)}</div>}
    </section>
  );
}
