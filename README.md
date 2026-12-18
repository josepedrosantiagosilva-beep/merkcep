# merkCep

Marketplace multivendedor onde o cliente encontra, compara e negocia preços. Este repositório contém o MVP completo (Fases 1 a 5): estrutura, marketplace, comparador e negociação, compras e administração. Veja as **limitações conhecidas** em `docs/arquitetura.md` (o pagamento roda em modo de teste até um gateway ser contratado).

## Requisitos

- Node.js 20 ou superior (testado com 22)
- npm

## Instalação

```bash
npm install
cp .env.example .env          # ajuste os valores
npm run db:migrate            # cria o banco e aplica as migrations
npm run db:seed-admin         # cria o administrador (ADMIN_EMAIL / ADMIN_PASSWORD do .env)
```

## Execução

```bash
npm run dev                   # desenvolvimento em http://localhost:3000
npm run build && npm start    # produção
```

Em produção, sirva a aplicação por HTTPS: o cookie de sessão é marcado como `Secure`.

## Testes e verificação

```bash
npm test                      # 128 testes (auth, RBAC, marketplace, comparador, negociação, chat, compras, pagamentos, avaliações, painéis, migrations)
npm run typecheck
```

## Backup

```bash
npm run db:backup             # copia consistente do banco para ./backups (mantém as 14 mais recentes)
```

Agende o comando (cron/systemd timer) e copie a pasta `backups` para fora do servidor. Detalhes em `docs/arquitetura.md`.

## Perfis

| Perfil | Como nasce | Área |
|---|---|---|
| cliente | cadastro público | `/conta` |
| vendedor | cadastro público ("Quero vender") | `/vendedor` |
| admin | somente por `npm run db:seed-admin` | `/admin` |

## E-mail

Em desenvolvimento o link de recuperação de senha aparece no console do servidor. Para produção, implemente o envio real em `src/server/services/mail.ts`.

## Fase 2: marketplace

Lojas, produtos, categorias, imagens, estoque, busca com filtros, página de produto e página da loja. Novo no `.env`: `UPLOAD_DIR`. Rode `npm run db:migrate` (a migration 0003 é aplicada automaticamente ao subir o app).

Fluxo para testar: crie uma conta de **vendedor** → crie a loja em `/vendedor` → entre como admin (`npm run db:seed-admin`) e aprove a loja em `/admin` → cadastre produtos em `/vendedor/produtos/novo` → veja na home e em `/buscar`. Faça backup do banco **e** da pasta `UPLOAD_DIR`.

## Fase 3: comparador, negociação e chat

Comparação de ofertas entre lojas (mesmo produto = mesmo GTIN, ou mesma marca/modelo/versão e condição), propostas e contrapropostas, chat cliente × vendedor e notificações. A migration `0004` é aplicada automaticamente ao subir o app (ou com `npm run db:migrate`). Sem novas variáveis no `.env`.

Fluxo para testar (duas lojas vendendo o mesmo produto):

1. Crie duas contas de **vendedor**, uma loja em cada, e aprove ambas em `/admin`.
2. Cadastre o **mesmo produto** nas duas lojas (mesma marca, modelo e versão, ou o mesmo GTIN) com preços, fretes e prazos diferentes.
3. Crie uma conta de **cliente**, abra o produto: aparece "Compare com outras lojas" e a página `/comparar/{id}` mostra as ofertas lado a lado.
4. Como cliente, envie uma proposta (mínimo 50% do preço). O vendedor vê em **Negociações**, aceita, recusa ou contrapropõe. A conversa e os avisos acompanham cada passo.
5. Aceite: a condição fica válida por 48h, uso único. O carrinho que a consome chega na Fase 4.

Decisões, regras e pendências: `docs/arquitetura.md` (seção Fase 3). Rotas: `docs/api.md`.

## Fases 4 e 5: compras e administração

Carrinho multivendedor, checkout (um pedido por loja), pedidos com acompanhamento, pagamento (sandbox + webhook assinado), envio, avaliações verificadas, favoritos, denúncias e painéis de vendedor e administrador. Novas variáveis no `.env`: `PAYMENT_PROVIDER`, `PAYMENT_WEBHOOK_SECRET`. A migration `0005` é aplicada automaticamente.

Fluxo para testar:

1. Com a loja e o produto da Fase 2/3 prontos, entre como **cliente**, abra o produto e toque em **Adicionar ao carrinho** (ou negocie e use **Comprar com este preço** na negociação aceita).
2. Em `/carrinho` confira o frete por loja; em `/checkout` cadastre o endereço, escolha Pix/boleto/cartão e confirme.
3. Em `/pedidos/{id}` use **Simular pagamento (teste)** (só no sandbox). A loja vê o pedido pago em `/vendedor/pedidos`, inicia a preparação e informa o envio.
4. O cliente confirma o recebimento e então avalia o produto e a loja.
5. Como admin: `/admin` (indicadores), `/admin/operacao`, `/admin/moderacao` (denúncias e avaliações), `/admin/auditoria`, `/admin/configuracoes` (comissão e prazo de pagamento).

Documentação: `docs/arquitetura.md` (decisões, regras e limitações), `docs/api.md`, `docs/modelo-er.md`, `docs/dicionario-de-dados.md`, `docs/operacao.md` (instalação, produção, backup e restauração).

## Deploy rápido no Render Free (armazenamento temporário)

1. Envie este projeto para um repositório GitHub.
2. No Render, escolha **New → Blueprint** e conecte o repositório.
3. O Render detectará `render.yaml`. Selecione o serviço `merkcep` e informe `ADMIN_EMAIL`, `ADMIN_PASSWORD` (mínimo de 10 caracteres) e `APP_URL` (URL pública HTTPS do serviço).
4. Confirme a criação usando o plano **Free** e aguarde o build/deploy.

**Limitação importante do Render Free:** esta configuração usa SQLite e arquivos em `/tmp` porque o plano Free não fornece disco persistente. Banco, imagens, sessões e demais arquivos locais podem desaparecer quando a instância reiniciar, dormir ou for substituída. Pagamentos ficam em `sandbox`; não recebe dinheiro real. Use esta configuração para demonstração/testes, não como produção com dados reais. Para produção, configure banco e armazenamento externos persistentes.
