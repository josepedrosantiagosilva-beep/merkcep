import { openDatabase } from "@/lib/db/client";
import { runMigrations } from "@/lib/db/migrate";

export function testDb() {
  const db = openDatabase(":memory:");
  runMigrations(db.$client);
  return db;
}

export const validUser = {
  fullName: "Maria da Silva",
  email: "maria@exemplo.com",
  password: "senha-segura-123",
  accountType: "cliente" as const,
};

// ---------- Fase 3: atalhos para montar cenários de marketplace ----------
import { register, getSessionUser, login } from "@/server/services/auth";
import { createStore, moderateStore } from "@/server/services/store";
import { createProduct } from "@/server/services/products";
import { createUser } from "@/server/repositories/users";
import { hashPassword } from "@/server/security";
import { listCategories } from "@/server/repositories/catalog";
import type { Db } from "@/lib/db/client";

export async function makeCustomer(db: Db, email: string) {
  const { token } = await register(db, { fullName: `Cliente ${email}`, email, password: "senha-segura-123", accountType: "cliente" });
  return getSessionUser(db, token)!;
}
export async function makeAdmin(db: Db) {
  await createUser(db, { email: "adm@x.com", passwordHash: await hashPassword("senha-segura-123"), fullName: "Admin", roles: ["admin"] });
  const { token } = await login(db, { email: "adm@x.com", password: "senha-segura-123" });
  return getSessionUser(db, token)!;
}
/** Vendedor com loja já aprovada. */
export async function makeStore(db: Db, admin: Awaited<ReturnType<typeof makeAdmin>>, email: string, storeName: string) {
  const { token } = await register(db, { fullName: `Vendedor ${storeName}`, email, password: "senha-segura-123", accountType: "vendedor" });
  const user = getSessionUser(db, token)!;
  const store = createStore(db, user, { name: storeName });
  moderateStore(db, admin, store.id, "approved");
  return { user, store };
}
export const categoryId = (db: Db, slug = "smartphones") => listCategories(db).find((c) => c.slug === slug)!.id;
export const productInput = (db: Db, over: Record<string, unknown> = {}) => ({
  categoryId: categoryId(db), title: "Smartphone Galaxy S25 256GB", brandName: "Samsung", model: "S25", version: "256GB",
  priceCents: 400000, shippingCents: 2000, deliveryDays: 5, stock: 10, attributes: [], ...over,
});
export const addProduct = (db: Db, seller: Awaited<ReturnType<typeof makeStore>>["user"], over: Record<string, unknown> = {}) =>
  createProduct(db, seller, productInput(db, over));
