import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { pageUser } from "@/server/http/guards";
import { getSettings } from "@/server/services/dashboards";
import { isSandbox, providerName } from "@/server/services/payments";
import { AdminNav } from "@/components/admin/AdminNav";
import { ApiForm } from "@/components/ui/Form";

export const metadata: Metadata = { title: "Admin · Configurações" };
export const dynamic = "force-dynamic";

export default async function Configuracoes() {
  await pageUser("admin");
  const s = getSettings(getDb());
  return (
    <section className="mx-auto max-w-2xl px-4 pt-10">
      <h1 className="text-3xl font-extrabold text-noite">Configurações da plataforma</h1>
      <AdminNav current="/admin/configuracoes" />
      {isSandbox() && <p className="alert-warn mt-4">Pagamentos em modo <strong>sandbox</strong> (teste): nenhum dinheiro real é movimentado. Configure <code>PAYMENT_PROVIDER</code> e o webhook antes de operar de verdade.</p>}
      <p className="mt-4 text-sm text-azulcinza">Provedor de pagamento: <strong>{providerName()}</strong></p>
      <div className="card mt-4">
        <ApiForm method="PATCH" action="/api/v1/admin/settings" submitLabel="Salvar" successMessage="Configurações salvas." fields={[
          { name: "commissionPercent", label: "Comissão sobre produtos (%)", defaultValue: String(s.commissionBps / 100), hint: "De 0 a 30. Vale só para pedidos novos." },
          { name: "paymentWindowHours", label: "Prazo para pagar (horas)", defaultValue: String(s.paymentWindowHours), hint: "Depois disso o pedido é cancelado e o estoque volta." },
        ]} />
      </div>
    </section>
  );
}
