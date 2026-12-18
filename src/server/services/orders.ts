import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { AppError } from "../errors";
import * as repo from "../repositories/commerce";
import type { OrderDetail, OrderStatus } from "../repositories/commerce";
import { audit } from "../repositories/security-logs";
import { notify } from "../repositories/notifications";
import { getStoreByOwner } from "../repositories/catalog";
import { requirePermission } from "./rbac";
import type { Ctx, SessionUser } from "./auth";

export type OrderSide = "customer" | "seller" | "admin";
export type OrderAction = "cancel" | "process" | "ship" | "confirm_delivery";

/** Matriz única de quem pode fazer o quê em cada estado (a interface só mostra o que o servidor devolve). */
export function allowedOrderActions(status: OrderStatus, side: OrderSide): OrderAction[] {
  if (side === "customer") return status === "pending_payment" ? ["cancel"] : status === "shipped" ? ["confirm_delivery"] : [];
  if (side === "seller") return status === "paid" ? ["process", "cancel"] : status === "processing" ? ["ship", "cancel"] : [];
  return [];
}

export function orderSide(o: Pick<OrderDetail, "customer_user_id" | "store_owner_user_id">, user: SessionUser): OrderSide | null {
  if (o.customer_user_id === user.id) return "customer";
  if (o.store_owner_user_id === user.id) return "seller";
  if (user.permissions.includes("orders:view_all")) return "admin";
  return null;
}

/** Devolve o estoque e desfaz a venda contabilizada. Usado por cancelamento e expiração. */
function restock(db: Db, o: OrderDetail) {
  for (const i of repo.orderItems(db, o.id)) {
    if (!i.product_id) continue;
    repo.giveStock(db, i.product_id, i.quantity);
    if (o.status !== "pending_payment") repo.addSold(db, i.product_id, i.quantity, -1);
  }
}

function cancelInternal(db: Db, o: OrderDetail, actorId: number | null, reason: string, paymentStatus: "refused" | "expired" | "refunded") {
  if (!repo.transitionOrder(db, o.id, o.status, "cancelled", reason)) throw new AppError(409, "conflict", "O pedido foi alterado. Atualize a página.");
  restock(db, o);
  repo.setPaymentStatus(db, o.id, paymentStatus);
  repo.insertHistory(db, o.id, o.status, "cancelled", actorId, reason);
}

/** Cancela pedidos cujo pagamento não chegou no prazo e devolve o estoque (execução preguiçosa; pode ir para um cron). */
export function expireUnpaidOrders(db: Db): number {
  let n = 0;
  for (const { id } of repo.expiredUnpaid(db)) {
    db.$client.transaction(() => {
      const o = repo.getOrderDetail(db, id);
      if (!o || o.status !== "pending_payment") return;
      cancelInternal(db, o, null, "Pagamento não confirmado no prazo", "expired");
      notify(db, o.customer_user_id, { type: "order_cancelled", title: `Pedido ${o.code} cancelado`, body: "O pagamento não foi confirmado no prazo.", link: `/pedidos/${o.id}` });
      n++;
    })();
  }
  return n;
}

function load(db: Db, user: SessionUser, id: number) {
  expireUnpaidOrders(db);
  const o = repo.getOrderDetail(db, id);
  const side = o ? orderSide(o, user) : null;
  if (!o || !side) throw new AppError(404, "not_found", "Pedido não encontrado.");
  return { o, side };
}

export function getOrderFor(db: Db, user: SessionUser, id: number) {
  const { o, side } = load(db, user, id);
  return { order: o, side, items: repo.orderItems(db, o.id), payment: repo.orderPayment(db, o.id), shipment: repo.orderShipment(db, o.id), history: repo.orderHistory(db, o.id), allowed: allowedOrderActions(o.status, side) };
}

