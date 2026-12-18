-- Fase 4 e 5: carrinho, pedidos, pagamentos, entregas, avaliações, favoritos, denúncias e configurações.
-- Valores monetários em centavos (INTEGER). Datas em ISO 8601 UTC. Nenhum dado de cartão é armazenado.

CREATE TABLE carts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  -- preenchido quando o item vem de uma condição negociada aceita (quantidade e valor vêm da negociação)
  negotiation_id INTEGER REFERENCES negotiations(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (cart_id, product_id)
);
CREATE INDEX idx_cart_items_product ON cart_items(product_id);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  checkout_group TEXT NOT NULL,
  customer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment','paid','processing','shipped','delivered','cancelled')),
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents > 0),
  shipping_cents INTEGER NOT NULL CHECK (shipping_cents >= 0),
  total_cents INTEGER NOT NULL CHECK (total_cents = subtotal_cents + shipping_cents),
  commission_bps INTEGER NOT NULL DEFAULT 0 CHECK (commission_bps BETWEEN 0 AND 10000),
  commission_cents INTEGER NOT NULL DEFAULT 0 CHECK (commission_cents >= 0),
  delivery_days INTEGER NOT NULL CHECK (delivery_days >= 1),
  payment_expires_at TEXT NOT NULL,
  -- endereço copiado no momento da compra (mudar o cadastro depois não altera pedidos antigos)
  ship_name TEXT NOT NULL, ship_cep TEXT NOT NULL, ship_street TEXT NOT NULL, ship_number TEXT NOT NULL, ship_complement TEXT,
  ship_district TEXT NOT NULL, ship_city TEXT NOT NULL, ship_uf TEXT NOT NULL,
  cancel_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_orders_customer ON orders(customer_user_id, created_at);
CREATE INDEX idx_orders_store ON orders(store_id, status, created_at);
CREATE INDEX idx_orders_status ON orders(status, payment_expires_at);
CREATE INDEX idx_orders_group ON orders(checkout_group);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0),
  list_price_cents INTEGER NOT NULL CHECK (list_price_cents > 0),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  negotiation_id INTEGER REFERENCES negotiations(id) ON DELETE SET NULL
);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_items_product ON order_items(product_id);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('pix','boleto','cartao')),
  provider TEXT NOT NULL,
  provider_ref TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','refused','refunded','expired')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_payments_order ON payments(order_id);
CREATE UNIQUE INDEX uq_payments_provider_ref ON payments(provider, provider_ref) WHERE provider_ref IS NOT NULL;

CREATE TABLE shipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  carrier TEXT,
  tracking_code TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','shipped','delivered')),
  shipped_at TEXT,
  delivered_at TEXT
);

CREATE TABLE order_status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_order_history_order ON order_status_history(order_id, id);

-- Integridade: valores e partes de um pedido nunca mudam depois de criados; itens são imutáveis.
CREATE TRIGGER trg_orders_immutable BEFORE UPDATE OF subtotal_cents, shipping_cents, total_cents, commission_cents, customer_user_id, store_id, code ON orders
BEGIN SELECT RAISE(ABORT, 'pedido: valores e partes são imutáveis'); END;
CREATE TRIGGER trg_orders_final BEFORE UPDATE OF status ON orders WHEN OLD.status IN ('delivered','cancelled')
BEGIN SELECT RAISE(ABORT, 'pedido: estado final'); END;
CREATE TRIGGER trg_order_items_immutable BEFORE UPDATE OF unit_price_cents, quantity, list_price_cents, title ON order_items
BEGIN SELECT RAISE(ABORT, 'item de pedido é imutável'); END;

-- Avaliações: uma por item de pedido entregue (compra verificada por construção).
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_item_id INTEGER NOT NULL UNIQUE REFERENCES order_items(id) ON DELETE CASCADE,
  customer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_rating INTEGER NOT NULL CHECK (product_rating BETWEEN 1 AND 5),
  store_rating INTEGER NOT NULL CHECK (store_rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR length(comment) <= 1000),
  verified INTEGER NOT NULL DEFAULT 1 CHECK (verified = 1),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_reviews_product ON reviews(product_id, status);
CREATE INDEX idx_reviews_store ON reviews(store_id, status);

CREATE TABLE favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, product_id)
);

-- Denúncias de produtos, lojas e avaliações (cobre `reports` e `review_reports` do documento mestre).
CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('product','store','review')),
  target_id INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 5 AND 500),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  resolution_note TEXT,
  resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_reports_status ON reports(status, created_at);
CREATE UNIQUE INDEX uq_reports_open ON reports(reporter_user_id, target_type, target_id) WHERE status = 'open';

CREATE TABLE platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT INTO platform_settings (key, value) VALUES ('commission_bps', '1000'), ('payment_window_hours', '24');

INSERT INTO permissions (code, description) VALUES
  ('reviews:create', 'Avaliar compras entregues'),
  ('reviews:moderate', 'Moderar avaliações'),
  ('reports:manage', 'Tratar denúncias'),
  ('settings:manage', 'Alterar configurações da plataforma'),
  ('orders:view_all', 'Consultar todos os pedidos e negociações (somente leitura)');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON
  (r.name IN ('cliente','vendedor') AND p.code = 'reviews:create')
  OR (r.name = 'admin' AND p.code IN ('reviews:create','reviews:moderate','reports:manage','settings:manage','orders:view_all'));
