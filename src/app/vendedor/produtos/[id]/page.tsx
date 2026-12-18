import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { pageUser } from "@/server/http/guards";
import { getOwnProduct, getStoreByOwner, listAttributes, listCategories, listImages } from "@/server/repositories/catalog";
import { ProductForm } from "@/components/seller/ProductForm";
import { ImageManager } from "@/components/seller/ImageManager";

export const metadata: Metadata = { title: "Editar produto" };
export const dynamic = "force-dynamic";

export default async function EditarProduto({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser("vendedor");
  const db = getDb();
  const store = getStoreByOwner(db, user.id);
  if (!store || store.status === "blocked") redirect("/vendedor");
  const id = Number((await params).id);
  const p = Number.isInteger(id) ? getOwnProduct(db, store.id, id) : undefined; // só produtos da própria loja
  if (!p) notFound();
  const brand = p.brand_id ? (db.$client.prepare("SELECT name FROM brands WHERE id=?").get(p.brand_id) as { name: string }).name : "";
  return (
    <section className="mx-auto max-w-3xl space-y-4 px-4 pt-10">
      <Link href="/vendedor" className="text-sm text-cep underline">← Painel</Link>
      <h1 className="text-3xl font-extrabold text-noite">Editar produto</h1>
      <ImageManager productId={p.id} images={listImages(db, p.id)} />
      <ProductForm categories={listCategories(db)} initial={{
        id: p.id, categoryId: p.category_id, title: p.title, brandName: brand, description: p.description ?? "", model: p.model ?? "", version: p.version ?? "",
        sku: p.sku ?? "", gtin: p.gtin ?? "", condition: p.condition, priceCents: p.price_cents, shippingCents: p.shipping_cents,
        deliveryDays: p.delivery_days, stock: p.stock, attributes: listAttributes(db, p.id),
      }} />
    </section>
  );
}
