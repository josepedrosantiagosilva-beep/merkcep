import { describe, expect, it } from "vitest";
import { openDatabase } from "@/lib/db/client";
import { runMigrations } from "@/lib/db/migrate";

describe("migrations", () => {
  it("aplica uma vez e é idempotente", () => {
    const db = openDatabase(":memory:");
    expect(runMigrations(db.$client)).toEqual(["0001_init.sql", "0002_seed_rbac.sql", "0003_marketplace.sql", "0004_negotiation_chat.sql", "0005_commerce.sql"]);
    expect(runMigrations(db.$client)).toEqual([]);
  });

  it("mantém chaves estrangeiras ativas e o banco íntegro", () => {
    const db = openDatabase(":memory:");
    runMigrations(db.$client);
    expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(db.$client.pragma("foreign_key_check")).toEqual([]);
    expect(db.$client.pragma("integrity_check", { simple: true })).toBe("ok");
  });
});
