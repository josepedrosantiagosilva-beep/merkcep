"use client";
import { useState } from "react";
import { formatBRL, parseBRL } from "@/lib/money";

type Props = {
  id: number;
  allowed: string[];
  bounds: { min: number; max: number } | null;
  side: "customer" | "seller";
};

/** Botões de resposta. O que aparece vem do servidor (`allowed`); o servidor valida de novo ao receber. */
export function NegotiationActions({ id, allowed, bounds, side }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [counter, setCounter] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  if (!allowed.length) return null;

  async function send(body: Record<string, unknown>) {
    setBusy(true); setError(null); setPriceError(null);
    try {
      const res = await fetch(`/api/v1/negotiations/${id}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.ok) { window.location.reload(); return; }
      const data = await res.json().catch(() => ({}));
      setPriceError(data?.error?.fields?.unitPriceCents ?? null);
      setError(data?.error?.message ?? "Não foi possível concluir.");
    } catch {
      setError("Sem conexão com o servidor. Verifique sua internet e tente de novo.");
    }
    setBusy(false);
  }

  function onCounter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cents = parseBRL(String(fd.get("price") ?? ""));
    if (cents === null) { setPriceError("Informe um valor válido, como 3.499,90."); return; }
    void send({ action: "counter", unitPriceCents: cents, message: String(fd.get("message") ?? "") });
  }

  return (
    <div className="card space-y-4">
      <h2 className="text-lg font-bold text-noite">Sua resposta</h2>
      {error && <p className="alert-error" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {allowed.includes("accept") && <button disabled={busy} onClick={() => send({ action: "accept" })} className="btn-primary">Aceitar</button>}
        {allowed.includes("counter") && bounds && <button disabled={busy} onClick={() => setCounter((v) => !v)} className="btn-offer" aria-expanded={counter}>Fazer contraproposta</button>}
        {allowed.includes("reject") && <button disabled={busy} onClick={() => confirm("Recusar esta proposta?") && send({ action: "reject" })} className="btn-ghost text-erro">Recusar</button>}
        {allowed.includes("cancel") && <button disabled={busy} onClick={() => confirm(side === "seller" ? "Retirar sua contraproposta?" : "Cancelar esta proposta?") && send({ action: "cancel" })} className="btn-ghost text-erro">{side === "seller" ? "Retirar contraproposta" : "Cancelar proposta"}</button>}
      </div>
      {allowed.includes("counter") && !bounds && <p className="text-sm text-azulcinza">Não é possível fazer nova contraproposta (limite de rodadas ou faixa de valores esgotada). Aceite ou recuse.</p>}
      {counter && bounds && (
        <form onSubmit={onCounter} noValidate className="space-y-3 border-t border-linha pt-4">
          <div>
            <label htmlFor="cprice" className="mb-1.5 block text-sm font-medium text-tinta">Novo valor por unidade</label>
            <input id="cprice" name="price" inputMode="decimal" placeholder="R$ 0,00" className="field" aria-invalid={priceError ? true : undefined} />
            <p className={`mt-1 text-sm ${priceError ? "text-erro" : "text-azulcinza"}`}>{priceError ?? `Entre ${formatBRL(bounds.min)} e ${formatBRL(bounds.max)}.`}</p>
          </div>
          <div>
            <label htmlFor="cmsg" className="mb-1.5 block text-sm font-medium text-tinta">Mensagem (opcional)</label>
            <textarea id="cmsg" name="message" rows={2} maxLength={500} className="field py-2.5" />
          </div>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Enviando…" : "Enviar contraproposta"}</button>
        </form>
      )}
    </div>
  );
}
