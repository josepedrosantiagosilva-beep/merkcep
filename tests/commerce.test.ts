import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { testDb, makeAdmin, makeCustomer, makeStore, addProduct } from "./helpers";
import { addToCart, getCart, setCartQuantity, removeFromCart, addDealToCart } from "@/server/services/cart";
import { addAddress, placeOrder } from "@/server/services/checkout";
import { orderAction, getOrderFor, myOrders, expireUnpaidOrders, allowedOrderActions } from "@/server/services/orders";
import { confirmPayment, handlePaymentWebhook, sandboxPay, signPayload } from "@/server/services/payments";
import { createNegotiation, respond } from "@/server/services/negotiation";
import { createReview, createReport, resolveReportAsAdmin, setReviewVisibility, toggleFavorite } from "@/server/services/community";
import { platformStats, sellerSales, updateSettings, auditLog } from "@/server/services/dashboards";
import { searchProducts } from "@/server/repositories/search";
import { groupByStore, commissionCents } from "@/lib/cart";
import type { Db } from "@/lib/db/client";

const addr = { cep: "63800-000", street: "Rua A", number: "10", district: "Centro", city: "Quixeramobim", uf: "ce" };
type World = Awaited<ReturnType<typeof world>>;

async function world() {
  const db = testDb();
  const admin = await makeAdmin(db);
  const s1 = await makeStore(db, admin, "s1@x.com", "Loja Um");
  const s2 = await makeStore(db, admin, "s2@x.com", "Loja Dois");
  const ana = await makeCustomer(db, "ana@x.com");
  const bia = await makeCustomer(db, "bia@x.com");
  const p1 = addProduct(db, s1.user, { priceCents: 400000, shippingCents: 2000, deliveryDays: 5, stock: 10 });
  const p2 = addProduct(db, s2.user, { title: "Fone Bluetooth X", brandName: "Acme", model: "X1", version: "v1", priceCents: 15000, shippingCents: 3000, deliveryDays: 9, stock: 3 });
  const addressId = addAddress(db, ana, addr);
  return { db, admin, s1, s2, ana, bia, p1, p2, addressId };
}
const pay = (db: Db, orderId: number) => confirmPayment(db, orderId, { providerRef: "t" });
const stockOf = (db: Db, id: number) => (db.$client.prepare("SELECT stock FROM products WHERE id=?").get(id) as { stock: number }).stock;
const soldOf = (db: Db, id: number) => (db.$client.prepare("SELECT sold_count FROM products WHERE id=?").get(id) as { sold_count: number }).sold_count;

let w: World;
beforeEach(async () => { w = await world(); });
afterEach(() => vi.unstubAllEnvs());

