"use client";
import { useState } from "react";

function Stars({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`} aria-pressed={value === n} onClick={() => onChange(n)}
            className={`min-h-[40px] min-w-[40px] rounded-ctl border text-xl ${n <= value ? "border-pechincha bg-pechincha/20 text-ambar" : "border-linha text-azulcinza"}`}>★</button>))}
      </div>
    </fieldset>
  );
}

export function ReviewForm({ orderItemId, title }: { orderItemId: number; title: string }) {
  const [p, setP] = useState(0);
  const [s, setS] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!p || !s) { setErr("Escolha uma nota para o produto e outra para a loja."); return; }
    setBusy(true); setErr(null);
    const res = await fetch("/api/v1/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderItemId, productRating: p, storeRating: s, comment }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) window.location.reload(); else { setErr(data?.error?.message ?? "Erro ao enviar."); setBusy(false); }
  }
  return (
    <form onSubmit={send} className="mt-3 space-y-3 rounded-ctl bg-nevoa p-4">
      <p className="text-sm font-semibold">Avaliar: {title}</p>
      <Stars label="Produto" value={p} onChange={setP} />
      <Stars label="Loja e entrega" value={s} onChange={setS} />
      <div><label htmlFor={`c-${orderItemId}`} className="mb-1 block text-sm font-medium">Comentário (opcional)</label>
        <textarea id={`c-${orderItemId}`} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} className="field py-2" /></div>
      {err && <p role="alert" className="text-sm text-erro">{err}</p>}
      <button disabled={busy} className="btn-primary">{busy ? "Enviando..." : "Publicar avaliação"}</button>
    </form>
  );
}
