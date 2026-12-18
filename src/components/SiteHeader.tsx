import Link from "next/link";
import { SearchBox } from "./catalog/SearchBox";
import { Logo } from "./ui/Logo";
import { LogoutButton } from "./ui/LogoutButton";
import { currentUser } from "@/server/http/api";
import { homeFor } from "@/server/services/rbac";
import { getDb } from "@/lib/db/client";
import { unreadNotificationCount } from "@/server/repositories/notifications";
import { unreadMessageCount } from "@/server/repositories/chat";
import { cartCount } from "@/server/repositories/commerce";

function Badge({ n }: { n: number }) {
  if (!n) return null;
  return <span className="num ml-1 inline-block min-w-[20px] rounded-full bg-pechincha px-1.5 text-center text-xs font-bold text-tinta" aria-label={`${n} novas`}>{n > 99 ? "99+" : n}</span>;
}

export async function SiteHeader() {
  const user = await currentUser();
  const db = user ? getDb() : null;
  const unreadMsgs = user && db ? unreadMessageCount(db, user.id) : 0;
  const unreadNotes = user && db ? unreadNotificationCount(db, user.id) : 0;
  const inCart = user && db ? cartCount(db, user.id) : 0;
  return (
    <header className="bg-noite">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3.5">
        <Link href="/" aria-label="merkCep, página inicial"><Logo light /></Link>
        <div className="order-3 w-full md:order-none md:max-w-xl"><SearchBox /></div>
        <nav className="flex flex-wrap items-center gap-1 sm:gap-2" aria-label="Conta">
          {user ? (
            <>
              <Link href="/negociacoes" className="btn min-h-[40px] px-3 text-sm text-white hover:bg-white/10">Negociações</Link>
              <Link href="/pedidos" className="btn min-h-[40px] px-3 text-sm text-white hover:bg-white/10">Pedidos</Link>
              <Link href="/carrinho" className="btn min-h-[40px] px-3 text-sm text-white hover:bg-white/10">Carrinho<Badge n={inCart} /></Link>
              <Link href="/mensagens" className="btn min-h-[40px] px-3 text-sm text-white hover:bg-white/10">Mensagens<Badge n={unreadMsgs} /></Link>
              <Link href="/notificacoes" className="btn min-h-[40px] px-3 text-sm text-white hover:bg-white/10">Avisos<Badge n={unreadNotes} /></Link>
              <Link href={homeFor(user)} className="btn min-h-[40px] px-4 text-sm text-white hover:bg-white/10">Minha área</Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/entrar" className="btn min-h-[40px] px-4 text-sm text-white hover:bg-white/10">Entrar</Link>
              <Link href="/cadastrar" className="btn-offer min-h-[40px] px-4 text-sm">Criar conta</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
