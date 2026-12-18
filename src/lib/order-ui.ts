export const ORDER_STATUS: Record<string, { label: string; tone: string }> = {
  pending_payment: { label: "Aguardando pagamento", tone: "bg-[#FEF3DC] text-[#7A4B00]" },
  paid: { label: "Pago", tone: "bg-oferta-soft text-oferta-deep" },
  processing: { label: "Em preparação", tone: "bg-cep-soft text-cep-dark" },
  shipped: { label: "Enviado", tone: "bg-cep-soft text-cep-dark" },
  delivered: { label: "Entregue", tone: "bg-oferta-soft text-oferta-deep" },
  cancelled: { label: "Cancelado", tone: "bg-erro-soft text-[#9B1C20]" },
};
export const PAYMENT_METHOD: Record<string, string> = { pix: "Pix", boleto: "Boleto", cartao: "Cartão" };
export const PAYMENT_STATUS: Record<string, string> = { pending: "Pendente", approved: "Aprovado", refused: "Recusado", refunded: "Estornado", expired: "Expirado" };
