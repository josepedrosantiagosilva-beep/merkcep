"use client";
import { useState, type ReactNode } from "react";

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

/** Botão genérico que chama a API, mostra o erro do servidor e recarrega (ou redireciona). */
export function ActionButton({ url, method = "POST", body, children, className = "btn-primary", confirm }: { url: string; method?: string; body?: unknown; children: ReactNode; className?: string; confirm?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    if (confirm && !window.confirm(confirm)) return;
    setBusy(true); setErr(null);
    const r = await call(url, method, body).catch(() => ({ ok: false, data: { error: { message: "Sem conexão com o servidor." } } }));
    if (r.ok) { if (r.data?.redirect) window.location.assign(r.data.redirect); else window.location.reload(); return; }
    setErr(r.data?.error?.message ?? "Não foi possível concluir."); setBusy(false);
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" onClick={go} disabled={busy} className={className}>{busy ? "Aguarde..." : children}</button>
      {err && <span role="alert" className="text-sm text-erro">{err}</span>}
    </span>
  );
}

export function AddToCart({ productId, stock }: { productId: number; stock: number }) {
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function add() {
    setBusy(true); setMsg(null);
    const r = await call("/api/v1/cart", "POST", { productId, quantity: qty });
    setMsg(r.ok ? { ok: true, text: "Adicionado ao carrinho." } : { ok: false, text: r.data?.error?.message ?? "Não foi possível adicionar." });
    setBusy(false);
    if (r.ok) setTimeout(() => window.location.reload(), 600);
  }
  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div><label htmlFor="qty" className="mb-1 block text-sm font-medium">Quantidade</label>
          <input id="qty" type="number" min={1} max={Math.min(stock, 20)} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(Math.min(stock, 20), Number(e.target.value) || 1)))} className="field w-24" /></div>
        <button type="button" onClick={add} disabled={busy} className="btn-primary flex-1">{busy ? "Adicionando..." : "Adicionar ao carrinho"}</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-oferta-deep" : "text-erro"}`}>{msg.text}</p>}
    </div>
  );
}

export function QtyControl({ productId, quantity, max }: { productId: number; quantity: number; max: number }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function set(q: number) {
    setBusy(true); setErr(null);
    const r = await call(`/api/v1/cart/items/${productId}`, "PATCH", { quantity: q });
    if (r.ok) window.location.reload(); else { setErr(r.data?.error?.message ?? "Erro."); setBusy(false); }
  }
  return (
    <div>
      <div className="inline-flex items-center rounded-ctl border border-linha">
        <button type="button" aria-label="Diminuir quantidade" disabled={busy || quantity <= 1} onClick={() => set(quantity - 1)} className="min-h-[40px] min-w-[40px] disabled:opacity-40">−</button>
        <span className="num min-w-[32px] text-center" aria-live="polite">{quantity}</span>
        <button type="button" aria-label="Aumentar quantidade" disabled={busy || quantity >= Math.min(max, 20)} onClick={() => set(quantity + 1)} className="min-h-[40px] min-w-[40px] disabled:opacity-40">+</button>
      </div>
      {err && <p role="alert" className="mt-1 text-xs text-erro">{err}</p>}
    </div>
  );
}

export function FavoriteButton({ productId, initial }: { productId: number; initial: boolean }) {
  const [fav, setFav] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    const r = await call("/api/v1/favorites", "POST", { productId });
    if (r.ok) setFav(r.data.favorite);
    setBusy(false);
  }
  return <button type="button" onClick={toggle} disabled={busy} aria-pressed={fav} className="btn-ghost min-h-[40px] px-3 text-sm">{fav ? "♥ Nos favoritos" : "♡ Favoritar"}</button>;
}

export function ReportButton({ targetType, targetId }: { targetType: "product" | "store" | "review"; targetId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function send() {
    const r = await call("/api/v1/reports", "POST", { targetType, targetId, reason });
    setMsg({ ok: r.ok, text: r.ok ? r.data.message : r.data?.error?.fields?.reason ?? r.data?.error?.message ?? "Erro." });
    if (r.ok) setOpen(false);
  }
  return (
    <div className="text-sm">
      {!open && !msg?.ok && <button type="button" onClick={() => setOpen(true)} className="text-azulcinza underline">Denunciar</button>}
      {open && (
        <div className="mt-2 space-y-2">
          <label htmlFor={`rep-${targetType}-${targetId}`} className="block font-medium">O que há de errado?</label>
          <textarea id={`rep-${targetType}-${targetId}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} className="field py-2" />
          <div className="flex gap-2"><button type="button" onClick={send} className="btn-primary min-h-[36px] px-3 text-sm">Enviar denúncia</button><button type="button" onClick={() => setOpen(false)} className="btn-ghost min-h-[36px] px-3 text-sm">Cancelar</button></div>
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-oferta-deep" : "text-erro"}>{msg.text}</p>}
    </div>
  );
}
