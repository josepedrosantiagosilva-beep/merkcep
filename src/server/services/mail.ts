export type Mail = { to: string; subject: string; text: string };

/** Adapter de e-mail. Em desenvolvimento escreve no console; substitua por SMTP/API em produção. */
export const outbox: Mail[] = [];

export async function sendMail(mail: Mail): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    outbox.push(mail);
    return;
  }
  console.log(`[mail] para=${mail.to} assunto="${mail.subject}"\n${mail.text}`);
}
