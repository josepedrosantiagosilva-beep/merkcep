"use client";
import { useState } from "react";

export function MarkAllRead() {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    await fetch("/api/v1/notifications/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    window.location.reload();
  }
  return <button onClick={go} disabled={busy} className="btn-ghost min-h-[36px] px-3 text-sm">Marcar todos como lidos</button>;
}
