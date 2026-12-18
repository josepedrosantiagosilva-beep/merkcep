"use client";
import { useState } from "react";
import { ActionButton } from "./Actions";

export function OrderActions({ orderId, allowed, side, sandbox }: { orderId: number; allowed: string[]; side: "customer" | "seller" | "admin"; sandbox: boolean }) {
  const url = `/api/v1/orders/${orderId}/action`;
  const [ship, setShip] = useState(false);
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  if (!allowed.length && !(sandbox && side === "customer")) return null;
  return (
    <div className="card space-y-4">
      <h2 className="text-lg font-bold text-noite">Ações</h2>
      <div className="flex flex-wrap items-start gap-3">
        {side === "customer" && allowed.includes("cancel") && sandbox && <ActionButton url={`/api/v1/orders/${orderId}/pay`} className="btn-offer">Simular pagamento (teste)</ActionButton>}
        {allowed.includes("process") && <ActionButton url={url} body={{ action: "process" }}>Iniciar preparação</ActionButton>}
        {allowed.includes("ship") && !ship && <button type="button" onClick={() => setShip(true)} className="btn-primary">Informar envio</button>}
        {allowed.includes("confirm_delivery") && <ActionButton url={url} body={{ action: "confirm_delivery" }} confirm="Confirmar que você recebeu o pedido?">Confirmar recebimento</ActionButton>}
        {allowed.includes("cancel") && !cancelling && <button type="button" onClick={() => setCancelling(true)} className="btn-ghost text-erro">Cancelar pedido</button>}
      </div>
      {ship && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label htmlFor="carrier" className="mb-1 block text-sm font-medium">Transportadora</label><input id="carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} className="field" /></div>
          <div><label htmlFor="tracking" className="mb-1 block text-sm font-medium">Código de rastreio</label><input id="tracking" value={tracking} onChange={(e) => setTracking(e.target.value)} className="field" /></div>
          <div className="sm:col-span-2"><ActionButton url={url} body={{ action: "ship", carrier, trackingCode: tracking }}>Confirmar envio</ActionButton></div>
        </div>
      )}
      {cancelling && (
        <div className="space-y-2">
          <label htmlFor="reason" className="block text-sm font-medium">Motivo (opcional)</label>
          <input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className="field" maxLength={300} />
          <ActionButton url={url} body={{ action: "cancel", ...(reason.trim().length >= 3 ? { reason } : {}) }} className="btn-primary bg-erro hover:bg-erro" confirm="Cancelar este pedido? Isso não pode ser desfeito.">Confirmar cancelamento</ActionButton>
        </div>
      )}
    </div>
  );
}
