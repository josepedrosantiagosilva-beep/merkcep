# Arquitetura (Fase 1)

## Camadas

```
src/app            páginas e rotas de API (finas: validam, autorizam, chamam serviços)
src/server/services    regras de negócio (auth, rbac, admin)
src/server/repositories    todo o SQL (único ponto de acesso ao banco)
src/lib/db         conexão, schema Drizzle, migrations
src/components     interface (sem regras de negócio)
```

Regras de negócio ficam só nos serviços. Componentes não decidem permissão nem estado; o backend revalida tudo.

## Decisões

| Decisão | Motivo |
|---|---|
| Next.js + TypeScript em um só projeto | Menos infraestrutura no MVP; SSR para SEO |
| SQLite com better-sqlite3 em processo único | Simplicidade; WAL permite leituras concorrentes. Nunca compartilhar o arquivo entre servidores |
| Drizzle para consultas, SQL puro nas migrations | A migration é a fonte da verdade do schema; o Drizzle só tipa as consultas |
| Migrations `NNNN_nome.sql` versionadas, cada uma em transação | Tabela `schema_migrations` controla o que já rodou |
| Sessão em tabela + cookie HttpOnly (SameSite=Lax) | Revogável (logout, bloqueio e troca de senha derrubam sessões) |
| Só o hash SHA-256 do token é guardado | Vazamento do banco não expõe sessões nem links de reset |
| Senhas com Argon2id | Padrão recomendado atual |
| CSRF: verificação de `Origin` + SameSite | Toda rota que altera dados exige a própria origem |
| Limite de tentativas no banco (e-mail e IP) | 5 falhas por e-mail e 20 por IP em 15 minutos |
| Datas em ISO-8601 UTC; dinheiro em centavos inteiros | Consistência (dinheiro entra a partir da Fase 2) |
| `PRAGMA foreign_keys = ON` em toda conexão | Integridade referencial real |

## Banco da Fase 1

`users`, `user_profiles`, `user_addresses` (um endereço padrão por usuário), `user_sessions`, `roles`, `permissions`, `role_permissions`, `user_roles`, `password_resets`, `login_attempts`, `audit_logs`, `schema_migrations`.

```
users 1─1 user_profiles          users 1─N user_addresses
users 1─N user_sessions          users 1─N password_resets
users N─N roles (user_roles)     roles N─N permissions (role_permissions)
users 1─N audit_logs (ator)
```

Índices: e-mail único (sem diferenciar maiúsculas), `token_hash` único, `login_attempts(key, created_at)`, `audit_logs(actor_user_id, created_at)` e `(action, created_at)`, índice único parcial do endereço padrão.

Exclusão: apagar um usuário remove em cascata perfil, endereços, sessões e papéis; os logs de auditoria são mantidos com o autor anulado.

## Backup

`npm run db:backup` usa a API de backup do SQLite (cópia consistente com o app em execução) e mantém as últimas 14. Recomendado: execução diária, cópia externa e teste de restauração periódico (restaurar = parar o app e substituir `data/merkcep.db` pelo arquivo do backup).

## Segurança já ativa

Hash Argon2id; sessões revogáveis; rotas e APIs protegidas por papel/permissão; validação com Zod no servidor; consultas parametrizadas (sem SQL concatenado); React escapa HTML por padrão (XSS); CSRF por origem; limite de tentativas; resposta idêntica para e-mail inexistente e senha errada; recuperação de senha sem revelar se o e-mail existe; cabeçalhos de segurança; auditoria de login, logout, reset e ações do admin.

## Pendências conhecidas

- Fontes Plus Jakarta Sans e Inter: usam a pilha de fontes do sistema até serem hospedadas localmente (`next/font/local`).
- Envio real de e-mail (adapter pronto, falta o provedor).
- Rate limit por IP depende do cabeçalho `X-Forwarded-For`; configure o proxy reverso para defini-lo corretamente.
- Limpeza periódica de sessões e tentativas antigas (função `deleteExpiredSessions` já existe; falta agendar).

