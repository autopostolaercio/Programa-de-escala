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

/* ===== TELAS ===== */
const topo = (t, p) => `<header class="tp"><span class="admin-brand">${icon("brand")}</span><div><span class="eyebrow">AUTO POSTO · ADMINISTRAÇÃO</span><h1>${esc(t)}</h1><p>${esc(p)}</p></div><span class="admin-badge">${icon("shield")}Painel administrativo</span></header>`;
const nav = () => `<nav class="nav" aria-label="Painel administrativo"><button data-a="aba" data-v="hoje" aria-pressed="${aba === "hoje"}" class="${aba === "hoje" ? "on" : ""}">${icon("check")}Chamada</button>`
  + `<button data-a="aba" data-v="equipe" aria-pressed="${aba === "equipe"}" class="${aba === "equipe" ? "on" : ""}">${icon("users")}Equipe</button>`
  + `<button data-a="aba" data-v="importar" aria-pressed="${aba === "importar"}" class="${aba === "importar" ? "on" : ""}">${icon("grid")}Atualizar</button>`
  + `<a href="/">${icon("calendar")}Escala</a><button data-a="sair">${icon("exit")}Sair</button></nav>`;

function login(msg, email = "") {
  app.innerHTML = `<header class="login-brand"><span class="admin-brand">${icon("brand")}</span><span class="eyebrow">ESCALA DO POSTO</span><h1>Gestão da <span>equipe.</span></h1><a href="/">${icon("back")}Voltar para a escala</a></header>`
    + `<form class="card login-form"><span class="icon-box">${icon("shield")}</span><span class="eyebrow">ÁREA ADMINISTRATIVA</span><h2>Acessar o painel</h2><p class="login-intro">Publique a escala, registre presenças e consulte o histórico da equipe.</p><label for="em">E-mail<input id="em" type="email" autocomplete="username" placeholder="seu@email.com" value="${esc(email)}" required></label>`
    + `<label for="sn">Senha<input id="sn" type="password" autocomplete="current-password" placeholder="Digite sua senha" required></label>`
    + (msg ? `<p class="msg" role="alert">${esc(msg)}</p>` : "") + `<button class="all">Entrar no painel${icon("arrow")}</button><p class="login-note">${icon("info")}Use as credenciais fornecidas pelo responsável pelo posto.</p></form>`;
}
function viewHoje() {
  const total = itens.length, feitos = itens.filter(p => p.situacao).length, faltas = itens.filter(p => p.situacao === "falta").length;
  const eh = dia.getTime() === hoje().getTime();
  let h = topo("Chamada", cap(SEM[dia.getDay()]) + ", " + dia.getDate() + " de " + MESN[dia.getMonth()])
    + nav() + `<div class="bd"><div class="mb"><button data-a="dia" data-d="-1" aria-label="Dia anterior">‹</button>`
    + `<button class="c" data-a="hojebtn">${eh ? "Hoje" : "Voltar para hoje"}</button><button data-a="dia" data-d="1" aria-label="Próximo dia">›</button></div>`;
  if (erro) h += `<p class="msg" role="alert">${esc(erro)}</p>`;
  if (cg) return h + `<p class="vazio loading" role="status">Carregando…</p></div>`;
  if (!temEscala) return h + `<p class="vazio">A escala deste dia não está disponível. Confira o período selecionado.</p></div>`;
  if (!total) return h + `<p class="vazio">Ninguém está escalado para trabalhar neste dia.</p></div>`;
  h += `<div class="stats" aria-label="Resumo da chamada">${stat(total, "Pessoas na chamada", "users")}${stat(itens.filter(p => p.situacao === "presente").length, "Presenças confirmadas", "check")}${stat(total - feitos, "Aguardando marcação", "clock")}</div>`;
  h += `<div class="chamada-resumo"><div class="prog"><div class="t"><span>${feitos} de ${total} marcados</span><span style="color:var(--no)">${faltas ? faltas + (faltas > 1 ? " faltas" : " falta") : ""}</span></div>`
    + `<div class="b" role="progressbar" aria-label="Chamada concluída" aria-valuenow="${feitos}" aria-valuemin="0" aria-valuemax="${total}"><i style="width:${Math.round(feitos / total * 100)}%"></i></div></div>`
    + `<button class="all" data-a="todos" ${feitos === total ? "disabled" : ""}>${icon("check")}Marcar pendentes como presentes</button></div><div class="section-head"><div><h2>Chamada da equipe</h2><p>Selecione a situação de cada pessoa.</p></div><span class="pill">${total} pessoas</span></div><div class="registros">`;
  itens.forEach(p => {
    h += `<div class="card registro"><div class="rw"><span class="nm">${esc(bonito(p.funcionario))}</span><span class="st ${p.situacao || ""}">${p.situacao ? ROT[p.situacao] + " " + hhmm(p.marcadoEm) : "sem marcação"}</span></div>`
      + `<div class="tn">${p.foraDaEscala ? "Fora da escala neste dia" : esc(turnoTxt(p.turno))}</div><div class="bt">`
      + ["presente", "falta", "atestado"].map(s => `<button data-a="marcar" data-n="${esc(p.funcionario)}" data-s="${s}" aria-pressed="${p.situacao === s}">${ROT[s]}</button>`).join("")
      + `</div></div>`;
  });
  return h + `</div></div>`;
}
function viewEquipe() {
  let h = topo("Equipe", "Faltas e atestados por pessoa")
    + nav() + `<div class="bd"><div class="mb"><button data-a="meseq" data-d="-1" aria-label="Mês anterior">‹</button>`
    + `<div class="c">${cap(MESN[eq.m - 1])} de ${eq.a}</div><button data-a="meseq" data-d="1" aria-label="Próximo mês">›</button></div>`;
  if (erro) h += `<p class="msg" role="alert">${esc(erro)}</p>`;
  if (cg) return h + `<p class="vazio loading" role="status">Carregando…</p></div>`;
  if (!pessoas.length) return h + `<p class="vazio">Sem dados neste mês.</p></div>`;
  h += `<div class="stats" aria-label="Resumo da equipe">${stat(pessoas.reduce((n, p) => n + p.presencas, 0), "Presenças no mês", "check")}${stat(pessoas.reduce((n, p) => n + p.faltas, 0), "Faltas no mês", "users")}${stat(pessoas.reduce((n, p) => n + p.atestados, 0), "Dias de atestado", "shield")}</div><div class="section-head"><div><h2>Resumo por pessoa</h2><p>Selecione um nome para consultar o histórico.</p></div><span class="pill">${pessoas.length} pessoas</span></div><div class="registros">`;
  pessoas.forEach(p => {
    h += `<div class="card equipe-registro"><button class="nm" data-a="ver" data-n="${esc(p.funcionario)}" aria-expanded="${aberto === p.funcionario}">${esc(bonito(p.funcionario))}</button>`
      + `<div class="chs"><span class="f">Faltas ${p.faltas}</span><span class="a">Atestado ${p.atestados} ${p.atestados === 1 ? "dia" : "dias"}</span><span class="p">Presenças ${p.presencas}</span></div>`;
    if (aberto === p.funcionario) {
      h += `<div class="historico">`;
      h += p.registros.length ? p.registros.map(x => {
        const [y, mo, d] = x.data.split("-").map(Number);
        return `<div class="hr"><i>${SEM3[new Date(y, mo - 1, d).getDay()]} ${d}/${mo}</i><span class="st ${x.situacao}">${ROT[x.situacao]}</span></div>`;
      }).join("") : `<p class="st" style="margin:8px 0 0">Nenhuma marcação neste mês.</p>`;
      h += `</div>`;
    }
    h += `</div>`;
  });
  return h + `</div></div>`;
}
function viewImportar() {
  let html = topo("Atualizar escala", "Publique a escala do mês a partir de um CSV do Excel") + nav() + '<div class="bd">';
  const { mes, ocupada, erro: falha, resultado, arquivo } = importacao;
  if (falha) html += `<p class="msg" role="alert">${esc(falha)}</p>`;
  if (ocupada) return html + `<p class="vazio loading" role="status">${esc(ocupada)}</p></div>`;
  if (!resultado) return html + `<form id="importar-escala" class="card importacao">
    <label for="mes-csv">Mês da escala<input id="mes-csv" name="mes" type="month" min="1900-01" value="${esc(mes)}" required></label>
    <label for="arquivo-csv">Arquivo da escala<input id="arquivo-csv" name="csv" type="file" accept=".csv,text/csv" aria-describedby="ajuda-csv" ${importacao.csv ? "" : "required"}></label>
    ${arquivo ? `<p class="importacao-arquivo">Arquivo selecionado: ${esc(arquivo)}</p>` : ""}
    <p id="ajuda-csv">No Excel, abra a aba do mês e salve uma cópia como <strong>CSV UTF-8 (.csv)</strong>.</p>
    <button type="submit" class="all">Conferir alterações ${icon("arrow")}</button>
  </form></div>`;

  const { publicado, precisaPublicar, novoMes, pessoas: total, dias, alteracoes } = resultado;
  const [ano, numero] = resultado.mes.split("-").map(Number);
  const titulo = publicado ? "Escala publicada" : !precisaPublicar ? "A escala já está atualizada" : "Confira antes de publicar";
  const { turnos, incluidas, removidas, calendario, ordemAlterada } = alteracoes;
  const valor = s => esc(s || "—");
  html += `<section class="card importacao" aria-labelledby="resultado-importacao">
    <div class="section-head"><div><h2 id="resultado-importacao" tabindex="-1">${titulo}</h2>
    <p>${cap(MESN[numero - 1])} de ${ano} · ${total} pessoas · ${dias} dias</p></div></div>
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
const desenhar = () => { app.innerHTML = aba === "importar" ? viewImportar() : aba === "hoje" ? viewHoje() : viewEquipe(); };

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
app.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a;
  if (a === "marcar") marcar(b.dataset.n, b.dataset.s);
  else if (a === "todos") todos();
  else if (a === "dia") { dia = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + +b.dataset.d); carregarDia(); }
  else if (a === "hojebtn") { dia = hoje(); carregarDia(); }
  else if (a === "aba") {
    aba = b.dataset.v;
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
