import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { pageUser } from "@/server/http/guards";
import { getStoreByOwner, listStoreProducts, sellerStats } from "@/server/repositories/catalog";
import { sellerNegotiationStats } from "@/server/repositories/negotiations";
import { expireDue } from "@/server/services/negotiation";
import { sellerSales } from "@/server/services/dashboards";
import { formatBRL as brl } from "@/lib/money";
import { ApiForm } from "@/components/ui/Form";
import { MediaUpload } from "@/components/seller/MediaUpload";
import { ProductStatusButtons } from "@/components/seller/ProductStatusButtons";

export const metadata: Metadata = { title: "Painel do vendedor" };
export const dynamic = "force-dynamic";
const storeLabel = { pending: "Aguardando aprovação", approved: "Aprovada", blocked: "Bloqueada" } as const;
const prodLabel = { active: "Ativo", inactive: "Inativo", blocked: "Bloqueado", archived: "Excluído" } as const;

export default async function Vendedor() {
  const user = await pageUser("vendedor");
  const db = getDb();
  const store = getStoreByOwner(db, user.id);
  const fields = (s?: typeof store) => [
    { name: "name", label: "Nome da loja", defaultValue: s?.name },
    { name: "description", label: "Descrição comercial", type: "textarea" as const, required: false, defaultValue: s?.description ?? "" },
    { name: "city", label: "Cidade", required: false, defaultValue: s?.city ?? "" },
    { name: "uf", label: "UF", required: false, defaultValue: s?.uf ?? "", hint: "Sigla do estado, ex.: CE" },
  ];
  if (!store) {
    return (
      <section className="mx-auto max-w-xl px-4 pt-10">
        <h1 className="text-3xl font-extrabold text-noite">Crie sua loja</h1>
        <p className="mt-1 text-azulcinza">Depois de criada, sua loja passa por uma aprovação rápida antes de aparecer ao público.</p>
        <div className="card mt-6"><ApiForm action="/api/v1/stores/me" fields={fields()} submitLabel="Criar loja" /></div>
      </section>
    );
  }
  expireDue(db);
  const stats = sellerStats(db, store.id);
  const neg = sellerNegotiationStats(db, store.id);
  const conversion = neg.received > 0 ? Math.round((neg.accepted / neg.received) * 100) : null;
  const products = listStoreProducts(db, store.id);
  const sales = sellerSales(db, store.id);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-extrabold text-noite">{store.name}</h1>
          <p className="text-sm text-azulcinza">Situação: <strong>{storeLabel[store.status]}</strong>{store.status === "approved" && <> · <Link className="text-cep underline" href={`/loja/${store.slug}`}>ver loja pública</Link></>}</p></div>
        {store.status !== "blocked" && <Link href="/vendedor/produtos/novo" className="btn-primary">Novo produto</Link>}
      </div>
      {store.status === "pending" && <p className="alert-warn mt-4">Sua loja está em análise. Você já pode cadastrar produtos; eles ficam visíveis ao público depois da aprovação.</p>}
      {store.status === "blocked" && <p className="alert-error mt-4">Sua loja está bloqueada. Entre em contato com o suporte da merkCep.</p>}
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[["Produtos", stats.total], ["Ativos", stats.active], ["Sem estoque", stats.out_of_stock]].map(([l, n]) => (
          <div key={l} className="card"><p className="text-sm text-azulcinza">{l}</p><p className="num font-display text-3xl font-extrabold text-noite">{n}</p></div>))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        {([["Propostas recebidas", neg.received, "/negociacoes"], ["Negociações abertas", neg.open, "/negociacoes"], ["Aguardando sua resposta", neg.awaiting_reply, "/negociacoes"], ["Conversão de propostas", conversion === null ? "—" : `${conversion}%`, "/negociacoes"]] as const).map(([l, n, href]) => (
          <Link key={l} href={href} className="card block hover:shadow-md"><p className="text-sm text-azulcinza">{l}</p><p className="num font-display text-3xl font-extrabold text-noite">{n}</p></Link>))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        {([["Vendas (pedidos pagos)", sales.orders, "/vendedor/pedidos"], ["Faturamento", brl(sales.revenue_cents), "/vendedor/pedidos"], ["Pedidos a enviar", sales.to_ship, "/vendedor/pedidos"], ["Avaliação da loja", sales.rating_avg == null ? "—" : `${sales.rating_avg.toFixed(1).replace(".", ",")} ★ (${sales.rating_count})`, `/loja/${store.slug}`]] as const).map(([l, n, href]) => (
          <Link key={l} href={href} className="card block hover:shadow-md"><p className="text-sm text-azulcinza">{l}</p><p className="num font-display text-2xl font-extrabold text-noite">{n}</p></Link>))}
      </div>
      <p className="mt-3 text-sm"><Link href="/vendedor/pedidos" className="font-semibold text-cep underline">Ver todos os pedidos</Link>{sales.pending_payment > 0 && <span className="text-azulcinza"> · {sales.pending_payment} aguardando pagamento do cliente</span>}</p>
      <h2 className="mt-10 text-xl font-bold text-noite">Produtos</h2>
      {products.length === 0 ? <p className="mt-3 text-azulcinza">Você ainda não cadastrou produtos.</p> : (
        <div className="mt-3 overflow-x-auto rounded-card border border-linha bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-linha text-azulcinza"><tr><th className="p-3 font-medium">Produto</th><th className="p-3 font-medium">Preço</th><th className="p-3 font-medium">Estoque</th><th className="p-3 font-medium">Situação</th><th className="p-3" /></tr></thead>
            <tbody>{products.map((p) => (
              <tr key={p.id} className="border-b border-linha last:border-0">
                <td className="p-3"><Link href={`/vendedor/produtos/${p.id}`} className="font-medium text-cep hover:underline">{p.title}</Link></td>
                <td className="num p-3">{formatBRL(p.price_cents)}</td>
                <td className={`num p-3 ${p.stock === 0 ? "font-semibold text-erro" : ""}`}>{p.stock}</td>
                <td className="p-3">{prodLabel[p.status]}</td>
                <td className="p-3 text-right"><ProductStatusButtons id={p.id} status={p.status} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {store.status !== "blocked" && (
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <div className="card"><h2 className="text-lg font-bold text-noite">Dados da loja</h2>
            <div className="mt-4"><ApiForm action="/api/v1/stores/me" method="PATCH" fields={fields(store)} submitLabel="Salvar" /></div></div>
          <div className="card space-y-4"><h2 className="text-lg font-bold text-noite">Identidade visual</h2>
            <MediaUpload kind="logo" label="Enviar logotipo" /><MediaUpload kind="cover" label="Enviar imagem de capa" /></div>
        </div>
      )}
    </section>
  );
}
