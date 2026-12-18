"use client";
import { useState } from "react";
import { formatBRL, parseBRL } from "@/lib/money";

type Props = { productId: number; listCents: number; minCents: number; stock: number };

/** Formulário de proposta. Os limites exibidos vêm do servidor; o servidor valida tudo de novo. */
export function ProposalForm({ productId, listCents, minCents, stock }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null); setErrors({});
    const fd = new FormData(e.currentTarget);
    const cents = parseBRL(String(fd.get("price") ?? ""));
    if (cents === null) { setErrors({ unitPriceCents: "Informe um valor válido, como 3.499,90." }); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/v1/negotiations", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, unitPriceCents: cents, quantity: Number(fd.get("quantity") || 1), message: String(fd.get("message") ?? "") }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.redirect) { window.location.assign(data.redirect); return; }
      setErrors(data?.error?.fields ?? {});
      setError(data?.error?.message ?? "Não foi possível enviar a proposta.");
    } catch {
      setError("Sem conexão com o servidor. Verifique sua internet e tente de novo.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <h2 className="text-lg font-bold text-noite">Faça uma proposta</h2>
      <p className="text-sm text-azulcinza">Preço atual {formatBRL(listCents)}. Propostas a partir de {formatBRL(minCents)} por unidade. O vendedor tem 48h para responder.</p>
      {error && <p className="alert-error" role="alert">{error}</p>}
      <div className="grid grid-cols-[1fr_88px] gap-3">
        <div>
          <label htmlFor="price" className="mb-1.5 block text-sm font-medium text-tinta">Quanto você quer pagar (por unidade)</label>
          <input id="price" name="price" inputMode="decimal" placeholder="R$ 0,00" className="field" aria-invalid={errors.unitPriceCents ? true : undefined} aria-describedby={errors.unitPriceCents ? "price-err" : undefined} />
          {errors.unitPriceCents && <p id="price-err" className="mt-1 text-sm text-erro">{errors.unitPriceCents}</p>}
        </div>
        <div>
          <label htmlFor="quantity" className="mb-1.5 block text-sm font-medium text-tinta">Qtd.</label>
          <input id="quantity" name="quantity" type="number" min={1} max={Math.min(20, stock)} defaultValue={1} className="field" aria-invalid={errors.quantity ? true : undefined} />
        </div>
      </div>
      {errors.quantity && <p className="text-sm text-erro">{errors.quantity}</p>}
      <div>
        <label htmlFor="message" className="mb-1.5 block text-sm font-medium text-tinta">Mensagem para o vendedor (opcional)</label>
        <textarea id="message" name="message" rows={2} maxLength={500} className="field py-2.5" placeholder="Ex.: pago à vista no PIX" />
      </div>
      <button type="submit" className="btn-offer w-full" disabled={busy}>{busy ? "Enviando…" : "Enviar proposta"}</button>
    </form>
  );
}
