import { describe, expect, it } from "vitest";
import { testDb, validUser } from "./helpers";
import { getSessionUser, login, logout, register, requestPasswordReset, resetPassword, MAX_EMAIL_FAILURES } from "@/server/services/auth";
import { outbox } from "@/server/services/mail";
import { AppError } from "@/server/errors";
import { ZodError } from "zod";
import { findUserByEmail, createUser } from "@/server/repositories/users";
import { hashPassword } from "@/server/security";

describe("cadastro", () => {
  it("cria conta, perfil, papel e sessão; senha fica em Argon2id", async () => {
    const db = testDb();
    const { token } = await register(db, validUser);
    const u = findUserByEmail(db, validUser.email)!;
    expect(u.passwordHash.startsWith("$argon2id$")).toBe(true);
    const s = getSessionUser(db, token)!;
    expect(s.roles).toEqual(["cliente"]);
    expect(s.fullName).toBe("Maria da Silva");
  });

  it("rejeita e-mail duplicado (sem diferenciar maiúsculas)", async () => {
    const db = testDb();
    await register(db, validUser);
    await expect(register(db, { ...validUser, email: "MARIA@exemplo.com" })).rejects.toMatchObject({ status: 409 });
  });

  it("valida senha curta e e-mail inválido", async () => {
    const db = testDb();
    await expect(register(db, { ...validUser, password: "curta" })).rejects.toBeInstanceOf(ZodError);
    await expect(register(db, { ...validUser, email: "x" })).rejects.toBeInstanceOf(ZodError);
  });

  it("não permite se cadastrar como admin", async () => {
    const db = testDb();
    await expect(register(db, { ...validUser, accountType: "admin" })).rejects.toBeInstanceOf(ZodError);
  });
});