## Fase 2: decisões

- **Visibilidade pública**: produto `active` + loja `approved` + dono `active`. Bloquear loja ou usuário tira tudo do ar sem apagar dados.
- **Isolamento entre vendedores**: toda escrita de produto filtra por `store_id` da loja do usuário logado (`WHERE id=? AND store_id=?`); outro vendedor recebe 404.
- **Exclusão**: lógica (`archived`). Produto `blocked` pela moderação não pode ser reativado pelo vendedor.
- **Preparação do comparador (Fase 3)**: `products.match_key` = `gtin:<código>` ou `bmv:<marca>|<modelo>|<versão>` normalizados. Produtos sem GTIN e sem marca+modelo não geram chave e nunca serão comparados automaticamente.
- **Busca**: coluna `search_text` normalizada (minúsculas, sem acento) com `LIKE` escapado, todos os termos obrigatórios; relevância por título/marca. "Você quis dizer" usa distância de Levenshtein (≤2) sobre o vocabulário do catálogo. Se o volume crescer, migrar para FTS5 sem mudar a API.
- **Ordenação "Mais vendidos"**: usa `sold_count`, que só passa a ser incrementado na Fase 4 (pedidos). **"Melhor avaliação"** e filtro por avaliação entram com `reviews` (Fase 3/5); não foram simulados.
- **Imagens**: gravadas em `UPLOAD_DIR` com nome aleatório; tipo detectado pelos bytes, não pelo nome; servidas com `nosniff`. Em produção, mover para armazenamento de objetos.
- **Acesso a dados**: repositórios novos usam SQL direto (`better-sqlite3`) com parâmetros; nenhuma consulta concatena entrada do usuário.
- **Migration 0003**: tabelas `stores`, `categories`, `brands`, `products`, `product_attributes`, `product_images`; novas permissões `categories:manage` e `products:moderate` (admin).

## Fase 3: comparador, negociação, chat e notificações

### Ofertas e comparador
- **Uma oferta = um produto de uma loja.** Não há tabela `product_offers` separada: cada loja cadastra o seu anúncio e o comparador agrupa anúncios equivalentes. Evita duplicar preço/estoque em dois lugares.
- **Equivalência**: mesma `match_key` (GTIN, ou marca|modelo|versão normalizados) **e** mesma `condition`. Novo nunca é comparado com usado; versão diferente nunca é comparada; produto sem chave não é comparado (aparece só ele mesmo).
- **Preço do produto ≠ custo total**: ordenação e destaques usam `preço + frete`. Ofertas sem estoque vão para o fim e não recebem destaque.
- **Destaques** (`src/lib/offers.ts`, regras puras e testadas): menor preço total, entrega mais rápida e melhor custo-benefício (custo ajustado = total + 0,5% do total por dia de entrega). Só aparecem com ≥ 2 ofertas disponíveis; empates marcam todas as empatadas.
- **Ainda não existe "melhor avaliação"**: avaliações verificadas dependem de pedidos (Fase 4) e entram com `reviews`. Nada foi simulado.
- **Histórico de preços** (`offer_price_history`): preenchido por triggers do banco em todo INSERT e em toda mudança de preço ou frete (mudança só de estoque não registra). Ainda não é exibido; base para alertas e gráficos.
- Tabelas do documento mestre que ficam para fases futuras: `shipping_options`, `product_comparisons`, `price_alerts`, `product_variants`, `product_identifiers` (hoje cobertos por `products.match_key`).

### Negociação (pechincha)
Estados: `pending` (aguarda o vendedor), `countered` (aguarda o cliente), `accepted`, `rejected`, `expired`, `cancelled`.

