import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { formatBRL } from "@/lib/money";
import { AppError, forbidden } from "../errors";
import * as repo from "../repositories/negotiations";
import type { NegStatus, NegotiationDetail } from "../repositories/negotiations";
import { getStoreByOwner, getStoreById } from "../repositories/catalog";
import { getPublicProduct } from "../repositories/search";
import { markReadByLink, notify } from "../repositories/notifications";
import { findConversation } from "../repositories/chat";
import { audit } from "../repositories/security-logs";
import { ensureConversation, postSystemMessage } from "./chat";
import { requirePermission } from "./rbac";
import type { Ctx, SessionUser } from "./auth";

/** Proposta mínima: metade do preço anunciado (evita propostas-lixo e desvalorização artificial). */
export const MIN_OFFER_RATIO = 0.5;
/** Prazo para a outra parte responder a cada proposta. */
export const PROPOSAL_TTL_HOURS = 48;
/** Validade da condição aceita para concluir a compra. */
export const DEAL_TTL_HOURS = 48;
/** Total de propostas (cliente + vendedor) por negociação. */
export const MAX_PROPOSALS = 6;
export const MAX_QUANTITY = 20;

export type Side = "customer" | "seller";
export type Action = "accept" | "reject" | "counter" | "cancel";

const addHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
export const minOfferCents = (listCents: number) => Math.ceil(listCents * MIN_OFFER_RATIO);
const msg = z.string().trim().max(500, "A mensagem pode ter no máximo 500 caracteres.").optional().nullable().transform((v) => v || null);

const createSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima: 1.").max(MAX_QUANTITY, `Quantidade máxima por proposta: ${MAX_QUANTITY}.`).default(1),
  unitPriceCents: z.number().int("O valor deve estar em centavos inteiros.").min(1, "Informe o valor que você quer pagar."),
  message: msg,
});

const respondSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept") }),
  z.object({ action: z.literal("reject") }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("counter"), unitPriceCents: z.number().int("O valor deve estar em centavos inteiros.").min(1, "Informe o valor da contraproposta."), message: msg }),
]);

/** Quem pode fazer o quê, em cada estado. É a única definição dos turnos. */
export function allowedActions(status: NegStatus, side: Side): Action[] {
  if (status === "pending") return side === "seller" ? ["accept", "reject", "counter"] : ["cancel"];
  if (status === "countered") return side === "customer" ? ["accept", "reject", "counter"] : ["cancel"];
  return [];
}

export function sideOf(n: Pick<NegotiationDetail, "customer_user_id" | "store_owner_user_id">, user: SessionUser): Side | null {
  if (n.customer_user_id === user.id) return "customer";
  if (n.store_owner_user_id === user.id) return "seller";
  return null;
}

const getConversationIdFor = (db: Db, productId: number, customerId: number) => findConversation(db, productId, customerId)?.id ?? null;
const link = (id: number) => `/negociacoes/${id}`;
const brl = formatBRL;

// ---------- expiração (preguiçosa: roda antes de cada leitura e ação) ----------

function afterExpire(db: Db, n: repo.NegotiationRow, why: string) {
  const store = getStoreById(db, n.store_id)!;
  const p = db.$client.prepare("SELECT title FROM products WHERE id = ?").get(n.product_id) as { title: string } | undefined;
  repo.insertEvent(db, n.id, null, "expired", { reason: why });
  for (const uid of [n.customer_user_id, store.owner_user_id])
    notify(db, uid, { type: "negotiation", title: "Negociação expirada", body: `${p?.title ?? "Produto"}: ${why}.`, link: link(n.id) });
  const convId = getConversationIdFor(db, n.product_id, n.customer_user_id);
  if (convId) postSystemMessage(db, convId, n.customer_user_id, `Negociação expirada: ${why}.`);
}

export function expireDue(db: Db) {
  const open = repo.dueOpen(db);
  const deals = repo.dueDeals(db);
  if (!open.length && !deals.length) return;
  db.$client.transaction(() => {
    for (const n of open) if (repo.markExpired(db, n.id, "open")) afterExpire(db, n, "ninguém respondeu a tempo");
    for (const n of deals) if (repo.markExpired(db, n.id, "deal")) afterExpire(db, n, "a condição aceita não foi usada no prazo");
  })();
}

// ---------- criar proposta ----------

