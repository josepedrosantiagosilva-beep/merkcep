import type { Db } from "@/lib/db/client";

export type ConversationRow = { id: number; product_id: number; store_id: number; customer_user_id: number; negotiation_id: number | null; created_at: string; last_message_at: string };
export type ConversationDetail = ConversationRow & { product_title: string; store_name: string; store_slug: string; store_owner_user_id: number; store_status: string; customer_name: string };
export type ConversationItem = { id: number; product_title: string; store_name: string; customer_name: string; customer_user_id: number; negotiation_id: number | null; last_message_at: string; last_body: string | null; unread: number };
export type MessageRow = { id: number; sender_user_id: number; kind: "text" | "system"; body: string; created_at: string; read_at: string | null };

const now = () => new Date().toISOString();

export const getConversation = (db: Db, id: number) =>
  db.$client.prepare("SELECT * FROM conversations WHERE id = ?").get(id) as ConversationRow | undefined;

export const getConversationDetail = (db: Db, id: number) =>
  db.$client.prepare(
    `SELECT c.*, p.title AS product_title, s.name AS store_name, s.slug AS store_slug, s.owner_user_id AS store_owner_user_id, s.status AS store_status, cp.full_name AS customer_name
     FROM conversations c JOIN products p ON p.id = c.product_id JOIN stores s ON s.id = c.store_id JOIN user_profiles cp ON cp.user_id = c.customer_user_id WHERE c.id = ?`,
  ).get(id) as ConversationDetail | undefined;

export const findConversation = (db: Db, productId: number, customerId: number) =>
  db.$client.prepare("SELECT * FROM conversations WHERE product_id = ? AND customer_user_id = ?").get(productId, customerId) as ConversationRow | undefined;

export function createConversation(db: Db, c: { productId: number; storeId: number; customerId: number; storeOwnerId: number; negotiationId?: number | null }) {
  const id = Number(db.$client.prepare("INSERT INTO conversations (product_id,store_id,customer_user_id,negotiation_id,created_at,last_message_at) VALUES (?,?,?,?,?,?)")
    .run(c.productId, c.storeId, c.customerId, c.negotiationId ?? null, now(), now()).lastInsertRowid);
  const ins = db.$client.prepare("INSERT INTO conversation_participants (conversation_id,user_id) VALUES (?,?)");
  ins.run(id, c.customerId); ins.run(id, c.storeOwnerId);
  return getConversation(db, id)!;
}

export const setConversationNegotiation = (db: Db, id: number, negotiationId: number) =>
  db.$client.prepare("UPDATE conversations SET negotiation_id = ? WHERE id = ?").run(negotiationId, id);

export const isParticipant = (db: Db, conversationId: number, userId: number) =>
  !!db.$client.prepare("SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?").get(conversationId, userId);

export const insertMessage = (db: Db, conversationId: number, senderId: number, body: string, kind: "text" | "system" = "text") => {
  const t = now();
  // Mensagens de sistema (eventos da negociação) já nascem lidas: o aviso fica por conta das notificações.
  const id = Number(db.$client.prepare("INSERT INTO messages (conversation_id,sender_user_id,kind,body,created_at,read_at) VALUES (?,?,?,?,?,?)").run(conversationId, senderId, kind, body, t, kind === "system" ? t : null).lastInsertRowid);
  db.$client.prepare("UPDATE conversations SET last_message_at = ? WHERE id = ?").run(t, conversationId);
  return id;
};

export const listMessages = (db: Db, conversationId: number, afterId = 0, limit = 200) =>
  db.$client.prepare("SELECT id,sender_user_id,kind,body,created_at,read_at FROM messages WHERE conversation_id = ? AND id > ? ORDER BY id LIMIT ?").all(conversationId, afterId, limit) as MessageRow[];

/** Marca como lidas as mensagens que o outro participante enviou. */
export const markMessagesRead = (db: Db, conversationId: number, readerId: number) =>
  db.$client.prepare("UPDATE messages SET read_at = ? WHERE conversation_id = ? AND sender_user_id <> ? AND read_at IS NULL").run(now(), conversationId, readerId).changes;

export const recentMessageCount = (db: Db, userId: number, sinceIso: string) =>
  (db.$client.prepare("SELECT count(*) AS n FROM messages WHERE sender_user_id = ? AND kind = 'text' AND created_at > ?").get(userId, sinceIso) as { n: number }).n;

export const unreadMessageCount = (db: Db, userId: number) =>
  (db.$client.prepare(
    `SELECT count(*) AS n FROM messages m JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ?
     WHERE m.sender_user_id <> ? AND m.read_at IS NULL`,
  ).get(userId, userId) as { n: number }).n;

export const listConversations = (db: Db, userId: number) =>
  db.$client.prepare(
    `SELECT c.id, p.title AS product_title, s.name AS store_name, cp.full_name AS customer_name, c.customer_user_id, c.negotiation_id, c.last_message_at,
       (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_body,
       (SELECT count(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_user_id <> ? AND m.read_at IS NULL) AS unread
     FROM conversations c
     JOIN conversation_participants part ON part.conversation_id = c.id AND part.user_id = ?
     JOIN products p ON p.id = c.product_id JOIN stores s ON s.id = c.store_id JOIN user_profiles cp ON cp.user_id = c.customer_user_id
     ORDER BY c.last_message_at DESC LIMIT 100`,
  ).all(userId, userId) as ConversationItem[];
