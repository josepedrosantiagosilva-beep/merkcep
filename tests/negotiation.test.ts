import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { testDb, makeAdmin, makeStore, makeCustomer, addProduct, productInput } from "./helpers";
import {
  createNegotiation, respond, getNegotiationFor, myNegotiations, consumeDeal, expireDue, allowedActions,
  MAX_PROPOSALS, DEAL_TTL_HOURS, PROPOSAL_TTL_HOURS,
} from "@/server/services/negotiation";
import { updateProduct } from "@/server/services/products";
import { getNegotiationDetail, sellerNegotiationStats } from "@/server/repositories/negotiations";
import { listNotifications } from "@/server/repositories/notifications";
import { readMessages } from "@/server/services/chat";

type Ctx = Awaited<ReturnType<typeof setup>>;
async function setup() {
  const db = testDb(); const adm = await makeAdmin(db);
  const a = await makeStore(db, adm, "a@x.com", "Loja A");
  const customer = await makeCustomer(db, "c@x.com");
  const product = addProduct(db, a.user, { priceCents: 400000 }); // R$ 4.000,00
  return { db, adm, seller: a.user, store: a.store, customer, product };
}
const propose = (c: Ctx, cents = 300000, extra: Record<string, unknown> = {}) =>
  createNegotiation(c.db, c.customer, { productId: c.product.id, unitPriceCents: cents, ...extra });

describe("criar proposta", () => {
  let c: Ctx; beforeEach(async () => { c = await setup(); });

  it("cria negociação pendente, registra proposta/evento, avisa o vendedor e abre a conversa", () => {
    const n = propose(c, 300000, { quantity: 2, message: "Pago à vista" });
    expect(n.status).toBe("pending");
    expect(n.current_price_cents).toBe(300000); expect(n.list_price_cents).toBe(400000); expect(n.quantity).toBe(2);
    const det = getNegotiationFor(c.db, c.customer, n.id);
    expect(det.proposals).toHaveLength(1); expect(det.proposals[0].message).toBe("Pago à vista");
    expect(det.events.map((e) => e.type)).toEqual(["created"]);
    expect(listNotifications(c.db, c.seller.id).map((x) => x.title)).toEqual([expect.stringContaining("Nova proposta")]);
    const chat = readMessages(c.db, c.seller, det.conversationId!);
    expect(chat.messages[0].kind).toBe("system"); expect(chat.messages[0].body).toContain("Proposta enviada");
  });

  it("valida valor: abaixo do preço, acima do mínimo (50%), centavos inteiros", () => {
    expect(() => propose(c, 400000)).toThrowError(/igual ou menor/);
    expect(() => propose(c, 450000)).toThrowError(/igual ou menor/);
    expect(() => propose(c, 199999)).toThrowError(/abaixo do mínimo/);
    expect(() => propose(c, 300000.5)).toThrow();
    expect(() => propose(c, 0)).toThrow();
    expect(propose(c, 200000).status).toBe("pending"); // exatamente 50%
  });

  it("valida quantidade e estoque", () => {
    expect(() => propose(c, 300000, { quantity: 0 })).toThrow();
    expect(() => propose(c, 300000, { quantity: 21 })).toThrow();
    expect(() => propose(c, 300000, { quantity: 11 })).toThrowError(/Só há 10/);
  });

  it("o dono da loja não negocia com a própria loja", () => {
    expect(() => createNegotiation(c.db, c.seller, { productId: c.product.id, unitPriceCents: 300000 })).toThrowError(/própria loja/);
  });

  it("produto invisível (loja bloqueada) não recebe proposta", () => {
    c.db.$client.prepare("UPDATE stores SET status='blocked'").run();
    expect(() => propose(c)).toThrowError(/não encontrado/);
  });

  it("uma negociação viva por cliente e produto", () => {
    propose(c);
    expect(() => propose(c, 310000)).toThrowError(/já tem uma negociação/);
  });

  it("depois de encerrada, o cliente pode negociar de novo", () => {
    const n = propose(c);
    respond(c.db, c.seller, n.id, { action: "reject" });
    expect(propose(c, 320000).status).toBe("pending");
  });
});

