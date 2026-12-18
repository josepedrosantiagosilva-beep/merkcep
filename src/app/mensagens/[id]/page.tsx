import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { pageUser } from "@/server/http/guards";
import { AppError } from "@/server/errors";
import { readMessages } from "@/server/services/chat";
import { ChatBox } from "@/components/chat/ChatBox";

export const metadata: Metadata = { title: "Conversa" };
export const dynamic = "force-dynamic";

export default async function Conversa({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser("cliente", "vendedor", "admin");
  let r: ReturnType<typeof readMessages>;
  try { r = readMessages(getDb(), user, Number((await params).id)); }
  catch (e) { if (e instanceof AppError && e.status === 404) notFound(); throw e; }
  const c = r.conversation;
  const iAmCustomer = c.customer_user_id === user.id;
  const names: Record<number, string> = { [c.customer_user_id]: c.customer_name, [c.store_owner_user_id]: c.store_name };
  return (
    <section className="mx-auto max-w-3xl px-4 pt-8">
      <nav className="text-sm text-azulcinza" aria-label="Você está em"><Link href="/mensagens" className="hover:underline">← Mensagens</Link></nav>
      <h1 className="mt-3 text-2xl font-extrabold text-noite">{iAmCustomer ? c.store_name : c.customer_name}</h1>
      <p className="text-azulcinza">Sobre: <Link href={`/produto/${c.product_id}`} className="font-semibold text-cep underline">{c.product_title}</Link>
        {c.negotiation_id && <> · <Link href={`/negociacoes/${c.negotiation_id}`} className="font-semibold text-cep underline">ver negociação</Link></>}</p>
      <div className="mt-5"><ChatBox conversationId={c.id} meId={user.id} initial={r.messages} names={names} /></div>
    </section>
  );
}
