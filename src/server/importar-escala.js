import { ErroHttp } from "./erro-http.js";
import { lerGrade, norm } from "./escala.js";

const MAX_PESSOAS = 200;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const UM_DIA = 86400000;
const dataCsv = /^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2}|\d{4}))?$/;
const setor = /^(manhã|estoque\s*\/\s*loja(?: manhã)?|tarde|frentista da tarde|noite)(?: [—–-] .+| \(.+\))?$/i;
const novaEscala = /\ba partir de (\d{1,2}\/\d{1,2}): nova escala\b/i;
const cobertura = /^cobertura por dia(?: \(fórmulas\))?$/i;
const erro = mensagem => new ErroHttp(400, mensagem);

function separarCsv(texto, separador) {
  const linhas = [];
  let linha = [], celula = "", estado = "inicio";
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (estado === "aspas") {
      if (c !== '"') celula += c;
      else if (texto[i + 1] === '"') { celula += c; i++; }
      else estado = "fechada";
    } else if (c === separador || c === "\r" || c === "\n") {
      linha.push(norm(celula).normalize("NFC"));
      celula = ""; estado = "inicio";
      if (c === separador) continue;
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linhas.push(linha); linha = [];
    } else if (c === '"' && estado === "inicio") {
      estado = "aspas";
    } else {
      if (c === '"' || estado === "fechada") throw erro("O CSV contém aspas fora do formato esperado.");
      celula += c; estado = "texto";
    }
  }
  if (estado === "aspas") throw erro("O CSV contém um campo com aspas abertas.");
  if (linha.length || estado !== "inicio") linhas.push([...linha, norm(celula).normalize("NFC")]);
  return linhas;
}

function detectarGrade(csv) {
  if (typeof csv !== "string" || !csv.trim() || csv.length > 95_000 || /[\u0000\uFFFD]/.test(csv)) {
    throw erro("Envie um CSV válido de até 95 KB, salvo pelo Excel.");
  }
  let texto = csv.replace(/^\uFEFF/, "");
  const declaracao = /^sep=([;,])\r?\n/i.exec(texto);
  if (declaracao) texto = texto.slice(declaracao[0].length);
  for (const separador of declaracao ? [declaracao[1]] : [";", ","]) {
    let grade;
    try { grade = separarCsv(texto, separador); } catch (e) {
      if (declaracao) throw e;
      continue;
    }
    const cabecalhos = grade.map((linha, i) => linha.slice(1).filter(c => dataCsv.test(c)).length >= 5 ? i : -1).filter(i => i >= 0);
    if (cabecalhos.length > 1) throw erro("Há mais de uma linha de datas no arquivo. Exporte uma única escala mensal.");
    if (cabecalhos.length === 1) return { grade, cabecalho: cabecalhos[0] };
  }
  throw erro("Não encontrei a linha de datas. Confira se exportou a aba da escala e se o CSV está íntegro.");
}