describe("turnos e contrapropostas", () => {
  let c: Ctx; beforeEach(async () => { c = await setup(); });

  it("fluxo completo: proposta → contraproposta → nova proposta → aceite", () => {
    const n = propose(c, 300000);
    expect(respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 380000, message: "Melhor que isso só com PIX" }).status).toBe("countered");
    expect(respond(c.db, c.customer, n.id, { action: "counter", unitPriceCents: 340000 }).status).toBe("pending");
    const done = respond(c.db, c.seller, n.id, { action: "accept" });
    expect(done.status).toBe("accepted");
    expect(done.agreed_price_cents).toBe(340000);
    expect(done.valid_until! > done.accepted_at!).toBe(true);
    const det = getNegotiationFor(c.db, c.customer, n.id);
    expect(det.proposals.map((p) => [p.author_side, p.unit_price_cents])).toEqual([["customer", 300000], ["seller", 380000], ["customer", 340000]]);
    expect(det.events.map((e) => e.type)).toEqual(["created", "countered", "customer_countered", "accepted"]);
    expect(det.allowed).toEqual([]);
  });

  it("cliente aceita a contraproposta do vendedor pelo valor da contraproposta", () => {
    const n = propose(c, 300000);
    respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 360000 });
    expect(respond(c.db, c.customer, n.id, { action: "accept" }).agreed_price_cents).toBe(360000);
  });

  it("quem fez a última oferta não pode aceitar a própria nem responder fora do turno", () => {
    const n = propose(c, 300000);
    expect(() => respond(c.db, c.customer, n.id, { action: "accept" })).toThrowError(/vez da outra parte/);
    expect(() => respond(c.db, c.customer, n.id, { action: "counter", unitPriceCents: 310000 })).toThrowError(/vez da outra parte/);
    respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 380000 });
    expect(() => respond(c.db, c.seller, n.id, { action: "accept" })).toThrowError(/vez da outra parte/);
    expect(() => respond(c.db, c.seller, n.id, { action: "reject" })).toThrowError(/vez da outra parte/);
  });

  it("matriz de ações por estado e parte", () => {
    expect(allowedActions("pending", "seller")).toEqual(["accept", "reject", "counter"]);
    expect(allowedActions("pending", "customer")).toEqual(["cancel"]);
    expect(allowedActions("countered", "customer")).toEqual(["accept", "reject", "counter"]);
    expect(allowedActions("countered", "seller")).toEqual(["cancel"]);
    for (const s of ["accepted", "rejected", "expired", "cancelled"] as const) expect(allowedActions(s, "seller")).toEqual([]);
  });

  it("contraproposta do vendedor fica entre a oferta do cliente e o preço de tabela", () => {
    const n = propose(c, 300000);
    for (const bad of [300000, 250000, 400001]) expect(() => respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: bad })).toThrowError(/faixa permitida/);
    const det = getNegotiationFor(c.db, c.seller, n.id);
    expect(det.bounds).toEqual({ min: 300001, max: 400000 });
    expect(respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 400000 }).status).toBe("countered");
  });

  it("nova proposta do cliente precisa subir sua oferta e ficar abaixo da contraproposta", () => {
    const n = propose(c, 300000);
    respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 380000 });
    for (const bad of [300000, 290000, 380000, 390000]) expect(() => respond(c.db, c.customer, n.id, { action: "counter", unitPriceCents: bad })).toThrowError(/faixa permitida/);
    expect(getNegotiationFor(c.db, c.customer, n.id).bounds).toEqual({ min: 300001, max: 379999 });
    respond(c.db, c.customer, n.id, { action: "counter", unitPriceCents: 379999 });
  });

  it("limita as rodadas e deixa só aceitar ou recusar", () => {
    const n = propose(c, 200000); // proposta 1
    let cust = 200000; let sell = 400000;
    for (let i = 1; i < MAX_PROPOSALS; i++) {
      if (i % 2 === 1) { sell -= 10000; respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: sell }); }
      else { cust += 10000; respond(c.db, c.customer, n.id, { action: "counter", unitPriceCents: cust }); }
    }
    const last = getNegotiationFor(c.db, c.seller, n.id);
    expect(last.proposals).toHaveLength(MAX_PROPOSALS);
    expect(last.bounds).toBeNull();
    expect(() => respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 399999 })).toThrowError(/Limite de rodadas|vez da outra parte/);
  });

  it("recusar e cancelar encerram, e estados finais não aceitam novas ações", () => {
    const n = propose(c);
    expect(respond(c.db, c.customer, n.id, { action: "cancel" }).status).toBe("cancelled");
    expect(() => respond(c.db, c.seller, n.id, { action: "accept" })).toThrowError(/encerrada/);
    const m = createNegotiation(c.db, c.customer, { productId: c.product.id, unitPriceCents: 310000 });
    respond(c.db, c.seller, m.id, { action: "counter", unitPriceCents: 390000 });
    expect(respond(c.db, c.seller, m.id, { action: "cancel" }).status).toBe("cancelled");
    expect(() => respond(c.db, c.customer, m.id, { action: "accept" })).toThrowError(/encerrada/);
  });

  it("segunda resposta à mesma proposta (corrida) é barrada", () => {
    const n = propose(c, 300000);
    expect(respond(c.db, c.seller, n.id, { action: "accept" }).status).toBe("accepted");
    expect(() => respond(c.db, c.seller, n.id, { action: "reject" })).toThrowError(/encerrada/);
    expect(getNegotiationFor(c.db, c.seller, n.id).negotiation.agreed_price_cents).toBe(300000);
  });

  it("transição condicional recusa quem viu um estado antigo", async () => {
    const { transition } = await import("@/server/repositories/negotiations");
    const n = propose(c, 300000);
    respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 380000 });
    // alguém ainda achava que estava 'pending' com 300000
    expect(transition(c.db, n.id, { status: "pending", priceCents: 300000 }, { status: "accepted", agreed_price_cents: 300000, accepted_at: new Date().toISOString(), valid_until: new Date().toISOString() })).toBe(false);
    expect(getNegotiationDetail(c.db, n.id)!.status).toBe("countered");
  });

  it("validação das ações", () => {
    const n = propose(c);
    expect(() => respond(c.db, c.seller, n.id, { action: "explodir" })).toThrow();
    expect(() => respond(c.db, c.seller, n.id, { action: "counter" })).toThrow();
  });

  it("aceitar exige estoque; preço de tabela menor que a oferta vale o menor", () => {
    const n = propose(c, 390000, { quantity: 5 });
    c.db.$client.prepare("UPDATE products SET stock = 2 WHERE id = ?").run(c.product.id);
    expect(() => respond(c.db, c.seller, n.id, { action: "accept" })).toThrowError(/não está mais disponível/);
    c.db.$client.prepare("UPDATE products SET stock = 10, price_cents = 350000 WHERE id = ?").run(c.product.id);
    expect(respond(c.db, c.seller, n.id, { action: "accept" }).agreed_price_cents).toBe(350000);
  });
});

