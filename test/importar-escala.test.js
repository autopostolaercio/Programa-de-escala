import test from "node:test";
import assert from "node:assert/strict";
import { prepararCsv, compararEscalas, importarEscala } from "../src/server/importar-escala.js";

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

test("importa a escala 5x2 sem setores, totais de folgas, cobertura ou legenda", () => {
  const dias = Array.from({ length: 31 }, (_, i) => `${i + 1}/1`);
  const arquivo = [
    "ESCALA — JANEIRO 2027;;",
    "Escala 5x2.;;",
    ["Funcionário", ...dias, "Folgas (mín. 9)", "Dom. folga"].join(";"),
    ["", ...dias.map(() => "sex")].join(";"),
    "MANHÃ ;;;",
    ["Ana", ...dias.map(() => "CXM"), "0", "0"].join(";"),
    "ESTOQUE / LOJA;;;",
    "Bia;07:00;F",
    "TARDE ;;;",
    "Caio;CXT;Férias",
    "NOITE ;;;",
    "Davi;22:00;CXN",
    ";;;",
    ["COBERTURA POR DIA (fórmulas)", ...dias.map(() => ""), "Meta"].join(";"),
    "Caixa manhã (CXM);1;1",
    "Legenda: " + "texto ".repeat(20),
    '"Células cinza = escala anterior; nova escala."'
  ].join("\r\n");
  const dados = prepararCsv(arquivo, "2027-01");
  assert.deepEqual(dados.pessoas.map(p => p.nome), ["Ana", "Bia", "Caio", "Davi"]);
  assert.deepEqual(dados.pessoas[0].turnos, dias.map(() => "CXM"));
  assert.equal(dados.pessoas[2].turnos[1], "Férias");
  assert.throws(() => prepararCsv(arquivo, "2028-01"), /ano do título/);
});

test("a escala ajustada preserva os dias anteriores, feriados e turnos de janeiro", async () => {
  const aviso = "Dias antes de 30/12: escala anterior (cinza). A partir de 30/12: nova escala.";
  const arquivo = aviso + "\n" + csv([
    ["MANHÃ — caixa e pista (5:40 às 14:00)"],
    ["ESTOQUE / LOJA MANHÃ (7:00)"],
    ["TARDE — caixa e pista (13:40 às 22:00)"],
    ["FRENTISTA DA TARDE — EXTRA (14:00, fora da meta)"],
    ["NOITE (21:40 às 6:00)"],
    ["ANA", ...datas.map(() => "F")],
    ["Bia", ...datas.map(() => "CXM")]
  ]).replace("\uFEFF", "").replace("NATAL", "");
  const anterior = prepararCsv(csv([["Ana", ...datas.map(() => "06:00")], ["Caio", "F"]]), dez);
  let publicada;
  const repo = {
    ler: () => [{ dados: anterior, versao: 1 }],
    publicar: (mes, dados) => { publicada = dados; return true; }
  };
  const entrada = { mes: dez, csv: arquivo };
  const previa = await importarEscala(repo, "admin", entrada);
  assert.equal(previa.aPartirDe, "30/12");
  assert.deepEqual(previa.alteracoes.incluidas, ["Bia"]);
  assert.deepEqual(previa.alteracoes.removidas, []);
  assert.deepEqual(previa.alteracoes.calendario, []);
  assert.deepEqual(previa.alteracoes.turnos.map(t => t.data), ["30/12", "30/12", "31/12", "31/12"]);
  assert.equal(publicada, undefined);
  await importarEscala(repo, "admin", { ...entrada, confirmacao: previa.revisao });
  assert.deepEqual(publicada.pessoas[0].turnos.slice(-4), ["06:00", "F", "F", "06:00"]);
  assert.deepEqual(publicada.pessoas[2].turnos.slice(-4), ["", "CXM", "CXM", ""]);
  assert.deepEqual(publicada.pessoas[1], anterior.pessoas[1]);
  assert.throws(() => prepararCsv(arquivo.replace("A partir de 30/12", "A partir de 1/1"), dez), /data de início/);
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