function lerCsv(csv, mes) {
  const [ano, numeroMes] = mes.split("-").map(Number);
  const inicio = Date.UTC(ano, numeroMes - 1, 1), proximo = Date.UTC(ano, numeroMes, 1);
  const fim = proximo - UM_DIA;
  const datasPossiveis = new Map();
  for (let t = inicio - 7 * UM_DIA; t < proximo + 7 * UM_DIA; t += UM_DIA) {
    const d = new Date(t);
    datasPossiveis.set(`${d.getUTCDate()}/${d.getUTCMonth() + 1}`, d);
  }
  const { grade, cabecalho } = detectarGrade(csv);
  const titulo = grade.slice(0, cabecalho).map(row => row[0]).find(c => /^escala [—–-] \p{L}+ \d{4}$/iu.test(c));
  if (titulo && !titulo.endsWith(String(ano))) {
    throw erro(`O ano do título da escala não corresponde ao mês selecionado (${mes}).`);
  }
  const dias = [], colunas = [];
  for (const [i, celula] of grade[cabecalho].entries()) {
    const data = i > 0 && dataCsv.exec(celula);
    if (!data) continue;
    const rotulo = `${Number(data[1])}/${Number(data[2])}`;
    const d = datasPossiveis.get(rotulo);
    if (!d || (data[3] && !String(d.getUTCFullYear()).endsWith(data[3]))) {
      throw erro(`A data ${celula} não corresponde ao mês selecionado (${mes}).`);
    }
    if (dias.length && +d !== +dias.at(-1).data + UM_DIA) {
      throw erro("As datas precisam estar em ordem, sem dias faltando ou repetidos.");
    }
    dias.push({ data: d, rotulo }); colunas.push(i);
  }
  if (+dias[0].data > inicio || +dias.at(-1).data < fim) {
    throw erro("O CSV precisa conter todos os dias do mês selecionado.");
  }
  const semana = grade[cabecalho + 1] ?? [];
  const ehSemana = s => /^(dom|seg|ter|qua|qui|sex|s[áa]b)(?:[a-záç-]*|\.)$/i.test(s ?? "");
  if (colunas.filter(i => ehSemana(semana[i])).length < 5) {
    throw erro("Mantenha a linha com os dias da semana logo abaixo das datas.");
  }

  // O leitor atual já distingue feriados de rótulos como "dez.-26".
  const linhas = [];
  for (const row of grade.slice(cabecalho + 2)) {
    if (!row[0]) continue;
    // A planilha 5x2 traz uma tabela de totais e uma legenda após a equipe.
    if (cobertura.test(row[0]) && !colunas.some(i => row[i])) break;
    if (setor.test(row[0]) && !row.slice(1).some(Boolean)) continue;
    linhas.push(row);
  }
  if (!linhas.length || linhas.length > MAX_PESSOAS) throw erro(`Inclua de 1 a ${MAX_PESSOAS} funcionários no CSV.`);
  const gradeLida = [
    ...grade.slice(0, cabecalho).map(row => ["", ...colunas.map(i => row[i] ?? "")]),
    ["", ...dias.map(d => d.rotulo)], ["", ...dias.map(d => SEMANA[d.data.getUTCDay()])],
    ...linhas.map(row => [row[0], ...colunas.map(i => row[i] ?? "")])
  ];
  const dados = lerGrade(gradeLida);
  const nomes = new Set();
  for (const p of dados.pessoas) {
    const chave = p.nome.toLocaleLowerCase("pt-BR");
    if (nomes.has(chave)) throw erro(`O nome "${p.nome}" aparece mais de uma vez.`);
    if (p.nome.length > 100 || p.turnos.some(t => t.length > 100)) throw erro("Há nomes ou turnos com mais de 100 caracteres.");
    nomes.add(chave);
  }
  if (!dados.pessoas.some(p => p.turnos.some(Boolean))) throw erro("Nenhum turno ou folga foi encontrado no CSV.");
  const aviso = grade.slice(0, cabecalho).map(row => novaEscala.exec(row[0])).find(Boolean);
  const aPartirDe = aviso?.[1];
  if (aPartirDe && !dias.some(d => d.rotulo === aPartirDe && +d.data >= inicio && +d.data < proximo)) {
    throw erro("A data de início da nova escala precisa pertencer ao mês selecionado.");
  }
  return { dados, aPartirDe };
}

export function prepararCsv(csv, mes) {
  return lerCsv(csv, mes).dados;
}

function atualizarTurnos(anterior, nova, aPartirDe, mes) {
  const inicio = nova.dias.findIndex(d => d.data === aPartirDe);
  const numeroMes = Number(mes.slice(5));
  const destinos = new Map(anterior.dias.map((dia, i) => [dia.data, i]));
  const colunas = [];
  for (const [i, dia] of nova.dias.entries()) {
    if (i < inicio || Number(dia.data.split("/")[1]) !== numeroMes) continue;
    if (!destinos.has(dia.data)) throw erro(`A escala publicada não contém o dia ${dia.data}.`);
    colunas.push([i, destinos.get(dia.data)]);
  }

  const pessoas = anterior.pessoas.map(p => ({ ...p, turnos: [...p.turnos] }));
  const porNome = new Map(pessoas.map(p => [p.nome.toLocaleLowerCase("pt-BR"), p]));
  for (const pessoa of nova.pessoas) {
    let alvo = porNome.get(pessoa.nome.toLocaleLowerCase("pt-BR"));
    if (!alvo) {
      alvo = { nome: pessoa.nome, turnos: anterior.dias.map(() => "") };
      pessoas.push(alvo);
    }
    for (const [origem, destino] of colunas) alvo.turnos[destino] = pessoa.turnos[origem];
  }
  if (pessoas.length > MAX_PESSOAS) throw erro(`A escala excede o limite de ${MAX_PESSOAS} funcionários.`);
  return { dias: anterior.dias, pessoas };
}

