import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashSenha(senha) {
  const sal = randomBytes(16);
  return `scrypt$${sal.toString("hex")}$${scryptSync(senha, sal, 64).toString("hex")}`;
}
export function verificarSenha(senha, guardado) {
  const [alg, sal, hash] = String(guardado).split("$");
  if (alg !== "scrypt" || !sal || !hash) return false;
  const esperado = Buffer.from(hash, "hex");
  const obtido = scryptSync(senha, Buffer.from(sal, "hex"), esperado.length);
  return esperado.length === obtido.length && timingSafeEqual(esperado, obtido);
}
// Usado quando o e-mail não existe, para o tempo de resposta não revelar quais e-mails são válidos
export const HASH_FALSO = hashSenha("senha-falsa-para-igualar-o-tempo");

const b64 = t => Buffer.from(t).toString("base64url");
const assinar = (texto, segredo) => createHmac("sha256", segredo).update(texto).digest("base64url");

export function criarSessao(usuarioId, segredo, dias = 30, agora = Date.now()) {
  const corpo = b64(JSON.stringify({ u: usuarioId, exp: agora + dias * 86400000 }));
  return corpo + "." + assinar(corpo, segredo);
}
export function lerSessao(token, segredo, agora = Date.now()) {
  const [corpo, ass] = String(token || "").split(".");
  if (!corpo || !ass) return null;
  const esperado = assinar(corpo, segredo);
  if (ass.length !== esperado.length || !timingSafeEqual(Buffer.from(ass), Buffer.from(esperado))) return null;
  try {
    const d = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8"));
    return d.exp > agora ? d.u : null;
  } catch { return null; }
}
export function lerCookie(cabecalho, nome) {
  for (const parte of String(cabecalho || "").split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nome) return v.join("=");
  }
  return null;
}
// Limita tentativas de login erradas: 5 falhas bloqueiam por 15 minutos
export function criarLimitador({ max = 5, janelaMs = 15 * 60 * 1000 } = {}) {
  const falhas = new Map();
  return {
    bloqueado(chave, agora = Date.now()) { const f = falhas.get(chave); return !!f && f.n >= max && agora - f.ultimo < janelaMs; },
    falhou(chave, agora = Date.now()) { const f = falhas.get(chave); falhas.set(chave, { n: f && agora - f.ultimo < janelaMs ? f.n + 1 : 1, ultimo: agora }); },
    ok(chave) { falhas.delete(chave); }
  };
}
