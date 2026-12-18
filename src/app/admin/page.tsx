import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { pageUser } from "@/server/http/guards";
import { countUsers, listUsers, getRoles } from "@/server/repositories/users";
import { listStores } from "@/server/repositories/catalog";
import { StoreModeration } from "@/components/admin/ModerationButtons";
import { platformStats } from "@/server/services/dashboards";
import { AdminNav } from "@/components/admin/AdminNav";
import { formatBRL } from "@/lib/money";
import { UserStatusButton } from "@/components/admin/UserStatusButton";

export const metadata: Metadata = { title: "Administração" };
export const dynamic = "force-dynamic";

const statusLabel = { active: "Ativo", blocked: "Bloqueado", pending: "Pendente" } as const;

export default async function Admin() {
  const me = await pageUser("admin");
  const db = getDb();
  const total = countUsers(db);
  const st = platformStats(db, me);
  const trend = (g: { last7: number; prev7: number }) => (g.prev7 === 0 ? (g.last7 ? "novo" : "—") : `${g.last7 >= g.prev7 ? "+" : ""}${Math.round(((g.last7 - g.prev7) / g.prev7) * 100)}%`);
  const rows = listUsers(db, 50, 0).map((u) => ({ ...u, roles: getRoles(db, u.id) }));
  const stores = listStores(db);
  const storeLabel = { pending: "Pendente", approved: "Aprovada", blocked: "Bloqueada" } as const;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Administração</h1>
      <AdminNav current="/admin" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([["Usuários", st.users], ["Usuários bloqueados", st.blockedUsers], ["Vendedores", st.sellers], ["Lojas", `${st.stores}${st.pendingStores ? ` (${st.pendingStores} pendentes)` : ""}`],
          ["Produtos", `${st.products} (${st.activeProducts} ativos)`], ["Pedidos", st.orders], ["Volume de vendas", formatBRL(st.gmvCents)], ["Comissão acumulada", formatBRL(st.commissionCents)],
          ["Negociações", `${st.negotiations} (${st.negotiationsAccepted} aceitas)`], ["Denúncias abertas", st.openReports], ["Produtos denunciados", st.reportedProducts]] as const).map(([l, n]) => (
          <div key={l} className="card p-4"><p className="text-sm text-azulcinza">{l}</p><p className="num font-display text-2xl font-extrabold text-noite">{n}</p></div>))}
      </div>
      <p className="mt-3 text-sm text-azulcinza">Crescimento nos últimos 7 dias contra os 7 anteriores: usuários {trend(st.growth.users)} · pedidos {trend(st.growth.orders)} · negociações {trend(st.growth.negotiations)}.</p>
      <h2 className="mt-10 text-xl font-bold text-noite">Lojas</h2>
      <div className="mt-3 overflow-x-auto rounded-card border border-linha bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-linha text-azulcinza"><tr><th className="p-3 font-medium">Loja</th><th className="p-3 font-medium">Responsável</th><th className="p-3 font-medium">Produtos</th><th className="p-3 font-medium">Situação</th><th className="p-3" /></tr></thead>
          <tbody>
            {stores.length === 0 && <tr><td colSpan={5} className="p-3 text-azulcinza">Nenhuma loja cadastrada ainda.</td></tr>}
            {stores.map((s) => (
              <tr key={s.id} className="border-b border-linha last:border-0">
                <td className="p-3 font-medium">{s.name}</td><td className="p-3">{s.owner_email}</td><td className="num p-3">{s.product_count}</td>
                <td className="p-3">{storeLabel[s.status]}</td><td className="p-3 text-right"><StoreModeration id={s.id} status={s.status} /></td>
              </tr>))}
          </tbody>
        </table>
      </div>
      <h2 className="mt-10 text-xl font-bold text-noite">Usuários</h2>
      <div className="mt-3 overflow-x-auto rounded-card border border-linha bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-linha text-azulcinza">
            <tr><th className="p-3 font-medium">Nome</th><th className="p-3 font-medium">E-mail</th><th className="p-3 font-medium">Perfil</th><th className="p-3 font-medium">Situação</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className="border-b border-linha last:border-0">
                <td className="p-3">{u.fullName}</td>
                <td className="p-3">{u.email}</td>
                <td className="p-3">{u.roles.join(", ")}</td>
                <td className="p-3">{statusLabel[u.status]}</td>
                <td className="p-3 text-right">{u.id !== me.id && <UserStatusButton userId={u.id} status={u.status} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