export function compararEscalas(anterior, nova) {
  const indexarPessoas = dados => new Map(dados.pessoas.map(p => [p.nome, p.turnos]));
  const indexarDias = dados => new Map(dados.dias.map((d, i) => [d.data, { indice: i, rotulo: d.rotulo }]));
  const pessoasAntes = indexarPessoas(anterior), pessoasDepois = indexarPessoas(nova);
  const diasAntes = indexarDias(anterior), diasDepois = indexarDias(nova);
  const incluidas = [...pessoasDepois.keys()].filter(nome => !pessoasAntes.has(nome));
  const removidas = [...pessoasAntes.keys()].filter(nome => !pessoasDepois.has(nome));
  const turnos = [], calendario = [];
  const nomes = new Set([...pessoasDepois.keys(), ...pessoasAntes.keys()]);
  for (const data of new Set([...diasDepois.keys(), ...diasAntes.keys()])) {
    const diaAntes = diasAntes.get(data), diaDepois = diasDepois.get(data);
    const antes = diaAntes?.rotulo || (diaAntes ? "Na escala" : "");
    const depois = diaDepois?.rotulo || (diaDepois ? "Na escala" : "");
    if (antes !== depois || Boolean(diaAntes) !== Boolean(diaDepois)) calendario.push({ data, antes, depois });
    for (const nome of nomes) {
      const antes = pessoasAntes.get(nome)?.[diaAntes?.indice] ?? "";
      const depois = pessoasDepois.get(nome)?.[diaDepois?.indice] ?? "";
      if (antes !== depois) turnos.push({ nome, data, antes, depois });
    }
  }
  const ordemAlterada = !incluidas.length && !removidas.length &&
    [...pessoasAntes.keys()].some((nome, i) => nova.pessoas[i].nome !== nome);
  return { incluidas, removidas, turnos, calendario, ordemAlterada };
}

export async function importarEscala(publicacoes, usuario, { mes, csv, confirmacao }) {
  const arquivo = lerCsv(csv, mes);
  const [anterior] = await publicacoes.ler([mes]);
  const aPartirDe = anterior && arquivo.aPartirDe;
  const dados = aPartirDe ? atualizarTurnos(anterior.dados, arquivo.dados, aPartirDe, mes) : arquivo.dados;
  const versao = anterior?.versao ?? 0;
  const alteracoes = compararEscalas(anterior?.dados ?? { pessoas: [], dias: [] }, dados);
  const precisaPublicar = !anterior || alteracoes.turnos.length > 0 || alteracoes.calendario.length > 0 ||
    alteracoes.incluidas.length > 0 || alteracoes.removidas.length > 0 || alteracoes.ordemAlterada;
  const entrada = new TextEncoder().encode(JSON.stringify([mes, versao, dados]));
  const hash = await crypto.subtle.digest("SHA-256", entrada);
  const revisao = new Uint8Array(hash).reduce((s, x) => s + x.toString(16).padStart(2, "0"), "");
  const publicar = confirmacao !== undefined && precisaPublicar;
  if (confirmacao !== undefined && confirmacao !== revisao) {
    throw new ErroHttp(409, "A escala ou o CSV mudou. Gere uma nova prévia antes de publicar.");
  }
  if (publicar && !await publicacoes.publicar(mes, dados, versao, usuario)) {
    throw new ErroHttp(409, "Outro administrador atualizou a escala. Confira as alterações novamente.");
  }
  return {
    mes, revisao, precisaPublicar, publicado: publicar, novoMes: !anterior, aPartirDe,
    pessoas: dados.pessoas.length, dias: dados.dias.length, alteracoes
  };
}
