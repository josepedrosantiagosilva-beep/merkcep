import { openDatabase } from "../src/lib/db/client";
import { runMigrations } from "../src/lib/db/migrate";

const db = openDatabase(process.env.DATABASE_PATH ?? "./data/merkcep.db");
const done = runMigrations(db.$client);
console.log(done.length ? `Migrations aplicadas: ${done.join(", ")}` : "Banco já está atualizado.");
