"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type ChatMessage = { id: number; sender_user_id: number; kind: "text" | "system"; body: string; created_at: string };
type Props = { conversationId: number; meId: number; initial: ChatMessage[]; names: Record<number, string> };

const time = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" });

/** Chat com atualização a cada 5 s (somente com a aba visível). Texto sempre como texto: o React escapa o conteúdo. */
export function ChatBox({ conversationId, meId, initial, names }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastId = useRef(initial.at(-1)?.id ?? 0);
  const bottom = useRef<HTMLDivElement>(null);

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((cur) => {
      const seen = new Set(cur.map((m) => m.id));
      const add = incoming.filter((m) => !seen.has(m.id));
      return add.length ? [...cur, ...add] : cur;
    });
    lastId.current = Math.max(lastId.current, ...incoming.map((m) => m.id));
  }, []);

  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/v1/conversations/${conversationId}/messages?after=${lastId.current}`, { cache: "no-store" });
        if (res.ok) merge((await res.json()).messages);
      } catch { /* sem conexão: tenta de novo no próximo ciclo */ }
    };
    const t = setInterval(tick, 5000);
    return () => clearInterval(t);
  }, [conversationId, merge]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/v1/conversations/${conversationId}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { merge([data.message]); setText(""); } else setError(data?.error?.message ?? "Não foi possível enviar.");
    } catch {
      setError("Sem conexão com o servidor. Tente novamente.");
    }
    setBusy(false);
  }

  return (
    <div className="card flex flex-col p-0">
      <ul className="max-h-[60vh] min-h-[280px] space-y-3 overflow-y-auto p-4" aria-live="polite" aria-label="Mensagens">
        {messages.length === 0 && <li className="text-center text-sm text-azulcinza">Nenhuma mensagem ainda.</li>}
        {messages.map((m) => m.kind === "system" ? (
          <li key={m.id} className="mx-auto max-w-[90%] rounded-ctl bg-nevoa px-3 py-2 text-center text-xs text-azulcinza">{m.body}<span className="num block opacity-70">{time(m.created_at)}</span></li>
        ) : (
          <li key={m.id} className={`flex ${m.sender_user_id === meId ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-card px-3.5 py-2 ${m.sender_user_id === meId ? "bg-cep text-white" : "bg-cep-soft text-tinta"}`}>
              {m.sender_user_id !== meId && <p className="text-xs font-semibold opacity-80">{names[m.sender_user_id] ?? "Participante"}</p>}
              <p className="whitespace-pre-wrap break-words text-[15px]">{m.body}</p>
              <p className="num mt-0.5 text-right text-[11px] opacity-70">{time(m.created_at)}</p>
            </div>
          </li>
        ))}
        <div ref={bottom} />
      </ul>
      <form onSubmit={onSend} className="border-t border-linha p-3">
        {error && <p className="alert-error mb-2" role="alert">{error}</p>}
        <div className="flex gap-2">
          <label htmlFor="chat-text" className="sr-only">Mensagem</label>
          <textarea id="chat-text" value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000} placeholder="Escreva uma mensagem…" className="field py-2.5"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
          <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>Enviar</button>
        </div>
      </form>
    </div>
  );
}
