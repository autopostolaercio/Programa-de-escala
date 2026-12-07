import { hashSenha } from "./auth.js";

export function criarUsuarios(db) {
  const porEmail = db.prepare("SELECT id, email, nome, senha_hash, ativo FROM usuarios WHERE email = ?");
  const porId = db.prepare("SELECT id, email, nome, ativo FROM usuarios WHERE id = ?");
  const contar = db.prepare("SELECT COUNT(*) AS n FROM usuarios");
  const inserir = db.prepare("INSERT INTO usuarios (email, nome, senha_hash) VALUES (?, ?, ?)");
  const trocar = db.prepare("UPDATE usuarios SET senha_hash = ? WHERE email = ?");
  return {
    porEmail: e => porEmail.get(String(e).trim()) ?? null,
    porId: id => porId.get(id) ?? null,
    total: () => contar.get().n,
    criar({ email, nome, senha }) { inserir.run(email.trim(), nome.trim(), hashSenha(senha)); },
    trocarSenha(email, senha) { return trocar.run(hashSenha(senha), email.trim()).changes > 0; }
  };
}
