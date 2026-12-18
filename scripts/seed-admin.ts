import { openDatabase } from "../src/lib/db/client";
import { runMigrations } from "../src/lib/db/migrate";
import { createUser, findUserByEmail } from "../src/server/repositories/users";
import { hashPassword } from "../src/server/security";

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || password.length < 10) {
    console.error("Defina ADMIN_EMAIL e ADMIN_PASSWORD (mínimo de 10 caracteres).");
    process.exit(1);
  }
  const db = openDatabase(process.env.DATABASE_PATH ?? "./data/merkcep.db");
  runMigrations(db.$client);
  if (findUserByEmail(db, email)) {
    console.log("O administrador já existe.");
    return;
  }
  createUser(db, { email, passwordHash: await hashPassword(password), fullName: "Administrador", roles: ["admin"] });
  console.log(`Administrador criado: ${email}`);
}

main();
