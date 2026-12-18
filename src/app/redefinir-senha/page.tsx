import Link from "next/link";
import type { Metadata } from "next";
import { ApiForm } from "@/components/ui/Form";

export const metadata: Metadata = { title: "Nova senha" };

export default async function Redefinir({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <section className="mx-auto max-w-md px-4 pt-12">
      <div className="card">
        <h1 className="text-2xl font-extrabold text-noite">Criar nova senha</h1>
        <div className="mt-6">
          {token ? (
            <ApiForm
              action="/api/v1/auth/reset"
              submitLabel="Salvar nova senha"
              extra={{ token }}
              successMessage="Senha alterada. Você já pode entrar com a nova senha."
              fields={[{ name: "password", label: "Nova senha", type: "password", autoComplete: "new-password", hint: "Mínimo de 10 caracteres." }]}
            />
          ) : (
            <p className="alert-warn">Link incompleto. Peça um novo em <Link href="/esqueci-senha" className="underline">Recuperar senha</Link>.</p>
          )}
        </div>
        <p className="mt-5 text-sm"><Link href="/entrar" className="text-cep underline">Ir para o login</Link></p>
      </div>
    </section>
  );
}