describe("login e sessão", () => {
  it("entra com credenciais corretas e encerra a sessão no logout", async () => {
    const db = testDb();
    await register(db, validUser);
    const { token } = await login(db, { email: validUser.email, password: validUser.password });
    expect(getSessionUser(db, token)).not.toBeNull();
    logout(db, token);
    expect(getSessionUser(db, token)).toBeNull();
  });

  it("usa a mesma mensagem para senha errada e e-mail inexistente", async () => {
    const db = testDb();
    await register(db, validUser);
    const a = await login(db, { email: validUser.email, password: "errada-errada" }).catch((e: AppError) => e);
    const b = await login(db, { email: "outro@exemplo.com", password: "errada-errada" }).catch((e: AppError) => e);
    expect((a as AppError).message).toBe((b as AppError).message);
    expect((a as AppError).status).toBe(401);
  });

  it("bloqueia após muitas tentativas falhas", async () => {
    const db = testDb();
    await register(db, validUser);
    for (let i = 0; i < MAX_EMAIL_FAILURES; i++) {
      await login(db, { email: validUser.email, password: "errada-errada" }).catch(() => {});
    }
    await expect(login(db, { email: validUser.email, password: validUser.password })).rejects.toMatchObject({ status: 429 });
  });

  it("expira sessões vencidas", async () => {
    const db = testDb();
    const { token } = await register(db, validUser);
    db.$client.prepare("UPDATE user_sessions SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    expect(getSessionUser(db, token)).toBeNull();
  });

  it("impede login de conta bloqueada e invalida a sessão existente", async () => {
    const db = testDb();
    const { token } = await register(db, validUser);
    db.$client.prepare("UPDATE users SET status = 'blocked'").run();
    expect(getSessionUser(db, token)).toBeNull();
    await expect(login(db, { email: validUser.email, password: validUser.password })).rejects.toMatchObject({ status: 403 });
  });
});

describe("recuperação de senha", () => {
  it("envia link, troca a senha, invalida sessões e não aceita reuso", async () => {
    const db = testDb();
    const { token: oldSession } = await register(db, validUser);
    outbox.length = 0;
    await requestPasswordReset(db, { email: validUser.email });
    expect(outbox).toHaveLength(1);
    const resetToken = /token=([\w-]+)/.exec(outbox[0].text)![1];

    await resetPassword(db, { token: resetToken, password: "nova-senha-456" });
    expect(getSessionUser(db, oldSession)).toBeNull();
    await expect(login(db, { email: validUser.email, password: validUser.password })).rejects.toMatchObject({ status: 401 });
    await expect(login(db, { email: validUser.email, password: "nova-senha-456" })).resolves.toBeTruthy();
    await expect(resetPassword(db, { token: resetToken, password: "outra-senha-789" })).rejects.toMatchObject({ status: 400 });
  });

  it("não revela se o e-mail existe e não envia nada para desconhecidos", async () => {
    const db = testDb();
    outbox.length = 0;
    await expect(requestPasswordReset(db, { email: "ninguem@exemplo.com" })).resolves.toBeUndefined();
    expect(outbox).toHaveLength(0);
  });

  it("rejeita token inválido ou expirado", async () => {
    const db = testDb();
    await register(db, validUser);
    outbox.length = 0;
    await requestPasswordReset(db, { email: validUser.email });
    const t = /token=([\w-]+)/.exec(outbox[0].text)![1];
    db.$client.prepare("UPDATE password_resets SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    await expect(resetPassword(db, { token: t, password: "nova-senha-456" })).rejects.toMatchObject({ status: 400 });
    await expect(resetPassword(db, { token: "x".repeat(30), password: "nova-senha-456" })).rejects.toMatchObject({ status: 400 });
  });
});

describe("permissões (RBAC)", () => {
  it("atribui permissões por papel", async () => {
    const db = testDb();
    const c = getSessionUser(db, (await register(db, validUser)).token)!;
    const v = getSessionUser(db, (await register(db, { ...validUser, email: "loja@exemplo.com", accountType: "vendedor" })).token)!;
    const adm = createUser(db, { email: "adm@exemplo.com", passwordHash: await hashPassword("senha-admin-123"), fullName: "Adm", roles: ["admin"] });
    const a = getSessionUser(db, (await login(db, { email: "adm@exemplo.com", password: "senha-admin-123" })).token)!;
    expect(adm.id).toBe(a.id);

    expect(c.permissions).toContain("negotiations:create");
    expect(c.permissions).not.toContain("products:manage_own");
    expect(v.permissions).toContain("products:manage_own");
    expect(v.permissions).not.toContain("admin:access");
    expect(a.permissions).toContain("users:manage");
  });
});

describe("integridade do banco", () => {
  it("mantém chaves estrangeiras ativas e exclui dados em cascata", async () => {
    const db = testDb();
    expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
    await register(db, validUser);
    expect(() => db.$client.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (999, 1)").run()).toThrow();
    db.$client.prepare("DELETE FROM users").run();
    expect(db.$client.prepare("SELECT count(*) n FROM user_profiles").get()).toEqual({ n: 0 });
  });

  it("permite só um endereço padrão por usuário", async () => {
    const db = testDb();
    const { userId } = await register(db, validUser);
    const ins = db.$client.prepare(
      "INSERT INTO user_addresses (user_id, cep, street, number, district, city, uf, is_default) VALUES (?, '63800000', 'Rua A', '1', 'Centro', 'Quixeramobim', 'CE', 1)",
    );
    ins.run(userId);
    expect(() => ins.run(userId)).toThrow();
  });
});

describe("administração", () => {
  it("bloqueia usuário, derruba suas sessões e registra auditoria; não bloqueia a si mesmo", async () => {
    const { changeUserStatus } = await import("@/server/services/admin");
    const db = testDb();
    const cust = await register(db, validUser);
    createUser(db, { email: "adm@exemplo.com", passwordHash: await hashPassword("senha-admin-123"), fullName: "Adm", roles: ["admin"] });
    const admin = getSessionUser(db, (await login(db, { email: "adm@exemplo.com", password: "senha-admin-123" })).token)!;

    changeUserStatus(db, admin, cust.userId, "blocked");
    expect(getSessionUser(db, cust.token)).toBeNull();
    expect(db.$client.prepare("SELECT count(*) n FROM audit_logs WHERE action = 'admin.user_blocked'").get()).toEqual({ n: 1 });
    expect(() => changeUserStatus(db, admin, admin.id, "blocked")).toThrow();
  });
});
