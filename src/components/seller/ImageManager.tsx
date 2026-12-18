"use client";
import { useState } from "react";

export function ImageManager({ productId, images }: { productId: number; images: { id: number; file_name: string }[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy(true); setError(null);
    const fd = new FormData(); fd.append("file", file);
    const res = await fetch(`/api/v1/seller/products/${productId}/images`, { method: "POST", body: fd });
    if (res.ok) window.location.reload();
    else { setError((await res.json().catch(() => null))?.error?.message ?? "Falha no envio."); setBusy(false); }
  }
  async function remove(id: number) {
    setBusy(true);
    const res = await fetch(`/api/v1/seller/products/${productId}/images/${id}`, { method: "DELETE" });
    if (res.ok) window.location.reload(); else { setError("Não foi possível remover."); setBusy(false); }
  }
  return (
    <div className="card">
      <h2 className="text-lg font-bold text-noite">Imagens ({images.length}/6)</h2>
      {error && <p className="alert-error mt-2" role="alert">{error}</p>}
      <ul className="mt-3 flex flex-wrap gap-3">
        {images.map((i) => (
          <li key={i.id} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/v1/uploads/${i.file_name}`} alt="" className="h-24 w-24 rounded-ctl border border-linha object-cover" />
            <button onClick={() => remove(i.id)} disabled={busy} aria-label="Remover imagem" className="absolute -right-2 -top-2 h-7 w-7 rounded-full bg-erro text-white">×</button>
          </li>
        ))}
      </ul>
      {images.length < 6 && (
        <label className="btn-ghost mt-4 cursor-pointer">{busy ? "Enviando…" : "Enviar imagem (JPG, PNG ou WebP até 2 MB)"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} disabled={busy} /></label>
      )}
    </div>
  );
}
