import { describe, expect, it, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ZodError } from "zod";
import { testDb } from "./helpers";
import { register, getSessionUser } from "@/server/services/auth";
import { createStore, moderateStore, updateOwnStore } from "@/server/services/store";
import { createProduct, updateProduct, setOwnStatus, moderateProduct, uploadProductImage, createCategory } from "@/server/services/products";
import { searchProducts, didYouMean, suggest } from "@/server/repositories/search";
import { getPublicProduct } from "@/server/repositories/search";
import { detectImageType } from "@/server/services/uploads";
import { parseBRL, formatBRL } from "@/lib/money";
import { createUser, } from "@/server/repositories/users";
import { hashPassword } from "@/server/security";
import { listCategories } from "@/server/repositories/catalog";
import type { Db } from "@/lib/db/client";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

async function seller(db: Db, email: string) {
  const { token } = await register(db, { fullName: "Vendedor Teste", email, password: "senha-segura-123", accountType: "vendedor" });
  return getSessionUser(db, token)!;
}
async function admin(db: Db) {
  await createUser(db, { email: "adm@x.com", passwordHash: await hashPassword("senha-segura-123"), fullName: "Admin", roles: ["admin"] });
  const { token } = await (await import("@/server/services/auth")).login(db, { email: "adm@x.com", password: "senha-segura-123" });
  return getSessionUser(db, token)!;
}
const cat = (db: Db, slug = "smartphones") => listCategories(db).find((c) => c.slug === slug)!.id;
const prod = (db: Db, over: Record<string, unknown> = {}) => ({
  categoryId: cat(db), title: "Smartphone Galaxy S25 256GB", brandName: "Samsung", model: "S25", version: "256GB",
  priceCents: 399900, shippingCents: 2500, deliveryDays: 5, stock: 10, attributes: [{ name: "Memória", value: "256GB" }], ...over,
});

describe("loja", () => {
  it("cria loja pendente com slug único e impede segunda loja", async () => {
    const db = testDb(); const u = await seller(db, "a@x.com");
    const s = createStore(db, u, { name: "Loja do João" });
    expect(s.status).toBe("pending"); expect(s.slug).toBe("loja-do-joao");
    expect(() => createStore(db, u, { name: "Outra" })).toThrowError(/já possui/);
    const u2 = await seller(db, "b@x.com");
    expect(createStore(db, u2, { name: "Loja do João" }).slug).toBe("loja-do-joao-2");
  });
  it("cliente não cria loja", async () => {
    const db = testDb();
    const { token } = await register(db, { fullName: "Cliente Teste", email: "c@x.com", password: "senha-segura-123", accountType: "cliente" });
    expect(() => createStore(db, getSessionUser(db, token)!, { name: "Minha loja" })).toThrowError(/permissão/);
  });
  it("só admin aprova", async () => {
    const db = testDb(); const u = await seller(db, "a@x.com"); const s = createStore(db, u, { name: "Loja A" });
    expect(() => moderateStore(db, u, s.id, "approved")).toThrowError(/permissão/);
    moderateStore(db, await admin(db), s.id, "approved");
    expect(updateOwnStore(db, u, { name: "Loja A Nova" }).status).toBe("approved");
  });
});

describe("produtos", () => {
  let db: Db; let u: Awaited<ReturnType<typeof seller>>; let adm: Awaited<ReturnType<typeof admin>>;
  beforeEach(async () => {
    db = testDb(); u = await seller(db, "a@x.com"); adm = await admin(db);
    moderateStore(db, adm, createStore(db, u, { name: "Loja A" }).id, "approved");
  });

  it("valida preço, estoque e GTIN", () => {
    expect(() => createProduct(db, u, prod(db, { priceCents: 0 }))).toThrow(ZodError);
    expect(() => createProduct(db, u, prod(db, { priceCents: 10.5 }))).toThrow(ZodError);
    expect(() => createProduct(db, u, prod(db, { stock: -1 }))).toThrow(ZodError);
    expect(() => createProduct(db, u, prod(db, { gtin: "abc" }))).toThrow(ZodError);
    expect(() => createProduct(db, u, prod(db, { categoryId: 9999 }))).toThrowError(/Categoria/);
  });

  it("gera chave de equivalência por GTIN ou marca/modelo/versão", () => {
    const a = createProduct(db, u, prod(db));
    expect(a.match_key).toBe("bmv:samsung|s25|256gb");
    expect(createProduct(db, u, prod(db, { gtin: "7891234567895", sku: "X1" })).match_key).toBe("gtin:7891234567895");
  });

  it("recusa SKU repetido na mesma loja", () => {
    createProduct(db, u, prod(db, { sku: "ABC" }));
    expect(() => createProduct(db, u, prod(db, { sku: "ABC" }))).toThrowError(/SKU/);
  });

  it("vendedor não altera produto de outro vendedor", async () => {
    const p = createProduct(db, u, prod(db));
    const u2 = await seller(db, "b@x.com"); createStore(db, u2, { name: "Loja B" });
    expect(() => updateProduct(db, u2, p.id, prod(db, { title: "Invadido" }))).toThrowError(/não encontrado/);
    expect(() => setOwnStatus(db, u2, p.id, "archived")).toThrowError(/não encontrado/);
    expect(() => uploadProductImage(db, u2, p.id, PNG)).toThrowError(/não encontrado/);
  });

  it("produto só aparece ao público com loja aprovada e produto ativo", async () => {
    const p = createProduct(db, u, prod(db));
    expect(searchProducts(db, {}).total).toBe(1);
    setOwnStatus(db, u, p.id, "inactive"); expect(searchProducts(db, {}).total).toBe(0);
    setOwnStatus(db, u, p.id, "active"); expect(searchProducts(db, {}).total).toBe(1);
    moderateStore(db, adm, 1, "blocked"); expect(searchProducts(db, {}).total).toBe(0);
    expect(getPublicProduct(db, p.id)).toBeUndefined();
  });

  it("moderação bloqueia e o vendedor não consegue reativar", () => {
    const p = createProduct(db, u, prod(db));
    expect(() => moderateProduct(db, u, p.id, "blocked")).toThrowError(/permissão/);
    moderateProduct(db, adm, p.id, "blocked");
    expect(() => setOwnStatus(db, u, p.id, "active")).toThrowError(/bloqueado/);
  });

  it("exclusão arquiva (não aparece em lugar nenhum)", () => {
    const p = createProduct(db, u, prod(db));
    setOwnStatus(db, u, p.id, "archived");
    expect(searchProducts(db, {}).total).toBe(0);
    expect(() => updateProduct(db, u, p.id, prod(db))).toThrowError(/não encontrado/);
  });

  it("não aceita arquivo que não é imagem", () => {
    const p = createProduct(db, u, prod(db));
    expect(() => uploadProductImage(db, u, p.id, Buffer.from("<script>alert(1)</script>"))).toThrowError(/JPG, PNG ou WebP/);
  });
});