describe("carrinho", () => {
  it("adiciona, soma quantidades e calcula subtotal, frete e total por loja", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id, quantity: 2 });
    addToCart(w.db, w.ana, { productId: w.p1.id, quantity: 1 });
    addToCart(w.db, w.ana, { productId: w.p2.id, quantity: 1 });
    const c = getCart(w.db, w.ana);
    expect(c.count).toBe(4);
    expect(c.groups).toHaveLength(2);
    const g1 = c.groups.find((g) => g.store_id === w.s1.store.id)!;
    expect([g1.subtotal_cents, g1.shipping_cents, g1.total_cents]).toEqual([1_200_000, 2000, 1_202_000]);
    expect(c.total_cents).toBe(1_202_000 + 15_000 + 3_000);
  });
  it("frete da loja é o maior entre os itens e o prazo o mais longo", () => {
    const extra = addProduct(w.db, w.s1.user, { title: "Capa S25", model: "CAPA", version: "1", brandName: "Acme", priceCents: 5000, shippingCents: 4500, deliveryDays: 12, stock: 5 });
    addToCart(w.db, w.ana, { productId: w.p1.id }); addToCart(w.db, w.ana, { productId: extra.id });
    const g = getCart(w.db, w.ana).groups[0];
    expect([g.shipping_cents, g.delivery_days]).toEqual([4500, 12]);
  });
  it("recusa a própria loja, estoque acima do saldo, quantidade inválida e produto inexistente", () => {
    expect(() => addToCart(w.db, w.s1.user, { productId: w.p1.id })).toThrow(/própria loja/);
    expect(() => addToCart(w.db, w.ana, { productId: w.p2.id, quantity: 4 })).toThrow(/Estoque insuficiente/);
    expect(() => addToCart(w.db, w.ana, { productId: w.p1.id, quantity: 0 })).toThrow();
    expect(() => addToCart(w.db, w.ana, { productId: 9999 })).toThrow(/não encontrado/);
  });
  it("altera quantidade, remove e isola o carrinho entre clientes", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id });
    setCartQuantity(w.db, w.ana, w.p1.id, { quantity: 5 });
    expect(getCart(w.db, w.ana).count).toBe(5);
    expect(getCart(w.db, w.bia).empty).toBe(true);
    expect(() => removeFromCart(w.db, w.bia, w.p1.id)).toThrow(/não está no carrinho/);
    removeFromCart(w.db, w.ana, w.p1.id);
    expect(getCart(w.db, w.ana).empty).toBe(true);
  });
  it("produto bloqueado ou sem estoque aparece como problema e impede o checkout", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id });
    w.db.$client.prepare("UPDATE products SET status='blocked' WHERE id=?").run(w.p1.id);
    const c = getCart(w.db, w.ana);
    expect(c.issues).toBe(1);
    expect(() => placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" })).toThrow(/indisponível/);
  });
  it("regras puras: comissão arredonda ao centavo", () => {
    expect(commissionCents(10_001, 1000)).toBe(1000);
    expect(commissionCents(333, 1000)).toBe(33);
    expect(groupByStore([], 1).total_cents).toBe(0);
  });
});

describe("checkout", () => {
  it("separa um pedido por loja, baixa estoque, copia endereço, calcula comissão e esvazia o carrinho", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id, quantity: 2 });
    addToCart(w.db, w.ana, { productId: w.p2.id, quantity: 1 });
    const orders = placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    expect(orders).toHaveLength(2);
    expect(stockOf(w.db, w.p1.id)).toBe(8);
    expect(stockOf(w.db, w.p2.id)).toBe(2);
    expect(getCart(w.db, w.ana).empty).toBe(true);
    const o1 = getOrderFor(w.db, w.ana, orders.find((o) => o.store_id === w.s1.store.id)!.id);
    expect(o1.order.status).toBe("pending_payment");
    expect(o1.order.total_cents).toBe(802_000);
    expect(o1.order.commission_cents).toBe(80_000);
    expect(o1.order.ship_uf).toBe("CE");
    expect(o1.order.ship_cep).toBe("63800000");
    expect(o1.payment?.status).toBe("pending");
    expect(o1.payment?.amount_cents).toBe(802_000);
    expect(o1.history).toHaveLength(1);
    expect(o1.allowed).toEqual(["cancel"]);
  });
  it("segundo envio do mesmo checkout é recusado (carrinho já vazio) e não duplica pedido nem baixa de estoque", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id });
    placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "boleto" });
    expect(() => placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "boleto" })).toThrow(/vazio/);
    expect(myOrders(w.db, w.ana)).toHaveLength(1);
    expect(stockOf(w.db, w.p1.id)).toBe(9);
  });
  it("endereço de outro cliente e forma de pagamento inválida são recusados", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id });
    const other = addAddress(w.db, w.bia, addr);
    expect(() => placeOrder(w.db, w.ana, { addressId: other, paymentMethod: "pix" })).toThrow(/Endereço inválido/);
    expect(() => placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "dinheiro" })).toThrow();
    expect(getCart(w.db, w.ana).count).toBe(1);
  });
  it("falta de estoque na 2ª loja desfaz tudo (atomicidade)", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id, quantity: 2 });
    addToCart(w.db, w.ana, { productId: w.p2.id, quantity: 3 });
    w.db.$client.prepare("UPDATE products SET stock=1 WHERE id=?").run(w.p2.id); // outro cliente comprou antes
    expect(() => placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" })).toThrow();
    expect(stockOf(w.db, w.p1.id)).toBe(10);
    expect(myOrders(w.db, w.ana)).toHaveLength(0);
    expect(getCart(w.db, w.ana).count).toBe(5);
  });
  it("estoque 1 e dois clientes: só um compra", () => {
    w.db.$client.prepare("UPDATE products SET stock=1 WHERE id=?").run(w.p2.id);
    const bAddr = addAddress(w.db, w.bia, addr);
    addToCart(w.db, w.ana, { productId: w.p2.id });
    addToCart(w.db, w.bia, { productId: w.p2.id });
    placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    expect(() => placeOrder(w.db, w.bia, { addressId: bAddr, paymentMethod: "pix" })).toThrow(/indisponível|insuficiente/i);
    expect(stockOf(w.db, w.p2.id)).toBe(0);
  });
  it("itens e totais do pedido são imutáveis no banco", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id });
    const [o] = placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    expect(() => w.db.$client.prepare("UPDATE orders SET total_cents=1, subtotal_cents=1, shipping_cents=0 WHERE id=?").run(o.id)).toThrow(/imutáve/);
    expect(() => w.db.$client.prepare("UPDATE order_items SET unit_price_cents=1 WHERE order_id=?").run(o.id)).toThrow(/imutável/);
  });
});

