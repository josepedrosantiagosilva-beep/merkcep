import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { pageUser } from "@/server/http/guards";
import { getOrderFor } from "@/server/services/orders";
import { AppError } from "@/server/errors";
import { OrderView } from "@/components/commerce/OrderView";

export const metadata: Metadata = { title: "Pedido" };
export const dynamic = "force-dynamic";

export default async function Pedido({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser("cliente", "vendedor", "admin");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  try {
    return <OrderView d={getOrderFor(getDb(), user, id)} back={{ href: "/pedidos", label: "Meus pedidos" }} />;
  } catch (e) { if (e instanceof AppError && e.status === 404) notFound(); throw e; }
}
