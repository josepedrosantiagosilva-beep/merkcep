import type { Db } from "@/lib/db/client";

export type NotificationRow = { id: number; user_id: number; type: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };
const now = () => new Date().toISOString();

export function notify(db: Db, userId: number, n: { type: string; title: string; body?: string | null; link?: string | null }) {
  db.$client.prepare("INSERT INTO notifications (user_id,type,title,body,link,created_at) VALUES (?,?,?,?,?,?)")
    .run(userId, n.type, n.title, n.body ?? null, n.link ?? null, now());
}

/** Evita enxurrada: se já existe um aviso não lido do mesmo tipo e link, não cria outro. */
export function notifyOnce(db: Db, userId: number, n: { type: string; title: string; body?: string | null; link: string }) {
  const exists = db.$client.prepare("SELECT 1 FROM notifications WHERE user_id=? AND type=? AND link=? AND read_at IS NULL").get(userId, n.type, n.link);
  if (!exists) notify(db, userId, n);
}

export const listNotifications = (db: Db, userId: number, limit = 50) =>
  db.$client.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT ?").all(userId, limit) as NotificationRow[];

export const unreadNotificationCount = (db: Db, userId: number) =>
  (db.$client.prepare("SELECT count(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL").get(userId) as { n: number }).n;

export const markAllRead = (db: Db, userId: number) =>
  db.$client.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL").run(now(), userId).changes;

/** Só marca avisos do próprio usuário. */
export const markOneRead = (db: Db, userId: number, id: number) =>
  db.$client.prepare("UPDATE notifications SET read_at=? WHERE id=? AND user_id=? AND read_at IS NULL").run(now(), id, userId).changes;

export const markReadByLink = (db: Db, userId: number, link: string) =>
  db.$client.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND link=? AND read_at IS NULL").run(now(), userId, link).changes;