| Estado | Vendedor pode | Cliente pode |
|---|---|---|
| pending | aceitar, recusar, contrapropor | cancelar |
| countered | retirar a contraproposta (cancelar) | aceitar, recusar, contrapropor |
| accepted / rejected / expired / cancelled | nada | nada |

A matriz mora em um só lugar (`allowedActions`, `src/server/services/negotiation.ts`); a interface só exibe o que o servidor manda.

Regras:
- Proposta do cliente: acima de 0, **abaixo do preço atual** e **a partir de 50% do preço anunciado**; quantidade de 1 a 20 e dentro do estoque; não pode ser na própria loja.
- Faixa de contraproposta: vendedor entre a oferta do cliente e o preço de tabela atual; cliente acima da sua última oferta e abaixo da contraproposta do vendedor. Máximo de 6 propostas por negociação.
- **Uma negociação viva por cliente e produto** (índice único parcial: em andamento, ou aceita e ainda não usada).
- Prazo de 48h para cada resposta. **Expiração preguiçosa**: `expireDue` roda antes de qualquer leitura ou ação sobre negociações (e nos painéis). Uma negociação que ninguém abre pode ficar `pending` no banco além do prazo, mas nenhuma ação é aceita depois dele e as telas já mostram `expired`. Se quiser notificar na hora, agende `expireDue` (cron).
- **Condição aceita** vincula produto, vendedor, cliente, quantidade e valor, com validade de 48h e **uso único** (`consumeDeal`, a ser chamado pelo checkout da Fase 4). O valor fechado é `min(valor aceito, preço de tabela no momento do aceite)`; no uso, vale de novo o menor entre o acordado e o preço atual. Aceite de proposta exige estoque.
- **Anti-adulteração no banco**: triggers impedem alterar `agreed_price_cents`, `accepted_at`, `valid_until`, quantidade e partes depois do aceite; impedem sair de estado final; propostas nunca são editadas. Transições usam `UPDATE … WHERE status = ? AND current_price_cents = ?`: respostas simultâneas à mesma proposta nunca passam as duas.
- Histórico completo: `negotiation_proposals` (cada valor) e `negotiation_events` (criada, contraproposta, aceita, recusada, expirada, usada…). Ações também vão para `audit_logs`.
- Isolamento: somente o cliente e o dono da loja enxergam e respondem; qualquer outra pessoa (inclusive admin e outros vendedores) recebe 404.

### Chat
- Uma conversa por produto e cliente (`UNIQUE(product_id, customer_user_id)`), com participantes explícitos (`conversation_participants`): quem não participa recebe 404.
- A negociação usa a mesma conversa e registra nela mensagens de sistema (proposta, contraproposta, aceite…), que já nascem lidas; o aviso é por notificação.
- Mensagens: texto puro de 1 a 2000 caracteres, limite de 20 por minuto por usuário, `read_at` preenchido quando o outro participante abre a conversa. Loja bloqueada não troca mensagens.
- Tempo real: **polling a cada 5 s**, só com a aba visível (`?after=<id>`). Para escalar, trocar por SSE/WebSocket sem mudar o modelo de dados.
- O admin não lê conversas privadas. Denúncias e moderação de chat entram na Fase 5.

### Notificações
Tabela `notifications` (usuário, tipo, título, texto, link, `read_at`). Geradas por: nova proposta, contraproposta, aceite, recusa, cancelamento, expiração e nova mensagem (no máximo um aviso não lido por conversa). Abrir a negociação ou a conversa baixa os avisos correspondentes. O cabeçalho mostra os contadores de mensagens e avisos.

### Migration 0004
`offer_price_history`, `negotiations`, `negotiation_proposals`, `negotiation_events`, `conversations`, `conversation_participants`, `messages`, `notifications`, mais triggers e índices parciais. As permissões `negotiations:create` e `negotiations:respond` já existiam desde a Fase 1.

