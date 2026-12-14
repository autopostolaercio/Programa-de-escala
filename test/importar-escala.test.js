import test from "node:test";
import assert from "node:assert/strict";
import { prepararCsv, compararEscalas } from "../src/server/importar-escala.js";

const dez = "2026-12";
const datas = ["30/11/2026", ...Array.from({ length: 31 }, (_, i) => `${i + 1}/12/2026`), "1/1/2027"];
const pessoas = [
  ['João "Júnior"; Silva', "CXT", "06:00", "", "F"],
  ["Ana", "", "F", "14:00"],
  ["María", "", "Férias"]
];
function csv(linhas = pessoas, separador = ";", dias = datas) {
  const escapar = s => `"${s.replaceAll('"', '""')}"`;
  const feriados = dias.map(d => d.startsWith("25/12") ? "NATAL" : "");
  return "\uFEFF" + [
    ["dez.-26", ...feriados],
    ["", ...dias],
    ["", ...dias.map(() => "seg")],
    ...linhas
  ].map(linha => linha.map(escapar).join(separador)).join("\r\n");
}

test("lê CSV com aspas, separadores locais e dias da virada, normalizando o layout", () => {
  const dados = prepararCsv(csv(), dez);
  assert.deepEqual(dados, prepararCsv(csv(pessoas, ","), dez));
  assert.equal(dados.pessoas[0].nome, 'João "Júnior"; Silva');
  assert.equal(dados.dias[0].data, "30/11");
  assert.equal(dados.dias.at(-1).sem, "sex");
  assert.equal(dados.dias.find(d => d.data === "25/12").rotulo, "NATAL");
  assert.deepEqual(dados.pessoas.map(p => p.nome), pessoas.map(p => p[0]));
});

test("rejeita outro mês, datas faltantes ou repetidas e nomes duplicados", () => {
  assert.throws(() => prepararCsv(csv(), "2027-01"), /não corresponde ao mês/);
  assert.throws(() => prepararCsv(csv(pessoas, ";", datas.slice(0, -2)), dez), /todos os dias/);
  assert.throws(() => prepararCsv(csv(pessoas, ";", [datas[0], ...datas]), dez), /repetidos/);
  assert.throws(() => prepararCsv(csv([...pessoas, ["ANA", "F"]]), dez), /mais de uma vez/);
  assert.throws(() => prepararCsv(csv().slice(0, -1), dez), /não encontrei/i);
});

test("compara turnos apagados, funcionários incluídos ou removidos e feriados", () => {
  const antes = prepararCsv(csv(), dez);
  const depois = prepararCsv(csv([["Ana", "", "F", ""], ["Bia", "F"]]).replace("NATAL", "FERIADO"), dez);
  const alteracoes = compararEscalas(antes, depois);
  assert.deepEqual(alteracoes.incluidas, ["Bia"]);
  assert.deepEqual(alteracoes.removidas, ['João "Júnior"; Silva', "María"]);
  assert.deepEqual(alteracoes.calendario, [{ data: "25/12", antes: "NATAL", depois: "FERIADO" }]);
  assert.ok(alteracoes.turnos.some(t => t.nome === "Ana" && t.data === "2/12" && t.antes === "14:00" && t.depois === ""));
});
