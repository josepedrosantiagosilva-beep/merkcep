import Link from "next/link";
import type { Metadata } from "next";
import { ApiForm } from "@/components/ui/Form";
import { guestOnly } from "@/server/http/guards";

export const metadata: Metadata = { title: "Criar conta" };

export default async function Cadastrar({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  await guestOnly();
  const { tipo } = await searchParams;
  const seller = tipo === "vendedor";
  return (
    <section className="mx-auto max-w-md px-4 pt-12">
      <div className="card">
        <h1 className="text-2xl font-extrabold text-noite">{seller ? "Criar conta de vendedor" : "Criar conta"}</h1>
        <p className="mt-2 text-sm text-azulcinza">
          {seller ? "Depois do cadastro você configura sua loja, que passa por aprovação." : "Para comparar preços, negociar e acompanhar seus pedidos."}
        </p>
        <div className="mt-6">
          <ApiForm
            action="/api/v1/auth/register"
            submitLabel="Criar conta"
            extra={{ accountType: seller ? "vendedor" : "cliente" }}
            fields={[
              { name: "fullName", label: "Nome completo", autoComplete: "name" },
              { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
              { name: "phone", label: "Telefone (opcional)", type: "tel", autoComplete: "tel", required: false },
              { name: "password", label: "Senha", type: "password", autoComplete: "new-password", hint: "Mínimo de 10 caracteres." },
            ]}
          />
        </div>
        <p className="mt-5 text-sm text-azulcinza">
          Já tem conta? <Link href="/entrar" className="text-cep underline">Entrar</Link>
          {" · "}
          <Link href={seller ? "/cadastrar" : "/cadastrar?tipo=vendedor"} className="text-cep underline">
            {seller ? "Sou cliente" : "Quero vender"}
          </Link>
        </p>
      </div>
    </section>
  );
}
