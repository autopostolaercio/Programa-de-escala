import { norm } from "./escala.js";

export class ErroHttp extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}

export const SEGURANCA = {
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

const perfil = ({ nome, email }) => ({ nome, email });

export function criarApi({ escala, presencas, sessao }) {
  return async ({ metodo, url, corpo, cookieRecebido, ip }) => {
    const rota = url.pathname;
    const exigir = async () => {
      const usuario = await sessao.autenticar(cookieRecebido);
      if (!usuario) throw new ErroHttp(401, "Faça login para continuar");
      return usuario;
    };
    let m;

    if (metodo === "GET" && rota === "/api/saude") return { json: { ok: true } };

    /* --- escala (pública) --- */
    if (metodo === "GET" && rota === "/api/escala/meses") return { json: escala.listar() };
    if (metodo === "GET" && (m = rota.match(/^\/api\/escala\/(\d{4}-\d{2})$/))) {
      const cfg = escala.listar().find(x => x.id === m[1]);
      if (!cfg) throw new ErroHttp(404, "Mês não cadastrado");
      const r = await escala.lerMes(m[1]);
      if (!r) throw new ErroHttp(503, "Escala indisponível no momento");
      return { json: { id: cfg.id, nome: cfg.nome, ...r.dados, atualizadoEm: r.em } };
    }

    /* --- login --- */
    if (metodo === "POST" && rota === "/api/auth/login") {
      const email = String(corpo.email || "").trim(), senha = String(corpo.senha || "");
      if (!email || !senha || email.length > 254 || senha.length > 1024) {
        throw new ErroHttp(401, "E-mail ou senha incorretos");
      }
      const { usuario, cookie } = await sessao.entrar(email, senha, ip);
      return { json: { usuario: perfil(usuario) }, cabecalhos: { "Set-Cookie": cookie } };
    }
    if (metodo === "POST" && rota === "/api/auth/logout") {
      const cookie = await sessao.sair(cookieRecebido);
      return { json: { ok: true }, cabecalhos: { "Set-Cookie": cookie } };
    }
    if (metodo === "GET" && rota === "/api/auth/eu") {
      return { json: { usuario: perfil(await exigir()) } };
    }

    /* --- painel do administrador --- */
    if (metodo === "GET" && rota === "/api/chamada") {
      const u = await exigir();
      const data = validarData(url.searchParams.get("data"));
      const e = await escala.escalados(data);
      const marcas = new Map((await presencas(u).doDia(data)).map(r => [r.funcionario, r]));
      const itens = e.lista.map(x => {
        const r = marcas.get(x.funcionario);
        marcas.delete(x.funcionario);
        return { funcionario: x.funcionario, turno: x.turno, situacao: r?.situacao ?? null, marcadoEm: r?.marcado_em ?? null };
      });
      for (const r of marcas.values()) itens.push({ funcionario: r.funcionario, turno: "", foraDaEscala: true, situacao: r.situacao, marcadoEm: r.marcado_em });
      return { json: { data, temEscala: e.temEscala, itens } };
    }
    if (metodo === "PUT" && rota === "/api/presencas") {
      const u = await exigir();
      const item = { data: validarData(corpo.data), ...validarItem(corpo) };
      await presencas(u).marcar(item, u.id);
      return { json: { ok: true } };
    }
    if (metodo === "POST" && rota === "/api/presencas/lote") {
      const u = await exigir();
      const data = validarData(corpo.data);
      if (!Array.isArray(corpo.itens) || !corpo.itens.length || corpo.itens.length > 200) throw new ErroHttp(400, "Lista inválida");
      await presencas(u).marcarLote(corpo.itens.map(i => ({ data, ...validarItem(i) })), u.id);
      return { json: { ok: true } };
    }
    if (metodo === "GET" && rota === "/api/equipe") {
      const u = await exigir();
      const id = validarMes(url.searchParams.get("mes"));
      const [ano, mes] = id.split("-").map(Number), prox = new Date(Date.UTC(ano, mes, 1));
      const fim = `${prox.getUTCFullYear()}-${String(prox.getUTCMonth() + 1).padStart(2, "0")}-01`;
      const regs = await presencas(u).doIntervalo(`${id}-01`, fim);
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
  };
}
