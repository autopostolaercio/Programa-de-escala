import test from "node:test";
import assert from "node:assert/strict";
import { lerTSV, criarEscala } from "../src/server/escala.js";
import { NOV, MESES, buscarFalso } from "./fixtures.js";

test("lerTSV lê datas, feriado e funcionários, ignorando anotações soltas", () => {
  const d = lerTSV(NOV);
  assert.equal(d.dias.length, 7);
  assert.equal(d.dias[1].feriado, true);
  assert.equal(d.dias[1].rotulo, "FERIADO");
  assert.deepEqual(d.pessoas.map(p => p.nome), ["PAMELA", "GUSTAVO"]); // espaço sobrando é removido
  assert.equal(d.pessoas[0].turnos[2], "CXM");
});

test("lerTSV recusa texto sem datas", () => {
  assert.throws(() => lerTSV("<html>erro</html>"), /datas/i);
});

test("dia que está em duas abas vale pela aba do mês mais novo", async () => {
  const e = criarEscala({ meses: MESES, buscar: buscarFalso });
  // 30/11: Novembro diz que os dois trabalham, Dezembro diz Pamela de folga e Gustavo no caixa da tarde
  const r = await e.escalados("2026-11-30");
  assert.deepEqual(r.lista.map(x => `${x.funcionario} ${x.turno}`), ["GUSTAVO CXT"]);
  // 1/12 vale por Dezembro (Gustavo folga), e não por Novembro (14:00)
  assert.deepEqual((await e.escalados("2026-12-01")).lista.map(x => x.funcionario), ["PAMELA"]);
  // dia só de Novembro
  assert.deepEqual((await e.escalados("2026-11-02")).lista.map(x => x.funcionario), ["PAMELA"]);
});

test("ordena por horário e informa quando não há escala", async () => {
  const e = criarEscala({ meses: MESES, buscar: buscarFalso });
  const r = await e.escalados("2026-11-03");
  assert.deepEqual(r.lista.map(x => x.turno), ["6:00", "CXM"]);
  assert.equal((await e.escalados("2027-05-10")).temEscala, false);
});

test("se o Google falhar, usa a última cópia que deu certo", async () => {
  let falhar = false;
  const e = criarEscala({ meses: MESES, cacheMs: 0, buscar: async u => { if (falhar) throw new Error("fora do ar"); return buscarFalso(u); } });
  assert.ok(await e.mes("2026-11"));
  falhar = true;
  const silencio = console.error; console.error = () => {};
  try { assert.ok(await e.mes("2026-11")); } finally { console.error = silencio; }
});