describe("isolamento", () => {
  it("só os dois participantes enxergam e respondem; os demais recebem 404", async () => {
    const c = await setup();
    const other = await makeCustomer(c.db, "outro@x.com");
    const b = await makeStore(c.db, c.adm, "b@x.com", "Loja B");
    const n = propose(c);
    for (const u of [other, b.user, c.adm]) {
      expect(() => getNegotiationFor(c.db, u, n.id)).toThrowError(/não encontrada/);
      expect(() => respond(c.db, u, n.id, { action: "accept" })).toThrowError(/não encontrada/);
    }
    expect(myNegotiations(c.db, other)).toEqual({ mine: [], received: [] });
    expect(myNegotiations(c.db, b.user).received).toEqual([]);
    expect(myNegotiations(c.db, c.seller).received.map((x) => x.id)).toEqual([n.id]);
    expect(myNegotiations(c.db, c.customer).mine.map((x) => x.id)).toEqual([n.id]);
  });
});

describe("integridade do valor negociado (travas no banco)", () => {
  it("condição aceita não pode ter valor, quantidade, partes ou validade alterados", async () => {
    const c = await setup(); const n = propose(c, 300000, { quantity: 2 });
    respond(c.db, c.seller, n.id, { action: "accept" });
    const upd = (set: string) => () => c.db.$client.prepare(`UPDATE negotiations SET ${set} WHERE id = ?`).run(n.id);
    expect(upd("agreed_price_cents = 1")).toThrowError(/não pode ser alterada/);
    expect(upd("quantity = 20")).toThrowError(/não pode ser alterada/);
    expect(upd("customer_user_id = 999")).toThrow();
    expect(upd("valid_until = '2999-01-01T00:00:00Z'")).toThrowError(/não pode ser alterada/);
    expect(upd("accepted_at = NULL, agreed_price_cents = NULL, valid_until = NULL, status = 'pending'")).toThrow();
    expect(getNegotiationDetail(c.db, n.id)!.agreed_price_cents).toBe(300000);
  });

  it("estados finais não ressuscitam", async () => {
    const c = await setup(); const n = propose(c);
    respond(c.db, c.seller, n.id, { action: "reject" });
    expect(() => c.db.$client.prepare("UPDATE negotiations SET status='pending' WHERE id=?").run(n.id)).toThrowError(/estado final/);
    expect(() => c.db.$client.prepare("UPDATE negotiations SET status='accepted' WHERE id=?").run(n.id)).toThrow();
  });

  it("propostas anteriores não podem ser editadas", async () => {
    const c = await setup(); const n = propose(c);
    expect(() => c.db.$client.prepare("UPDATE negotiation_proposals SET unit_price_cents = 1 WHERE negotiation_id = ?").run(n.id)).toThrowError(/não podem ser editadas/);
  });

  it("dois negócios vivos para o mesmo cliente e produto são impossíveis no banco", async () => {
    const c = await setup(); const n = propose(c);
    expect(() => c.db.$client.prepare(
      `INSERT INTO negotiations (product_id,store_id,customer_user_id,quantity,list_price_cents,current_price_cents,expires_at) VALUES (?,?,?,1,400000,300000,'2999-01-01')`,
    ).run(c.product.id, c.store.id, c.customer.id)).toThrowError(/UNIQUE/);
    expect(n.id).toBeGreaterThan(0);
  });
});

