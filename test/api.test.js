import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { carregarConfig } from "../src/server/config.js";
import { criarApp } from "../src/server/app.js";
import { publicacoes, csvJaneiro } from "./fixtures.js";

let app, base, cookie = "";
const chamar = (metodo, caminho, corpo, extra = {}) => fetch(base + caminho, {
  method: metodo,
  headers: { ...(corpo ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...extra },
  body: corpo ? JSON.stringify(corpo) : undefined
});

before(async () => {
  const config = { ...carregarConfig({}), banco: ":memory:" };
  app = criarApp({ config });
  for (const { mes, dados } of publicacoes) app.publicacoes.publicar(mes, dados, 0);
  app.usuarios.criar({ email: "Admin@Posto.com", nome: "Admin", senha: "senha-forte-123" });
  await new Promise(r => app.servidor.listen(0, r));
  base = "http://localhost:" + app.servidor.address().port;
});
after(() => { app.servidor.closeAllConnections(); app.servidor.close(); app.db.close(); });

test("a escala é pública", async () => {
  const meses = await (await chamar("GET", "/api/escala/meses")).json();
  assert.deepEqual(meses.map(m => m.id), ["2026-11", "2026-12"]);
  const dez = await (await chamar("GET", "/api/escala/2026-12")).json();
  assert.equal(dez.nome, "Dezembro de 2026");
  assert.equal(dez.pessoas.length, 2);
  assert.equal((await chamar("GET", "/api/escala/2030-01")).status, 404);
});

test("o painel exige login", async () => {
  for (const [m, c, b] of [["GET", "/api/chamada?data=2026-12-01"], ["GET", "/api/equipe?mes=2026-12"], ["PUT", "/api/presencas", { data: "2026-12-01", funcionario: "PAMELA", situacao: "falta" }]]) {
    assert.equal((await chamar(m, c, b)).status, 401, c);
  }
});

test("login com senha errada falha e a certa funciona (e-mail sem diferenciar maiúsculas)", async () => {
  assert.equal((await chamar("POST", "/api/auth/login", { email: "admin@posto.com", senha: "errada" })).status, 401);
  const r = await chamar("POST", "/api/auth/login", { email: "admin@posto.com", senha: "senha-forte-123" });
  assert.equal(r.status, 200);
  const set = r.headers.getSetCookie()[0];
  assert.match(set, /HttpOnly/);
  assert.match(set, /SameSite=Lax/);
  cookie = set.split(";")[0];
  assert.equal((await chamar("GET", "/api/auth/eu")).status, 200);
});

test("chamada lista quem trabalha no dia, usando a aba mais nova na virada de mês", async () => {
  const r = await (await chamar("GET", "/api/chamada?data=2026-11-30")).json();
  assert.deepEqual(r.itens.map(i => `${i.funcionario}:${i.turno}:${i.situacao}`), ["GUSTAVO:CXT:null"]);
  assert.equal((await chamar("GET", "/api/chamada?data=2026-13-40")).status, 400);
});

test("marcar, trocar, desfazer e registrar o histórico", async () => {
  const dia = "2026-12-01";
  assert.equal((await chamar("PUT", "/api/presencas", { data: dia, funcionario: "PAMELA", situacao: "presente" })).status, 200);
  assert.equal((await chamar("PUT", "/api/presencas", { data: dia, funcionario: "PAMELA", situacao: "falta" })).status, 200);
  let r = await (await chamar("GET", "/api/chamada?data=" + dia)).json();
  assert.equal(r.itens[0].situacao, "falta");
  assert.ok(r.itens[0].marcadoEm);
  assert.equal((await chamar("PUT", "/api/presencas", { data: dia, funcionario: "PAMELA", situacao: null })).status, 200);
  r = await (await chamar("GET", "/api/chamada?data=" + dia)).json();
  assert.equal(r.itens[0].situacao, null);
  const log = app.db.prepare("SELECT antes, depois FROM presencas_log WHERE data = ? ORDER BY id").all(dia).map(l => `${l.antes}>${l.depois}`);
  assert.deepEqual(log, ["null>presente", "presente>falta", "falta>null"]);
  assert.equal((await chamar("PUT", "/api/presencas", { data: dia, funcionario: "PAMELA", situacao: "ferias" })).status, 400);
});

test("marcação em lote e resumo da equipe", async () => {
  assert.equal((await chamar("POST", "/api/presencas/lote", { data: "2026-12-02", itens: [{ funcionario: "PAMELA", situacao: "atestado" }, { funcionario: "GUSTAVO", situacao: "presente" }] })).status, 200);
  await chamar("PUT", "/api/presencas", { data: "2026-12-03", funcionario: "PAMELA", situacao: "atestado" });
  await chamar("PUT", "/api/presencas", { data: "2026-12-04", funcionario: "PAMELA", situacao: "falta" });
  const r = await (await chamar("GET", "/api/equipe?mes=2026-12")).json();
  const pamela = r.pessoas.find(p => p.funcionario === "PAMELA");
  assert.deepEqual([pamela.faltas, pamela.atestados, pamela.presencas], [1, 2, 0]);
  assert.equal(pamela.registros[0].data, "2026-12-04"); // mais recente primeiro
});

test("o SQLite publica o CSV após a prévia e preserva a chamada ao trocar turnos", async () => {
  const rota = "/api/admin/escala/importar";
  const mes = "2027-01";
  const previa = async csv => (await chamar("POST", rota, { mes, csv })).json();
  const publicar = (csv, confirmacao) => chamar("POST", rota, { mes, csv, confirmacao });
  const csv = csvJaneiro("6:00");
  const primeira = await previa(csv);
  assert.equal(primeira.novoMes, true);
  assert.equal((await chamar("GET", "/api/escala/" + mes)).status, 404);
  assert.equal((await publicar(csv, primeira.revisao)).status, 200);
  assert.equal((await previa(csv)).precisaPublicar, false);
  const data = mes + "-01";
  await chamar("PUT", "/api/presencas", { data, funcionario: "Ana", situacao: "presente" });
  const outro = csvJaneiro("14:00");
  const alteracao = await previa(outro);
  assert.deepEqual(alteracao.alteracoes.turnos, [{ nome: "Ana", data: "1/1", antes: "6:00", depois: "14:00" }]);
  const respostas = await Promise.all([publicar(outro, alteracao.revisao), publicar(outro, alteracao.revisao)]);
  assert.deepEqual(respostas.map(r => r.status).sort(), [200, 409]);
  const chamada = await (await chamar("GET", "/api/chamada?data=" + data)).json();
  assert.equal(chamada.itens[0].turno, "14:00");
  assert.equal(chamada.itens[0].situacao, "presente");
});

test("rejeita pedidos vindos de outro site e sai com logout", async () => {
  const r = await chamar("PUT", "/api/presencas", { data: "2026-12-05", funcionario: "PAMELA", situacao: "falta" }, { Origin: "https://site-malicioso.com" });
  assert.equal(r.status, 403);
  const s = await chamar("POST", "/api/auth/logout", {});
  assert.match(s.headers.getSetCookie()[0], /Max-Age=0/);
});

test("arquivos estáticos: serve a página e bloqueia saída da pasta", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /text\/html/);
  assert.ok(r.headers.get("content-security-policy"));
  assert.equal((await fetch(base + "/..%2f..%2fpackage.json")).status, 404);
  assert.equal((await fetch(base + "/nao-existe.js")).status, 404);
});

test("limita tentativas de login", async () => {
  cookie = "";
  let ultimo;
  for (let i = 0; i < 6; i++) ultimo = await chamar("POST", "/api/auth/login", { email: "outro@posto.com", senha: "x" });
  assert.equal(ultimo.status, 429);
});
