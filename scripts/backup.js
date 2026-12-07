// Gera uma cópia consistente do banco em data/backups/escala-AAAA-MM-DD.db
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { carregarConfig } from "../src/server/config.js";
import { abrirBanco } from "../src/server/db.js";

const config = carregarConfig({ ...process.env, NODE_ENV: "" });
const db = abrirBanco(config.banco, path.join(config.raiz, "src", "server", "migrations"));
const pasta = path.join(path.dirname(config.banco), "backups");
mkdirSync(pasta, { recursive: true });
const destino = path.join(pasta, `escala-${new Date().toISOString().slice(0, 10)}.db`);
if (existsSync(destino)) rmSync(destino);
db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
console.log("Backup criado em", destino);