export function myOrders(db: Db, user: SessionUser) {
  const u = requirePermission(user, "orders:view_own");
  expireUnpaidOrders(db);
  return repo.listOrdersForCustomer(db, u.id);
}
export function storeOrders(db: Db, user: SessionUser) {
  const u = requirePermission(user, "sales:view_own");
  const store = getStoreByOwner(db, u.id);
  if (!store) throw new AppError(404, "no_store", "Crie sua loja primeiro.");
  expireUnpaidOrders(db);
  return repo.listOrdersForStore(db, store.id);
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3, "Informe o motivo.").max(300).optional() }),
  z.object({ action: z.literal("process") }),
  z.object({ action: z.literal("ship"), carrier: z.string().trim().min(2, "Informe a transportadora.").max(60), trackingCode: z.string().trim().min(4, "Informe o código de rastreio.").max(60) }),
  z.object({ action: z.literal("confirm_delivery") }),
]);

export function orderAction(db: Db, user: SessionUser, id: number, input: unknown, ctx: Ctx = {}) {
  const a = actionSchema.parse(input);
  return db.$client.transaction(() => {
    const { o, side } = load(db, user, id);
    if (!allowedOrderActions(o.status, side).includes(a.action)) throw new AppError(409, "not_allowed", "Esta ação não está disponível para o estado atual do pedido.");
    const link = (s: OrderSide) => (s === "seller" ? `/vendedor/pedidos/${o.id}` : `/pedidos/${o.id}`);
    const toCustomer = (title: string, body?: string) => notify(db, o.customer_user_id, { type: "order_update", title, body, link: link("customer") });
    const toSeller = (title: string, body?: string) => notify(db, o.store_owner_user_id, { type: "order_update", title, body, link: link("seller") });
    switch (a.action) {
      case "cancel": {
        if (side === "customer") {
          cancelInternal(db, o, user.id, a.reason ?? "Cancelado pelo cliente", "refused");
          toSeller(`Pedido ${o.code} cancelado pelo cliente`);
        } else {
          cancelInternal(db, o, user.id, a.reason ?? "Cancelado pela loja", "refunded");
          toCustomer(`Pedido ${o.code} cancelado pela loja`, "Se o pagamento foi feito, será estornado.");
        }
        break;
      }
      case "process":
        if (!repo.transitionOrder(db, o.id, "paid", "processing")) throw new AppError(409, "conflict", "O pedido foi alterado.");
        repo.insertHistory(db, o.id, "paid", "processing", user.id, "Loja preparando o pedido");
        toCustomer(`Pedido ${o.code} em preparação`);
        break;
      case "ship":
        if (!repo.transitionOrder(db, o.id, "processing", "shipped")) throw new AppError(409, "conflict", "O pedido foi alterado.");
        repo.upsertShipment(db, o.id, { carrier: a.carrier, trackingCode: a.trackingCode, status: "shipped" });
        repo.insertHistory(db, o.id, "processing", "shipped", user.id, `${a.carrier} · ${a.trackingCode}`);
        toCustomer(`Pedido ${o.code} enviado`, `${a.carrier} · rastreio ${a.trackingCode}`);
        break;
      case "confirm_delivery":
        if (!repo.transitionOrder(db, o.id, "shipped", "delivered")) throw new AppError(409, "conflict", "O pedido foi alterado.");
        repo.upsertShipment(db, o.id, { carrier: null, trackingCode: null, status: "delivered" });
        repo.insertHistory(db, o.id, "shipped", "delivered", user.id, "Recebimento confirmado pelo cliente");
        toSeller(`Pedido ${o.code} entregue`, "O cliente já pode avaliar a compra.");
        toCustomer(`Avalie sua compra ${o.code}`, "Conte como foi o produto e a loja.");
        break;
    }
    audit(db, { actorUserId: user.id, action: `order.${a.action}`, entity: "order", entityId: o.id, ip: ctx.ip });
    return repo.getOrderDetail(db, o.id)!;
  })();
}
