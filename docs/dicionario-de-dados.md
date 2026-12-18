# Dicionário de dados

Gerado de `src/lib/db/migrations` por `npx tsx scripts/gen-docs.ts`. Dinheiro em centavos (INTEGER); datas em ISO-8601 UTC (TEXT).

## audit_logs

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| actor_user_id | INTEGER | não | FK → users | ao apagar: SET NULL |
| action | TEXT | sim |  |  |
| entity | TEXT | não |  |  |
| entity_id | TEXT | não |  |  |
| metadata | TEXT | não |  |  |
| ip | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_audit_logs_action`, `idx_audit_logs_actor`

## brands

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| name | TEXT | sim |  |  |
| slug | TEXT | sim |  |  |

## cart_items

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| cart_id | INTEGER | sim | FK → carts | ao apagar: CASCADE |
| product_id | INTEGER | sim | FK → products | ao apagar: CASCADE |
| quantity | INTEGER | sim |  |  |
| negotiation_id | INTEGER | não | FK → negotiations | ao apagar: SET NULL |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_cart_items_product`

## carts

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

## categories

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| parent_id | INTEGER | não | FK → categories | ao apagar: RESTRICT |
| name | TEXT | sim |  |  |
| slug | TEXT | sim |  |  |
| position | INTEGER | sim |  | padrão 0 |
| active | INTEGER | sim |  | padrão 1 |

Índices: `idx_categories_parent`

## conversation_participants

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| conversation_id | INTEGER | sim | PK | ao apagar: CASCADE |
| user_id | INTEGER | sim | PK | ao apagar: CASCADE |

Índices: `idx_conversation_participants_user`

## conversations

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| product_id | INTEGER | sim | FK → products | ao apagar: CASCADE |
| store_id | INTEGER | sim | FK → stores | ao apagar: CASCADE |
| customer_user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| negotiation_id | INTEGER | não | FK → negotiations | ao apagar: SET NULL |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |
| last_message_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_conversations_store`, `idx_conversations_customer`

## favorites

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| user_id | INTEGER | sim | PK | ao apagar: CASCADE |
| product_id | INTEGER | sim | PK | ao apagar: CASCADE |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

## login_attempts

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| key | TEXT | sim |  |  |
| success | INTEGER | sim |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_login_attempts_key`

## messages

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| conversation_id | INTEGER | sim | FK → conversations | ao apagar: CASCADE |
| sender_user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| kind | TEXT | sim |  | padrão 'text' |
| body | TEXT | sim |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |
| read_at | TEXT | não |  |  |

Índices: `idx_messages_rate`, `idx_messages_unread` (parcial), `idx_messages_conversation`

## negotiation_events

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| negotiation_id | INTEGER | sim | FK → negotiations | ao apagar: CASCADE |
| actor_user_id | INTEGER | não | FK → users | ao apagar: SET NULL |
| type | TEXT | sim |  |  |
| metadata | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_negotiation_events_neg`

## negotiation_proposals

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| negotiation_id | INTEGER | sim | FK → negotiations | ao apagar: CASCADE |
| author_user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| author_side | TEXT | sim |  |  |
| unit_price_cents | INTEGER | sim |  |  |
| quantity | INTEGER | sim |  |  |
| message | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_negotiation_proposals_neg`

## negotiations

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| product_id | INTEGER | sim | FK → products | ao apagar: CASCADE |
| store_id | INTEGER | sim | FK → stores | ao apagar: CASCADE |
| customer_user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| quantity | INTEGER | sim |  |  |
| list_price_cents | INTEGER | sim |  |  |
| status | TEXT | sim |  | padrão 'pending' |
| current_price_cents | INTEGER | sim |  |  |
| round | INTEGER | sim |  | padrão 1 |
| expires_at | TEXT | sim |  |  |
| agreed_price_cents | INTEGER | não |  |  |
| accepted_at | TEXT | não |  |  |
| valid_until | TEXT | não |  |  |
| used_at | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `uq_negotiations_live` (único) (parcial), `idx_negotiations_expiry` (parcial), `idx_negotiations_product`, `idx_negotiations_store`, `idx_negotiations_customer`

