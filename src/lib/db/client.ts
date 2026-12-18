import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import { runMigrations } from "./migrate";

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

/** Abre uma conexão com todos os PRAGMAs obrigatórios. */
export function openDatabase(file: string): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("synchronous = NORMAL");
  sqlite.pragma("busy_timeout = 5000");
  return drizzle(sqlite, { schema }) as Db;
}

const g = globalThis as unknown as { __merkcepDb?: Db };

/** Conexão única do processo (reutilizada entre recarregamentos em desenvolvimento). */
export function getDb(): Db {
  if (!g.__merkcepDb) {
    const db = openDatabase(process.env.DATABASE_PATH ?? "./data/merkcep.db");
    runMigrations(db.$client);
    g.__merkcepDb = db;
  }
  return g.__merkcepDb;
}
