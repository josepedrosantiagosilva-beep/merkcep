"use client";
import { useState } from "react";

export function UserStatusButton({ userId, status }: { userId: number; status: "active" | "blocked" | "pending" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = status === "blocked" ? "active" : "blocked";

  async function toggle() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/v1/admin/users/${userId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) window.location.reload();
    else {
      setError((await res.json().catch(() => null))?.error?.message ?? "Não foi possível alterar.");
      setBusy(false);
    }
  }

  return (
    <span>
      <button onClick={toggle} disabled={busy} className="btn-ghost min-h-[36px] px-3 text-sm">
        {next === "blocked" ? "Bloquear" : "Desbloquear"}
      </button>
      {error && <span className="ml-2 text-sm text-erro" role="alert">{error}</span>}
    </span>
  );
}
