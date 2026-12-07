// Uso: npm run criar-admin -- email@exemplo.com "Nome da pessoa"
// Se o e-mail já existir, troca a senha dele.
import { createInterface } from "node:readline";
import path from "node:path";
import { carregarConfig } from "../src/server/config.js";
import { abrirBanco } from "../src/server/db.js";
import { criarUsuarios } from "../src/server/usuarios.js";

const [email, ...resto] = process.argv.slice(2);
if (!email) { console.error('Uso: npm run criar-admin -- email@exemplo.com "Nome"'); process.exit(1); }

function perguntarSenha(texto) {
  return new Promise(resolve => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(texto)) process.stdout.write(s); }; // não mostra o que é digitado
    rl.question(texto, r => { rl.close(); process.stdout.write("\n"); resolve(r); });
  });
}

const config = carregarConfig({ ...process.env, NODE_ENV: "" });
const usuarios = criarUsuarios(abrirBanco(config.banco, path.join(config.raiz, "src", "server", "migrations")));
const senha = process.env.ADMIN_SENHA || await perguntarSenha("Senha (mínimo 8 caracteres): ");
if (senha.length < 8) { console.error("A senha precisa ter pelo menos 8 caracteres."); process.exit(1); }

if (usuarios.porEmail(email)) {
  usuarios.trocarSenha(email, senha);
  console.log(`Senha de ${email} atualizada.`);
} else {
  usuarios.criar({ email, nome: resto.join(" ") || email, senha });
  console.log(`Administrador ${email} criado.`);
}