export function createNegotiation(db: Db, user: SessionUser, input: unknown, ctx: Ctx = {}) {
  requirePermission(user, "negotiations:create");
  const d = createSchema.parse(input);
  expireDue(db);
  const p = getPublicProduct(db, d.productId);
  if (!p) throw new AppError(404, "not_found", "Produto não encontrado.");
  const store = getStoreById(db, p.store_id)!;
  if (store.owner_user_id === user.id) throw forbidden("Você não pode negociar com a sua própria loja.");
  if (p.stock < d.quantity)
    throw new AppError(422, "out_of_stock", p.stock === 0 ? "Produto indisponível no momento." : `Só há ${p.stock} em estoque.`, { quantity: "Quantidade acima do estoque." });
  if (d.unitPriceCents >= p.price_cents)
    throw new AppError(422, "validation", "O preço atual já é igual ou menor que a sua proposta.", { unitPriceCents: `Proponha um valor abaixo de ${brl(p.price_cents)} ou compre direto.` });
  const min = minOfferCents(p.price_cents);
  if (d.unitPriceCents < min)
    throw new AppError(422, "validation", "Proposta abaixo do mínimo aceito.", { unitPriceCents: `A proposta mínima para este produto é ${brl(min)} (metade do preço anunciado).` });

  try {
    return db.$client.transaction(() => {
      const id = repo.insertNegotiation(db, {
        productId: p.id, storeId: store.id, customerId: user.id, quantity: d.quantity, listPriceCents: p.price_cents,
        priceCents: d.unitPriceCents, expiresAt: addHours(PROPOSAL_TTL_HOURS),
      });
      repo.insertProposal(db, { negotiationId: id, userId: user.id, side: "customer", priceCents: d.unitPriceCents, quantity: d.quantity, message: d.message });
      repo.insertEvent(db, id, user.id, "created", { unitPriceCents: d.unitPriceCents, quantity: d.quantity, listPriceCents: p.price_cents });
      const conv = ensureConversation(db, { productId: p.id, storeId: store.id, customerId: user.id, storeOwnerId: store.owner_user_id, negotiationId: id });
      postSystemMessage(db, conv.id, user.id, `Proposta enviada: ${brl(d.unitPriceCents)} por unidade (${d.quantity} un.)${d.message ? `. Mensagem: ${d.message}` : ""}`);
      notify(db, store.owner_user_id, { type: "negotiation", title: `Nova proposta: ${brl(d.unitPriceCents)}`, body: `${p.title} (${d.quantity} un.). Responda em até ${PROPOSAL_TTL_HOURS}h.`, link: link(id) });
      audit(db, { actorUserId: user.id, action: "negotiation.create", entity: "negotiation", entityId: id, ip: ctx.ip });
      return repo.getNegotiation(db, id)!;
    })();
  } catch (e) {
    if (e instanceof Error && /UNIQUE constraint failed: negotiations\./.test(e.message))
      throw new AppError(409, "negotiation_exists", "Você já tem uma negociação em andamento (ou uma condição aceita) para este produto.");
    throw e;
  }
}

// ---------- responder ----------

/** Faixa de valores permitida numa contraproposta, ou null se não houver contraproposta possível. */
export function counterBounds(db: Db, n: NegotiationDetail, side: Side): { min: number; max: number } | null {
  if (!allowedActions(n.status, side).includes("counter")) return null;
  if (repo.countProposals(db, n.id) >= MAX_PROPOSALS) return null;
  let min: number; let max: number;
  if (side === "seller") {
    min = n.current_price_cents + 1; // acima da oferta do cliente
    max = n.product_price_cents; // até o preço de tabela atual
  } else {
    min = (repo.lastProposalBySide(db, n.id, "customer")?.unit_price_cents ?? 0) + 1; // acima da última oferta do próprio cliente
    max = n.current_price_cents - 1; // abaixo da contraproposta do vendedor
  }
  return min <= max ? { min, max } : null;
}

