import Link from "next/link";
import type { Metadata } from "next";
import { ApiForm } from "@/components/ui/Form";
import { guestOnly } from "@/server/http/guards";

export const metadata: Metadata = { title: "Entrar" };

export default async function Entrar() {
  await guestOnly();
  return (
    <section className="mx-auto max-w-md px-4 pt-12">
      <div className="card">
        <h1 className="text-2xl font-extrabold text-noite">Entrar na merkCep</h1>
        <div className="mt-6">
          <ApiForm
            action="/api/v1/auth/login"
            submitLabel="Entrar"
            fields={[
              { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
              { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
            ]}
          />
        </div>
        <div className="mt-5 flex justify-between text-sm">
          <Link href="/esqueci-senha" className="text-cep underline">Esqueci minha senha</Link>
          <Link href="/cadastrar" className="text-cep underline">Criar conta</Link>
        </div>
      </div>
    </section>
  );
}
