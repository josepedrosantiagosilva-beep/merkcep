"use client";
import { useState } from "react";

export function StoreModeration({ id, status }: { id: number; status: string }) {
  const [busy, setBusy] = useState(false);
  async function set(next: string) {
    setBusy(true);
    const res = await fetch(`/api/v1/admin/stores/${id}/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) });
    if (res.ok) window.location.reload(); else { alert((await res.json().catch(() => null))?.error?.message ?? "Erro."); setBusy(false); }
  }
  return (
    <span className="inline-flex gap-2">
      {status !== "approved" && <button disabled={busy} onClick={() => set("approved")} className="btn-primary min-h-[36px] px-3 text-sm">Aprovar</button>}
      {status !== "blocked" && <button disabled={busy} onClick={() => set("blocked")} className="btn-ghost min-h-[36px] px-3 text-sm text-erro">Bloquear</button>}
    </span>
  );
}