export function respond(db: Db, user: SessionUser, id: number, input: unknown, ctx: Ctx = {}) {
  const d = respondSchema.parse(input);
  expireDue(db);
  const n = Number.isInteger(id) ? repo.getNegotiationDetail(db, id) : undefined;
  const side = n ? sideOf(n, user) : null;
  if (!n || !side) throw new AppError(404, "not_found", "Negociação não encontrada.");
  if (side === "seller") requirePermission(user, "negotiations:respond");

  const allowed = allowedActions(n.status, side);
  if (!allowed.includes(d.action)) {
    if (!["pending", "countered"].includes(n.status))
      throw new AppError(409, "closed", "Esta negociação já foi encerrada.");
    throw new AppError(409, "not_your_turn", "Agora é a vez da outra parte responder.");
  }

  const otherUserId = side === "seller" ? n.customer_user_id : n.store_owner_user_id;
  const who = side === "seller" ? n.store_name : n.customer_name;
  const expect = { status: n.status, priceCents: n.current_price_cents };
  const conflict = () => new AppError(409, "conflict", "A negociação mudou enquanto você respondia. Atualize a página.");

  return db.$client.transaction(() => {
    const convId = getConversationIdFor(db, n.product_id, n.customer_user_id);
    const say = (t: string) => convId && postSystemMessage(db, convId, user.id, t);

    if (d.action === "accept") {
      const pub = getPublicProduct(db, n.product_id);
      if (!pub || pub.stock < n.quantity) throw new AppError(409, "unavailable", "O produto não está mais disponível nessa quantidade.");
      // Nunca fecha acima do preço de tabela de hoje: se o vendedor baixou o preço, vale o menor.
      const agreed = Math.min(n.current_price_cents, pub.price_cents);
      const ok = repo.transition(db, n.id, expect, { status: "accepted", agreed_price_cents: agreed, accepted_at: new Date().toISOString(), valid_until: addHours(DEAL_TTL_HOURS) });
      if (!ok) throw conflict();
      repo.insertEvent(db, n.id, user.id, "accepted", { agreedPriceCents: agreed, offeredPriceCents: n.current_price_cents });
      say(`Condição aceita por ${who}: ${brl(agreed)} por unidade (${n.quantity} un.). Válida por ${DEAL_TTL_HOURS}h.`);
      notify(db, otherUserId, { type: "negotiation", title: "Proposta aceita!", body: `${n.product_title}: ${brl(agreed)} por unidade. Válida por ${DEAL_TTL_HOURS}h.`, link: link(n.id) });
    } else if (d.action === "reject" || d.action === "cancel") {
      const to = d.action === "reject" ? "rejected" : "cancelled";
      if (!repo.transition(db, n.id, expect, { status: to })) throw conflict();
      repo.insertEvent(db, n.id, user.id, to);
      say(d.action === "reject" ? `${who} recusou a proposta.` : `${who} encerrou a negociação.`);
      notify(db, otherUserId, { type: "negotiation", title: d.action === "reject" ? "Proposta recusada" : "Negociação cancelada", body: n.product_title, link: link(n.id) });
    } else {
      const b = counterBounds(db, n, side);
      if (!b) {
        const rounds = repo.countProposals(db, n.id) >= MAX_PROPOSALS;
        throw new AppError(422, "no_counter", rounds ? "Limite de rodadas atingido. Aceite ou recuse a proposta." : "Não há valor possível para uma contraproposta.");
      }
      if (d.unitPriceCents < b.min || d.unitPriceCents > b.max)
        throw new AppError(422, "validation", "Valor fora da faixa permitida.", { unitPriceCents: `Informe um valor entre ${brl(b.min)} e ${brl(b.max)}.` });
      const next: NegStatus = side === "seller" ? "countered" : "pending";
      const ok = repo.transition(db, n.id, expect, { status: next, current_price_cents: d.unitPriceCents, round: n.round + 1, expires_at: addHours(PROPOSAL_TTL_HOURS) });
      if (!ok) throw conflict();
      repo.insertProposal(db, { negotiationId: n.id, userId: user.id, side, priceCents: d.unitPriceCents, quantity: n.quantity, message: d.message });
      repo.insertEvent(db, n.id, user.id, side === "seller" ? "countered" : "customer_countered", { unitPriceCents: d.unitPriceCents });
      say(`${side === "seller" ? "Contraproposta de" : "Nova proposta de"} ${who}: ${brl(d.unitPriceCents)} por unidade${d.message ? `. Mensagem: ${d.message}` : ""}`);
      notify(db, otherUserId, {
        type: "negotiation", title: side === "seller" ? `Contraproposta: ${brl(d.unitPriceCents)}` : `Nova proposta do cliente: ${brl(d.unitPriceCents)}`,
        body: `${n.product_title}. Responda em até ${PROPOSAL_TTL_HOURS}h.`, link: link(n.id),
      });
    }
    audit(db, { actorUserId: user.id, action: `negotiation.${d.action}`, entity: "negotiation", entityId: n.id, ip: ctx.ip });
    return repo.getNegotiation(db, n.id)!;
  })();
}

// ---------- leitura ----------

/** Detalhe para o participante (cliente ou dono da loja). Qualquer outra pessoa recebe 404. */
export function getNegotiationFor(db: Db, user: SessionUser, id: number) {
  expireDue(db);
  const n = Number.isInteger(id) ? repo.getNegotiationDetail(db, id) : undefined;
  const side = n ? sideOf(n, user) : null;
  if (!n || !side) throw new AppError(404, "not_found", "Negociação não encontrada.");
  markReadByLink(db, user.id, link(n.id));
  return {
    negotiation: n, side,
    proposals: repo.listProposals(db, n.id), events: repo.listEvents(db, n.id),
    allowed: allowedActions(n.status, side), bounds: counterBounds(db, n, side),
    conversationId: getConversationIdFor(db, n.product_id, n.customer_user_id),
  };
}

export function myNegotiations(db: Db, user: SessionUser) {
  expireDue(db);
  const store = getStoreByOwner(db, user.id);
  return { mine: repo.listForCustomer(db, user.id), received: store ? repo.listForStore(db, store.id) : [] };
}

// ---------- uso da condição aceita (checkout, Fase 4) ----------

/**
 * Consome a condição aceita. Uso único, só pelo cliente dono, só dentro da validade.
 * Retorna o preço fechado (imutável no banco) limitado ao preço de tabela atual.
 */
export function consumeDeal(db: Db, customerId: number, negotiationId: number) {
  expireDue(db);
  return db.$client.transaction(() => {
    const n = repo.getNegotiationDetail(db, negotiationId);
    const valid = n && n.customer_user_id === customerId && n.status === "accepted" && !n.used_at && n.valid_until && n.valid_until > new Date().toISOString();
    if (!valid || !repo.markUsed(db, negotiationId))
      throw new AppError(409, "deal_invalid", "Esta condição negociada não está mais válida.");
    repo.insertEvent(db, negotiationId, customerId, "used");
    return { productId: n.product_id, quantity: n.quantity, unitPriceCents: Math.min(n.agreed_price_cents!, n.product_price_cents) };
  })();
}
