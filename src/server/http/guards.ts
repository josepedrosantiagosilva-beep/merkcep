import { redirect } from "next/navigation";
import type { Role } from "@/lib/db/schema";
import { currentUser } from "./api";
import { homeFor } from "../services/rbac";

/** Para páginas: exige login e um dos papéis. Sem login vai para /entrar; sem permissão volta à área do próprio usuário. */
export async function pageUser(...allowed: Role[]) {
  const user = await currentUser();
  if (!user) redirect("/entrar");
  if (allowed.length && !user.roles.some((r) => allowed.includes(r))) redirect(homeFor(user));
  return user;
}

/** Para páginas de login/cadastro: quem já está logado vai direto para sua área. */
export async function guestOnly() {
  const user = await currentUser();
  if (user) redirect(homeFor(user));
}