### Pendências conhecidas da Fase 3
- Carrinho/checkout ainda não existem: a condição aceita fica registrada e válida, mas só será consumida na Fase 4.
- Sem envio de e-mail nas notificações (somente dentro do app).
- Sem painel administrativo de negociações e denúncias de chat (Fase 5).
- Sem avaliações, portanto sem "melhor avaliação" no comparador.

## Fase 4: carrinho, checkout, pedidos, pagamento e entrega

### Carrinho
- Um carrinho por usuário (`carts`/`cart_items`, único por produto). Preço **nunca** vem do navegador: a cada leitura o servidor recalcula tudo (`src/lib/cart.ts`, regras puras e testadas).
- **Frete por loja**: frete único igual ao **maior frete** entre os itens daquela loja, prazo igual ao **maior prazo**. É uma regra simples de MVP; frete por CEP/peso fica para a integração com transportadoras.
- Problemas por item (produto indisponível, estoque insuficiente, própria loja, condição negociada vencida) aparecem no carrinho e **bloqueiam o checkout**.
- **Condição negociada**: o item entra pela negociação aceita (quantidade e valor vêm dela, não são editáveis). O preço efetivo é `min(valor acordado, preço atual)`. A condição só é consumida (uso único) no checkout.

### Checkout (`placeOrder`) — uma única transação
1. revalida carrinho, endereço (do próprio usuário) e problemas;
2. consome cada condição negociada (`consumeDeal`) e usa o valor que ela devolve;
3. baixa estoque com `UPDATE … WHERE stock >= qtd` (atômico);
4. cria **um pedido por loja**, com cópia do endereço e dos preços, comissão congelada (`commission_bps`), pagamento `pending` e histórico;
5. esvazia o carrinho e notifica.
Qualquer falha desfaz tudo (inclusive o consumo da condição). Reenviar o checkout encontra o carrinho vazio e é recusado: não há pedido duplicado nem dupla baixa de estoque.

### Pedido e integridade
- Estados: `pending_payment → paid → processing → shipped → delivered`, e `cancelled` (de `pending_payment`, `paid` ou `processing`).
- Matriz de ações em um só lugar (`allowedOrderActions`):

| Estado | Cliente | Vendedor |
|---|---|---|
| pending_payment | cancelar | nada |
| paid | nada | iniciar preparação, cancelar (estorno) |
| processing | nada | informar envio (transportadora + rastreio), cancelar (estorno) |
| shipped | confirmar recebimento | nada |
| delivered / cancelled | nada | nada |

- Triggers no banco: valores, comissão, partes e itens do pedido são **imutáveis**; estado final não muda.
- **Pagamento vencido**: o pedido `pending_payment` expira (`payment_window_hours`, padrão 24 h), é cancelado e o estoque volta. Execução preguiçosa (`expireUnpaidOrders`, chamada nas telas e no checkout); pode ser agendada em cron.
- Cancelamento devolve estoque e, se já contabilizada, desfaz `sold_count`.
- Pedido de uma pessoa é **404** para qualquer outra (inclusive outras lojas). O admin lê todos (permissão `orders:view_all`), mas não age sobre eles.

### Pagamento
- Nenhum dado de cartão é recebido ou guardado. `src/server/services/payments.ts` é a camada de integração:
  - `createCharge`: cria a cobrança no gateway (hoje só o provedor `sandbox`; trocar aqui ao escolher o gateway).
  - `POST /api/v1/payments/webhook`: confirmação do gateway, validada por **HMAC-SHA256** do corpo bruto (`x-signature`, comparação em tempo constante). Idempotente. Sem `PAYMENT_WEBHOOK_SECRET` (≥ 16 caracteres) responde 503.
  - Pagamento que chega para pedido já cancelado **não reativa** o pedido; fica registrado em auditoria (`payment.after_cancel`) para estorno manual.
