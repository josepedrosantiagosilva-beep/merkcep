import { describe, expect, it, beforeEach } from "vitest";
import { testDb, makeAdmin, makeStore, addProduct } from "./helpers";
import { highlightOffers, totalCents, adjustedCost } from "@/lib/offers";
import { listOffers, priceHistory } from "@/server/repositories/offers";
import { updateProduct, setOwnStatus } from "@/server/services/products";
import { moderateStore } from "@/server/services/store";
import { searchProducts } from "@/server/repositories/search";
import { productInput } from "./helpers";
import type { Db } from "@/lib/db/client";

const o = (price: number, ship: number, days: number, stock = 5) => ({ price_cents: price, shipping_cents: ship, delivery_days: days, stock });

describe("destaques do comparador (regras puras)", () => {
  it("separa preço do produto de custo total", () => {
    expect(totalCents(o(100000, 2500, 3))).toBe(102500);
  });
  it("marca menor preço TOTAL (não só o menor preço do produto)", () => {
    const [a, b] = highlightOffers([o(100000, 9000, 3), o(105000, 0, 3)]);
    expect(a.flags.cheapest).toBe(false); // 1.090,00 total
    expect(b.flags.cheapest).toBe(true); // 1.050,00 total
  });
  it("marca entrega mais rápida e custo-benefício", () => {
    const r = highlightOffers([o(100000, 0, 15), o(101000, 0, 2), o(130000, 0, 1)]);
    expect(r.map((x) => x.flags.cheapest)).toEqual([true, false, false]);
    expect(r.map((x) => x.flags.fastest)).toEqual([false, false, true]);
    // 1000*(1+0,075)=1075 | 1010*(1+0,01)=1020,1 | 1300*(1,005)=1306,5
    expect(adjustedCost(r[1])).toBeLessThan(adjustedCost(r[0]));
    expect(r.map((x) => x.flags.bestValue)).toEqual([false, true, false]);
  });
  it("ignora ofertas sem estoque nos destaques", () => {
    const r = highlightOffers([o(50000, 0, 1, 0), o(100000, 0, 5), o(110000, 0, 3)]);
    expect(r[0].flags).toEqual({ cheapest: false, fastest: false, bestValue: false });
    expect(r[1].flags.cheapest).toBe(true);
  });
  it("não destaca nada quando há menos de 2 ofertas disponíveis", () => {
    expect(highlightOffers([o(100000, 0, 5)])[0].flags.cheapest).toBe(false);
    expect(highlightOffers([o(100000, 0, 5), o(90000, 0, 5, 0)])[1].flags.cheapest).toBe(false);
  });
  it("empates marcam todas as ofertas empatadas", () => {
    const r = highlightOffers([o(100000, 0, 5), o(100000, 0, 5)]);
    expect(r.every((x) => x.flags.cheapest)).toBe(true);
  });
});

describe("ofertas equivalentes", () => {
  let db: Db; let adm: Awaited<ReturnType<typeof makeAdmin>>;
  beforeEach(async () => { db = testDb(); adm = await makeAdmin(db); });

  it("agrupa o mesmo modelo de lojas diferentes, ordenado pelo menor preço total", async () => {
    const a = await makeStore(db, adm, "a@x.com", "Loja A"); const b = await makeStore(db, adm, "b@x.com", "Loja B");
    const pa = addProduct(db, a.user, { priceCents: 400000, shippingCents: 0 });
    const pb = addProduct(db, b.user, { priceCents: 380000, shippingCents: 5000, title: "Galaxy S25 256 GB Samsung" });
    const offers = listOffers(db, pa.id);
    expect(offers.map((x) => x.store_name)).toEqual(["Loja B", "Loja A"]); // 3.850 < 4.000
    expect(listOffers(db, pb.id).map((x) => x.id)).toEqual(offers.map((x) => x.id));
  });

  it("não compara versões ou condições diferentes", async () => {
    const a = await makeStore(db, adm, "a@x.com", "Loja A"); const b = await makeStore(db, adm, "b@x.com", "Loja B");
    const base = addProduct(db, a.user);
    addProduct(db, b.user, { version: "512GB" });
    addProduct(db, b.user, { condition: "usado", sku: "U1" });
    expect(listOffers(db, base.id)).toHaveLength(1);
  });

  it("produto sem chave de equivalência nunca é comparado", async () => {
    const a = await makeStore(db, adm, "a@x.com", "Loja A"); const b = await makeStore(db, adm, "b@x.com", "Loja B");
    const x = addProduct(db, a.user, { brandName: null, model: null, title: "Capa genérica" });
    addProduct(db, b.user, { brandName: null, model: null, title: "Capa genérica" });
    expect(x.match_key).toBeNull();
    expect(listOffers(db, x.id)).toHaveLength(1);
  });

  it("GTIN iguala produtos mesmo com títulos e marcas digitadas diferente", async () => {
    const a = await makeStore(db, adm, "a@x.com", "Loja A"); const b = await makeStore(db, adm, "b@x.com", "Loja B");
    const x = addProduct(db, a.user, { gtin: "7891234567895" });
    addProduct(db, b.user, { gtin: "7891234567895", brandName: "SAMSUNG BR", model: "Galaxy", version: "x", title: "Celular top" });
    expect(listOffers(db, x.id)).toHaveLength(2);
  });

  it("só lista ofertas visíveis (loja aprovada, produto ativo)", async () => {
    const a = await makeStore(db, adm, "a@x.com", "Loja A"); const b = await makeStore(db, adm, "b@x.com", "Loja B"); const c = await makeStore(db, adm, "c@x.com", "Loja C");
    const pa = addProduct(db, a.user); const pb = addProduct(db, b.user); addProduct(db, c.user);
    setOwnStatus(db, b.user, pb.id, "inactive");
    moderateStore(db, adm, c.store.id, "blocked");
    expect(listOffers(db, pa.id).map((x) => x.store_name)).toEqual(["Loja A"]);
  });

  it("a busca informa quantas lojas vendem o mesmo produto", async () => {
    const a = await makeStore(db, adm, "a@x.com", "Loja A"); const b = await makeStore(db, adm, "b@x.com", "Loja B");
    addProduct(db, a.user); addProduct(db, b.user);
    const items = searchProducts(db, {}).items;
    expect(items.map((i) => i.offer_count)).toEqual([2, 2]);
  });
});

describe("histórico de preços", () => {
  it("registra a criação e cada mudança de preço ou frete, mas não mudança de estoque", async () => {
    const db = testDb(); const adm = await makeAdmin(db); const a = await makeStore(db, adm, "a@x.com", "Loja A");
    const p = addProduct(db, a.user, { priceCents: 100000 });
    updateProduct(db, a.user, p.id, productInput(db, { priceCents: 90000 }));
    updateProduct(db, a.user, p.id, productInput(db, { priceCents: 90000, stock: 3 }));
    updateProduct(db, a.user, p.id, productInput(db, { priceCents: 90000, shippingCents: 500, stock: 3 }));
    expect(priceHistory(db, p.id).map((h) => [h.price_cents, h.shipping_cents])).toEqual([[100000, 2000], [90000, 2000], [90000, 500]]);
  });
});
