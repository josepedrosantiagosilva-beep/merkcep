import Link from "next/link";
import type { Metadata } from "next";
import { ApiForm } from "@/components/ui/Form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function EsqueciSenha() {
  return (
    <section className="mx-auto max-w-md px-4 pt-12">
      <div className="card">
        <h1 className="text-2xl font-extrabold text-noite">Recuperar senha</h1>
        <p className="mt-2 text-sm text-azulcinza">Informe seu e-mail e enviaremos um link para criar uma nova senha.</p>
        <div className="mt-6">
          <ApiForm action="/api/v1/auth/forgot" submitLabel="Enviar link" fields={[{ name: "email", label: "E-mail", type: "email", autoComplete: "email" }]} />
        </div>
        <p className="mt-5 text-sm"><Link href="/entrar" className="text-cep underline">Voltar para o login</Link></p>
      </div>
    </section>
  );
}
