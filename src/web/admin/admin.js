(() => {
"use strict";

/* ===== UTILIDADES ===== */
const app = document.querySelector("#app");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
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
const topo = (t, p) => `<header class="tp"><svg class="app-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-14 4h3m4 0h3m-10 3h3"/></svg><div><h1>${esc(t)}</h1><p>${esc(p)}</p></div></header>`;
const nav = () => `<nav class="nav" aria-label="Painel administrativo"><button data-a="aba" data-v="hoje" aria-pressed="${aba === "hoje"}" class="${aba === "hoje" ? "on" : ""}">Chamada</button>`
  + `<button data-a="aba" data-v="equipe" aria-pressed="${aba === "equipe"}" class="${aba === "equipe" ? "on" : ""}">Equipe</button>`
  + `<a href="/">Escala</a><button data-a="sair">Sair</button></nav>`;

function login(msg) {
  app.innerHTML = topo("Escala do Posto", "Acesso do administrador")
    + `<form class="card login-form"><label>E-mail<input id="em" type="email" autocomplete="username" required></label>`
    + `<label>Senha<input id="sn" type="password" autocomplete="current-password" required></label>`
    + (msg ? `<p class="msg" role="alert">${esc(msg)}</p>` : "") + `<button class="all">Entrar</button></form>`;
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
  h += `<div class="chamada-resumo"><div class="prog"><div class="t"><span>${feitos} de ${total} marcados</span><span style="color:var(--no)">${faltas ? faltas + (faltas > 1 ? " faltas" : " falta") : ""}</span></div>`
    + `<div class="b" role="progressbar" aria-label="Chamada concluída" aria-valuenow="${feitos}" aria-valuemin="0" aria-valuemax="${total}"><i style="width:${Math.round(feitos / total * 100)}%"></i></div></div>`
    + `<button class="all" data-a="todos" ${feitos === total ? "disabled" : ""}>Marcar quem falta como presente</button></div><div class="registros">`;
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
  h += `<div class="registros">`;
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
  try {
    await api("POST", "/api/auth/login", { email: document.querySelector("#em").value.trim(), senha: document.querySelector("#sn").value });
  } catch (err) { return login(err.status === 429 ? err.message : "E-mail ou senha incorretos."); }
  aba = "hoje"; dia = hoje(); carregarDia();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !document.querySelector(".nav")) return;
  aba === "hoje" ? carregarDia() : carregarEquipe();
});

/* ===== INÍCIO ===== */
api("GET", "/api/auth/eu").then(() => carregarDia(), () => login());
})();
