"use client";
import { ActionButton } from "../commerce/Actions";

export function ReportActions({ id, type }: { id: number; type: "product" | "store" | "review" }) {
  const url = `/api/v1/admin/reports/${id}`;
  const block = type === "product" ? { action: "block_product", label: "Bloquear produto" } : type === "store" ? { action: "block_store", label: "Bloquear loja" } : { action: "hide_review", label: "Ocultar avaliação" };
  return (
    <span className="inline-flex flex-wrap gap-2">
      <ActionButton url={url} body={{ resolution: "resolved", action: block.action }} className="btn-primary min-h-[36px] px-3 text-sm" confirm={`${block.label} e encerrar a denúncia?`}>{block.label}</ActionButton>
      <ActionButton url={url} body={{ resolution: "resolved" }} className="btn-ghost min-h-[36px] px-3 text-sm">Resolvida</ActionButton>
      <ActionButton url={url} body={{ resolution: "dismissed" }} className="btn-ghost min-h-[36px] px-3 text-sm">Descartar</ActionButton>
    </span>
  );
}

export function ReviewVisibility({ id, status }: { id: number; status: string }) {
  const next = status === "published" ? "hidden" : "published";
  return <ActionButton url={`/api/v1/admin/reviews/${id}/status`} body={{ status: next }} className="btn-ghost min-h-[36px] px-3 text-sm">{next === "hidden" ? "Ocultar" : "Republicar"}</ActionButton>;
}
