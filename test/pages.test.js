import test from "node:test";
import assert from "node:assert/strict";
import { criarFuncaoPages } from "../functions/api/[[rota]].js";
import { publicacoes } from "./fixtures.js";

const env = { SUPABASE_URL: "https://teste.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_teste" };
const token = "token.validado.teste";
const admin = { id: "f70becab-c5ad-432b-86ff-4164df331041", nome: "Admin", email: "admin@exemplo.test" };

function preparar({ permitido = true, expirada = false } = {}) {
  const chamadas = [];
  const meses = new Map(publicacoes.map(r => [r.mes, { ...r, versao: 1 }]));
  const handler = criarFuncaoPages({ buscar: async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    assert.equal(url.origin, env.SUPABASE_URL);
    assert.equal(opcoes.headers.apikey, env.SUPABASE_PUBLISHABLE_KEY);
    switch (url.pathname) {
      case "/rest/v1/escala_publicacoes": {
        assert.equal(opcoes.headers.Authorization, undefined);
        if (url.searchParams.get("select") === "mes") return Response.json([...meses.keys()].map(mes => ({ mes })));
        const ids = url.searchParams.get("mes").slice(4, -1).split(",");
        return Response.json(ids.map(id => meses.get(id)).filter(Boolean));
      }
      case "/auth/v1/token":
        assert.equal(url.searchParams.get("grant_type"), "password");
        return Response.json({ access_token: token, expires_in: 3600, refresh_token: "nao-expor" });
      case "/rest/v1/rpc/escala_admin_atual":
        assert.equal(opcoes.headers.Authorization, "Bearer " + token);
        if (expirada) return Response.json({}, { status: 401 });
        return Response.json(permitido ? [admin] : []);
      case "/rest/v1/rpc/escala_marcar_presencas":
        assert.equal(opcoes.headers.Authorization, "Bearer " + token);
        return new Response(null, { status: 204 });
      case "/rest/v1/escala_presencas":
        assert.equal(opcoes.headers.Authorization, "Bearer " + token);
        return Response.json([{ data: "2026-12-02", funcionario: "PAMELA", situacao: "presente", marcado_em: "2026-12-02T12:00:00Z" }]);
      case "/auth/v1/logout":
        assert.equal(opcoes.headers.Authorization, "Bearer " + token);
        assert.equal(url.searchParams.get("scope"), "local");
        return new Response(null, { status: 204 });
      default: throw new Error("Rota Supabase inesperada: " + url.pathname);
    }
  } });
  const chamar = (rota, init = {}, config = env) => handler({ request: new Request("https://escala.pages.dev" + rota, init), env: config });
  return { chamar, chamadas };
}

const sessao = { Cookie: "__Host-escala-sessao=" + token };
const login = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: admin.email, senha: "senha-teste" }) };

test("Pages entrega a escala pública sem autenticar e rejeita escrita de outra origem", async () => {
  const { chamar, chamadas } = preparar();
  const r = await chamar("/api/escala/2026-12");
  assert.equal((await r.json()).pessoas.length, 2);
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.equal((await chamar("/api/auth/login", { ...login, headers: { ...login.headers, Origin: "https://outra-origem.test" } })).status, 403);
  assert.equal((await chamar("/api/auth/login", { ...login, body: '"x"' })).status, 400);
  assert.equal((await chamar("/api/auth/login", { ...login, body: "x".repeat(100_001) })).status, 413);
  assert.equal((await chamar("/api/saude", {}, {})).status, 503);
  assert.deepEqual(chamadas.map(c => c.url.pathname), ["/rest/v1/escala_publicacoes"]);
});

test("login do administrador usa apenas o JWT em cookie e o logout limpa a sessão", async () => {
  const { chamar } = preparar();
  const r = await chamar("/api/auth/login", login);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { usuario: { nome: admin.nome, email: admin.email } });
  assert.equal(r.headers.get("Set-Cookie"), sessao.Cookie + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600");
  assert.equal((await chamar("/api/auth/eu", { headers: sessao })).status, 200);
  const saiu = await chamar("/api/auth/logout", { method: "POST", headers: sessao });
  assert.match(saiu.headers.get("Set-Cookie"), /Max-Age=0$/);
});

test("contas sem permissão ou com sessão expirada não acessam dados administrativos", async () => {
  const { chamar, chamadas } = preparar({ permitido: false });
  const r = await chamar("/api/auth/login", login);
  assert.equal(r.status, 401);
  assert.equal(r.headers.get("Set-Cookie"), null);
  assert.equal((await chamar("/api/equipe?mes=2026-12", { headers: sessao })).status, 401);
  assert.ok(chamadas.every(({ url }) => !url.pathname.endsWith("/escala_presencas")));
  const expirado = preparar({ expirada: true });
  assert.equal((await expirado.chamar("/api/auth/eu", { headers: sessao })).status, 401);
});

test("presenças em lote são enviadas em uma única transação e entram no resumo", async () => {
  const { chamar, chamadas } = preparar();
  const item = { funcionario: "PAMELA", situacao: "presente", obs: null };
  const dados = { data: "2026-12-02", itens: [item] };
  const r = await chamar("/api/presencas/lote", {
    method: "POST", headers: { ...sessao, "Content-Type": "application/json" }, body: JSON.stringify(dados)
  });
  assert.equal(r.status, 200);
  const gravacoes = chamadas.filter(({ url }) => url.pathname.endsWith("/escala_marcar_presencas"));
  assert.equal(gravacoes.length, 1);
  assert.deepEqual(JSON.parse(gravacoes[0].opcoes.body), { p_data: dados.data, p_itens: [{ ...item, data: dados.data }] });
  const resumo = await (await chamar("/api/equipe?mes=2026-12", { headers: sessao })).json();
  assert.equal(resumo.pessoas.find(pessoa => pessoa.funcionario === "PAMELA").presencas, 1);
});
