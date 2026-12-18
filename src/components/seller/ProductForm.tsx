"use client";
import { useState } from "react";
import { formatBRL, parseBRL } from "@/lib/money";

type Cat = { id: number; name: string; parent_id: number | null };
export type ProductInitial = {
  id?: number; categoryId?: number; title?: string; brandName?: string; description?: string; model?: string; version?: string;
  sku?: string; gtin?: string; condition?: string; priceCents?: number; shippingCents?: number; deliveryDays?: number; stock?: number;
  attributes?: { name: string; value: string }[];
};
const cents = (c?: number) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));

export function ProductForm({ categories, initial = {} }: { categories: Cat[]; initial?: ProductInitial }) {
  const [attrs, setAttrs] = useState(initial.attributes?.length ? initial.attributes : [{ name: "", value: "" }]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setMsg(null); setErrors({});
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "");
    const price = parseBRL(s("price")); const ship = s("shipping") ? parseBRL(s("shipping")) : 0;
    const local: Record<string, string> = {};
    if (price == null || price <= 0) local.priceCents = "Informe um preço válido, como 1.299,90.";
    if (ship == null) local.shippingCents = "Informe um valor de frete válido.";
    if (Object.keys(local).length) { setErrors(local); setMsg({ ok: false, text: "Revise os campos destacados." }); setBusy(false); return; }
    const body = {
      categoryId: Number(s("categoryId")), title: s("title"), brandName: s("brandName"), description: s("description"), model: s("model"),
      version: s("version"), sku: s("sku"), gtin: s("gtin"), condition: s("condition"), priceCents: price, shippingCents: ship,
      deliveryDays: Number(s("deliveryDays") || 7), stock: Number(s("stock") || 0),
      attributes: attrs.filter((a) => a.name.trim() && a.value.trim()),
    };
    try {
      const res = await fetch(initial.id ? `/api/v1/seller/products/${initial.id}` : "/api/v1/seller/products", {
        method: initial.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setErrors(data?.error?.fields ?? {}); setMsg({ ok: false, text: data?.error?.message ?? "Não foi possível salvar." }); }
      else if (data.redirect) { window.location.assign(data.redirect); return; }
      else setMsg({ ok: true, text: data.message ?? "Salvo." });
    } catch { setMsg({ ok: false, text: "Sem conexão com o servidor." }); }
    setBusy(false);
  }

  const Err = ({ k }: { k: string }) => (errors[k] ? <p className="mt-1 text-sm text-erro">{errors[k]}</p> : null);
  const lbl = "mb-1.5 block text-sm font-medium text-tinta";
  const tops = categories.filter((c) => c.parent_id === null);
  return (
    <form onSubmit={onSubmit} noValidate className="card space-y-4">
      {msg && <p className={msg.ok ? "alert-ok" : "alert-error"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      <div><label className={lbl} htmlFor="title">Título</label><input id="title" name="title" defaultValue={initial.title} required className="field" /><Err k="title" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className={lbl} htmlFor="categoryId">Categoria</label>
          <select id="categoryId" name="categoryId" defaultValue={initial.categoryId ?? ""} required className="field"><option value="" disabled>Escolha…</option>
            {tops.map((t) => { const kids = categories.filter((c) => c.parent_id === t.id); return kids.length ? (
              <optgroup key={t.id} label={t.name}><option value={t.id}>{t.name} (geral)</option>{kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</optgroup>
            ) : <option key={t.id} value={t.id}>{t.name}</option>; })}
          </select><Err k="categoryId" /></div>
        <div><label className={lbl} htmlFor="condition">Condição</label>
          <select id="condition" name="condition" defaultValue={initial.condition ?? "novo"} className="field"><option value="novo">Novo</option><option value="usado">Usado</option><option value="recondicionado">Recondicionado</option></select></div>
        <div><label className={lbl} htmlFor="brandName">Marca</label><input id="brandName" name="brandName" defaultValue={initial.brandName} className="field" /></div>
        <div><label className={lbl} htmlFor="model">Modelo</label><input id="model" name="model" defaultValue={initial.model} className="field" /></div>
        <div><label className={lbl} htmlFor="version">Versão</label><input id="version" name="version" defaultValue={initial.version} className="field" placeholder="Ex.: 256GB" /></div>
        <div><label className={lbl} htmlFor="sku">SKU (seu código)</label><input id="sku" name="sku" defaultValue={initial.sku} className="field" /><Err k="sku" /></div>
        <div className="sm:col-span-2"><label className={lbl} htmlFor="gtin">Código de barras (GTIN/EAN)</label><input id="gtin" name="gtin" inputMode="numeric" defaultValue={initial.gtin} className="field" />
          <p className="mt-1 text-sm text-azulcinza">Com marca e modelo, ou com o GTIN, a merkCep identifica o mesmo produto em outras lojas para comparar preços.</p><Err k="gtin" /></div>
      </div>
      <div><label className={lbl} htmlFor="description">Descrição</label><textarea id="description" name="description" rows={5} defaultValue={initial.description} className="field py-2.5" /></div>
      <div className="grid gap-4 sm:grid-cols-4">
        <div><label className={lbl} htmlFor="price">Preço (R$)</label><input id="price" name="price" inputMode="decimal" defaultValue={cents(initial.priceCents)} required className="field" placeholder="0,00" /><Err k="priceCents" /></div>
        <div><label className={lbl} htmlFor="shipping">Frete (R$)</label><input id="shipping" name="shipping" inputMode="decimal" defaultValue={cents(initial.shippingCents ?? 0)} className="field" /><Err k="shippingCents" /></div>
        <div><label className={lbl} htmlFor="deliveryDays">Prazo (dias)</label><input id="deliveryDays" name="deliveryDays" type="number" min={1} max={90} defaultValue={initial.deliveryDays ?? 7} className="field" /><Err k="deliveryDays" /></div>
        <div><label className={lbl} htmlFor="stock">Estoque</label><input id="stock" name="stock" type="number" min={0} defaultValue={initial.stock ?? 0} className="field" /><Err k="stock" /></div>
      </div>
      <fieldset><legend className={lbl}>Características técnicas</legend>
        {attrs.map((a, i) => (
          <div key={i} className="mb-2 flex gap-2">
            <input aria-label="Nome da característica" placeholder="Ex.: Memória" value={a.name} onChange={(e) => setAttrs(attrs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="field" />
            <input aria-label="Valor" placeholder="Ex.: 256GB" value={a.value} onChange={(e) => setAttrs(attrs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} className="field" />
            <button type="button" className="btn-ghost px-3" aria-label="Remover característica" onClick={() => setAttrs(attrs.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        {attrs.length < 20 && <button type="button" className="btn-ghost min-h-[36px] text-sm" onClick={() => setAttrs([...attrs, { name: "", value: "" }])}>+ Adicionar característica</button>}
      </fieldset>
      <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto">{busy ? "Salvando…" : initial.id ? "Salvar alterações" : "Cadastrar produto"}</button>
      <p className="text-xs text-azulcinza">Preço de exemplo: {formatBRL(129990)}. Use vírgula para os centavos.</p>
    </form>
  );
}
