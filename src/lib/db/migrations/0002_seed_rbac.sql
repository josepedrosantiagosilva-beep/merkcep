INSERT INTO roles (name) VALUES ('cliente'), ('vendedor'), ('admin');

INSERT INTO permissions (code, description) VALUES
  ('account:manage_own', 'Gerenciar a própria conta, endereços e perfil'),
  ('orders:view_own', 'Consultar os próprios pedidos'),
  ('negotiations:create', 'Enviar propostas a vendedores'),
  ('store:manage_own', 'Gerenciar a própria loja'),
  ('products:manage_own', 'Gerenciar os próprios produtos e ofertas'),
  ('negotiations:respond', 'Responder propostas recebidas'),
  ('sales:view_own', 'Consultar as próprias vendas'),
  ('admin:access', 'Acessar o painel administrativo'),
  ('users:manage', 'Gerenciar e bloquear usuários'),
  ('stores:approve', 'Aprovar ou bloquear lojas'),
  ('audit:view', 'Consultar logs de auditoria');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON
  (r.name = 'cliente' AND p.code IN ('account:manage_own','orders:view_own','negotiations:create'))
  OR (r.name = 'vendedor' AND p.code IN ('account:manage_own','orders:view_own','negotiations:create','store:manage_own','products:manage_own','negotiations:respond','sales:view_own'))
  OR (r.name = 'admin');
