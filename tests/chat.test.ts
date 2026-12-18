import { describe, expect, it, beforeEach } from "vitest";
import { testDb, makeAdmin, makeStore, makeCustomer, addProduct } from "./helpers";
import { startConversation, sendMessage, readMessages, myConversations, MESSAGES_PER_MINUTE } from "@/server/services/chat";
import { listNotifications, markOneRead, markAllRead, unreadNotificationCount } from "@/server/repositories/notifications";
import { unreadMessageCount } from "@/server/repositories/chat";
import { createNegotiation } from "@/server/services/negotiation";

async function setup() {
  const db = testDb(); const adm = await makeAdmin(db);
  const a = await makeStore(db, adm, "a@x.com", "Loja A");
  const customer = await makeCustomer(db, "c@x.com");
  const product = addProduct(db, a.user);
  return { db, adm, seller: a.user, store: a.store, customer, product };
}
type C = Awaited<ReturnType<typeof setup>>;

describe("chat", () => {
  let c: C; beforeEach(async () => { c = await setup(); });

  it("cliente inicia a conversa e o vendedor vê a mensagem", () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "Tem na cor preta?" });
    const r = readMessages(c.db, c.seller, conv.id);
    expect(r.messages.map((m) => m.body)).toEqual(["Tem na cor preta?"]);
    expect(r.conversation.customer_name).toContain("Cliente");
    expect(myConversations(c.db, c.seller).map((x) => x.unread)).toEqual([0]); // já leu
  });

  it("reaproveita a mesma conversa para o mesmo produto e cliente", () => {
    const a = startConversation(c.db, c.customer, { productId: c.product.id, message: "Oi" });
    const b = startConversation(c.db, c.customer, { productId: c.product.id, message: "Ainda aí?" });
    expect(b.id).toBe(a.id);
    expect(readMessages(c.db, c.seller, a.id).messages).toHaveLength(2);
  });

  it("só participantes leem e escrevem; os demais recebem 404", async () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "Oi" });
    const other = await makeCustomer(c.db, "o@x.com"); const b = await makeStore(c.db, c.adm, "b@x.com", "Loja B");
    for (const u of [other, b.user, c.adm]) {
      expect(() => readMessages(c.db, u, conv.id)).toThrowError(/não encontrada/);
      expect(() => sendMessage(c.db, u, conv.id, { body: "invasão" })).toThrowError(/não encontrada/);
      expect(myConversations(c.db, u)).toEqual([]);
    }
  });

  it("dono da loja não inicia conversa com a própria loja; produto invisível é 404", () => {
    expect(() => startConversation(c.db, c.seller, { productId: c.product.id, message: "Oi" })).toThrowError(/própria loja/);
    expect(() => startConversation(c.db, c.customer, { productId: 9999, message: "Oi" })).toThrowError(/não encontrado/);
  });

  it("valida o texto da mensagem", () => {
    expect(() => startConversation(c.db, c.customer, { productId: c.product.id, message: "   " })).toThrow();
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "Oi" });
    expect(() => sendMessage(c.db, c.customer, conv.id, { body: "x".repeat(2001) })).toThrow();
  });

  it("mensagens são texto puro: HTML é guardado como veio (a interface escapa)", () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "<script>alert(1)</script>" });
    expect(readMessages(c.db, c.seller, conv.id).messages[0].body).toBe("<script>alert(1)</script>");
  });

  it("contagem de não lidas e marcação como lida", () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "Oi" });
    sendMessage(c.db, c.customer, conv.id, { body: "Tem desconto?" });
    expect(unreadMessageCount(c.db, c.seller.id)).toBe(2);
    expect(unreadMessageCount(c.db, c.customer.id)).toBe(0);
    expect(myConversations(c.db, c.seller)[0].unread).toBe(2);
    readMessages(c.db, c.seller, conv.id);
    expect(unreadMessageCount(c.db, c.seller.id)).toBe(0);
  });

  it("leitura incremental (after) devolve só mensagens novas", () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "um" });
    const m2 = sendMessage(c.db, c.seller, conv.id, { body: "dois" });
    expect(readMessages(c.db, c.customer, conv.id, m2.id - 1).messages.map((m) => m.body)).toEqual(["dois"]);
    expect(readMessages(c.db, c.customer, conv.id, m2.id).messages).toEqual([]);
  });

  it("notifica o outro lado sem enxurrada e baixa o aviso ao abrir a conversa", () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "um" });
    sendMessage(c.db, c.customer, conv.id, { body: "dois" }); sendMessage(c.db, c.customer, conv.id, { body: "três" });
    expect(listNotifications(c.db, c.seller.id).filter((n) => n.type === "message")).toHaveLength(1);
    expect(unreadNotificationCount(c.db, c.seller.id)).toBe(1);
    readMessages(c.db, c.seller, conv.id);
    expect(unreadNotificationCount(c.db, c.seller.id)).toBe(0);
    sendMessage(c.db, c.customer, conv.id, { body: "quatro" });
    expect(unreadNotificationCount(c.db, c.seller.id)).toBe(1);
  });

  it("limita mensagens por minuto", () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "m0" });
    for (let i = 1; i < MESSAGES_PER_MINUTE; i++) sendMessage(c.db, c.customer, conv.id, { body: `m${i}` });
    expect(() => sendMessage(c.db, c.customer, conv.id, { body: "demais" })).toThrowError(/rápido demais/);
    expect(sendMessage(c.db, c.seller, conv.id, { body: "outro usuário não é afetado" }).body).toContain("outro");
  });

  it("loja bloqueada não recebe nem envia mensagens", () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "Oi" });
    c.db.$client.prepare("UPDATE stores SET status='blocked'").run();
    expect(() => sendMessage(c.db, c.customer, conv.id, { body: "ainda aí?" })).toThrowError(/indisponível/);
  });

  it("a conversa da negociação é a mesma do produto e fica associada a ela", () => {
    const conv = startConversation(c.db, c.customer, { productId: c.product.id, message: "Oi" });
    const n = createNegotiation(c.db, c.customer, { productId: c.product.id, unitPriceCents: 300000 });
    const r = readMessages(c.db, c.seller, conv.id);
    expect(r.conversation.negotiation_id).toBe(n.id);
    expect(r.messages.map((m) => m.kind)).toEqual(["text", "system"]);
  });
});

describe("notificações", () => {
  it("cada usuário só marca como lidos os próprios avisos", async () => {
    const c = await setup();
    createNegotiation(c.db, c.customer, { productId: c.product.id, unitPriceCents: 300000 });
    const id = listNotifications(c.db, c.seller.id)[0].id;
    expect(markOneRead(c.db, c.customer.id, id)).toBe(0);
    expect(unreadNotificationCount(c.db, c.seller.id)).toBe(1);
    expect(markOneRead(c.db, c.seller.id, id)).toBe(1);
    expect(markAllRead(c.db, c.seller.id)).toBe(0);
  });
});