describe("expiração e uso único", () => {
  afterEach(() => { vi.useRealTimers(); });
  const hours = (h: number) => vi.setSystemTime(new Date(Date.now() + h * 3_600_000));

  it("proposta sem resposta expira, avisa os dois lados e registra evento", async () => {
    const c = await setup(); const n = propose(c);
    vi.useFakeTimers({ toFake: ["Date"] }); hours(PROPOSAL_TTL_HOURS + 1);
    expect(getNegotiationFor(c.db, c.customer, n.id).negotiation.status).toBe("expired");
    expect(() => respond(c.db, c.seller, n.id, { action: "accept" })).toThrowError(/encerrada/);
    expect(getNegotiationFor(c.db, c.seller, n.id).events.map((e) => e.type)).toEqual(["created", "expired"]);
    for (const u of [c.customer, c.seller]) expect(listNotifications(c.db, u.id).some((x) => x.title === "Negociação expirada")).toBe(true);
  });

  it("contraproposta também expira", async () => {
    const c = await setup(); const n = propose(c);
    respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 380000 });
    vi.useFakeTimers({ toFake: ["Date"] }); hours(PROPOSAL_TTL_HOURS + 1);
    expect(() => respond(c.db, c.customer, n.id, { action: "accept" })).toThrowError(/encerrada/);
  });

  it("resposta dentro do prazo renova o prazo da próxima etapa", async () => {
    const c = await setup(); const n = propose(c);
    vi.useFakeTimers({ toFake: ["Date"] }); hours(40);
    respond(c.db, c.seller, n.id, { action: "counter", unitPriceCents: 380000 });
    hours(40); // 80h desde o início, mas só 40h desde a contraproposta
    expect(respond(c.db, c.customer, n.id, { action: "accept" }).status).toBe("accepted");
  });

  it("condição aceita é de uso único e some ao ser usada", async () => {
    const c = await setup(); const n = propose(c, 300000, { quantity: 2 });
    respond(c.db, c.seller, n.id, { action: "accept" });
    expect(consumeDeal(c.db, c.customer.id, n.id)).toEqual({ productId: c.product.id, quantity: 2, unitPriceCents: 300000 });
    expect(() => consumeDeal(c.db, c.customer.id, n.id)).toThrowError(/não está mais válida/);
    expect(getNegotiationFor(c.db, c.customer, n.id).events.map((e) => e.type)).toContain("used");
    expect(propose(c, 310000).status).toBe("pending"); // liberou nova negociação
  });

  it("só o cliente dono usa a condição, e só se estiver aceita", async () => {
    const c = await setup(); const other = await makeCustomer(c.db, "outro@x.com"); const n = propose(c);
    expect(() => consumeDeal(c.db, c.customer.id, n.id)).toThrowError(/não está mais válida/); // ainda pendente
    respond(c.db, c.seller, n.id, { action: "accept" });
    expect(() => consumeDeal(c.db, other.id, n.id)).toThrowError(/não está mais válida/);
    expect(() => consumeDeal(c.db, c.seller.id, n.id)).toThrowError(/não está mais válida/);
    expect(() => consumeDeal(c.db, c.customer.id, 9999)).toThrowError(/não está mais válida/);
  });

  it("condição aceita e não usada expira no prazo e não pode mais ser usada", async () => {
    const c = await setup(); const n = propose(c); respond(c.db, c.seller, n.id, { action: "accept" });
    vi.useFakeTimers({ toFake: ["Date"] }); hours(DEAL_TTL_HOURS + 1);
    expect(() => consumeDeal(c.db, c.customer.id, n.id)).toThrowError(/não está mais válida/);
    const d = getNegotiationDetail(c.db, n.id)!;
    expect(d.status).toBe("expired"); expect(d.agreed_price_cents).toBe(300000); // histórico preservado
    expect(propose(c, 310000).status).toBe("pending");
  });

  it("expireDue é idempotente", async () => {
    const c = await setup(); propose(c);
    vi.useFakeTimers({ toFake: ["Date"] }); hours(PROPOSAL_TTL_HOURS + 1);
    expireDue(c.db); expireDue(c.db);
    expect(listNotifications(c.db, c.seller.id).filter((x) => x.title === "Negociação expirada")).toHaveLength(1);
  });
});

