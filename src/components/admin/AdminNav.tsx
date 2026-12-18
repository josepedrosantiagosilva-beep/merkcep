import Link from "next/link";

const ITEMS = [["/admin", "Visão geral"], ["/admin/operacao", "Pedidos e negociações"], ["/admin/moderacao", "Moderação"], ["/admin/auditoria", "Auditoria"], ["/admin/configuracoes", "Configurações"]] as const;
export function AdminNav({ current }: { current: string }) {
  return (
    <nav aria-label="Administração" className="mt-4 flex flex-wrap gap-2">
      {ITEMS.map(([href, label]) => <Link key={href} href={href} aria-current={href === current ? "page" : undefined} className={`btn min-h-[40px] px-4 text-sm ${href === current ? "bg-noite text-white" : "border border-linha bg-white hover:bg-cep-soft"}`}>{label}</Link>)}
    </nav>
  );
}
