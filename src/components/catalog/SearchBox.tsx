"use client";
import { useEffect, useRef, useState } from "react";

/** Campo de busca com sugestões; funciona sem JavaScript como formulário GET para /buscar. */
export function SearchBox({ initial = "" }: { initial?: string }) {
  const [q, setQ] = useState(initial);
  const [items, setItems] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) { setItems([]); return; }
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/v1/products/suggest?q=${encodeURIComponent(q)}`);
        if (r.ok) setItems((await r.json()).items);
      } catch { /* sugestões são opcionais */ }
    }, 200);
    return () => clearTimeout(timer.current);
  }, [q]);

  return (
    <form action="/buscar" role="search" className="relative w-full" onBlur={() => setTimeout(() => setOpen(false), 150)}>
      <label htmlFor="busca" className="sr-only">Buscar produtos</label>
      <input id="busca" name="q" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        placeholder="Busque por produto, marca ou modelo" autoComplete="off" className="field pr-24" />
      <button type="submit" className="btn-offer absolute right-1 top-1 min-h-[36px] px-4 text-sm">Buscar</button>
      {open && items.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-ctl border border-linha bg-white shadow-lg">
          {items.map((s) => (
            <li key={s}><a href={`/buscar?q=${encodeURIComponent(s)}`} className="block px-3.5 py-2.5 text-sm text-tinta hover:bg-cep-soft">{s}</a></li>
          ))}
        </ul>
      )}
    </form>
  );
}
