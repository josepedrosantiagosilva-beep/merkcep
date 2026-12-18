import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { parseSearch } from "@/server/http/search-params";
import { didYouMean, searchProducts } from "@/server/repositories/search";
import { listBrands, listCategories } from "@/server/repositories/catalog";
import { ProductCard } from "@/components/catalog/ProductCard";

export const metadata: Metadata = { title: "Buscar produtos" };
export const dynamic = "force-dynamic";

export default async function Buscar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const get = (k: string) => { const v = raw[k]; return Array.isArray(v) ? v[0] : v; };
  const sp = parseSearch(get);
  const db = getDb();
  const r = searchProducts(db, sp);
  const dym = r.total === 0 && sp.q ? didYouMean(db, sp.q) : null;
  const cats = listCategories(db).filter((c) => c.parent_id === null);
  const brands = listBrands(db);
  const link = (over: Record<string, string>) => {
    const u = new URLSearchParams();
    for (const k of ["q", "categoria", "marca", "loja", "min", "max", "condicao", "disponivel", "frete", "prazo", "avaliacao", "ordem"]) { const v = get(k); if (v) u.set(k, v); }
    for (const [k, v] of Object.entries(over)) v ? u.set(k, v) : u.delete(k);
    return `/buscar?${u.toString()}`;
  };
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <h1 className="text-2xl font-extrabold text-noite md:text-3xl">{sp.q ? <>Resultados para “{sp.q}”</> : "Todos os produtos"}</h1>
      <p className="mt-1 text-sm text-azulcinza">{r.total} {r.total === 1 ? "produto encontrado" : "produtos encontrados"}</p>
      <div className="mt-6 grid gap-6 md:grid-cols-[240px_1fr]">
        <form action="/buscar" className="card h-fit space-y-4 p-4 text-sm">
          <input type="hidden" name="q" value={sp.q ?? ""} />
          <div><label htmlFor="ordem" className="mb-1 block font-medium">Ordenar por</label>
            <select id="ordem" name="ordem" defaultValue={sp.ordem ?? "relevancia"} className="field">
              <option value="relevancia">Mais relevantes</option><option value="menor-preco">Menor preço</option><option value="maior-preco">Maior preço</option>
              <option value="recentes">Mais recentes</option><option value="mais-vendidos">Mais vendidos</option><option value="melhor-avaliacao">Melhor avaliação</option>
            </select></div>
          <div><label htmlFor="categoria" className="mb-1 block font-medium">Categoria</label>
            <select id="categoria" name="categoria" defaultValue={sp.categoria ?? ""} className="field"><option value="">Todas</option>
              {cats.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></div>
          <div><label htmlFor="marca" className="mb-1 block font-medium">Marca</label>
            <select id="marca" name="marca" defaultValue={sp.marca ?? ""} className="field"><option value="">Todas</option>
              {brands.map((b) => <option key={b.id} value={b.slug}>{b.name}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label htmlFor="min" className="mb-1 block font-medium">Preço mín.</label><input id="min" name="min" inputMode="decimal" placeholder="0,00" defaultValue={get("min")} className="field" /></div>
            <div><label htmlFor="max" className="mb-1 block font-medium">Preço máx.</label><input id="max" name="max" inputMode="decimal" placeholder="0,00" defaultValue={get("max")} className="field" /></div>
          </div>
          <div><label htmlFor="condicao" className="mb-1 block font-medium">Condição</label>
            <select id="condicao" name="condicao" defaultValue={sp.condicao ?? ""} className="field"><option value="">Qualquer</option><option value="novo">Novo</option><option value="usado">Usado</option><option value="recondicionado">Recondicionado</option></select></div>
          <div><label htmlFor="prazo" className="mb-1 block font-medium">Entrega em até</label>
            <select id="prazo" name="prazo" defaultValue={get("prazo") ?? ""} className="field"><option value="">Qualquer prazo</option><option value="3">3 dias</option><option value="7">7 dias</option><option value="15">15 dias</option></select></div>
          <div><label htmlFor="avaliacao" className="mb-1 block font-medium">Avaliação mínima</label>
            <select id="avaliacao" name="avaliacao" defaultValue={get("avaliacao") ?? ""} className="field"><option value="">Qualquer</option><option value="4">4 estrelas ou mais</option><option value="3">3 estrelas ou mais</option></select></div>
          <label className="flex items-center gap-2"><input type="checkbox" name="disponivel" value="1" defaultChecked={sp.disponivel} /> Só disponíveis</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="frete" value="gratis" defaultChecked={sp.freteGratis} /> Frete grátis</label>
          <button className="btn-primary w-full">Aplicar filtros</button>
          <Link href={sp.q ? `/buscar?q=${encodeURIComponent(sp.q)}` : "/buscar"} className="block text-center text-cep underline">Limpar filtros</Link>
        </form>
        <div>
          {r.items.length === 0 ? (
            <div className="card">
              <h2 className="text-lg font-bold text-noite">Nenhum produto encontrado</h2>
              {dym && <p className="mt-2">Você quis dizer <Link className="font-semibold text-cep underline" href={link({ q: dym, pagina: "" })}>{dym}</Link>?</p>}
              <p className="mt-2 text-azulcinza">Tente outros termos ou remova alguns filtros.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{r.items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          )}
          {r.pages > 1 && (
            <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Paginação">
              {r.page > 1 && <Link className="btn-ghost" href={link({ pagina: String(r.page - 1) })}>Anterior</Link>}
              <span className="text-sm text-azulcinza">Página {r.page} de {r.pages}</span>
              {r.page < r.pages && <Link className="btn-ghost" href={link({ pagina: String(r.page + 1) })}>Próxima</Link>}
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