## notifications

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| type | TEXT | sim |  |  |
| title | TEXT | sim |  |  |
| body | TEXT | não |  |  |
| link | TEXT | não |  |  |
| read_at | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_notifications_unread` (parcial), `idx_notifications_user`

## offer_price_history

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| product_id | INTEGER | sim | FK → products | ao apagar: CASCADE |
| price_cents | INTEGER | sim |  |  |
| shipping_cents | INTEGER | sim |  |  |
| changed_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_offer_price_history_product`

## order_items

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| order_id | INTEGER | sim | FK → orders | ao apagar: CASCADE |
| product_id | INTEGER | não | FK → products | ao apagar: SET NULL |
| title | TEXT | sim |  |  |
| unit_price_cents | INTEGER | sim |  |  |
| list_price_cents | INTEGER | sim |  |  |
| quantity | INTEGER | sim |  |  |
| negotiation_id | INTEGER | não | FK → negotiations | ao apagar: SET NULL |

Índices: `idx_order_items_product`, `idx_order_items_order`

## order_status_history

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| order_id | INTEGER | sim | FK → orders | ao apagar: CASCADE |
| from_status | TEXT | não |  |  |
| to_status | TEXT | sim |  |  |
| actor_user_id | INTEGER | não | FK → users | ao apagar: SET NULL |
| note | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_order_history_order`

## orders

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| code | TEXT | sim |  |  |
| checkout_group | TEXT | sim |  |  |
| customer_user_id | INTEGER | sim | FK → users | ao apagar: RESTRICT |
| store_id | INTEGER | sim | FK → stores | ao apagar: RESTRICT |
| status | TEXT | sim |  | padrão 'pending_payment' |
| subtotal_cents | INTEGER | sim |  |  |
| shipping_cents | INTEGER | sim |  |  |
| total_cents | INTEGER | sim |  |  |
| commission_bps | INTEGER | sim |  | padrão 0 |
| commission_cents | INTEGER | sim |  | padrão 0 |
| delivery_days | INTEGER | sim |  |  |
| payment_expires_at | TEXT | sim |  |  |
| ship_name | TEXT | sim |  |  |
| ship_cep | TEXT | sim |  |  |
| ship_street | TEXT | sim |  |  |
| ship_number | TEXT | sim |  |  |
| ship_complement | TEXT | não |  |  |
| ship_district | TEXT | sim |  |  |
| ship_city | TEXT | sim |  |  |
| ship_uf | TEXT | sim |  |  |
| cancel_reason | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_orders_group`, `idx_orders_status`, `idx_orders_store`, `idx_orders_customer`

## password_resets

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| token_hash | TEXT | sim |  |  |
| expires_at | TEXT | sim |  |  |
| used_at | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

## payments

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| order_id | INTEGER | sim | FK → orders | ao apagar: CASCADE |
| method | TEXT | sim |  |  |
| provider | TEXT | sim |  |  |
| provider_ref | TEXT | não |  |  |
| status | TEXT | sim |  | padrão 'pending' |
| amount_cents | INTEGER | sim |  |  |
| paid_at | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `uq_payments_provider_ref` (único) (parcial), `idx_payments_order`

## permissions

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| code | TEXT | sim |  |  |
| description | TEXT | sim |  |  |

## platform_settings

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| key | TEXT | sim | PK |  |
| value | TEXT | sim |  |  |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

## product_attributes

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| product_id | INTEGER | sim | FK → products | ao apagar: CASCADE |
| name | TEXT | sim |  |  |
| value | TEXT | sim |  |  |
| position | INTEGER | sim |  | padrão 0 |

Índices: `idx_product_attributes_product`

