-- Fase 2: lojas, catálogo, imagens, atributos, estoque.
-- Valores monetários em centavos (INTEGER). Datas em ISO 8601 UTC.

CREATE TABLE stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 3 AND 80),
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  logo_file TEXT,
  cover_file TEXT,
  city TEXT,
  uf TEXT CHECK (uf IS NULL OR length(uf) = 2),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','blocked')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_stores_status ON stores(status);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE INDEX idx_categories_parent ON categories(parent_id);

CREATE TABLE brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  brand_id INTEGER REFERENCES brands(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 150),
  description TEXT,
  model TEXT,
  version TEXT,
  sku TEXT,
  gtin TEXT CHECK (gtin IS NULL OR (length(gtin) BETWEEN 8 AND 14 AND gtin NOT GLOB '*[^0-9]*')),
  -- chave de equivalência usada pelo comparador (Fase 3): GTIN, ou marca|modelo|versão normalizados
  match_key TEXT,
  condition TEXT NOT NULL DEFAULT 'novo' CHECK (condition IN ('novo','usado','recondicionado')),
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  shipping_cents INTEGER NOT NULL DEFAULT 0 CHECK (shipping_cents >= 0),
  delivery_days INTEGER NOT NULL DEFAULT 7 CHECK (delivery_days BETWEEN 1 AND 90),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  sold_count INTEGER NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','archived','blocked')),
  title_norm TEXT NOT NULL,
  search_text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_products_store ON products(store_id, status);
CREATE INDEX idx_products_category ON products(category_id, status);
CREATE INDEX idx_products_brand ON products(brand_id);
CREATE INDEX idx_products_price ON products(price_cents);
CREATE INDEX idx_products_created ON products(created_at);
CREATE INDEX idx_products_match ON products(match_key) WHERE match_key IS NOT NULL;
CREATE UNIQUE INDEX uq_products_store_sku ON products(store_id, sku) WHERE sku IS NOT NULL;

CREATE TABLE product_attributes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  value TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_product_attributes_product ON product_attributes(product_id);

CREATE TABLE product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_product_images_product ON product_images(product_id, position);

-- Categorias iniciais (estrutura do catálogo, não dados de venda)
INSERT INTO categories (name, slug, position) VALUES
  ('Eletrônicos','eletronicos',1),('Celulares','celulares',2),('Informática','informatica',3),
  ('Casa e Cozinha','casa-e-cozinha',4),('Moda','moda',5),('Esporte e Lazer','esporte-e-lazer',6),
  ('Beleza e Saúde','beleza-e-saude',7),('Brinquedos','brinquedos',8),('Livros','livros',9),('Automotivo','automotivo',10);
INSERT INTO categories (parent_id, name, slug, position)
  SELECT id,'Smartphones','smartphones',1 FROM categories WHERE slug='celulares';
INSERT INTO categories (parent_id, name, slug, position)
  SELECT id,'Acessórios para celular','acessorios-celular',2 FROM categories WHERE slug='celulares';
INSERT INTO categories (parent_id, name, slug, position)
  SELECT id,'Notebooks','notebooks',1 FROM categories WHERE slug='informatica';
INSERT INTO categories (parent_id, name, slug, position)
  SELECT id,'Periféricos','perifericos',2 FROM categories WHERE slug='informatica';
INSERT INTO categories (parent_id, name, slug, position)
  SELECT id,'TVs e Áudio','tvs-e-audio',1 FROM categories WHERE slug='eletronicos';

INSERT INTO permissions (code, description) VALUES
  ('categories:manage','Gerenciar categorias'),
  ('products:moderate','Moderar produtos de qualquer loja');
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON r.name='admin' AND p.code IN ('categories:manage','products:moderate');