describe("negociação → carrinho → checkout", () => {
  async function acceptedDeal(unit = 350_000, qty = 2) {
    const n = createNegotiation(w.db, w.ana, { productId: w.p1.id, unitPriceCents: unit, quantity: qty });
    respond(w.db, w.s1.user, n.id, { action: "accept" });
    return n.id;
  }
  it("a compra usa o valor acordado e a condição só vale uma vez", async () => {
    const id = await acceptedDeal();
    addDealToCart(w.db, w.ana, id);
    const c = getCart(w.db, w.ana);
    expect(c.groups[0].lines[0].unit_cents).toBe(350_000);
    expect(c.groups[0].lines[0].is_deal).toBe(true);
    const [o] = placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    expect(getOrderFor(w.db, w.ana, o.id).order.subtotal_cents).toBe(700_000);
    expect(getOrderFor(w.db, w.ana, o.id).items[0].negotiation_id).toBe(id);
    expect(() => addDealToCart(w.db, w.ana, id)).toThrow(/não está mais válida/);
  });
  it("item negociado não aceita troca de quantidade nem compra comum por cima", async () => {
    addDealToCart(w.db, w.ana, await acceptedDeal());
    expect(() => setCartQuantity(w.db, w.ana, w.p1.id, { quantity: 1 })).toThrow(/negociado/);
    expect(() => addToCart(w.db, w.ana, { productId: w.p1.id })).toThrow(/preço negociado/);
  });
  it("condição vencida no carrinho vira problema e bloqueia o checkout sem consumir nada", async () => {
    const id = await acceptedDeal();
    addDealToCart(w.db, w.ana, id);
    w.db.$client.prepare("PRAGMA foreign_keys = ON").run();
    w.db.$client.exec("DROP TRIGGER IF EXISTS trg_neg_accepted_immutable");
    const triggers = (w.db.$client.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='negotiations'").all() as { name: string }[]).map((t) => t.name);
    for (const t of triggers) w.db.$client.exec(`DROP TRIGGER ${t}`);
    w.db.$client.prepare("UPDATE negotiations SET valid_until = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), id);
    expect(getCart(w.db, w.ana).issues).toBe(1);
    expect(() => placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" })).toThrow(/condição negociada/);
    expect(stockOf(w.db, w.p1.id)).toBe(10);
  });
  it("falha de estoque depois do desconto não consome a condição (rollback)", async () => {
    const id = await acceptedDeal();
    addDealToCart(w.db, w.ana, id);
    addToCart(w.db, w.ana, { productId: w.p2.id, quantity: 3 });
    w.db.$client.prepare("UPDATE products SET stock=1 WHERE id=?").run(w.p2.id);
    expect(() => placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" })).toThrow();
    expect((w.db.$client.prepare("SELECT used_at FROM negotiations WHERE id=?").get(id) as { used_at: string | null }).used_at).toBeNull();
  });
  it("outro cliente não consegue levar a condição de alguém", async () => {
    const id = await acceptedDeal();
    expect(() => addDealToCart(w.db, w.bia, id)).toThrow(/não encontrada/);
  });
});

describe("pagamento e fluxo do pedido", () => {
  const buy = (qty = 1) => {
    addToCart(w.db, w.ana, { productId: w.p1.id, quantity: qty });
    return placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" })[0];
  };
  it("pagamento confirma o pedido, soma vendas e é idempotente", () => {
    const o = buy(2);
    expect(pay(w.db, o.id).changed).toBe(true);
    expect(pay(w.db, o.id).changed).toBe(false);
    expect(soldOf(w.db, w.p1.id)).toBe(2);
    expect(getOrderFor(w.db, w.ana, o.id).payment?.status).toBe("approved");
    expect(getOrderFor(w.db, w.ana, o.id).order.status).toBe("paid");
  });
  it("fluxo completo: pagar → preparar → enviar → confirmar entrega", () => {
    const o = buy();
    pay(w.db, o.id);
    expect(getOrderFor(w.db, w.s1.user, o.id).allowed).toEqual(["process", "cancel"]);
    orderAction(w.db, w.s1.user, o.id, { action: "process" });
    expect(() => orderAction(w.db, w.s1.user, o.id, { action: "ship", carrier: "", trackingCode: "" })).toThrow();
    orderAction(w.db, w.s1.user, o.id, { action: "ship", carrier: "Correios", trackingCode: "BR123456789" });
    expect(getOrderFor(w.db, w.ana, o.id).shipment?.tracking_code).toBe("BR123456789");
    expect(getOrderFor(w.db, w.ana, o.id).allowed).toEqual(["confirm_delivery"]);
    orderAction(w.db, w.ana, o.id, { action: "confirm_delivery" });
    const d = getOrderFor(w.db, w.ana, o.id);
    expect(d.order.status).toBe("delivered");
    expect(d.history.map((h) => h.to_status)).toEqual(["pending_payment", "paid", "processing", "shipped", "delivered"]);
    expect(d.allowed).toEqual([]);
  });
  it("transições fora de ordem e por quem não pode são recusadas", () => {
    const o = buy();
    expect(() => orderAction(w.db, w.s1.user, o.id, { action: "process" })).toThrow(/não está disponível/);
    pay(w.db, o.id);
    expect(() => orderAction(w.db, w.ana, o.id, { action: "confirm_delivery" })).toThrow(/não está disponível/);
    expect(() => orderAction(w.db, w.ana, o.id, { action: "process" })).toThrow(/não está disponível/);
    expect(allowedOrderActions("delivered", "seller")).toEqual([]);
  });
  it("pedido de um cliente é 404 para outro cliente, outra loja e visível (leitura) só para admin", () => {
    const o = buy();
    expect(() => getOrderFor(w.db, w.bia, o.id)).toThrow(/não encontrado/);
    expect(() => getOrderFor(w.db, w.s2.user, o.id)).toThrow(/não encontrado/);
    expect(getOrderFor(w.db, w.admin, o.id).allowed).toEqual([]);
    expect(() => orderAction(w.db, w.admin, o.id, { action: "cancel" })).toThrow(/não está disponível/);
  });
  it("cliente cancela antes de pagar: estoque volta; loja cancela depois de pagar: estoque e vendas voltam", () => {
    const a = buy(2);
    orderAction(w.db, w.ana, a.id, { action: "cancel" });
    expect(stockOf(w.db, w.p1.id)).toBe(10);
    expect(getOrderFor(w.db, w.ana, a.id).payment?.status).toBe("refused");
    const b = buy(3);
    pay(w.db, b.id);
    expect(soldOf(w.db, w.p1.id)).toBe(3);
    orderAction(w.db, w.s1.user, b.id, { action: "cancel", reason: "Sem condições de entregar" });
    expect(stockOf(w.db, w.p1.id)).toBe(10);
    expect(soldOf(w.db, w.p1.id)).toBe(0);
    expect(getOrderFor(w.db, w.ana, b.id).payment?.status).toBe("refunded");
    expect(() => pay(w.db, b.id)).toThrow(/cancelado/);
  });
  it("pagamento não feito no prazo cancela o pedido e devolve o estoque", () => {
    const o = buy(4);
    w.db.$client.prepare("UPDATE orders SET payment_expires_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), o.id);
    expect(expireUnpaidOrders(w.db)).toBe(1);
    expect(stockOf(w.db, w.p1.id)).toBe(10);
    const d = getOrderFor(w.db, w.ana, o.id);
    expect([d.order.status, d.payment?.status]).toEqual(["cancelled", "expired"]);
  });
  it("webhook exige assinatura válida e confirma pelo código do pedido", () => {
    vi.stubEnv("PAYMENT_WEBHOOK_SECRET", "segredo-de-teste-123456");
    const o = buy();
    const code = getOrderFor(w.db, w.ana, o.id).order.code;
    const raw = JSON.stringify({ orderCode: code, status: "approved", providerRef: "gw-1" });
    expect(() => handlePaymentWebhook(w.db, raw, "00")).toThrow(/Assinatura/);
    expect(() => handlePaymentWebhook(w.db, raw, null)).toThrow(/Assinatura/);
    expect(handlePaymentWebhook(w.db, raw, signPayload(raw, "segredo-de-teste-123456")).changed).toBe(true);
    expect(getOrderFor(w.db, w.ana, o.id).order.status).toBe("paid");
    vi.stubEnv("PAYMENT_WEBHOOK_SECRET", "");
    expect(() => handlePaymentWebhook(w.db, raw, "00")).toThrow(/não configurado/);
  });
  it("pagamento de teste só funciona em modo sandbox e só para o dono do pedido", () => {
    const o = buy();
    expect(() => sandboxPay(w.db, w.bia, o.id)).toThrow(/não encontrado/);
    vi.stubEnv("PAYMENT_PROVIDER", "outro");
    expect(() => sandboxPay(w.db, w.ana, o.id)).toThrow(/desativado/);
    vi.unstubAllEnvs();
    expect(sandboxPay(w.db, w.ana, o.id).changed).toBe(true);
  });
});

describe("avaliações, favoritos e denúncias", () => {
  async function delivered() {
    addToCart(w.db, w.ana, { productId: w.p1.id });
    const [o] = placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    pay(w.db, o.id);
    orderAction(w.db, w.s1.user, o.id, { action: "process" });
    orderAction(w.db, w.s1.user, o.id, { action: "ship", carrier: "Correios", trackingCode: "BR1234" });
    orderAction(w.db, w.ana, o.id, { action: "confirm_delivery" });
    return getOrderFor(w.db, w.ana, o.id).items[0].id;
  }
  it("só avalia item entregue, do próprio pedido, uma vez", async () => {
    addToCart(w.db, w.ana, { productId: w.p1.id });
    const [o] = placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    const item = getOrderFor(w.db, w.ana, o.id).items[0].id;
    expect(() => createReview(w.db, w.ana, { orderItemId: item, productRating: 5, storeRating: 5 })).toThrow(/confirmar o recebimento/);
    pay(w.db, o.id);
    orderAction(w.db, w.s1.user, o.id, { action: "process" });
    orderAction(w.db, w.s1.user, o.id, { action: "ship", carrier: "X Log", trackingCode: "ABCD12" });
    orderAction(w.db, w.ana, o.id, { action: "confirm_delivery" });
    expect(() => createReview(w.db, w.bia, { orderItemId: item, productRating: 5, storeRating: 5 })).toThrow(/não encontrado/);
    expect(() => createReview(w.db, w.ana, { orderItemId: item, productRating: 6, storeRating: 5 })).toThrow();
    createReview(w.db, w.ana, { orderItemId: item, productRating: 4, storeRating: 5, comment: "Chegou bem" });
    expect(() => createReview(w.db, w.ana, { orderItemId: item, productRating: 4, storeRating: 5 })).toThrow(/já avaliou/);
  });
  it("avaliação alimenta busca (nota, filtro, ordenação) e a moderação a esconde", async () => {
    const item = await delivered();
    const id = createReview(w.db, w.ana, { orderItemId: item, productRating: 5, storeRating: 4 });
    const r = searchProducts(w.db, { ordem: "melhor-avaliacao" });
    expect(r.items[0].id).toBe(w.p1.id);
    expect(r.items[0].rating_avg).toBe(5);
    expect(searchProducts(w.db, { avaliacaoMin: 4 }).items.map((i) => i.id)).toEqual([w.p1.id]);
    expect(() => setReviewVisibility(w.db, w.ana, id, "hidden")).toThrow(/permissão/);
    setReviewVisibility(w.db, w.admin, id, "hidden");
    expect(searchProducts(w.db, { avaliacaoMin: 4 }).items).toHaveLength(0);
    expect(searchProducts(w.db, {}).items.find((i) => i.id === w.p1.id)?.rating_avg).toBeNull();
  });
  it("favoritos alternam e respeitam produto visível", () => {
    expect(toggleFavorite(w.db, w.ana, w.p1.id).favorite).toBe(true);
    expect(toggleFavorite(w.db, w.ana, w.p1.id).favorite).toBe(false);
    expect(() => toggleFavorite(w.db, w.ana, 9999)).toThrow(/não encontrado/);
  });
  it("denúncia: sem duplicar, admin resolve e bloqueia o produto", () => {
    const id = createReport(w.db, w.ana, { targetType: "product", targetId: w.p1.id, reason: "Anúncio enganoso" });
    expect(() => createReport(w.db, w.ana, { targetType: "product", targetId: w.p1.id, reason: "Anúncio enganoso" })).toThrow(/já denunciou/);
    expect(() => createReport(w.db, w.s1.user, { targetType: "store", targetId: w.s1.store.id, reason: "Teste teste" })).toThrow(/própria loja/);
    expect(() => resolveReportAsAdmin(w.db, w.ana, id, { resolution: "resolved" })).toThrow(/permissão/);
    expect(() => resolveReportAsAdmin(w.db, w.admin, id, { resolution: "resolved", action: "block_store" })).toThrow(/não se aplica/);
    resolveReportAsAdmin(w.db, w.admin, id, { resolution: "resolved", action: "block_product", note: "Confirmado" });
    expect((w.db.$client.prepare("SELECT status FROM products WHERE id=?").get(w.p1.id) as { status: string }).status).toBe("blocked");
    expect(() => resolveReportAsAdmin(w.db, w.admin, id, { resolution: "dismissed" })).toThrow(/já foi tratada/);
  });
});

describe("painéis e configurações", () => {
  it("indicadores do vendedor e da plataforma refletem pedidos pagos (e ignoram cancelados)", () => {
    addToCart(w.db, w.ana, { productId: w.p1.id, quantity: 2 });
    const [a] = placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    pay(w.db, a.id);
    addToCart(w.db, w.ana, { productId: w.p1.id });
    const [b] = placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    expect(sellerSales(w.db, w.s1.store.id)).toMatchObject({ orders: 1, revenue_cents: 800_000, pending_payment: 1, to_ship: 1 });
    orderAction(w.db, w.ana, b.id, { action: "cancel" });
    const s = platformStats(w.db, w.admin);
    expect(s).toMatchObject({ users: 5, stores: 2, sellers: 2, orders: 2, gmvCents: 802_000, commissionCents: 80_000, negotiations: 0 });
    expect(s.growth.orders.last7).toBe(2);
    expect(() => platformStats(w.db, w.ana)).toThrow(/permissão/);
  });
  it("comissão configurável só pelo admin, vale para novos pedidos e fica auditada", () => {
    expect(() => updateSettings(w.db, w.s1.user, { commissionPercent: 5 })).toThrow(/permissão/);
    expect(() => updateSettings(w.db, w.admin, { commissionPercent: 50 })).toThrow();
    updateSettings(w.db, w.admin, { commissionPercent: 5 });
    addToCart(w.db, w.ana, { productId: w.p1.id });
    const [o] = placeOrder(w.db, w.ana, { addressId: w.addressId, paymentMethod: "pix" });
    expect(getOrderFor(w.db, w.ana, o.id).order.commission_cents).toBe(20_000);
    expect(auditLog(w.db, w.admin, { action: "settings" })).toHaveLength(1);
    expect(() => auditLog(w.db, w.ana)).toThrow(/permissão/);
  });
});
