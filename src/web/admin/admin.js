(() => {
"use strict";

/* ===== UTILIDADES ===== */
const app = document.querySelector("#app");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = name => `<svg class="icon" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
const stat = (n, label, symbol) => `<div class="stat"><span class="icon-box">${icon(symbol)}</span><div><strong>${n}</strong><small>${label}</small></div></div>`;
const bonito = n => n.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
const SEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const SEM3 = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESN = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const hoje = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const hhmm = t => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const ROT = { presente: "Presente", falta: "Falta", atestado: "Atestado" };
const CAIXA = { CXM: "Caixa manhã", CXT: "Caixa tarde", CXN: "Caixa noite" };
const turnoTxt = v => CAIXA[v.toUpperCase()] ? CAIXA[v.toUpperCase()] + " (" + v.toUpperCase() + ")" : /^\d{1,2}:\d{2}$/.test(v) ? "Entrada " + v : v;

async function api(metodo, caminho, corpo) {
  const r = await fetch(caminho, {
    method: metodo, credentials: "same-origin",
    headers: corpo ? { "Content-Type": "application/json" } : {},
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(dados.erro || "Erro " + r.status); e.status = r.status; throw e; }
  return dados;
}

/* ===== ESTADO ===== */
let aba = "hoje", dia = hoje(), itens = [], temEscala = true, erro = "", cg = false;
let eq = { a: hoje().getFullYear(), m: hoje().getMonth() + 1 }, pessoas = [], aberto = null;
const novaImportacao = () => ({ mes: iso(hoje()).slice(0, 7) });
let importacao = novaImportacao();
let buscaEquipe = "";

/* ===== TELAS ===== */
const secoes = [
  ["hoje", "Chamada", "clipboard"],
  ["equipe", "Equipe", "users"],
  ["importar", 'Atualizar<span class="complemento"> escala</span>', "upload"]
];
function topo(titulo, descricao, periodo = "") {
  return `<nav class="nav" aria-label="Painel administrativo">
    <div class="nav-marca">${icon("brand")}<div>Escala do Posto<small>Administração</small></div></div>
    <div class="nav-abas">${secoes.map(([id, label, simbolo]) =>
      `<button data-a="aba" data-v="${id}" aria-pressed="${aba === id}">${icon(simbolo)}<span>${label}</span></button>`).join("")}</div>
    <div class="nav-links"><a href="/">${icon("calendar")}<span>Ver escala</span></a>
      <button data-a="sair">${icon("exit")}Sair</button></div>
  </nav>
  <div class="bd"><header class="tp"><div><h1>${esc(titulo)}</h1><p>${esc(descricao)}</p></div>${periodo}</header>`;
}

function seletor(acao, unidade, meio) {
  return `<div class="mb">
    <button data-a="${acao}" data-d="-1" aria-label="${unidade} anterior">${icon("back")}</button>
    ${meio}
    <button data-a="${acao}" data-d="1" aria-label="Próximo ${unidade.toLowerCase()}">${icon("arrow")}</button>
  </div>`;
}

function estadoVazio(titulo, mensagem, importar = false) {
  return `<section class="vazio"><span class="icon-box">${icon("calendar")}</span>
    <h2>${titulo}</h2><p>${mensagem}</p>
    ${importar ? `<button class="all" data-a="aba" data-v="importar">${icon("upload")}Atualizar escala</button>` : ""}
  </section>`;
}

const simbolos = { presente: "check", falta: "close", atestado: "medical" };
const avatar = nome => `<span class="avatar" aria-hidden="true">${esc(nome.trim().split(/\s+/).slice(0, 2).map(parte => parte[0]).join("").toUpperCase())}</span>`;
const resumo = (presentes, faltas, atestados) => `<div class="stats">
  ${stat(presentes, "Presenças", "check")}${stat(faltas, "Faltas", "close")}${stat(atestados, "Atestados", "medical")}
</div>`;

function login(msg, email = "") {
  app.innerHTML = `<header class="login-brand"><span class="admin-brand">${icon("brand")}</span><span class="eyebrow">ESCALA DO POSTO</span><h1>Gestão da <span>equipe</span></h1><div class="login-art" aria-hidden="true"></div><a href="/">${icon("back")}Voltar para a escala</a></header>`
    + `<form class="card login-form"><span class="icon-box">${icon("shield")}</span><span class="eyebrow">ÁREA ADMINISTRATIVA</span><h2>Acessar o painel</h2><p class="login-intro">Publique a escala, registre presenças e consulte o histórico da equipe.</p><label for="em">E-mail<input id="em" type="email" autocomplete="username" placeholder="seu@email.com" value="${esc(email)}" required></label>`
    + `<label for="sn">Senha<input id="sn" type="password" autocomplete="current-password" placeholder="Digite sua senha" required></label>`
    + (msg ? `<p class="msg" role="alert">${esc(msg)}</p>` : "") + `<button class="all">Entrar no painel${icon("arrow")}</button><p class="login-note">${icon("info")}Use as credenciais fornecidas pelo responsável pelo posto.</p></form>`;
}
function viewHoje() {
  const data = cap(SEM[dia.getDay()]) + ", " + dia.getDate() + " de " + MESN[dia.getMonth()] + " de " + dia.getFullYear();
  const atual = dia.getTime() === hoje().getTime();
  const periodo = seletor("dia", "Dia", `<button class="c" data-a="hojebtn">${icon("calendar")}${atual ? "Hoje" : "Voltar para hoje"}</button>`);
  let h = topo("Chamada", data, periodo);
  if (erro) h += `<p class="msg" role="alert">${esc(erro)}</p>`;
  if (cg) return h + '<p class="vazio loading" role="status">Carregando…</p></div>';
  if (erro && !itens.length) return h + '<button class="all" data-a="aba" data-v="hoje">Tentar novamente</button></div>';
  if (!temEscala) return h + estadoVazio("Escala indisponível", "Escolha outra data ou publique a escala do mês.", true) + "</div>";
  if (!itens.length) return h + estadoVazio("Dia sem turnos", "Ninguém está escalado para trabalhar neste dia.") + "</div>";

  const total = itens.length;
  const contar = situacao => itens.filter(p => p.situacao === situacao).length;
  const feitos = itens.filter(p => p.situacao).length;
  const faltam = total - feitos;
  const porcentagem = Math.round(feitos / total * 100);
  h += `<section class="painel-resumo" aria-label="Resumo da chamada">
    <div class="progresso">
      <div class="anel" role="progressbar" aria-label="Chamada concluída" aria-valuenow="${feitos}" aria-valuemin="0" aria-valuemax="${total}" style="--progresso:${porcentagem}%"><b>${porcentagem}%</b></div>
      <div><strong>${feitos} de ${total}</strong><small>${faltam ? "Chamada em andamento" : "Chamada concluída"}</small></div>
    </div>
    ${resumo(contar("presente"), contar("falta"), contar("atestado"))}
  </section>
  <section class="registros">
    <div class="section-head">
      <div><h2>Equipe do dia</h2><p>${faltam ? (faltam === 1 ? "1 marcação pendente" : faltam + " marcações pendentes") : "Todos os registros foram preenchidos"}</p></div>
      ${faltam ? `<button class="all" data-a="todos">${icon("check")}Marcar pendentes como presentes</button>` : ""}
    </div>
    <div class="colunas registro" aria-hidden="true"><span>Funcionário</span><span>Turno</span><span>Marcar situação</span></div>`;
  for (const p of itens) {
    const nome = esc(bonito(p.funcionario));
    const status = p.situacao ? ROT[p.situacao] + " · " + hhmm(p.marcadoEm) : "Pendente";
    h += `<div class="registro pessoa">
      <div class="rw">${avatar(p.funcionario)}<div><span class="nm">${nome}</span><span class="st ${p.situacao || ""}">${status}</span></div></div>
      <div class="tn">${icon("clock")}${p.foraDaEscala ? "Fora da escala" : esc(turnoTxt(p.turno))}</div>
      <div class="bt" role="group" aria-label="Situação de ${nome}">
        ${Object.keys(ROT).map(s => `<button data-a="marcar" data-n="${esc(p.funcionario)}" data-s="${s}" aria-pressed="${p.situacao === s}">${icon(simbolos[s])}${ROT[s]}</button>`).join("")}
      </div></div>`;
  }
  return h + "</section></div>";
}

function viewEquipe() {
  const periodo = seletor("meseq", "Mês", `<div class="c">${icon("calendar")}${cap(MESN[eq.m - 1])} de ${eq.a}</div>`);
  let h = topo("Equipe", "Histórico de presenças, faltas e atestados", periodo);
  if (erro) return h + `<p class="msg" role="alert">${esc(erro)}</p><button class="all" data-a="aba" data-v="equipe">Tentar novamente</button></div>`;
  if (cg) return h + '<p class="vazio loading" role="status">Carregando…</p></div>';
  if (!pessoas.length) return h + estadoVazio("Mês sem registros", "Escolha outro mês ou publique a escala da equipe.", true) + "</div>";
  const soma = campo => pessoas.reduce((total, p) => total + p[campo], 0);
  h += `<section class="painel-resumo" aria-label="Resumo da equipe">
    <div class="progresso"><span class="icone-equipe">${icon("users")}</span><div><strong>${pessoas.length}</strong><small>${pessoas.length === 1 ? "Pessoa na equipe" : "Pessoas na equipe"}</small></div></div>
    ${resumo(soma("presencas"), soma("faltas"), soma("atestados"))}
  </section>
  <section class="registros">
    <div class="section-head"><div><h2>Resumo por pessoa</h2><p>Selecione um nome para ver o histórico.</p></div>
    <label class="busca">${icon("search")}<input id="buscar-equipe" aria-label="Buscar por nome" type="search" placeholder="Buscar por nome" value="${esc(buscaEquipe)}"></label></div>
    <div class="colunas equipe-linha" aria-hidden="true"><span>Funcionário</span><span>Presenças</span><span>Faltas</span><span>Atestados</span></div>
    <p id="sem-resultado" role="status" hidden>Nenhum nome encontrado.</p>`;
  for (const p of pessoas) {
    const expandido = aberto === p.funcionario;
    h += `<div class="equipe-registro pessoa">
      <button class="equipe-linha" data-a="ver" data-n="${esc(p.funcionario)}" aria-expanded="${expandido}">
        <span class="rw">${avatar(p.funcionario)}<span class="nm">${esc(bonito(p.funcionario))}</span></span>
        <span class="total presente">${p.presencas}<small>Presenças</small></span>
        <span class="total falta">${p.faltas}<small>Faltas</small></span>
        <span class="total atestado">${p.atestados}<small>Atestados</small></span>
        ${icon("chevron-down")}
      </button>`;
    if (expandido) {
      const registros = p.registros.map(x => {
        const [y, mo, d] = x.data.split("-").map(Number);
        const sem = SEM3[new Date(y, mo - 1, d).getDay()];
        return `<div class="hr"><time datetime="${esc(x.data)}">${cap(sem)}, ${d}/${mo}</time><span class="st ${x.situacao}">${ROT[x.situacao]}</span></div>`;
      });
      h += `<div class="historico">${registros.join("") || "<p>Nenhuma marcação neste mês.</p>"}</div>`;
    }
    h += "</div>";
  }
  return h + "</section></div>";
}

function filtrarEquipe() {
  const normalizar = nome => nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const filtro = normalizar(buscaEquipe);
  const linhas = app.querySelectorAll(".equipe-registro");
  let visiveis = 0;
  linhas.forEach((linha, i) => {
    linha.hidden = !normalizar(pessoas[i].funcionario).includes(filtro);
    if (!linha.hidden) visiveis++;
  });
  app.querySelector("#sem-resultado").hidden = visiveis > 0;
}

function viewImportar() {
  let html = topo("Atualizar escala", "Publique a escala do mês a partir de um CSV do Excel");
  const { mes, ocupada, erro: falha, resultado, arquivo } = importacao;
  if (falha) html += `<p class="msg" role="alert">${esc(falha)}</p>`;
  if (ocupada) return html + `<p class="vazio loading" role="status">${esc(ocupada)}</p></div>`;
  if (!resultado) return html + `<div class="envio-layout">
    <form id="importar-escala" class="card importacao">
      <label for="mes-csv">Mês da escala<input id="mes-csv" name="mes" type="month" min="1900-01" value="${esc(mes)}" required></label>
      <label class="arquivo" for="arquivo-csv">
        <input id="arquivo-csv" name="csv" type="file" accept=".csv,text/csv" aria-label="Arquivo da escala" aria-describedby="ajuda-csv" ${importacao.csv ? "" : "required"}>
        <span class="icon-box">${icon("upload")}</span>
        <strong id="nome-arquivo">${esc(arquivo || "Selecionar arquivo CSV")}</strong>
        <span id="ajuda-csv">CSV do Excel · Até 95 KB</span>
      </label>
      <button type="submit" class="all">Conferir alterações ${icon("arrow")}</button>
    </form>
    <aside class="guia">
      <h2>Antes de publicar</h2>
      <div>${icon("calendar")}<p><b>Confira o mês</b>Inclua todos os dias em ordem, com os dias da semana na linha seguinte.</p></div>
      <div>${icon("grid")}<p><b>Salve uma cópia</b>No Excel, selecione a aba do mês e salve como CSV UTF-8 (.csv).</p></div>
      <div>${icon("users")}<p><b>Revise a equipe</b>O CSV substitui o mês inteiro. Se o cabeçalho indicar “A partir de 30/12: nova escala”, a atualização começa na data indicada.</p></div>
    </aside>
  </div></div>`;

  const { publicado, precisaPublicar, novoMes, pessoas: total, dias, alteracoes } = resultado;
  const [ano, numero] = resultado.mes.split("-").map(Number);
  const titulo = publicado ? "Escala publicada" : !precisaPublicar ? "A escala já está atualizada" : "Confira antes de publicar";
  const { turnos, incluidas, removidas, calendario, ordemAlterada } = alteracoes;
  const valor = s => esc(s || "—");
  html += `<section class="card importacao" aria-labelledby="resultado-importacao">
    <div class="section-head"><div><h2 id="resultado-importacao" tabindex="-1">${titulo}</h2>
    <p>${cap(MESN[numero - 1])} de ${ano} · ${total} pessoas · ${dias} dias</p></div></div>
    ${resultado.aPartirDe ? `<p><strong>Turnos a partir de ${esc(resultado.aPartirDe)} até o fim do mês.</strong> Os dias anteriores, os feriados e os funcionários ausentes do CSV ficam como estavam.</p>` : ""}
    ${novoMes ? "<p>Primeira escala deste mês.</p>" : ""}
    ${incluidas.length ? `<p><strong>Incluídos:</strong> ${incluidas.map(esc).join(", ")}</p>` : ""}
    ${removidas.length ? `<p><strong>Removidos da escala:</strong> ${removidas.map(esc).join(", ")}</p>` : ""}
    ${ordemAlterada ? "<p>A ordem dos funcionários mudou.</p>" : ""}
    ${calendario.length ? `<details><summary>Datas e feriados (${calendario.length})</summary><ul>${calendario.map(d =>
      `<li>${esc(d.data)} · ${valor(d.antes)} → ${valor(d.depois)}</li>`).join("")}</ul></details>` : ""}
    ${turnos.length ? `<details ${turnos.length <= 10 ? "open" : ""}><summary>Alterações de turno (${turnos.length})</summary>
    <div class="importacao-tabela" tabindex="0" role="region" aria-label="Alterações de turno"><table>
    <thead><tr><th>Data</th><th>Funcionário</th><th>Antes</th><th>Depois</th></tr></thead><tbody>
    ${turnos.map(t => `<tr><td>${esc(t.data)}</td><td>${esc(t.nome)}</td><td>${valor(t.antes)}</td><td>${valor(t.depois)}</td></tr>`).join("")}
    </tbody></table></div></details>` : ""}
    <div class="importacao-acoes">${precisaPublicar && !publicado ? `<button type="button" class="all" data-a="publicar-escala">${icon("check")}Publicar escala</button>` : ""}
    <button type="button" class="importacao-secundario" data-a="limpar-importacao">Escolher outro CSV</button></div></section></div>`;
  return html;
}

function desenhar() {
  const foco = document.activeElement?.closest("button[data-a]");
  app.innerHTML = aba === "importar" ? viewImportar() : aba === "hoje" ? viewHoje() : viewEquipe();
  if (app.querySelector("#buscar-equipe")) filtrarEquipe();
  if (foco) {
    const alvo = [...app.querySelectorAll("button[data-a]")].find(b =>
      b.dataset.a === foco.dataset.a && b.dataset.n === foco.dataset.n &&
      b.dataset.s === foco.dataset.s && b.dataset.v === foco.dataset.v && b.dataset.d === foco.dataset.d);
    alvo?.focus({ preventScroll: true });
  }
}

/* ===== DADOS ===== */
const sessaoExpirou = () => { importacao = novaImportacao(); login("Sua sessão expirou. Entre de novo."); };
async function carregarDia() {
  cg = true; erro = ""; desenhar();
  try {
    const r = await api("GET", "/api/chamada?data=" + iso(dia));
    itens = r.itens; temEscala = r.temEscala;
  } catch (e) {
    if (e.status === 401) return sessaoExpirou();
    itens = []; erro = "Não foi possível carregar a chamada. Verifique a internet.";
  }
  cg = false; if (aba === "hoje") desenhar();
}
async function carregarEquipe() {
  cg = true; erro = ""; desenhar();
  try {
    pessoas = (await api("GET", "/api/equipe?mes=" + eq.a + "-" + String(eq.m).padStart(2, "0"))).pessoas;
  } catch (e) {
    if (e.status === 401) return sessaoExpirou();
    pessoas = []; erro = "Não foi possível carregar o resumo. Verifique a internet.";
  }
  cg = false; if (aba === "equipe") desenhar();
}

async function enviarImportacao(form) {
  const estado = importacao;
  if (estado.ocupada) return;
  const confirmar = !form;
  const selecao = form && new FormData(form);
  const arquivo = selecao && selecao.get("csv");
  if (selecao) estado.mes = selecao.get("mes");
  estado.erro = "";
  estado.ocupada = confirmar ? "Publicando a escala…" : "Conferindo o arquivo…";
  desenhar();
  try {
    if (arquivo?.name) {
      estado.csv = null; estado.arquivo = "";
      if (!/\.csv$/i.test(arquivo.name) || arquivo.size > 95_000) throw new Error("Escolha um arquivo .csv de até 95 KB.");
      const bytes = await arquivo.arrayBuffer();
      try { estado.csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { estado.csv = new TextDecoder("windows-1252").decode(bytes); }
      estado.arquivo = arquivo.name;
    }
    const dados = { mes: estado.mes, csv: estado.csv, confirmacao: confirmar ? estado.resultado.revisao : undefined };
    if (new TextEncoder().encode(JSON.stringify(dados)).length > 100_000) throw new Error("O arquivo excedeu o tamanho permitido após a leitura.");
    estado.resultado = await api("POST", "/api/admin/escala/importar", dados);
    if (estado.resultado.publicado) { estado.csv = null; estado.arquivo = ""; }
  } catch (e) {
    if (estado !== importacao) return;
    if (e.status === 401) return sessaoExpirou();
    estado.erro = e.status ? e.message : confirmar
      ? "Não foi possível confirmar a publicação. Confira as alterações novamente."
      : e.message;
    estado.resultado = null;
  } finally {
    estado.ocupada = "";
    if (estado === importacao && aba === "importar") {
      desenhar();
      document.querySelector("#resultado-importacao, #importar-escala button")?.focus();
    }
  }
}
// Atualiza a tela na hora e desfaz se o servidor não confirmar
async function aplicar(alteracoes) {
  const antes = alteracoes.map(a => ({ a, ant: { situacao: a.item.situacao, marcadoEm: a.item.marcadoEm } }));
  alteracoes.forEach(a => { a.item.situacao = a.situacao; a.item.marcadoEm = a.situacao ? new Date().toISOString() : null; });
  erro = ""; desenhar();
  try {
    const d = iso(dia);
    if (alteracoes.length === 1) await api("PUT", "/api/presencas", { data: d, funcionario: alteracoes[0].item.funcionario, situacao: alteracoes[0].situacao });
    else await api("POST", "/api/presencas/lote", { data: d, itens: alteracoes.map(a => ({ funcionario: a.item.funcionario, situacao: a.situacao })) });
  } catch (e) {
    if (e.status === 401) return sessaoExpirou();
    antes.forEach(({ a, ant }) => Object.assign(a.item, ant));
    erro = "Não foi possível salvar. Verifique a internet e tente de novo.";
    desenhar();
  }
}
const marcar = (nome, s) => { const item = itens.find(p => p.funcionario === nome); if (item) aplicar([{ item, situacao: item.situacao === s ? null : s }]); };
const todos = () => { const pend = itens.filter(p => !p.situacao); if (pend.length) aplicar(pend.map(item => ({ item, situacao: "presente" }))); };

/* ===== EVENTOS ===== */
app.addEventListener("input", e => {
  if (e.target.id === "buscar-equipe") {
    buscaEquipe = e.target.value;
    filtrarEquipe();
  }
  if (e.target.id === "arquivo-csv") {
    const arquivo = e.target.files[0];
    const nome = arquivo?.name || importacao.arquivo;
    app.querySelector("#nome-arquivo").textContent = nome || "Selecionar arquivo CSV";
    e.target.closest("label").classList.toggle("selecionado", Boolean(nome));
  }
});
app.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a;
  if (a === "marcar") marcar(b.dataset.n, b.dataset.s);
  else if (a === "todos") todos();
  else if (a === "dia") { dia = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + +b.dataset.d); carregarDia(); }
  else if (a === "hojebtn") { dia = hoje(); carregarDia(); }
  else if (a === "aba") {
    if (aba === "importar" && b.dataset.v === aba) return;
    const origem = aba;
    aba = b.dataset.v;
    buscaEquipe = "";
    aberto = null;
    if (aba === "importar" && !importacao.csv && !importacao.resultado && !importacao.ocupada) {
      importacao.mes = origem === "equipe" ? iso(new Date(eq.a, eq.m - 1, 1)).slice(0, 7) : iso(dia).slice(0, 7);
    }
    window.scrollTo(0, 0);
    if (aba === "importar") desenhar();
    else if (aba === "equipe") carregarEquipe();
    else carregarDia();
  }
  else if (a === "publicar-escala") enviarImportacao();
  else if (a === "limpar-importacao") {
    importacao = { mes: importacao.mes };
    desenhar();
    document.querySelector("#arquivo-csv").focus();
  }
  else if (a === "meseq") { const x = new Date(eq.a, eq.m - 1 + +b.dataset.d, 1); eq = { a: x.getFullYear(), m: x.getMonth() + 1 }; aberto = null; carregarEquipe(); }
  else if (a === "ver") { aberto = aberto === b.dataset.n ? null : b.dataset.n; desenhar(); }
  else if (a === "sair") { importacao = novaImportacao(); await api("POST", "/api/auth/logout", {}).catch(() => {}); login(); }
});
app.addEventListener("submit", async e => {
  e.preventDefault();
  if (e.target.id === "importar-escala") return enviarImportacao(e.target);
  const button = e.target.querySelector('button[type="submit"], button.all');
  if (button.disabled) return;
  const email = document.querySelector("#em").value.trim();
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = "Entrando…";
  try {
    await api("POST", "/api/auth/login", { email, senha: document.querySelector("#sn").value });
  } catch (err) {
    login(err.status === 429 ? err.message : err.status === 401 ? "E-mail ou senha incorretos. Confira os dados e tente novamente." : "Não foi possível entrar. Verifique a conexão e tente novamente.", email);
    document.querySelector("#sn").focus();
    return;
  }
  aba = "hoje"; dia = hoje(); carregarDia();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !document.querySelector(".nav")) return;
  if (aba === "hoje") carregarDia();
  if (aba === "equipe") carregarEquipe();
});

/* ===== INÍCIO ===== */
api("GET", "/api/auth/eu").then(() => carregarDia(), () => login());
})();
