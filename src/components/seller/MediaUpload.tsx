"use client";
import { useState } from "react";

export function MediaUpload({ kind, label }: { kind: "logo" | "cover"; label: string }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  async function up(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setBusy(true); setError(null);
    const fd = new FormData(); fd.append("file", f);
    const res = await fetch(`/api/v1/stores/me/media?kind=${kind}`, { method: "POST", body: fd });
    if (res.ok) window.location.reload(); else { setError((await res.json().catch(() => null))?.error?.message ?? "Falha no envio."); setBusy(false); }
  }
  return (<div><label className="btn-ghost cursor-pointer">{busy ? "Enviando…" : label}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={up} disabled={busy} /></label>
    {error && <p className="mt-1 text-sm text-erro" role="alert">{error}</p>}</div>);
}
