import crypto from "node:crypto";
import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { AppError } from "../errors";
import * as repo from "../repositories/commerce";
import { audit } from "../repositories/security-logs";
import { notify } from "../repositories/notifications";
import { formatBRL } from "@/lib/money";
import type { SessionUser } from "./auth";

/**
 * Camada de pagamento. A merkCep NUNCA recebe nem guarda dados de cartão: com um gateway real, o cliente paga na página
 * do gateway e o gateway avisa por webhook assinado (`handlePaymentWebhook`). O provedor "sandbox" existe só para
 * desenvolvimento e homologação e confirma o pagamento por um botão (desligado fora do modo sandbox).
 */
export const providerName = () => process.env.PAYMENT_PROVIDER ?? "sandbox";
export const isSandbox = () => providerName() === "sandbox";

/** Cria a cobrança no provedor e devolve a referência dele. Troque aqui pela chamada do gateway escolhido. */
export function createCharge(order: { code: string; total_cents: number }, _method: repo.PaymentMethod): { providerRef: string } {
  if (isSandbox()) return { providerRef: `SBX-${order.code}` };
  throw new AppError(501, "no_gateway", `Provedor de pagamento "${providerName()}" ainda não implementado em createCharge.`);
}

/** Marca o pedido como pago. Idempotente: avisos repetidos do gateway não duplicam nada. */
export function confirmPayment(db: Db, orderId: number, opts: { providerRef?: string | null; actorUserId?: number | null } = {}) {
  return db.$client.transaction(() => {
    const o = repo.getOrderDetail(db, orderId);
    if (!o) throw new AppError(404, "not_found", "Pedido não encontrado.");
    if (o.status === "paid" || o.status === "processing" || o.status === "shipped" || o.status === "delivered") return { changed: false, order: o };
    if (o.status === "cancelled") {
      // dinheiro entrou para um pedido já cancelado (ex.: prazo vencido): não reativa, deixa trilha para estorno manual
      audit(db, { actorUserId: opts.actorUserId ?? null, action: "payment.after_cancel", entity: "order", entityId: o.id, metadata: { code: o.code } });
      throw new AppError(409, "order_cancelled", "Este pedido já foi cancelado. Se o valor foi cobrado, será estornado.");
    }
    if (!repo.transitionOrder(db, o.id, "pending_payment", "paid")) throw new AppError(409, "conflict", "O pedido foi alterado. Atualize a página.");
    repo.setPaymentStatus(db, o.id, "approved", opts.providerRef);
    for (const i of repo.orderItems(db, o.id)) if (i.product_id) repo.addSold(db, i.product_id, i.quantity);
    repo.insertHistory(db, o.id, "pending_payment", "paid", opts.actorUserId ?? null, "Pagamento confirmado");
    notify(db, o.store_owner_user_id, { type: "order_paid", title: `Novo pedido pago ${o.code}`, body: `${formatBRL(o.total_cents)} · prepare o envio.`, link: `/vendedor/pedidos/${o.id}` });
    notify(db, o.customer_user_id, { type: "order_paid", title: `Pagamento confirmado: ${o.code}`, body: "A loja já foi avisada.", link: `/pedidos/${o.id}` });
    audit(db, { actorUserId: opts.actorUserId ?? null, action: "payment.approved", entity: "order", entityId: o.id, metadata: { provider: providerName() } });
    return { changed: true, order: repo.getOrderDetail(db, o.id)! };
  })();
}

/** Botão de homologação: só o próprio cliente, só em modo sandbox. */
export function sandboxPay(db: Db, user: SessionUser, orderId: number) {
  if (!isSandbox()) throw new AppError(403, "sandbox_off", "Pagamento de teste desativado neste ambiente.");
  const o = repo.getOrderDetail(db, orderId);
  if (!o || o.customer_user_id !== user.id) throw new AppError(404, "not_found", "Pedido não encontrado.");
  return confirmPayment(db, o.id, { providerRef: `SBX-${o.code}`, actorUserId: user.id });
}

const webhookSchema = z.object({
  orderCode: z.string().min(4).max(40),
  providerRef: z.string().min(1).max(100).optional(),
  status: z.enum(["approved", "refused"]),
});

export function signPayload(raw: string, secret: string) {
  return crypto.createHmac("sha256", secret).update(raw).digest("hex");
}

/** Webhook do gateway: exige assinatura HMAC-SHA256 do corpo bruto no cabeçalho `x-signature`. */
export function handlePaymentWebhook(db: Db, raw: string, signature: string | null) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || secret.length < 16) throw new AppError(503, "webhook_off", "Webhook de pagamento não configurado.");
  const expected = Buffer.from(signPayload(raw, secret), "hex");
  const got = Buffer.from(signature ?? "", "hex");
  if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) throw new AppError(401, "bad_signature", "Assinatura inválida.");
  let body: z.infer<typeof webhookSchema>;
  try { body = webhookSchema.parse(JSON.parse(raw)); } catch { throw new AppError(422, "validation", "Payload inválido."); }
  const o = repo.getOrderByCode(db, body.orderCode);
  if (!o) throw new AppError(404, "not_found", "Pedido não encontrado.");
  if (body.status === "approved") return confirmPayment(db, o.id, { providerRef: body.providerRef });
  repo.setPaymentStatus(db, o.id, "refused", body.providerRef);
  audit(db, { action: "payment.refused", entity: "order", entityId: o.id });
  return { changed: false, order: o };
}
