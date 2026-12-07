import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { abrirBanco } from "./db.js";
import { criarEscala, norm } from "./escala.js";
import { criarPresencas } from "./presencas.js";
import { criarUsuarios } from "./usuarios.js";
import * as auth from "./auth.js";

class ErroHttp extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json"
};
const SEGURANCA = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    + "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
};
const SITUACOES = ["presente", "falta", "atestado"];

/* ----- validações ----- */
function validarData(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new ErroHttp(400, "Data inválida");
  const [a, m, d] = s.split("-").map(Number), x = new Date(Date.UTC(a, m - 1, d));
  if (x.getUTCFullYear() !== a || x.getUTCMonth() !== m - 1 || x.getUTCDate() !== d) throw new ErroHttp(400, "Data inválida");
  return s;
}
function validarMes(s) {
  if (typeof s !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) throw new ErroHttp(400, "Mês inválido");
  return s;
}
function validarNome(s) {
  const n = norm(typeof s === "string" ? s : "");
  if (!n || n.length > 100) throw new ErroHttp(400, "Nome inválido");
  return n;
}
function validarSituacao(s, aceitaNulo) {
  if (s === null && aceitaNulo) return null;
  if (!SITUACOES.includes(s)) throw new ErroHttp(400, "Situação inválida");
  return s;
}
function validarItem(i) {
  if (!i || typeof i !== "object") throw new ErroHttp(400, "Item inválido");
  return { funcionario: validarNome(i.funcionario), situacao: validarSituacao(i.situacao, true), obs: typeof i.obs === "string" ? i.obs.slice(0, 300) : null };
}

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
  const usuarioDe = req => {
    const id = auth.lerSessao(auth.lerCookie(req.headers.cookie, "sessao"), config.segredo);
    const u = id ? usuarios.porId(id) : null;
    return u && u.ativo ? u : null;
  };

  async function api(req, url, corpo, usuario) {
    const metodo = req.method, rota = url.pathname;
    const exigir = () => { if (!usuario) throw new ErroHttp(401, "Faça login para continuar"); return usuario; };
    let m;

    if (metodo === "GET" && rota === "/api/saude") return { json: { ok: true } };

    /* --- escala (pública) --- */
    if (metodo === "GET" && rota === "/api/escala/meses") return { json: escala.listar() };
    if (metodo === "GET" && (m = rota.match(/^\/api\/escala\/(\d{4}-\d{2})$/))) {
      const cfg = config.meses.find(x => x.id === m[1]);
      if (!cfg) throw new ErroHttp(404, "Mês não cadastrado");
      const r = await escala.lerMes(m[1]);
      if (!r) throw new ErroHttp(503, "Escala indisponível no momento");
      return { json: { id: cfg.id, nome: cfg.nome, ...r.dados, atualizadoEm: r.em } };
    }

    /* --- login --- */
    if (metodo === "POST" && rota === "/api/auth/login") {
      const email = String(corpo.email || "").trim(), senha = String(corpo.senha || "");
      const chave = ipDe(req) + "|" + email.toLowerCase();
      if (limitador.bloqueado(chave)) throw new ErroHttp(429, "Muitas tentativas. Espere 15 minutos.");
      const u = usuarios.porEmail(email);
      const ok = auth.verificarSenha(senha, u ? u.senha_hash : auth.HASH_FALSO) && u && u.ativo;
      if (!ok) { limitador.falhou(chave); throw new ErroHttp(401, "E-mail ou senha incorretos"); }
      limitador.ok(chave);
      return { json: { usuario: { nome: u.nome, email: u.email } }, cabecalhos: { "Set-Cookie": cookie(auth.criarSessao(u.id, config.segredo), 30 * 86400) } };
    }
    if (metodo === "POST" && rota === "/api/auth/logout") return { json: { ok: true }, cabecalhos: { "Set-Cookie": cookie("", 0) } };
    if (metodo === "GET" && rota === "/api/auth/eu") { const u = exigir(); return { json: { usuario: { nome: u.nome, email: u.email } } }; }

    /* --- painel do administrador --- */
    if (metodo === "GET" && rota === "/api/chamada") {
      exigir();
      const data = validarData(url.searchParams.get("data"));
      const e = await escala.escalados(data);
      const marcas = new Map(presencas.doDia(data).map(r => [r.funcionario, r]));
      const itens = e.lista.map(x => {
        const r = marcas.get(x.funcionario);
        marcas.delete(x.funcionario);
        return { funcionario: x.funcionario, turno: x.turno, situacao: r?.situacao ?? null, marcadoEm: r?.marcado_em ?? null };
      });
      for (const r of marcas.values()) itens.push({ funcionario: r.funcionario, turno: "", foraDaEscala: true, situacao: r.situacao, marcadoEm: r.marcado_em });
      return { json: { data, temEscala: e.temEscala, itens } };
    }
    if (metodo === "PUT" && rota === "/api/presencas") {
      const u = exigir();
      const item = { data: validarData(corpo.data), ...validarItem(corpo) };
      presencas.marcar(item, u.id);
      return { json: { ok: true } };
    }
    if (metodo === "POST" && rota === "/api/presencas/lote") {
      const u = exigir();
      const data = validarData(corpo.data);
      if (!Array.isArray(corpo.itens) || !corpo.itens.length || corpo.itens.length > 200) throw new ErroHttp(400, "Lista inválida");
      presencas.marcarLote(corpo.itens.map(i => ({ data, ...validarItem(i) })), u.id);
      return { json: { ok: true } };
    }
    if (metodo === "GET" && rota === "/api/equipe") {
      exigir();
      const id = validarMes(url.searchParams.get("mes"));
      const [ano, mes] = id.split("-").map(Number), prox = new Date(Date.UTC(ano, mes, 1));
      const fim = `${prox.getUTCFullYear()}-${String(prox.getUTCMonth() + 1).padStart(2, "0")}-01`;
      const regs = presencas.doIntervalo(`${id}-01`, fim);
      const planilha = await escala.mes(id);
      const nomes = [...new Set([...(planilha ? planilha.pessoas.map(p => p.nome) : []), ...regs.map(r => r.funcionario)])]
        .sort((x, y) => x.localeCompare(y, "pt-BR"));
      const pessoas = nomes.map(funcionario => {
        const r = regs.filter(x => x.funcionario === funcionario), conta = s => r.filter(x => x.situacao === s).length;
        return { funcionario, faltas: conta("falta"), atestados: conta("atestado"), presencas: conta("presente"),
          registros: r.map(({ data, situacao, obs }) => ({ data, situacao, obs })) };
      });
      return { json: { mes: id, pessoas } };
    }
    throw new ErroHttp(404, "Rota não encontrada");
  }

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
        const r = await api(req, url, corpo, usuarioDe(req));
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
