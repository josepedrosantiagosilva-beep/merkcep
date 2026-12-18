# API v1 (Fase 1)

Corpo JSON. Erros: `{ "error": { "code", "message", "fields?" } }`. Rotas que alteram dados exigem o cabeçalho `Origin` igual ao host.

| Método e rota | Acesso | Descrição |
|---|---|---|
| POST `/api/v1/auth/register` | público | `fullName`, `email`, `password` (≥10), `phone?`, `accountType` (`cliente`\|`vendedor`). 201 + cookie |
| POST `/api/v1/auth/login` | público | `email`, `password`. 401 credenciais, 403 conta bloqueada, 429 muitas tentativas |
| POST `/api/v1/auth/logout` | sessão | Encerra a sessão |
| POST `/api/v1/auth/forgot` | público | `email`. Resposta sempre igual |
| POST `/api/v1/auth/reset` | token | `token`, `password`. Derruba todas as sessões |
| GET `/api/v1/me` | sessão | Usuário, papéis e permissões |
| PATCH `/api/v1/me` | `account:manage_own` | `fullName?`, `phone?` |
| GET `/api/v1/admin/users?page=` | `users:manage` | Lista usuários (50 por página) |
| POST `/api/v1/admin/users/{id}/status` | `users:manage` | `status`: `active`\|`blocked` |

# API v1 (Fase 2: marketplace)

Preços sempre em **centavos inteiros**. Rotas que alteram dados exigem `Origin` igual ao host.

| Método e rota | Acesso | Descrição |
|---|---|---|
| GET `/api/v1/products` | público | Busca. Query: `q`, `categoria` (slug, inclui subcategorias), `marca` (slug), `loja` (slug), `min`/`max` (R$, ex. `1.299,90`), `condicao`, `disponivel=1`, `frete=gratis`, `prazo` (dias), `ordem` (`relevancia`\|`menor-preco`\|`maior-preco`\|`recentes`\|`mais-vendidos`), `pagina`. Retorna `total`, `pages`, `items`, `didYouMean` |
| GET `/api/v1/products/suggest?q=` | público | Autocompletar (títulos, marcas, categorias) |
| GET `/api/v1/categories` | público | Categorias ativas |
| POST `/api/v1/categories` | `categories:manage` | `name`, `parentId?` |
| GET/POST/PATCH `/api/v1/stores/me` | `store:manage_own` | Ler, criar (`name`, `description?`, `city?`, `uf?`) e editar a própria loja. Loja nasce `pending` |
| POST `/api/v1/stores/me/media?kind=logo\|cover` | `store:manage_own` | Multipart, campo `file` |
| GET/POST `/api/v1/seller/products` | `products:manage_own` | Listar / criar produto da própria loja |
| PUT `/api/v1/seller/products/{id}` | `products:manage_own` | Editar (404 se for de outra loja) |
| POST `/api/v1/seller/products/{id}` | `products:manage_own` | `status`: `active`\|`inactive`\|`archived` (exclusão lógica) |
| POST `/api/v1/seller/products/{id}/images` | `products:manage_own` | Multipart `file`; máx. 6 imagens, 2 MB, JPG/PNG/WebP |
| DELETE `/api/v1/seller/products/{id}/images/{imageId}` | `products:manage_own` | Remove imagem |
| POST `/api/v1/admin/stores/{id}/status` | `stores:approve` | `approved`\|`blocked`\|`pending` |
| POST `/api/v1/admin/products/{id}/status` | `products:moderate` | `blocked`\|`inactive` |
| GET `/api/v1/uploads/{name}` | público | Serve imagem enviada (nome aleatório validado) |

Produto: `categoryId`, `title`, `brandName?`, `description?`, `model?`, `version?`, `sku?` (único por loja), `gtin?` (8–14 dígitos), `condition`, `priceCents`, `shippingCents`, `deliveryDays`, `stock`, `attributes[]` (`name`,`value`, até 20).

# API v1 (Fase 3: comparador, negociação, chat e avisos)

Valores em **centavos inteiros**. Rotas que alteram dados exigem `Origin` igual ao host. Recurso de outra pessoa responde sempre `404` (não revela que existe).