## product_images

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| product_id | INTEGER | sim | FK → products | ao apagar: CASCADE |
| file_name | TEXT | sim |  |  |
| position | INTEGER | sim |  | padrão 0 |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_product_images_product`

## products

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| store_id | INTEGER | sim | FK → stores | ao apagar: CASCADE |
| category_id | INTEGER | sim | FK → categories | ao apagar: RESTRICT |
| brand_id | INTEGER | não | FK → brands | ao apagar: SET NULL |
| title | TEXT | sim |  |  |
| description | TEXT | não |  |  |
| model | TEXT | não |  |  |
| version | TEXT | não |  |  |
| sku | TEXT | não |  |  |
| gtin | TEXT | não |  |  |
| match_key | TEXT | não |  |  |
| condition | TEXT | sim |  | padrão 'novo' |
| price_cents | INTEGER | sim |  |  |
| shipping_cents | INTEGER | sim |  | padrão 0 |
| delivery_days | INTEGER | sim |  | padrão 7 |
| stock | INTEGER | sim |  | padrão 0 |
| sold_count | INTEGER | sim |  | padrão 0 |
| status | TEXT | sim |  | padrão 'active' |
| title_norm | TEXT | sim |  |  |
| search_text | TEXT | sim |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `uq_products_store_sku` (único) (parcial), `idx_products_match` (parcial), `idx_products_created`, `idx_products_price`, `idx_products_brand`, `idx_products_category`, `idx_products_store`

## reports

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| reporter_user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| target_type | TEXT | sim |  |  |
| target_id | INTEGER | sim |  |  |
| reason | TEXT | sim |  |  |
| status | TEXT | sim |  | padrão 'open' |
| resolution_note | TEXT | não |  |  |
| resolved_by | INTEGER | não | FK → users | ao apagar: SET NULL |
| resolved_at | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `uq_reports_open` (único) (parcial), `idx_reports_status`

## reviews

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| order_item_id | INTEGER | sim | FK → order_items | ao apagar: CASCADE |
| customer_user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| product_id | INTEGER | não | FK → products | ao apagar: SET NULL |
| store_id | INTEGER | sim | FK → stores | ao apagar: CASCADE |
| product_rating | INTEGER | sim |  |  |
| store_rating | INTEGER | sim |  |  |
| comment | TEXT | não |  |  |
| verified | INTEGER | sim |  | padrão 1 |
| status | TEXT | sim |  | padrão 'published' |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_reviews_store`, `idx_reviews_product`

## role_permissions

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| role_id | INTEGER | sim | PK | ao apagar: CASCADE |
| permission_id | INTEGER | sim | PK | ao apagar: CASCADE |

## roles

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| name | TEXT | sim |  |  |

## schema_migrations

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| version | TEXT | sim | PK |  |
| applied_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

## shipments

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| order_id | INTEGER | sim | FK → orders | ao apagar: CASCADE |
| carrier | TEXT | não |  |  |
| tracking_code | TEXT | não |  |  |
| status | TEXT | sim |  | padrão 'pending' |
| shipped_at | TEXT | não |  |  |
| delivered_at | TEXT | não |  |  |

## stores

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| owner_user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| name | TEXT | sim |  |  |
| slug | TEXT | sim |  |  |
| description | TEXT | não |  |  |
| logo_file | TEXT | não |  |  |
| cover_file | TEXT | não |  |  |
| city | TEXT | não |  |  |
| uf | TEXT | não |  |  |
| status | TEXT | sim |  | padrão 'pending' |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_stores_status`

## user_addresses

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| label | TEXT | não |  |  |
| cep | TEXT | sim |  |  |
| street | TEXT | sim |  |  |
| number | TEXT | sim |  |  |
| complement | TEXT | não |  |  |
| district | TEXT | sim |  |  |
| city | TEXT | sim |  |  |
| uf | TEXT | sim |  |  |
| is_default | INTEGER | sim |  | padrão 0 |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `uq_user_addresses_default` (único) (parcial), `idx_user_addresses_user`

## user_profiles

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| user_id | INTEGER | sim | PK | ao apagar: CASCADE |
| full_name | TEXT | sim |  |  |
| phone | TEXT | não |  |  |
| cpf | TEXT | não |  |  |
| avatar_url | TEXT | não |  |  |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

## user_roles

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| user_id | INTEGER | sim | PK | ao apagar: CASCADE |
| role_id | INTEGER | sim | PK | ao apagar: RESTRICT |

Índices: `idx_user_roles_role`

## user_sessions

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| user_id | INTEGER | sim | FK → users | ao apagar: CASCADE |
| token_hash | TEXT | sim |  |  |
| expires_at | TEXT | sim |  |  |
| ip | TEXT | não |  |  |
| user_agent | TEXT | não |  |  |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

Índices: `idx_user_sessions_expires`, `idx_user_sessions_user`

## users

| Coluna | Tipo | Obrigatório | Chave | Observação |
|---|---|---|---|---|
| id | INTEGER | sim | PK |  |
| email | TEXT | sim |  |  |
| password_hash | TEXT | sim |  |  |
| status | TEXT | sim |  | padrão 'active' |
| created_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |
| updated_at | TEXT | sim |  | padrão strftime('%Y-%m-%dT%H:%M:%fZ','now') |

