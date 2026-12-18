import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { formatDateTime } from "@/lib/dates";
import { pageUser } from "@/server/http/guards";
import { myConversations } from "@/server/services/chat";

export const metadata: Metadata = { title: "Mensagens" };
export const dynamic = "force-dynamic";

export default async function Mensagens() {
  const user = await pageUser("cliente", "vendedor", "admin");
  const items = myConversations(getDb(), user);
  return (
    <section className="mx-auto max-w-3xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Mensagens</h1>
      {items.length === 0 ? (
        <p className="mt-4 text-azulcinza">Nenhuma conversa ainda. Abra um produto e use “Tire uma dúvida com o vendedor”.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((c) => (
            <li key={c.id}>
              <Link href={`/mensagens/${c.id}`} className="card flex items-center justify-between gap-3 p-4 transition-shadow hover:shadow-md">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-tinta">{c.customer_user_id === user.id ? c.store_name : c.customer_name}</p>
                  <p className="truncate text-sm text-azulcinza">{c.product_title}</p>
                  {c.last_body && <p className="mt-1 truncate text-sm text-azulcinza">{c.last_body}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs text-azulcinza">{formatDateTime(c.last_message_at)}</p>
                  {c.unread > 0 && <span className="num mt-1 inline-block min-w-[22px] rounded-full bg-pechincha px-2 py-0.5 text-center text-xs font-bold text-tinta" aria-label={`${c.unread} não lidas`}>{c.unread}</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
