-- Fase 3: histórico de preços das ofertas, negociação (pechincha), chat e notificações.
-- Valores monetários em centavos (INTEGER). Datas em ISO 8601 UTC.

-- ---------- histórico de preços (cada produto de uma loja é uma oferta) ----------
CREATE TABLE offer_price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  shipping_cents INTEGER NOT NULL CHECK (shipping_cents >= 0),
  changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_offer_price_history_product ON offer_price_history(product_id, id);

INSERT INTO offer_price_history (product_id, price_cents, shipping_cents, changed_at)
  SELECT id, price_cents, shipping_cents, created_at FROM products;

CREATE TRIGGER trg_products_price_history_ins AFTER INSERT ON products
BEGIN
  INSERT INTO offer_price_history (product_id, price_cents, shipping_cents) VALUES (NEW.id, NEW.price_cents, NEW.shipping_cents);
END;

CREATE TRIGGER trg_products_price_history_upd AFTER UPDATE OF price_cents, shipping_cents ON products
WHEN OLD.price_cents <> NEW.price_cents OR OLD.shipping_cents <> NEW.shipping_cents
BEGIN
  INSERT INTO offer_price_history (product_id, price_cents, shipping_cents) VALUES (NEW.id, NEW.price_cents, NEW.shipping_cents);
END;

-- ---------- negociação ----------
-- pending    = aguardando resposta do vendedor
-- countered  = contraproposta do vendedor, aguardando o cliente
-- accepted   = condição comercial válida até valid_until (uso único: used_at)
CREATE TABLE negotiations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  list_price_cents INTEGER NOT NULL CHECK (list_price_cents > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','countered','expired','cancelled')),
  current_price_cents INTEGER NOT NULL CHECK (current_price_cents > 0),
  round INTEGER NOT NULL DEFAULT 1 CHECK (round >= 1),
  expires_at TEXT NOT NULL,
  agreed_price_cents INTEGER CHECK (agreed_price_cents IS NULL OR agreed_price_cents > 0),
  accepted_at TEXT,
  valid_until TEXT,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK ((agreed_price_cents IS NULL) = (accepted_at IS NULL)),
  CHECK ((accepted_at IS NULL) = (valid_until IS NULL)),
  CHECK (status <> 'accepted' OR accepted_at IS NOT NULL),
  CHECK (used_at IS NULL OR accepted_at IS NOT NULL)
);
CREATE INDEX idx_negotiations_customer ON negotiations(customer_user_id, status, updated_at);
CREATE INDEX idx_negotiations_store ON negotiations(store_id, status, updated_at);
CREATE INDEX idx_negotiations_product ON negotiations(product_id);
CREATE INDEX idx_negotiations_expiry ON negotiations(expires_at) WHERE status IN ('pending','countered');
-- Uma negociação "viva" por cliente e produto: em andamento, ou aceita e ainda não usada.
CREATE UNIQUE INDEX uq_negotiations_live ON negotiations(customer_user_id, product_id)
  WHERE status IN ('pending','countered') OR (status = 'accepted' AND used_at IS NULL);

-- Estados finais não voltam atrás.
CREATE TRIGGER trg_negotiations_final_status BEFORE UPDATE OF status ON negotiations
WHEN (OLD.status IN ('rejected','cancelled','expired') AND NEW.status <> OLD.status)
  OR (OLD.status = 'accepted' AND NEW.status NOT IN ('accepted','expired'))
BEGIN
  SELECT RAISE(ABORT, 'estado final da negociação não pode ser alterado');
END;

-- Depois de aceita, o valor negociado e as partes não podem mais mudar (nem por bug, nem por SQL direto).
CREATE TRIGGER trg_negotiations_deal_immutable BEFORE UPDATE ON negotiations
WHEN OLD.accepted_at IS NOT NULL AND (
     NEW.agreed_price_cents IS NOT OLD.agreed_price_cents
  OR NEW.accepted_at IS NOT OLD.accepted_at
  OR NEW.valid_until IS NOT OLD.valid_until
  OR NEW.quantity <> OLD.quantity
  OR NEW.product_id <> OLD.product_id
  OR NEW.store_id <> OLD.store_id
  OR NEW.customer_user_id <> OLD.customer_user_id
  OR (OLD.used_at IS NOT NULL AND NEW.used_at IS NOT OLD.used_at))
BEGIN
  SELECT RAISE(ABORT, 'condição comercial aceita não pode ser alterada');
END;

CREATE TABLE negotiation_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  negotiation_id INTEGER NOT NULL REFERENCES negotiations(id) ON DELETE CASCADE,
  author_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_side TEXT NOT NULL CHECK (author_side IN ('customer','seller')),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  message TEXT CHECK (message IS NULL OR length(message) <= 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_negotiation_proposals_neg ON negotiation_proposals(negotiation_id, id);

-- Propostas são histórico: nunca editadas.
CREATE TRIGGER trg_negotiation_proposals_immutable BEFORE UPDATE ON negotiation_proposals
BEGIN
  SELECT RAISE(ABORT, 'propostas não podem ser editadas');
END;

CREATE TABLE negotiation_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  negotiation_id INTEGER NOT NULL REFERENCES negotiations(id) ON DELETE CASCADE,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_negotiation_events_neg ON negotiation_events(negotiation_id, id);

-- ---------- chat ----------
CREATE TABLE conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  negotiation_id INTEGER REFERENCES negotiations(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_message_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (product_id, customer_user_id)
);
CREATE INDEX idx_conversations_customer ON conversations(customer_user_id, last_message_at);
CREATE INDEX idx_conversations_store ON conversations(store_id, last_message_at);

-- Quem pode ler e escrever: somente os participantes listados aqui.
CREATE TABLE conversation_participants (
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX idx_conversation_participants_user ON conversation_participants(user_id);

CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text','system')),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  read_at TEXT
);
CREATE INDEX idx_messages_conversation ON messages(conversation_id, id);
CREATE INDEX idx_messages_unread ON messages(conversation_id, sender_user_id) WHERE read_at IS NULL;
CREATE INDEX idx_messages_rate ON messages(sender_user_id, created_at);

-- ---------- notificações ----------
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_notifications_user ON notifications(user_id, id);
CREATE INDEX idx_notifications_unread ON notifications(user_id) WHERE read_at IS NULL;