- **Modo sandbox** (`PAYMENT_PROVIDER=sandbox`, padrão do `.env.example`): mostra o botão "Simular pagamento" ao dono do pedido. **Não movimenta dinheiro.** Fora do sandbox a rota responde 403.
- Comissão: `commission_bps` (configurável pelo admin, padrão 10%) sobre os produtos (sem frete), congelada no pedido.

## Fase 5: administração, avaliações e denúncias

- **Avaliações**: uma por item de pedido **entregue**, só pelo comprador (toda avaliação é "compra verificada"); nota 1–5 para produto e para loja + comentário. Entram na busca (nota média, filtro "avaliação mínima", ordenação "melhor avaliação"), na página do produto e da loja. Moderação oculta/republica (`reviews:moderate`) com auditoria.
- **Favoritos**: alternar na página do produto; lista na conta do cliente.
- **Denúncias** (`reports`, cobre também `review_reports` do documento mestre): produto, loja ou avaliação; uma denúncia aberta por pessoa e alvo. O admin resolve/descarta e, na mesma operação, pode **bloquear o produto, bloquear a loja ou ocultar a avaliação** (tudo em transação e auditado).
- **Painel admin**: `/admin` (indicadores: usuários, bloqueados, vendedores, lojas, produtos, pedidos, volume de vendas, comissão, negociações, denúncias, crescimento 7 dias), `/admin/operacao` (pedidos e negociações, somente leitura), `/admin/moderacao`, `/admin/auditoria` (filtro por prefixo da ação), `/admin/configuracoes` (comissão e prazo de pagamento, auditados).
- **Painel do vendedor**: vendas (pedidos pagos), faturamento, pedidos a enviar, avaliação da loja e lista de pedidos com ações.
- "Venda" = pedido de `paid` em diante e não cancelado; usado em todos os indicadores.

### Migration 0005
`carts`, `cart_items`, `orders`, `order_items`, `payments`, `shipments`, `order_status_history`, `reviews`, `favorites`, `reports`, `platform_settings`, triggers de imutabilidade e permissões `reviews:create`, `reviews:moderate`, `reports:manage`, `settings:manage`, `orders:view_all`.

## Limitações conhecidas do MVP (leia antes de operar)

Itens do documento mestre **não** implementados, por decisão ou por exigirem contratação externa:

- **Gateway de pagamento real**: só a estrutura (webhook assinado + `createCharge`) e o modo sandbox. É preciso escolher o gateway, implementar `createCharge`, configurar o webhook e testar com valores reais antes de vender de verdade. Estorno hoje é só um estado no banco; a devolução do dinheiro é manual no gateway.
- **Frete por CEP/peso e transportadoras**: frete é o valor fixo cadastrado por produto; rastreio é informado à mão pelo vendedor.
- **E-mail**: nenhuma notificação sai do app (inclusive recuperação de senha, que loga o link no console).
- **Tabelas do documento mestre que ficaram de fora**: `product_variants`, `product_identifiers` (coberto por `match_key`), `shipping_options`, `product_comparisons`, `price_alerts`, `store_settings`, `store_documents`, `store_followers`. Alertas de preço e recomendações (seção 10) não foram feitos, e nada foi simulado.
- **Cadastro de usuário**: edição de perfil e gestão de endereços fora do checkout (listar/editar/padrão) não têm tela própria; só criar no checkout e remover pela API.
- **Rate limit** só em login e chat. Checkout, carrinho e denúncias não têm limite por usuário.
- **SQLite em processo único**: um servidor só. Para escalar horizontalmente, migrar para PostgreSQL (acesso concentrado nos repositórios).
- **Testes**: 128 automatizados (regras, permissões, integridade, concorrência simulada, webhook) e um roteiro ponta a ponta manual com servidor real. **Não** há testes de interface no navegador, de carga, de usabilidade com pessoas nem teste de intrusão independente.
- **Concorrência real**: com `better-sqlite3` as escritas são serializadas dentro do processo; os testes simulam corrida de estoque sequencialmente. Em outro banco, rever os níveis de isolamento.
