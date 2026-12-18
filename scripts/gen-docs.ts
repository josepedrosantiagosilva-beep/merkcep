/** Gera docs/dicionario-de-dados.md e o diagrama ER (Mermaid) a partir do schema real das migrations. Uso: npx tsx scripts/gen-docs.ts */
import fs from "node:fs";
import { openDatabase } from "../src/lib/db/client";
import { runMigrations } from "../src/lib/db/migrate";

const db = openDatabase(":memory:");
runMigrations(db.$client);
const q = <T,>(sql: string) => db.$client.prepare(sql).all() as T[];
const tables = q<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);

let md = "# Dicionário de dados\n\nGerado de `src/lib/db/migrations` por `npx tsx scripts/gen-docs.ts`. Dinheiro em centavos (INTEGER); datas em ISO-8601 UTC (TEXT).\n\n";
let er = "```mermaid\nerDiagram\n";
for (const t of tables) {
  const cols = q<{ name: string; type: string; notnull: number; pk: number; dflt_value: string | null }>(`PRAGMA table_info(${t})`);
  const fks = q<{ from: string; table: string; on_delete: string }>(`PRAGMA foreign_key_list(${t})`);
  const idx = q<{ name: string; unique: number; partial: number }>(`PRAGMA index_list(${t})`).filter((i) => !i.name.startsWith("sqlite_autoindex"));
  md += `## ${t}\n\n| Coluna | Tipo | Obrigatório | Chave | Observação |\n|---|---|---|---|---|\n`;
  for (const c of cols) {
    const fk = fks.find((f) => f.from === c.name);
    md += `| ${c.name} | ${c.type || "—"} | ${c.notnull || c.pk ? "sim" : "não"} | ${c.pk ? "PK" : fk ? `FK → ${fk.table}` : ""} | ${fk ? `ao apagar: ${fk.on_delete}` : c.dflt_value ? `padrão ${c.dflt_value.replace(/\|/g, "/")}` : ""} |\n`;
  }
  if (idx.length) md += `\nÍndices: ${idx.map((i) => `\`${i.name}\`${i.unique ? " (único)" : ""}${i.partial ? " (parcial)" : ""}`).join(", ")}\n`;
  md += "\n";
  er += `  ${t} {\n${cols.map((c) => `    ${(c.type || "TEXT").split("(")[0]} ${c.name}${c.pk ? " PK" : fks.some((f) => f.from === c.name) ? " FK" : ""}`).join("\n")}\n  }\n`;
  for (const f of fks) er += `  ${f.table} ||--o{ ${t} : "${f.from}"\n`;
}
er += "```\n";
fs.writeFileSync("docs/dicionario-de-dados.md", md);
fs.writeFileSync("docs/modelo-er.md", `# Modelo entidade-relacionamento\n\nDiagrama gerado do schema real (${tables.length} tabelas). Abra em um visualizador Mermaid (GitHub, VS Code, mermaid.live). Detalhes de colunas e índices: \`dicionario-de-dados.md\`.\n\n${er}`);
console.log(`${tables.length} tabelas documentadas`);
