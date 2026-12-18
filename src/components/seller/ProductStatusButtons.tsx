"use client";
import { useState } from "react";

export function ProductStatusButtons({ id, status }: { id: number; status: string }) {
  const [busy, setBusy] = useState(false);
  async function set(next: string) {
    if (next === "archived" && !confirm("Excluir este produto? Ele deixará de aparecer na loja.")) return;
    setBusy(true);
    const res = await fetch(`/api/v1/seller/products/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) });
    if (res.ok) window.location.reload(); else { alert((await res.json().catch(() => null))?.error?.message ?? "Erro."); setBusy(false); }
  }
  if (status === "blocked") return <span className="text-sm text-erro">Bloqueado pela moderação</span>;
  return (
    <span className="inline-flex gap-2">
      <button disabled={busy} onClick={() => set(status === "active" ? "inactive" : "active")} className="btn-ghost min-h-[36px] px-3 text-sm">{status === "active" ? "Desativar" : "Ativar"}</button>
      <button disabled={busy} onClick={() => set("archived")} className="btn-ghost min-h-[36px] px-3 text-sm text-erro">Excluir</button>
    </span>
  );
}
