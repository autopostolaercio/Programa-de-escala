import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { abrirBanco } from "./db.js";
import { criarEscala } from "./escala.js";
import { criarPresencas } from "./presencas.js";
import { criarUsuarios } from "./usuarios.js";
import * as auth from "./auth.js";

import { criarApi, ErroHttp, SEGURANCA } from "./api.js";

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json"
};
async function lerCorpo(req) {
  const partes = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > 100_000) throw new ErroHttp(413, "Pedido grande demais");
    partes.push(c);
  }
  if (!n) return {};
  if (!(req.headers["content-type"] || "").startsWith("application/json")) throw new ErroHttp(415, "Envie JSON");
  try { return JSON.parse(Buffer.concat(partes).toString("utf8")); } catch { throw new ErroHttp(400, "JSON inválido"); }
}
function checarOrigem(req) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origem = req.headers.origin;
  if (!origem) return;
  let host = "";
  try { host = new URL(origem).host; } catch { /* origem inválida */ }
  if (host !== req.headers.host) throw new ErroHttp(403, "Origem não permitida");
}
function enviarJson(res, status, corpo, cabecalhos = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cabecalhos });
  res.end(JSON.stringify(corpo));
}

export function criarApp({ config, buscar }) {
  const db = abrirBanco(config.banco, path.join(config.raiz, "src", "server", "migrations"));
  const escala = criarEscala({ meses: config.meses, buscar, cacheMs: config.cacheMs });
  const presencas = criarPresencas(db);
  const usuarios = criarUsuarios(db);
  const limitador = auth.criarLimitador();

  const a = config.adminInicial;
  if (usuarios.total() === 0 && a.email && a.senha.length >= 8) {
    usuarios.criar({ email: a.email, nome: a.nome || a.email, senha: a.senha });
    console.log(`Administrador inicial criado: ${a.email}`);
  }

  const cookie = (valor, maxAge) => `sessao=${valor}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${config.producao ? "; Secure" : ""}`;
  const ipDe = req => (config.confiarProxy && (req.headers["x-forwarded-for"] || "").split(",")[0].trim()) || req.socket.remoteAddress || "";
  const sessao = {
    autenticar(cookieRecebido) {
      const id = auth.lerSessao(auth.lerCookie(cookieRecebido, "sessao"), config.segredo);
      const usuario = id ? usuarios.porId(id) : null;
      return usuario?.ativo ? usuario : null;
    },
    entrar(email, senha, ip) {
      const chave = ip + "|" + email.toLowerCase();
      if (limitador.bloqueado(chave)) throw new ErroHttp(429, "Muitas tentativas. Espere 15 minutos.");
      const usuario = usuarios.porEmail(email);
      const ok = auth.verificarSenha(senha, usuario?.senha_hash ?? auth.HASH_FALSO) && usuario?.ativo;
      if (!ok) {
        limitador.falhou(chave);
        throw new ErroHttp(401, "E-mail ou senha incorretos");
      }
      limitador.ok(chave);
      return { usuario, cookie: cookie(auth.criarSessao(usuario.id, config.segredo), 30 * 86400) };
    },
    sair: () => cookie("", 0)
  };
  const api = criarApi({ escala, presencas: () => presencas, sessao });

  async function servirEstatico(res, caminho) {
    let rel;
    try { rel = decodeURIComponent(caminho); } catch { throw new ErroHttp(400, "Endereço inválido"); }
    let arq = path.normalize(path.join(config.web, rel));
    if (arq !== config.web && !arq.startsWith(config.web + path.sep)) throw new ErroHttp(404, "Não encontrado");
    let st = await stat(arq).catch(() => null);
    if (st && st.isDirectory()) {
      if (!rel.endsWith("/")) { res.writeHead(301, { Location: rel + "/" }); return res.end(); }
      arq = path.join(arq, "index.html");
      st = await stat(arq).catch(() => null);
    }
    if (!st || !st.isFile()) throw new ErroHttp(404, "Não encontrado");
    res.writeHead(200, { "Content-Type": TIPOS[path.extname(arq)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(await readFile(arq));
  }

  const servidor = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      for (const [k, v] of Object.entries(SEGURANCA)) res.setHeader(k, v);
      if (url.pathname.startsWith("/api/")) {
        checarOrigem(req);
        const corpo = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) ? await lerCorpo(req) : {};
        const r = await api({ metodo: req.method, url, corpo, ip: ipDe(req), cookieRecebido: req.headers.cookie });
        return enviarJson(res, r.status || 200, r.json, r.cabecalhos);
      }
      if (req.method !== "GET") throw new ErroHttp(405, "Método não permitido");
      await servirEstatico(res, url.pathname);
    } catch (e) {
      const status = e instanceof ErroHttp ? e.status : 500;
      if (status === 500) console.error(e);
      if (res.headersSent) return res.end();
      enviarJson(res, status, { erro: status === 500 ? "Erro interno" : e.message });
    }
  });
  return { servidor, db, usuarios, presencas, escala };
}
