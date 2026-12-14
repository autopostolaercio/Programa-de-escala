import test from "node:test";
import assert from "node:assert/strict";
import { criarFuncaoPages } from "../functions/api/[[rota]].js";
import { publicacoes, csvJaneiro } from "./fixtures.js";

const env = { SUPABASE_URL: "https://teste.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_teste" };
const token = "token.validado.teste";
const admin = { id: "f70becab-c5ad-432b-86ff-4164df331041", nome: "Admin", email: "admin@exemplo.test" };

function preparar({ permitido = true, expirada = false, conflito = false } = {}) {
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
      case "/rest/v1/rpc/escala_publicar": {
        assert.equal(opcoes.headers.Authorization, "Bearer " + token);
        const { p_mes, p_versao, p_dados } = JSON.parse(opcoes.body);
        if (conflito || (meses.get(p_mes)?.versao ?? 0) !== p_versao) return Response.json(false);
        meses.set(p_mes, { mes: p_mes, versao: p_versao + 1, dados: p_dados, atualizado_em: new Date().toISOString() });
        return Response.json(true);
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

test("Pages consulta o Supabase sem exigir a flag fetch_redirect_error nem seguir redirecionamentos", async () => {
  const pedidos = [];
  const handler = criarFuncaoPages({ buscar: async (url, opcoes) => {
    pedidos.push({ origem: url.origin, redirect: opcoes.redirect });
    return Response.redirect("https://outro.exemplo.test/", 307);
  } });
  const request = new Request("https://escala.pages.dev/api/auth/eu", { headers: sessao });
  const resposta = await handler({ request, env });
  assert.deepEqual(pedidos, [{ origem: env.SUPABASE_URL, redirect: "manual" }]);
  assert.equal(resposta.status, 503);
  assert.match((await resposta.json()).erro, /redirecionou/);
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

test("Pages publica no Supabase com o JWT do administrador e rejeita prévias desatualizadas", async () => {
  const rota = "/api/admin/escala/importar";
  const mes = "2027-01", csv = csvJaneiro("6:00");
  const envio = (confirmacao, arquivo = csv) => ({
    method: "POST", headers: { ...sessao, "Content-Type": "application/json" },
    body: JSON.stringify({ mes, csv: arquivo, confirmacao })
  });
  const { chamar, chamadas } = preparar();
  assert.equal((await chamar(rota, { method: "POST" })).status, 401);
  assert.equal((await preparar({ permitido: false }).chamar(rota, envio())).status, 401);
  const previa = await (await chamar(rota, envio())).json();
  assert.equal(previa.novoMes, true);
  assert.equal((await chamar(rota, envio(previa.revisao, csvJaneiro("14:00")))).status, 409);
  assert.ok(chamadas.every(c => c.opcoes.method === "GET"));
  const conflito = preparar({ conflito: true });
  assert.equal((await conflito.chamar(rota, envio(previa.revisao))).status, 409);
  assert.equal((await (await chamar(rota, envio(previa.revisao))).json()).publicado, true);
  const meses = await (await chamar("/api/escala/meses")).json();
  assert.deepEqual(meses.at(-1), { id: mes, nome: "Janeiro de 2027" });
  const publicado = await (await chamar("/api/escala/" + mes)).json();
  assert.equal(publicado.pessoas[0].turnos[0], "6:00");
  assert.ok(publicado.atualizadoEm);
  assert.equal((await chamar(rota, envio(previa.revisao))).status, 409);
  const segunda = await (await chamar(rota, envio(undefined, csvJaneiro("14:00")))).json();
  assert.equal((await chamar(rota, envio(segunda.revisao, csvJaneiro("14:00")))).status, 200);
  const versoes = chamadas.filter(c => c.url.pathname.endsWith("/escala_publicar")).map(c => JSON.parse(c.opcoes.body).p_versao);
  assert.deepEqual(versoes, [0, 1]);
});
