import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { formatDateTime } from "@/lib/dates";
import { pageUser } from "@/server/http/guards";
import { listNotifications } from "@/server/repositories/notifications";
import { MarkAllRead } from "@/components/ui/MarkAllRead";

export const metadata: Metadata = { title: "Notificações" };
export const dynamic = "force-dynamic";

export default async function Notificacoes() {
  const user = await pageUser("cliente", "vendedor", "admin");
  const items = listNotifications(getDb(), user.id);
  return (
    <section className="mx-auto max-w-3xl px-4 pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold text-noite">Notificações</h1>
        {items.some((n) => !n.read_at) && <MarkAllRead />}
      </div>
      {items.length === 0 ? <p className="mt-4 text-azulcinza">Você não tem notificações.</p> : (
        <ul className="mt-6 space-y-2">
          {items.map((n) => {
            const inner = (
              <>
                <div className="min-w-0">
                  <p className={`${n.read_at ? "font-medium" : "font-bold"} text-tinta`}>{n.title}</p>
                  {n.body && <p className="truncate text-sm text-azulcinza">{n.body}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs text-azulcinza">{formatDateTime(n.created_at)}</p>
                  {!n.read_at && <span className="mt-1 inline-block h-2.5 w-2.5 rounded-full bg-pechincha" aria-label="não lida" />}
                </div>
              </>
            );
            return <li key={n.id}>{n.link ? <Link href={n.link} className="card flex items-center justify-between gap-3 p-4 hover:shadow-md">{inner}</Link> : <div className="card flex items-center justify-between gap-3 p-4">{inner}</div>}</li>;
          })}
        </ul>
      )}
    </section>
  );
}
