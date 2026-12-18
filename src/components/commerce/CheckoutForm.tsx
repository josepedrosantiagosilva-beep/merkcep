"use client";
import { useState } from "react";

type Addr = { id: number; label: string | null; street: string; number: string; district: string; city: string; uf: string; cep: string; is_default: number };
const METHODS = [
  { v: "pix", label: "Pix", hint: "Aprovação em minutos" },
  { v: "boleto", label: "Boleto", hint: "Compensa em até 2 dias úteis" },
  { v: "cartao", label: "Cartão", hint: "Pago na página segura do gateway; a merkCep não vê nem guarda o cartão" },
] as const;

export function CheckoutForm({ addresses }: { addresses: Addr[] }) {
  const def = addresses.find((a) => a.is_default) ?? addresses[0];
  const [addressId, setAddressId] = useState(def?.id ?? 0);
  const [method, setMethod] = useState<string>("pix");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/v1/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ addressId, paymentMethod: method }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.redirect) { window.location.assign(data.redirect); return; }
      setErr(data?.error?.message ?? "Não foi possível finalizar.");
    } catch { setErr("Sem conexão com o servidor. Tente de novo."); }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <fieldset className="card">
        <legend className="px-1 text-lg font-bold text-noite">Endereço de entrega</legend>
        <div className="mt-2 space-y-2">
          {addresses.map((a) => (
            <label key={a.id} className="flex cursor-pointer gap-3 rounded-ctl border border-linha p-3 has-[:checked]:border-cep has-[:checked]:bg-cep-soft">
              <input type="radio" name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id)} className="mt-1" />
              <span className="text-sm"><strong>{a.label || "Endereço"}</strong><br />{a.street}, {a.number} · {a.district}<br />{a.city}/{a.uf} · CEP {a.cep.replace(/(\d{5})(\d{3})/, "$1-$2")}</span>
            </label>))}
        </div>
      </fieldset>
      <fieldset className="card">
        <legend className="px-1 text-lg font-bold text-noite">Forma de pagamento</legend>
        <div className="mt-2 space-y-2">
          {METHODS.map((m) => (
            <label key={m.v} className="flex cursor-pointer gap-3 rounded-ctl border border-linha p-3 has-[:checked]:border-cep has-[:checked]:bg-cep-soft">
              <input type="radio" name="method" checked={method === m.v} onChange={() => setMethod(m.v)} className="mt-1" />
              <span className="text-sm"><strong>{m.label}</strong><br /><span className="text-azulcinza">{m.hint}</span></span>
            </label>))}
        </div>
      </fieldset>
      {err && <p role="alert" className="alert-error">{err}</p>}
      <button disabled={busy || !addressId} className="btn-offer w-full text-base">{busy ? "Finalizando..." : "Confirmar pedido"}</button>
    </form>
  );
}
