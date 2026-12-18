import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { formatDateTime } from "@/lib/dates";
import { pageUser } from "@/server/http/guards";
import { auditLog } from "@/server/services/dashboards";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = { title: "Admin · Auditoria" };
export const dynamic = "force-dynamic";

export default async function Auditoria({ searchParams }: { searchParams: Promise<{ acao?: string }> }) {
  const me = await pageUser("admin");
  const acao = ((await searchParams).acao ?? "").slice(0, 40) || undefined;
  const rows = auditLog(getDb(), me, { action: acao, limit: 200 });
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Auditoria</h1>
      <AdminNav current="/admin/auditoria" />
      <form className="mt-4 flex flex-wrap items-end gap-3" action="/admin/auditoria">
        <div><label htmlFor="acao" className="mb-1 block text-sm font-medium">Filtrar por ação (prefixo)</label><input id="acao" name="acao" defaultValue={acao ?? ""} placeholder="order, payment, admin, report..." className="field w-72" /></div>
        <button className="btn-primary">Filtrar</button>
      </form>
      <div className="mt-4 overflow-x-auto rounded-card border border-linha bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-linha text-azulcinza"><tr><th className="p-3 font-medium">Quando</th><th className="p-3 font-medium">Quem</th><th className="p-3 font-medium">Ação</th><th className="p-3 font-medium">Alvo</th><th className="p-3 font-medium">IP</th></tr></thead>
          <tbody>{rows.length === 0 && <tr><td colSpan={5} className="p-3 text-azulcinza">Nada encontrado.</td></tr>}
            {rows.map((r) => <tr key={r.id} className="border-b border-linha last:border-0"><td className="num p-3">{formatDateTime(r.created_at)}</td><td className="p-3">{r.actor_email ?? "sistema"}</td><td className="p-3 font-mono text-xs">{r.action}</td><td className="p-3">{r.entity ? `${r.entity} #${r.entity_id}` : "—"}</td><td className="num p-3">{r.ip ?? "—"}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
