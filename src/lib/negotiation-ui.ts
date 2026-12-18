import type { NegStatus } from "@/server/repositories/negotiations";

export type Side = "customer" | "seller";

/** Texto do estado do ponto de vista de quem está olhando (apenas apresentação; as regras ficam no serviço). */
export function statusLabel(status: NegStatus, side: Side): string {
  switch (status) {
    case "pending": return side === "seller" ? "Proposta recebida: responda" : "Aguardando o vendedor";
    case "countered": return side === "customer" ? "Contraproposta recebida: responda" : "Aguardando o cliente";
    case "accepted": return "Aceita";
    case "rejected": return "Recusada";
    case "expired": return "Expirada";
    case "cancelled": return "Cancelada";
  }
}

export function needsMyAnswer(status: NegStatus, side: Side): boolean {
  return (status === "pending" && side === "seller") || (status === "countered" && side === "customer");
}

export function statusClass(status: NegStatus, mine: boolean): string {
  if (status === "accepted") return "bg-oferta-soft text-oferta-deep";
  if (status === "pending" || status === "countered") return mine ? "bg-pechincha-soft text-[#9A4A00]" : "bg-cep-soft text-cep-dark";
  return "bg-nevoa text-azulcinza";
}
