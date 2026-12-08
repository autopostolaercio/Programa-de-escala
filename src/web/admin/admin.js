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

/* ===== TELAS ===== */
const topo = (t, p) => `<header class="tp"><span class="admin-brand">${icon("calendar")}</span><div><span class="eyebrow">AUTO POSTO · ADMINISTRAÇÃO</span><h1>${esc(t)}</h1><p>${esc(p)}</p></div><span class="admin-badge">${icon("shield")}Painel administrativo</span></header>`;
const nav = () => `<nav class="nav" aria-label="Painel administrativo"><button data-a="aba" data-v="hoje" aria-pressed="${aba === "hoje"}" class="${aba === "hoje" ? "on" : ""}">${icon("check")}Chamada</button>`
  + `<button data-a="aba" data-v="equipe" aria-pressed="${aba === "equipe"}" class="${aba === "equipe" ? "on" : ""}">${icon("users")}Equipe</button>`
  + `<a href="/">${icon("calendar")}Escala</a><button data-a="sair">${icon("exit")}Sair</button></nav>`;

function login(msg, email = "") {
  app.innerHTML = `<header class="login-brand"><span class="admin-brand">${icon("calendar")}</span><span class="eyebrow">ESCALA DO POSTO</span><h1>Uma equipe. <br>Uma rotina <br><span>bem cuidada.</span></h1><p>Organize as presenças e acompanhe sua equipe com clareza, todos os dias.</p><div class="login-features"><span>${icon("check")}Chamada diária</span><span>${icon("users")}Histórico da equipe</span><span>${icon("shield")}Acesso restrito</span></div><a href="/">${icon("back")}Voltar para a escala</a></header>`
    + `<form class="card login-form"><span class="icon-box">${icon("shield")}</span><span class="eyebrow">ÁREA ADMINISTRATIVA</span><h2>Bom ter você aqui.</h2><p class="login-intro">Entre com sua conta para gerenciar a equipe.</p><label for="em">E-mail<input id="em" type="email" autocomplete="username" placeholder="seu@email.com" value="${esc(email)}" required></label>`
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
const desenhar = () => { app.innerHTML = aba === "hoje" ? viewHoje() : viewEquipe(); };

/* ===== DADOS ===== */
const sessaoExpirou = () => login("Sua sessão expirou. Entre de novo.");
async function carregarDia() {
  cg = true; erro = ""; desenhar();
  try {
    const r = await api("GET", "/api/chamada?data=" + iso(dia));
    itens = r.itens; temEscala = r.temEscala;
  } catch (e) {
    if (e.status === 401) return sessaoExpirou();
    itens = []; erro = "Não foi possível carregar a chamada. Verifique a internet.";
  }
  cg = false; desenhar();
}
async function carregarEquipe() {
  cg = true; erro = ""; desenhar();
  try {
    pessoas = (await api("GET", "/api/equipe?mes=" + eq.a + "-" + String(eq.m).padStart(2, "0"))).pessoas;
  } catch (e) {
    if (e.status === 401) return sessaoExpirou();
    pessoas = []; erro = "Não foi possível carregar o resumo. Verifique a internet.";
  }
  cg = false; desenhar();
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
  else if (a === "aba") { aba = b.dataset.v; aba === "equipe" ? carregarEquipe() : carregarDia(); }
  else if (a === "meseq") { const x = new Date(eq.a, eq.m - 1 + +b.dataset.d, 1); eq = { a: x.getFullYear(), m: x.getMonth() + 1 }; aberto = null; carregarEquipe(); }
  else if (a === "ver") { aberto = aberto === b.dataset.n ? null : b.dataset.n; desenhar(); }
  else if (a === "sair") { await api("POST", "/api/auth/logout", {}).catch(() => {}); login(); }
});
app.addEventListener("submit", async e => {
  e.preventDefault();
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
  aba === "hoje" ? carregarDia() : carregarEquipe();
});

/* ===== INÍCIO ===== */
api("GET", "/api/auth/eu").then(() => carregarDia(), () => login());
})();
