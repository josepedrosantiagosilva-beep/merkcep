import crypto from "node:crypto";
import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { commissionCents, groupByStore, ISSUE_TEXT } from "@/lib/cart";
import { formatBRL } from "@/lib/money";
import { AppError } from "../errors";
import * as repo from "../repositories/commerce";
import { audit } from "../repositories/security-logs";
import { notify } from "../repositories/notifications";
import { consumeDeal } from "./negotiation";
import { createCharge, providerName } from "./payments";
import { expireUnpaidOrders } from "./orders";
import { requirePermission } from "./rbac";
import type { Ctx, SessionUser } from "./auth";

// ---------- endereços ----------
const t = (max: number, min = 1, msg = "Campo obrigatório.") => z.string().trim().min(min, msg).max(max);
export const addressSchema = z.object({
  label: t(40, 0).optional().transform((v) => v || null),
  cep: z.string().trim().transform((v) => v.replace(/\D/g, "")).pipe(z.string().length(8, "CEP deve ter 8 números.")),
  street: t(120), number: t(20), complement: t(60, 0).optional().transform((v) => v || null),
  district: t(80), city: t(80),
  uf: z.string().trim().length(2, "Use a sigla do estado (ex.: CE).").transform((v) => v.toUpperCase()),
});

export const myAddresses = (db: Db, user: SessionUser) => repo.listAddresses(db, requirePermission(user, "account:manage_own").id);

export function addAddress(db: Db, user: SessionUser, input: unknown) {
  const u = requirePermission(user, "account:manage_own");
  const a = addressSchema.parse(input);
  if (repo.listAddresses(db, u.id).length >= 10) throw new AppError(409, "limit", "Limite de 10 endereços.");
  return repo.insertAddress(db, u.id, { ...a, label: a.label ?? null, complement: a.complement ?? null });
}
export function removeAddress(db: Db, user: SessionUser, id: number) {
  const u = requirePermission(user, "account:manage_own");
  if (!repo.deleteAddress(db, u.id, id)) throw new AppError(404, "not_found", "Endereço não encontrado.");
}

// ---------- checkout ----------
export const checkoutSchema = z.object({
  addressId: z.coerce.number().int().positive("Escolha o endereço de entrega."),
  paymentMethod: z.enum(["pix", "boleto", "cartao"], { error: "Escolha a forma de pagamento." }),
});

const newCode = () => `MC-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
const addHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

/**
 * Fecha a compra em uma única transação: revalida carrinho e preços no servidor, consome as condições negociadas (uso único),
 * baixa o estoque de forma atômica, cria um pedido por loja (com cópia do endereço e dos preços) e esvazia o carrinho.
 * Qualquer falha desfaz tudo. Um segundo envio do mesmo checkout encontra o carrinho vazio e é recusado.
 */
export function placeOrder(db: Db, user: SessionUser, input: unknown, ctx: Ctx = {}) {
  const u = requirePermission(user, "orders:view_own");
  const { addressId, paymentMethod } = checkoutSchema.parse(input);
  expireUnpaidOrders(db);
  return db.$client.transaction(() => {
    const lines = repo.cartLines(db, u.id);
    if (lines.length === 0) throw new AppError(409, "empty_cart", "Seu carrinho está vazio.");
    const addr = repo.getAddress(db, u.id, addressId);
    if (!addr) throw new AppError(422, "validation", "Endereço inválido.", { addressId: "Escolha um endereço seu." });
    const { groups, issues } = groupByStore(lines, u.id);
    if (issues) {
      const bad = groups.flatMap((g) => g.lines).find((l) => l.issue)!;
      throw new AppError(409, "cart_issue", `${bad.title}: ${ISSUE_TEXT[bad.issue!]}`);
    }
    const bps = Number(repo.getSetting(db, "commission_bps") ?? 0);
    const windowH = Number(repo.getSetting(db, "payment_window_hours") ?? 24);
    const group = crypto.randomUUID();
    const orders: { id: number; code: string; total_cents: number; store_id: number }[] = [];

    for (const g of groups) {
      // preço por item: condição negociada é consumida aqui e o valor devolvido é o que vale (nunca o do navegador)
      const priced = g.lines.map((l) => {
        let unit = l.price_cents;
        if (l.negotiation_id) {
          const d = consumeDeal(db, u.id, l.negotiation_id);
          if (d.productId !== l.product_id || d.quantity !== l.quantity) throw new AppError(409, "deal_invalid", "A condição negociada não corresponde ao item do carrinho.");
          unit = d.unitPriceCents;
        }
        if (!repo.takeStock(db, l.product_id, l.quantity)) throw new AppError(409, "stock", `${l.title}: estoque insuficiente.`);
        return { l, unit };
      });
      const subtotal = priced.reduce((a, p) => a + p.unit * p.l.quantity, 0);
      const code = newCode();
      const orderId = repo.insertOrder(db, {
        code, group, customerId: u.id, storeId: g.store_id, subtotal, shipping: g.shipping_cents, commissionBps: bps, commission: commissionCents(subtotal, bps),
        deliveryDays: g.delivery_days, paymentExpiresAt: addHours(windowH),
        addr: { name: u.fullName, cep: addr.cep, street: addr.street, number: addr.number, complement: addr.complement, district: addr.district, city: addr.city, uf: addr.uf },
      });
      for (const { l, unit } of priced)
        repo.insertOrderItem(db, { orderId, productId: l.product_id, title: l.title, unit, list: l.price_cents, quantity: l.quantity, negotiationId: l.negotiation_id });
      const total = subtotal + g.shipping_cents;
      const { providerRef } = createCharge({ code, total_cents: total }, paymentMethod);
      repo.insertPayment(db, { orderId, method: paymentMethod, provider: providerName(), providerRef, amount: total });
      repo.insertHistory(db, orderId, null, "pending_payment", u.id, "Pedido criado");
      audit(db, { actorUserId: u.id, action: "order.create", entity: "order", entityId: orderId, metadata: { code, total }, ip: ctx.ip });
      notify(db, u.id, { type: "order_created", title: `Pedido ${code} criado`, body: `Total ${formatBRL(total)}. Pague para a loja iniciar o envio.`, link: `/pedidos/${orderId}` });
      orders.push({ id: orderId, code, total_cents: total, store_id: g.store_id });
    }
    repo.clearCart(db, repo.getOrCreateCartId(db, u.id));
    return orders;
  })();
}
