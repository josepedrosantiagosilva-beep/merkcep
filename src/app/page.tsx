import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { listCategories } from "@/server/repositories/catalog";
import { searchProducts } from "@/server/repositories/search";
import { ProductCard } from "@/components/catalog/ProductCard";

export const dynamic = "force-dynamic";

export default function Home() {
  const db = getDb();
  const cats = listCategories(db).filter((c) => c.parent_id === null);
  const recent = searchProducts(db, { ordem: "recentes" }).items.slice(0, 8);
  const cheap = searchProducts(db, { ordem: "menor-preco", disponivel: true }).items.slice(0, 4);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-14 pb-6 md:pt-24">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-extrabold leading-[1.1] text-noite md:text-6xl">Encontre, compare e negocie.</h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-azulcinza">
          Na merkCep, vendedores disputam a sua compra. Você vê todas as ofertas lado a lado, com o frete incluído, e propõe o preço que quer pagar.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/cadastrar" className="btn-primary">Criar conta de cliente</Link>
          <Link href="/cadastrar?tipo=vendedor" className="btn-ghost">Quero vender</Link>
        </div>
      </div>
      <nav aria-label="Categorias" className="mt-10 flex flex-wrap gap-2">
        {cats.map((c) => <Link key={c.id} href={`/buscar?categoria=${c.slug}`} className="btn-ghost min-h-[40px] px-4 text-sm">{c.name}</Link>)}
      </nav>
      {recent.length > 0 && (<>
        <h2 className="mt-12 text-2xl font-extrabold text-noite">Adicionados recentemente</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{recent.map((p) => <ProductCard key={p.id} p={p} />)}</div>
        <h2 className="mt-12 text-2xl font-extrabold text-noite">Menores preços disponíveis</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{cheap.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      </>)}
      <div className="mt-14 grid gap-4 md:grid-cols-3">
        <div className="card">
          <h2 className="text-lg font-bold text-noite">Compare de verdade</h2>
          <p className="mt-2 text-azulcinza">Só colocamos lado a lado produtos equivalentes, com o preço total já somado ao frete.</p>
        </div>
        <div className="card border-pechincha/40">
          <h2 className="text-lg font-bold text-noite">Faça uma proposta</h2>
          <p className="mt-2 text-azulcinza">Diga quanto quer pagar. O vendedor aceita, recusa ou responde com uma contraproposta.</p>
        </div>
        <div className="card">
          <h2 className="text-lg font-bold text-noite">Venda sem intermediários</h2>
          <p className="mt-2 text-azulcinza">Cada loja gerencia o próprio estoque, os preços e as negociações.</p>
        </div>
      </div>
    </section>
  );
}
