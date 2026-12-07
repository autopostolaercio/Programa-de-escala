import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function carregarConfig(env = process.env) {
  const producao = env.NODE_ENV === "production";
  const segredo = env.SESSION_SECRET || "";
  if (producao && segredo.length < 32) {
    throw new Error("Defina SESSION_SECRET com pelo menos 32 caracteres.");
  }
  return {
    raiz,
    producao,
    porta: Number(env.PORT || 3000),
    banco: env.DATABASE_FILE ? path.resolve(env.DATABASE_FILE) : path.join(raiz, "data", "escala.db"),
    segredo: segredo || "chave-apenas-para-desenvolvimento-local-0000",
    confiarProxy: /^(sim|1|true)$/i.test(env.CONFIAR_PROXY || ""),
    meses: JSON.parse(readFileSync(path.join(raiz, "config", "meses.json"), "utf8")),
    web: path.join(raiz, "src", "web"),
    cacheMs: 5 * 60 * 1000,
    adminInicial: { email: env.ADMIN_EMAIL || "", nome: env.ADMIN_NOME || "", senha: env.ADMIN_SENHA || "" }
  };
}
