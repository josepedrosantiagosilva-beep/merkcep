import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { pageUser } from "@/server/http/guards";
import { getStoreByOwner, listCategories } from "@/server/repositories/catalog";
import { ProductForm } from "@/components/seller/ProductForm";

export const metadata: Metadata = { title: "Novo produto" };
export const dynamic = "force-dynamic";

export default async function NovoProduto() {
  const user = await pageUser("vendedor");
  const db = getDb();
  const store = getStoreByOwner(db, user.id);
  if (!store || store.status === "blocked") redirect("/vendedor");
  return (
    <section className="mx-auto max-w-3xl px-4 pt-10">
      <Link href="/vendedor" className="text-sm text-cep underline">← Painel</Link>
      <h1 className="mb-1 mt-2 text-3xl font-extrabold text-noite">Novo produto</h1>
      <p className="mb-6 text-azulcinza">Depois de salvar, você poderá enviar as imagens.</p>
      <ProductForm categories={listCategories(db)} />
    </section>
  );
}
