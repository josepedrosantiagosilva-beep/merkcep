"use client";
import { useState, type ReactNode } from "react";

export type FieldDef = {
  name: string;
  label: string;
  type?: "text" | "email" | "password" | "tel" | "textarea";
  defaultValue?: string;
  autoComplete?: string;
  hint?: string;
  required?: boolean;
};

type Props = {
  action: string;
  fields: FieldDef[];
  submitLabel: string;
  extra?: Record<string, string>;
  children?: ReactNode;
  successMessage?: string;
  method?: "POST" | "PATCH";
};

/** Formulário JSON genérico: envia para a API, mostra erros por campo e redireciona quando a API pede. */
export function ApiForm({ action, fields, submitLabel, extra, children, successMessage, method = "POST" }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDone(null);
    setErrors({});
    const body: Record<string, string> = { ...extra };
    const fd = new FormData(e.currentTarget);
    for (const f of fields) {
      const v = String(fd.get(f.name) ?? "");
      if (v !== "" || method === "PATCH") body[f.name] = v;
    }
    try {
      const res = await fetch(action, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors(data?.error?.fields ?? {});
        setError(data?.error?.message ?? "Não foi possível concluir. Tente novamente.");
      } else if (data.redirect) {
        window.location.assign(data.redirect);
        return;
      } else {
        setDone(data.message ?? successMessage ?? "Pronto!");
      }
    } catch {
      setError("Sem conexão com o servidor. Verifique sua internet e tente de novo.");
    }
    setBusy(false);
  }


  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {done && <p className="alert-ok" role="status">{done}</p>}
      {error && <p className="alert-error" role="alert">{error}</p>}
      {fields.map((f) => (
        <div key={f.name}>
          <label htmlFor={f.name} className="mb-1.5 block text-sm font-medium text-tinta">{f.label}</label>
          {f.type === "textarea" ? (
            <textarea id={f.name} name={f.name} rows={4} defaultValue={f.defaultValue} required={f.required ?? true} aria-invalid={errors[f.name] ? true : undefined} className="field py-2.5" />
          ) : (
            <input
              id={f.name}
              name={f.name}
              type={f.type ?? "text"}
              defaultValue={f.defaultValue}
              autoComplete={f.autoComplete}
              required={f.required ?? true}
              aria-invalid={errors[f.name] ? true : undefined}
              aria-describedby={errors[f.name] ? `${f.name}-err` : f.hint ? `${f.name}-hint` : undefined}
              className="field"
            />
          )}
          {errors[f.name] ? (
            <p id={`${f.name}-err`} className="mt-1 text-sm text-erro">{errors[f.name]}</p>
          ) : f.hint ? (
            <p id={`${f.name}-hint`} className="mt-1 text-sm text-azulcinza">{f.hint}</p>
          ) : null}
        </div>
      ))}
      {children}
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy ? "Enviando…" : submitLabel}
      </button>
    </form>
  );
}
