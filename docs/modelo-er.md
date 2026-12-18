# Modelo entidade-relacionamento

Diagrama gerado do schema real (37 tabelas). Abra em um visualizador Mermaid (GitHub, VS Code, mermaid.live). Detalhes de colunas e índices: `dicionario-de-dados.md`.

```mermaid
erDiagram
  audit_logs {
    INTEGER id PK
    INTEGER actor_user_id FK
    TEXT action
    TEXT entity
    TEXT entity_id
    TEXT metadata
    TEXT ip
    TEXT created_at
  }
  users ||--o{ audit_logs : "actor_user_id"
  brands {
    INTEGER id PK
    TEXT name
    TEXT slug
  }
  cart_items {
    INTEGER id PK
    INTEGER cart_id FK
    INTEGER product_id FK
    INTEGER quantity
    INTEGER negotiation_id FK
    TEXT created_at
  }
  negotiations ||--o{ cart_items : "negotiation_id"
  products ||--o{ cart_items : "product_id"
  carts ||--o{ cart_items : "cart_id"
  carts {
    INTEGER id PK
    INTEGER user_id FK
    TEXT updated_at
  }
  users ||--o{ carts : "user_id"
  categories {
    INTEGER id PK
    INTEGER parent_id FK
    TEXT name
    TEXT slug
    INTEGER position
    INTEGER active
  }
  categories ||--o{ categories : "parent_id"
  conversation_participants {
    INTEGER conversation_id PK
    INTEGER user_id PK
  }
  users ||--o{ conversation_participants : "user_id"
  conversations ||--o{ conversation_participants : "conversation_id"
  conversations {
    INTEGER id PK
    INTEGER product_id FK
    INTEGER store_id FK
    INTEGER customer_user_id FK
    INTEGER negotiation_id FK
    TEXT created_at
    TEXT last_message_at
  }
  negotiations ||--o{ conversations : "negotiation_id"
  users ||--o{ conversations : "customer_user_id"
  stores ||--o{ conversations : "store_id"
  products ||--o{ conversations : "product_id"
  favorites {
    INTEGER user_id PK
    INTEGER product_id PK
    TEXT created_at
  }
  products ||--o{ favorites : "product_id"
  users ||--o{ favorites : "user_id"
  login_attempts {
    INTEGER id PK
    TEXT key
    INTEGER success
    TEXT created_at
  }
  messages {
    INTEGER id PK
    INTEGER conversation_id FK
    INTEGER sender_user_id FK
    TEXT kind
    TEXT body
    TEXT created_at
    TEXT read_at
  }
  users ||--o{ messages : "sender_user_id"
  conversations ||--o{ messages : "conversation_id"
  negotiation_events {
    INTEGER id PK
    INTEGER negotiation_id FK
    INTEGER actor_user_id FK
    TEXT type
    TEXT metadata
    TEXT created_at
  }
  users ||--o{ negotiation_events : "actor_user_id"
  negotiations ||--o{ negotiation_events : "negotiation_id"
  negotiation_proposals {
    INTEGER id PK
    INTEGER negotiation_id FK
    INTEGER author_user_id FK
    TEXT author_side
    INTEGER unit_price_cents
    INTEGER quantity
    TEXT message
    TEXT created_at
  }
  users ||--o{ negotiation_proposals : "author_user_id"
  negotiations ||--o{ negotiation_proposals : "negotiation_id"
  negotiations {
    INTEGER id PK
    INTEGER product_id FK
    INTEGER store_id FK
    INTEGER customer_user_id FK
    INTEGER quantity
    INTEGER list_price_cents
    TEXT status
    INTEGER current_price_cents
    INTEGER round
    TEXT expires_at
    INTEGER agreed_price_cents
    TEXT accepted_at
    TEXT valid_until
    TEXT used_at
    TEXT created_at
    TEXT updated_at
  }
  users ||--o{ negotiations : "customer_user_id"
  stores ||--o{ negotiations : "store_id"
  products ||--o{ negotiations : "product_id"
  notifications {
    INTEGER id PK
    INTEGER user_id FK
    TEXT type
    TEXT title
    TEXT body
    TEXT link
    TEXT read_at
    TEXT created_at
  }
  users ||--o{ notifications : "user_id"
  offer_price_history {
    INTEGER id PK
    INTEGER product_id FK
    INTEGER price_cents
    INTEGER shipping_cents
    TEXT changed_at
  }
  products ||--o{ offer_price_history : "product_id"
  order_items {
    INTEGER id PK
    INTEGER order_id FK
    INTEGER product_id FK
    TEXT title
    INTEGER unit_price_cents
    INTEGER list_price_cents
    INTEGER quantity
    INTEGER negotiation_id FK
  }
  negotiations ||--o{ order_items : "negotiation_id"
  products ||--o{ order_items : "product_id"
  orders ||--o{ order_items : "order_id"
  order_status_history {
    INTEGER id PK
    INTEGER order_id FK
    TEXT from_status
    TEXT to_status
    INTEGER actor_user_id FK
    TEXT note
    TEXT created_at
  }
  users ||--o{ order_status_history : "actor_user_id"
  orders ||--o{ order_status_history : "order_id"
  orders {
    INTEGER id PK
    TEXT code
    TEXT checkout_group
    INTEGER customer_user_id FK
    INTEGER store_id FK
    TEXT status
    INTEGER subtotal_cents
    INTEGER shipping_cents
    INTEGER total_cents
    INTEGER commission_bps
    INTEGER commission_cents
    INTEGER delivery_days
    TEXT payment_expires_at
    TEXT ship_name
    TEXT ship_cep
    TEXT ship_street
    TEXT ship_number
    TEXT ship_complement
    TEXT ship_district
    TEXT ship_city
    TEXT ship_uf
    TEXT cancel_reason
    TEXT created_at
    TEXT updated_at
  }
  stores ||--o{ orders : "store_id"
  users ||--o{ orders : "customer_user_id"
  password_resets {
    INTEGER id PK
    INTEGER user_id FK
    TEXT token_hash
    TEXT expires_at
    TEXT used_at
    TEXT created_at
  }
  users ||--o{ password_resets : "user_id"
  payments {
    INTEGER id PK
    INTEGER order_id FK
    TEXT method
    TEXT provider
    TEXT provider_ref
    TEXT status
    INTEGER amount_cents
    TEXT paid_at
    TEXT created_at
    TEXT updated_at
  }
  orders ||--o{ payments : "order_id"
  permissions {
    INTEGER id PK
    TEXT code
    TEXT description
  }
  platform_settings {
    TEXT key PK
    TEXT value
    TEXT updated_at
  }
  product_attributes {
    INTEGER id PK
    INTEGER product_id FK
    TEXT name
    TEXT value
    INTEGER position
  }
  products ||--o{ product_attributes : "product_id"
  product_images {
    INTEGER id PK
    INTEGER product_id FK
    TEXT file_name
    INTEGER position
    TEXT created_at
  }
  products ||--o{ product_images : "product_id"
  products {
    INTEGER id PK
    INTEGER store_id FK
    INTEGER category_id FK
    INTEGER brand_id FK
    TEXT title
    TEXT description
    TEXT model
    TEXT version
    TEXT sku
    TEXT gtin
    TEXT match_key
    TEXT condition
    INTEGER price_cents
    INTEGER shipping_cents
    INTEGER delivery_days
    INTEGER stock
    INTEGER sold_count
    TEXT status
    TEXT title_norm
    TEXT search_text
    TEXT created_at
    TEXT updated_at
  }
  brands ||--o{ products : "brand_id"
  categories ||--o{ products : "category_id"
  stores ||--o{ products : "store_id"
  reports {
    INTEGER id PK
    INTEGER reporter_user_id FK
    TEXT target_type
    INTEGER target_id
    TEXT reason
    TEXT status
    TEXT resolution_note
    INTEGER resolved_by FK
    TEXT resolved_at
    TEXT created_at
  }
  users ||--o{ reports : "resolved_by"
  users ||--o{ reports : "reporter_user_id"
  reviews {
    INTEGER id PK
    INTEGER order_item_id FK
    INTEGER customer_user_id FK
    INTEGER product_id FK
    INTEGER store_id FK
    INTEGER product_rating
    INTEGER store_rating
    TEXT comment
    INTEGER verified
    TEXT status
    TEXT created_at
  }
  stores ||--o{ reviews : "store_id"
  products ||--o{ reviews : "product_id"
  users ||--o{ reviews : "customer_user_id"
  order_items ||--o{ reviews : "order_item_id"
  role_permissions {
    INTEGER role_id PK
    INTEGER permission_id PK
  }
  permissions ||--o{ role_permissions : "permission_id"
  roles ||--o{ role_permissions : "role_id"
  roles {
    INTEGER id PK
    TEXT name
  }
  schema_migrations {
    TEXT version PK
    TEXT applied_at
  }
  shipments {
    INTEGER id PK
    INTEGER order_id FK
    TEXT carrier
    TEXT tracking_code
    TEXT status
    TEXT shipped_at
    TEXT delivered_at
  }
  orders ||--o{ shipments : "order_id"
  stores {
    INTEGER id PK
    INTEGER owner_user_id FK
    TEXT name
    TEXT slug
    TEXT description
    TEXT logo_file
    TEXT cover_file
    TEXT city
    TEXT uf
    TEXT status
    TEXT created_at
    TEXT updated_at
  }
  users ||--o{ stores : "owner_user_id"
  user_addresses {
    INTEGER id PK
    INTEGER user_id FK
    TEXT label
    TEXT cep
    TEXT street
    TEXT number
    TEXT complement
    TEXT district
    TEXT city
    TEXT uf
    INTEGER is_default
    TEXT created_at
  }
  users ||--o{ user_addresses : "user_id"
  user_profiles {
    INTEGER user_id PK
    TEXT full_name
    TEXT phone
    TEXT cpf
    TEXT avatar_url
    TEXT updated_at
  }
  users ||--o{ user_profiles : "user_id"
  user_roles {
    INTEGER user_id PK
    INTEGER role_id PK
  }
  roles ||--o{ user_roles : "role_id"
  users ||--o{ user_roles : "user_id"
  user_sessions {
    INTEGER id PK
    INTEGER user_id FK
    TEXT token_hash
    TEXT expires_at
    TEXT ip
    TEXT user_agent
    TEXT created_at
  }
  users ||--o{ user_sessions : "user_id"
  users {
    INTEGER id PK
    TEXT email
    TEXT password_hash
    TEXT status
    TEXT created_at
    TEXT updated_at
  }
```