| Método e rota | Acesso | Descrição |
|---|---|---|
| GET `/api/v1/products/{id}/offers` | público | Ofertas equivalentes (mesma chave e condição), ordenadas pelo menor total. Cada item traz `total_cents` e `flags` (`cheapest`, `fastest`, `bestValue`) |
| POST `/api/v1/negotiations` | `negotiations:create` | `productId`, `unitPriceCents`, `quantity?` (1–20), `message?` (≤500). 201 + `redirect`. 409 se já houver negociação viva; 422 fora dos limites; 403 na própria loja |
| GET `/api/v1/negotiations` | sessão | `{ mine, received }`: propostas que fiz e propostas recebidas pela minha loja |
| GET `/api/v1/negotiations/{id}` | participante | Detalhe, propostas, eventos, `allowed` (ações possíveis agora), `bounds` (faixa da contraproposta) |
| POST `/api/v1/negotiations/{id}/respond` | participante | `action`: `accept` \| `reject` \| `cancel` \| `counter` (`unitPriceCents`, `message?`). 409 fora do turno, encerrada ou alterada por outra resposta |
| GET `/api/v1/conversations` | sessão | Minhas conversas, com última mensagem e não lidas |
| POST `/api/v1/conversations` | sessão | `productId`, `message`. Cria (ou reaproveita) a conversa com a loja do produto |
| GET `/api/v1/conversations/{id}/messages?after=` | participante | Mensagens (apenas as novas, se `after`), e marca as do outro lado como lidas |
| POST `/api/v1/conversations/{id}/messages` | participante | `body` (1–2000). 429 acima de 20 por minuto |
| GET `/api/v1/notifications` | sessão | `{ unread, items }` (50 mais recentes) |
| POST `/api/v1/notifications/read` | sessão | `{ id }` marca um; sem `id` marca todos (só os próprios) |

Estados da negociação: `pending`, `countered`, `accepted`, `rejected`, `expired`, `cancelled`.

# API v1 (Fases 4 e 5: compras, avaliações e administração)

Valores em **centavos inteiros**. Rotas que alteram dados exigem `Origin` igual ao host (exceto o webhook). Pedido de outra pessoa responde `404`.

| Método e rota | Acesso | Descrição |
|---|---|---|
| GET `/api/v1/cart` | sessão | Carrinho agrupado por loja: `groups[]` (linhas com `unit_cents`, `line_cents`, `is_deal`, `issue`), `total_cents`, `issues`, `count` |
| POST `/api/v1/cart` | sessão | `productId`, `quantity?` (1–20). Soma ao existente; 409 sem estoque, em item negociado ou 403 na própria loja |
| PATCH/DELETE `/api/v1/cart/items/{productId}` | sessão | `quantity` / remover. Item negociado não muda de quantidade |
| POST `/api/v1/cart/deal` | cliente da negociação | `negotiationId`: leva a condição aceita (válida, não usada) ao carrinho |
| GET/POST `/api/v1/addresses` | sessão | Listar / criar endereço (`cep`, `street`, `number`, `complement?`, `district`, `city`, `uf`, `label?`) |
| DELETE `/api/v1/addresses/{id}` | dono | Remover |
| POST `/api/v1/checkout` | sessão | `addressId`, `paymentMethod` (`pix`\|`boleto`\|`cartao`). Cria um pedido por loja. 409 carrinho vazio/problema/estoque |
| GET `/api/v1/orders` | sessão | Minhas compras; `?as=seller` lista os pedidos da minha loja |
| GET `/api/v1/orders/{id}` | cliente, dono da loja ou admin | Pedido, itens, pagamento, envio, histórico e `allowed` (ações possíveis agora) |
| POST `/api/v1/orders/{id}/action` | cliente / dono da loja | `action`: `cancel` (`reason?`), `process`, `ship` (`carrier`, `trackingCode`), `confirm_delivery`. 409 se não permitido no estado |
| POST `/api/v1/orders/{id}/pay` | dono do pedido | **Somente sandbox**: confirma pagamento de teste. 403 fora do sandbox |
| POST `/api/v1/payments/webhook` | gateway | Corpo `{ orderCode, status: approved\|refused, providerRef? }`, cabeçalho `x-signature` = HMAC-SHA256 hex do corpo bruto com `PAYMENT_WEBHOOK_SECRET`. 401 assinatura inválida, 503 sem segredo |
| POST `/api/v1/reviews` | comprador (`reviews:create`) | `orderItemId`, `productRating`, `storeRating` (1–5), `comment?` (≤1000). 409 se o pedido não foi entregue ou já avaliado |
| POST `/api/v1/favorites` | sessão | `productId`: alterna favorito → `{ favorite }` |
| POST `/api/v1/reports` | sessão | `targetType` (`product`\|`store`\|`review`), `targetId`, `reason` (5–500). 409 se já há denúncia sua aberta |
| POST `/api/v1/admin/reports/{id}` | `reports:manage` | `resolution` (`resolved`\|`dismissed`), `note?`, `action?` (`block_product`\|`block_store`\|`hide_review`) |
| POST `/api/v1/admin/reviews/{id}/status` | `reviews:moderate` | `published`\|`hidden` |
| GET/PATCH `/api/v1/admin/settings` | `settings:manage` | `commissionPercent` (0–30), `paymentWindowHours` (1–168) |
| GET `/api/v1/admin/stats` | `admin:access` | Indicadores da plataforma |
| GET `/api/v1/admin/audit?action=` | `audit:view` | Logs de auditoria (prefixo da ação, até 100) |

Busca (`/buscar`): novos parâmetros `avaliacao` (3 ou 4 = nota mínima) e `ordem=melhor-avaliacao`; cada produto traz `rating_avg` e `rating_count`.

Estados do pedido: `pending_payment`, `paid`, `processing`, `shipped`, `delivered`, `cancelled`. Pagamento: `pending`, `approved`, `refused`, `refunded`, `expired`.
