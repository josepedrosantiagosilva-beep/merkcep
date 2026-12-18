# Instalação, execução, backup e produção

## Instalação (desenvolvimento)
```bash
npm install
cp .env.example .env     # ajuste ADMIN_EMAIL e ADMIN_PASSWORD
npm run db:migrate
npm run db:seed-admin
npm run dev              # http://localhost:3000
```

## Execução (produção)
```bash
npm run build && npm start
```
- Sirva por **HTTPS** (o cookie de sessão é `Secure`) e configure o proxy reverso para enviar `X-Forwarded-For` e o cabeçalho `Host` corretos (a proteção CSRF compara `Origin` com `Host`).
- **Um único processo** acessa o SQLite. Não rode duas instâncias apontando para o mesmo arquivo.
- Variáveis (`.env.example`): `DATABASE_PATH`, `UPLOAD_DIR`, `BACKUP_DIR`, `SESSION_TTL_DAYS`, `APP_URL`, `ADMIN_*`, `PAYMENT_PROVIDER`, `PAYMENT_WEBHOOK_SECRET`.

## Verificação
```bash
npm test            # 128 testes
npm run typecheck
npm run build
npm run docs:gen    # regenera dicionário de dados e diagrama ER
```

## Backup e restauração
- `npm run db:backup`: cópia consistente (API de backup do SQLite) em `BACKUP_DIR`, mantém as 14 mais recentes.
- Agende diariamente (ex.: `0 3 * * * cd /app && npm run db:backup`) e copie `BACKUP_DIR` **e** `UPLOAD_DIR` para fora do servidor.
- Restaurar: pare o app, substitua `data/merkcep.db` pelo arquivo do backup (apague `merkcep.db-wal` e `merkcep.db-shm`), restaure `UPLOAD_DIR` do mesmo dia, suba o app. Teste a restauração periodicamente.
- Retenção/exclusão: produtos e pedidos nunca são apagados (arquivamento lógico); apagar um usuário remove perfil, endereços, sessões e papéis, mas pedidos exigem o cliente (`ON DELETE RESTRICT`), preservando o histórico financeiro. Para pedidos do titular que pede exclusão (LGPD), anonimizar os dados pessoais em vez de apagar o registro fiscal.

## Checklist antes de vender de verdade
1. Escolher o gateway, implementar `createCharge`, configurar `PAYMENT_PROVIDER` (≠ sandbox) e `PAYMENT_WEBHOOK_SECRET` (`openssl rand -hex 32`), cadastrar a URL do webhook e testar aprovação, recusa, repetição e pagamento tardio.
2. Implementar o envio de e-mail em `src/server/services/mail.ts`.
3. Trocar a senha do admin inicial e remover `ADMIN_PASSWORD` do `.env`.
4. Agendar backup e testar a restauração.
5. Agendar a limpeza periódica (sessões vencidas, tentativas de login antigas) e, opcionalmente, `expireDue`/`expireUnpaidOrders` por cron.
6. Hospedar as fontes localmente (hoje usa as do sistema) e mover as imagens para armazenamento de objetos se houver mais de um servidor.
7. Revisar termos de uso e política de privacidade (LGPD) com assessoria jurídica; o app não traz esses textos.
8. Fazer teste de usabilidade com pessoas reais e revisão de segurança independente.
