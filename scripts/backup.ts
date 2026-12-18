import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

async function main() {
  const src = process.env.DATABASE_PATH ?? "./data/merkcep.db";
  const dir = process.env.BACKUP_DIR ?? "./backups";
  const keep = Number(process.env.BACKUP_KEEP ?? 14);
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dest = path.join(dir, `merkcep-${stamp}.db`);

  const db = new Database(src, { readonly: true });
  await db.backup(dest); // cópia consistente, mesmo com o app rodando
  db.close();

  const files = fs.readdirSync(dir).filter((f) => /^merkcep-.*\.db$/.test(f)).sort();
  for (const old of files.slice(0, Math.max(0, files.length - keep))) fs.unlinkSync(path.join(dir, old));
  console.log(`Backup criado: ${dest}`);
}

main();
