import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { pageUser } from "@/server/http/guards";
import { getOrderFor } from "@/server/services/orders";
import { AppError } from "@/server/errors";
import { OrderView } from "@/components/commerce/OrderView";

export const metadata: Metadata = { title: "Pedido da loja" };
export const dynamic = "force-dynamic";

export default async function PedidoLoja({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser("vendedor");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  try {
    const d = getOrderFor(getDb(), user, id);
    if (d.side !== "seller") notFound();
    return <OrderView d={d} back={{ href: "/vendedor/pedidos", label: "Pedidos da loja" }} />;
  } catch (e) { if (e instanceof AppError && e.status === 404) notFound(); throw e; }
}