describe("busca e filtros", () => {
  let db: Db;
  beforeEach(async () => {
    process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "mc-"));
    db = testDb(); const adm = await admin(db);
    const a = await seller(db, "a@x.com"); const b = await seller(db, "b@x.com");
    moderateStore(db, adm, createStore(db, a, { name: "Loja A" }).id, "approved");
    moderateStore(db, adm, createStore(db, b, { name: "Loja B" }).id, "approved");
    createProduct(db, a, prod(db, { priceCents: 399900, shippingCents: 0, deliveryDays: 3 }));
    createProduct(db, b, prod(db, { priceCents: 379900, shippingCents: 4000, deliveryDays: 9, stock: 0 }));
    createProduct(db, a, prod(db, { title: "Notebook Dell Inspiron", brandName: "Dell", model: "Inspiron", version: "15", categoryId: cat(db, "notebooks"), priceCents: 349900, condition: "usado" }));
  });

  it("busca sem acento e sem diferenciar maiúsculas, todos os termos", () => {
    expect(searchProducts(db, { q: "SMARTPHONE galáxy" }).total).toBe(2);
    expect(searchProducts(db, { q: "samsung dell" }).total).toBe(0);
  });
  it("trata % e _ como texto comum (sem injeção de curingas)", () => {
    expect(searchProducts(db, { q: "%" }).total).toBe(0);
    expect(searchProducts(db, { q: "'; DROP TABLE products;--" }).total).toBe(0);
    expect(searchProducts(db, {}).total).toBe(3);
  });
  it("filtros combinados", () => {
    expect(searchProducts(db, { categoria: "celulares" }).total).toBe(2); // inclui subcategoria
    expect(searchProducts(db, { categoria: "notebooks" }).total).toBe(1);
    expect(searchProducts(db, { marca: "samsung", disponivel: true }).total).toBe(1);
    expect(searchProducts(db, { loja: "loja-b" }).total).toBe(1);
    expect(searchProducts(db, { min: 360000, max: 390000 }).total).toBe(1);
    expect(searchProducts(db, { condicao: "usado" }).total).toBe(1);
    expect(searchProducts(db, { freteGratis: true }).total).toBe(1);
    expect(searchProducts(db, { prazoMax: 5 }).total).toBe(2);
  });
  it("ordenação por preço", () => {
    expect(searchProducts(db, { ordem: "menor-preco" }).items.map((i) => i.price_cents)).toEqual([349900, 379900, 399900]);
    expect(searchProducts(db, { ordem: "maior-preco" }).items[0].price_cents).toBe(399900);
  });
  it("relevância põe o título que casa na frente", () => {
    expect(searchProducts(db, { q: "dell" }).items[0].title).toMatch(/Dell/);
  });
  it("sugere correção de digitação e autocompleta", () => {
    expect(didYouMean(db, "smartfone galaxi")).toBe("smartphone galaxy");
    expect(didYouMean(db, "zzzzzz")).toBeNull();
    expect(didYouMean(db, "smartphome galaxy")).toBe("smartphone galaxy");
    expect(suggest(db, "note")).toContain("Notebook Dell Inspiron");
  });
});

describe("categorias, imagens e dinheiro", () => {
  it("só admin cria categoria", async () => {
    const db = testDb(); const u = await seller(db, "a@x.com");
    expect(() => createCategory(db, u, { name: "Pets" })).toThrowError(/permissão/);
    expect(createCategory(db, await admin(db), { name: "Pets" }).slug).toBe("pets");
  });
  it("detecta tipo pelos bytes", () => {
    expect(detectImageType(PNG)).toBe("png");
    expect(detectImageType(Buffer.from("GIF89a-----------"))).toBeNull();
  });
  it("converte reais em centavos inteiros", () => {
    expect(parseBRL("1.234,56")).toBe(123456); expect(parseBRL("10")).toBe(1000); expect(parseBRL("R$ 0,5")).toBe(50);
    expect(parseBRL("abc")).toBeNull(); expect(parseBRL("1,234")).toBeNull();
    expect(formatBRL(123456)).toContain("1.234,56");
  });
});
