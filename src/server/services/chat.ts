import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { AppError, forbidden } from "../errors";
import * as repo from "../repositories/chat";
import { getStoreById } from "../repositories/catalog";
import { getPublicProduct } from "../repositories/search";
import { markReadByLink, notifyOnce } from "../repositories/notifications";
import type { SessionUser } from "./auth";

export const MESSAGES_PER_MINUTE = 20;
const body = z.string().trim().min(1, "Escreva uma mensagem.").max(2000, "A mensagem pode ter no máximo 2000 caracteres.");
const startSchema = z.object({ productId: z.coerce.number().int().positive(), message: body });
const sendSchema = z.object({ body });

const notFound = () => new AppError(404, "not_found", "Conversa não encontrada.");

/** Participante ou 404: quem não participa nem descobre que a conversa existe. */
export function requireConversation(db: Db, user: SessionUser, id: number) {
  const c = Number.isInteger(id) ? repo.getConversationDetail(db, id) : undefined;
  if (!c || !repo.isParticipant(db, id, user.id)) throw notFound();
  return c;
}

/** Cria (ou reaproveita) a conversa cliente × loja sobre um produto. Usada pelo chat e pela negociação. */
export function ensureConversation(db: Db, c: { productId: number; storeId: number; customerId: number; storeOwnerId: number; negotiationId?: number | null }) {
  const found = repo.findConversation(db, c.productId, c.customerId);
  if (found) {
    if (c.negotiationId) repo.setConversationNegotiation(db, found.id, c.negotiationId);
    return found;
  }
  return repo.createConversation(db, c);
}

/** Registra um evento da negociação na conversa (já nasce lido; o aviso vai por notificação). */
export function postSystemMessage(db: Db, conversationId: number, actorUserId: number, text: string) {
  repo.insertMessage(db, conversationId, actorUserId, text.slice(0, 2000), "system");
}

function assertRate(db: Db, userId: number) {
  const since = new Date(Date.now() - 60_000).toISOString();
  if (repo.recentMessageCount(db, userId, since) >= MESSAGES_PER_MINUTE)
    throw new AppError(429, "rate_limited", "Você está enviando mensagens rápido demais. Aguarde um instante.");
}

function deliver(db: Db, user: SessionUser, conv: repo.ConversationDetail, text: string) {
  if (conv.store_status === "blocked") throw new AppError(403, "store_blocked", "Esta loja está indisponível no momento.");
  assertRate(db, user.id);
  const id = repo.insertMessage(db, conv.id, user.id, text);
  const to = user.id === conv.customer_user_id ? conv.store_owner_user_id : conv.customer_user_id;
  notifyOnce(db, to, { type: "message", title: `Nova mensagem de ${user.fullName}`, body: conv.product_title, link: `/mensagens/${conv.id}` });
  return id;
}

/** Cliente inicia conversa com a loja a partir da página do produto. */
export function startConversation(db: Db, user: SessionUser, input: unknown) {
  const d = startSchema.parse(input);
  const p = getPublicProduct(db, d.productId);
  if (!p) throw new AppError(404, "not_found", "Produto não encontrado.");
  const store = getStoreById(db, p.store_id)!;
  if (store.owner_user_id === user.id) throw forbidden("Você não pode conversar com a sua própria loja.");
  return db.$client.transaction(() => {
    const c = ensureConversation(db, { productId: p.id, storeId: store.id, customerId: user.id, storeOwnerId: store.owner_user_id });
    deliver(db, user, repo.getConversationDetail(db, c.id)!, d.message);
    return c;
  })();
}

export function sendMessage(db: Db, user: SessionUser, conversationId: number, input: unknown) {
  const d = sendSchema.parse(input);
  const conv = requireConversation(db, user, conversationId);
  const id = db.$client.transaction(() => deliver(db, user, conv, d.body))();
  return repo.listMessages(db, conversationId, id - 1, 1)[0];
}

/** Lê mensagens (a partir de `after`), marca as do outro lado como lidas e baixa avisos da conversa. */
export function readMessages(db: Db, user: SessionUser, conversationId: number, after = 0) {
  const conv = requireConversation(db, user, conversationId);
  repo.markMessagesRead(db, conversationId, user.id);
  markReadByLink(db, user.id, `/mensagens/${conversationId}`);
  return { conversation: conv, messages: repo.listMessages(db, conversationId, after) };
}

export const myConversations = (db: Db, user: SessionUser) => repo.listConversations(db, user.id);