describe("indicadores do vendedor", () => {
  it("conta recebidas, em aberto, aguardando resposta e aceitas", async () => {
    const c = await setup(); const c2 = await makeCustomer(c.db, "c2@x.com"); const c3 = await makeCustomer(c.db, "c3@x.com");
    const p2 = addProduct(c.db, c.seller, { sku: "P2" });
    const n1 = propose(c, 300000);
    const n2 = createNegotiation(c.db, c2, { productId: c.product.id, unitPriceCents: 300000 });
    createNegotiation(c.db, c3, { productId: p2.id, unitPriceCents: 300000 });
    respond(c.db, c.seller, n1.id, { action: "accept" });
    respond(c.db, c.seller, n2.id, { action: "counter", unitPriceCents: 390000 });
    expect(sellerNegotiationStats(c.db, c.store.id)).toEqual({ received: 3, open: 2, awaiting_reply: 1, accepted: 1 });
  });
});

describe("preço do produto durante a negociação", () => {
  it("alterar o preço do produto não muda o valor já acordado", async () => {
    const c = await setup(); const n = propose(c, 300000);
    respond(c.db, c.seller, n.id, { action: "accept" });
    updateProduct(c.db, c.seller, c.product.id, productInput(c.db, { priceCents: 999900 }));
    expect(consumeDeal(c.db, c.customer.id, n.id).unitPriceCents).toBe(300000);
  });
});

