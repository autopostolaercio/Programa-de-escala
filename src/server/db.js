import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

// Abre o banco e aplica, em ordem, as migrações que ainda não foram aplicadas.
export function abrirBanco(arquivo, pastaMigracoes) {
  if (arquivo !== ":memory:") mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec("CREATE TABLE IF NOT EXISTS migracoes (nome TEXT PRIMARY KEY, aplicada_em TEXT NOT NULL)");
  const feitas = new Set(db.prepare("SELECT nome FROM migracoes").all().map(r => r.nome));
  for (const arq of readdirSync(pastaMigracoes).filter(f => f.endsWith(".sql")).sort()) {
    if (feitas.has(arq)) continue;
    db.exec("BEGIN");
    try {
      db.exec(readFileSync(path.join(pastaMigracoes, arq), "utf8"));
      db.prepare("INSERT INTO migracoes (nome, aplicada_em) VALUES (?, ?)").run(arq, new Date().toISOString());
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw new Error(`Falha na migração ${arq}: ${e.message}`);
    }
  }
  return db;
}
