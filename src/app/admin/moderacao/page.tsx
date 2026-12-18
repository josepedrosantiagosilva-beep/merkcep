import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { formatDateTime } from "@/lib/dates";
import { pageUser } from "@/server/http/guards";
import { listReports, recentReviews } from "@/server/repositories/community";
import { AdminNav } from "@/components/admin/AdminNav";
import { ReportActions, ReviewVisibility } from "@/components/admin/AdminActions";

export const metadata: Metadata = { title: "Admin · Moderação" };
export const dynamic = "force-dynamic";
const TYPE = { product: "Produto", store: "Loja", review: "Avaliação" } as const;
const ST: Record<string, string> = { open: "Aberta", resolved: "Resolvida", dismissed: "Descartada" };

export default async function Moderacao() {
  await pageUser("admin");
  const db = getDb();
  const reports = listReports(db);
  const reviews = recentReviews(db);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Moderação</h1>
      <AdminNav current="/admin/moderacao" />
      <h2 className="mt-8 text-xl font-bold text-noite">Denúncias</h2>
      {reports.length === 0 ? <p className="card mt-3 text-azulcinza">Nenhuma denúncia registrada.</p> : (
        <ul className="mt-3 space-y-3">{reports.map((r) => (
          <li key={r.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 text-sm"><p><strong>{TYPE[r.target_type]}</strong>: {r.target_label ?? "(item removido)"} <span className="text-azulcinza">· {ST[r.status]} · {formatDateTime(r.created_at)}</span></p>
                <p className="mt-1">“{r.reason}” <span className="text-azulcinza">— {r.reporter_name}</span></p>
                {r.resolution_note && <p className="mt-1 text-azulcinza">Nota: {r.resolution_note}</p>}</div>
              {r.status === "open" && <ReportActions id={r.id} type={r.target_type} />}
            </div>
          </li>))}</ul>)}
      <h2 className="mt-10 text-xl font-bold text-noite">Avaliações recentes</h2>
      <div className="mt-3 overflow-x-auto rounded-card border border-linha bg-white">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-linha text-azulcinza"><tr><th className="p-3 font-medium">Produto / Loja</th><th className="p-3 font-medium">Notas</th><th className="p-3 font-medium">Comentário</th><th className="p-3 font-medium">Situação</th><th className="p-3" /></tr></thead>
          <tbody>{reviews.length === 0 && <tr><td colSpan={5} className="p-3 text-azulcinza">Nenhuma avaliação ainda.</td></tr>}
            {reviews.map((r) => <tr key={r.id} className="border-b border-linha last:border-0 align-top"><td className="p-3">{r.product_title ?? "(produto removido)"}<br /><span className="text-azulcinza">{r.store_name}</span></td>
              <td className="num p-3">Produto {r.product_rating}★<br />Loja {r.store_rating}★</td><td className="p-3">{r.comment ?? "—"}<br /><span className="text-xs text-azulcinza">{r.author} · {formatDateTime(r.created_at)}</span></td>
              <td className="p-3">{r.status === "published" ? "Publicada" : "Oculta"}</td><td className="p-3 text-right"><ReviewVisibility id={r.id} status={r.status} /></td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
