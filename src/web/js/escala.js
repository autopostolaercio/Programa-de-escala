(() => {
"use strict";

/* ===== CONFIGURAÇÃO ===== */
const CONFIG = {
  ATUALIZAR_A_CADA_MS: 5 * 60 * 1000,
  CAIXA: { CXM: "Caixa manhã", CXT: "Caixa tarde", CXN: "Caixa noite" }
};
const LS = { nome: "escala:nome", snap: "escala:snapshot", cache: "escala:cache", meses: "escala:meses" };

/* ===== UTILIDADES ===== */
const $ = s => document.querySelector(s);
const norm = s => (s || "").replace(/\s+/g, " ").trim();
const plain = s => norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = name => `<svg class="icon" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
const stat = (n, label, symbol) => `<div class="stat"><span class="icon-box">${icon(symbol)}</span><div><strong>${n}</strong><small>${label}</small></div></div>`;
const bonito = n => n.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
const hhmm = t => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const fmt = t => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/* ===== TIPOS DE TURNO ===== */
function tipo(v) {
  if (!v) return "vazio";
  const u = plain(v);
  if (u === "f") return "folga";
  if (/^cx[mtn]$/.test(u)) return "caixa";
  if (/^\d{1,2}:\d{2}$/.test(u)) return "hora";
  if (u.startsWith("ferias")) return "ferias";
  if (u.startsWith("falt")) return "falta";
  return "outro";
}
const trabalha = v => ["hora", "caixa", "outro"].includes(tipo(v));
function curto(v) {
  const t = tipo(v);
  if (t === "folga") return { main: "Folga", sub: "" };
  if (t === "caixa") return { main: v.toUpperCase(), sub: (CONFIG.CAIXA[v.toUpperCase()] || "").replace("Caixa ", "") };
  return { main: v || "—", sub: "" };
}
function longo(v) {
  const t = tipo(v);
  if (t === "folga") return "Folga";
  if (t === "caixa") return CONFIG.CAIXA[v.toUpperCase()] || v;
  return v || "Sem turno";
}

/* ===== ESTADO ===== */
let MES = [], mi = 0;
let D = null, nomeSel = store.get(LS.nome) || null, aba = "completa", entrou = false;
let mudancas = [], novoSnap = null, offline = null, atualizado = null;

// The React header owns its DOM; the schedule communicates through state and actions.
function atualizarCabecalho() {
  const root = $("#site-header");
  root.dataset.state = JSON.stringify({ ready: !!D, entered: entrou, view: aba, name: nomeSel ? bonito(nomeSel) : null });
  window.dispatchEvent(new Event("escala:header-state"));
}

const idDe = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const hojeIdx = () => {
  const n = new Date();
  if (MES[mi].id !== idDe(n)) return -1; // o "hoje" só é marcado na aba do próprio mês
  const s = n.getDate() + "/" + (n.getMonth() + 1);
  return D.dias.findIndex(d => d.data === s);
};

/* ===== MUDANÇAS NA ESCALA ===== */
function mapa(d) {
  const o = {};
  d.pessoas.forEach(p => { const m = {}; d.dias.forEach((x, k) => { m[x.data] = p.turnos[k]; }); o[p.nome] = m; });
  return o;
}
function diferencas(antigo, novo) {
  const out = [];
  for (const [nome, m] of Object.entries(novo.vals)) {
    const a = antigo.vals[nome];
    if (!a) { out.push({ nome, tipo: "novo" }); continue; }
    for (const [dt, v] of Object.entries(m)) {
      const o = a[dt] || "";
      if (o !== (v || "")) out.push({ nome, data: dt, de: o, para: v || "" });
    }
  }
  Object.keys(antigo.vals).forEach(nome => { if (!novo.vals[nome]) out.push({ nome, tipo: "saiu" }); });
  return out;
}
function verificarMudancas() {
  novoSnap = { mes: D.id, vals: mapa(D) };
  const ks = LS.snap + ":" + MES[mi].id;
  const snap = store.get(ks);
  if (!snap || snap.mes !== novoSnap.mes) { store.set(ks, novoSnap); mudancas = []; return; }
  mudancas = diferencas(snap, novoSnap);
}
const diaTxt = dt => { const d = D.dias.find(x => x.data === dt); return d ? d.sem + " " + d.data : dt; };

function bannerHTML() {
  if (!mudancas.length) return "";
  const li = c => c.tipo === "novo" ? `<li><b>${esc(bonito(c.nome))}</b> entrou na escala</li>`
    : c.tipo === "saiu" ? `<li><b>${esc(bonito(c.nome))}</b> saiu da escala</li>`
    : `<li><b>${esc(bonito(c.nome))}</b>, ${esc(diaTxt(c.data))}: ${esc(c.de || "vazio")} → <b>${esc(c.para || "vazio")}</b></li>`;
  const meus = mudancas.filter(c => c.nome === nomeSel);
  const outros = mudancas.filter(c => c.nome !== nomeSel);
  return `<section class="aviso" role="status"><h2>Atenção: houve alteração na escala</h2>`
    + (meus.length ? `<p style="margin:4px 0 0"><b>Mudanças na sua escala:</b></p><ul>${meus.map(li).join("")}</ul>` : "")
    + (outros.length ? `<details ${meus.length ? "" : "open"}><summary>${meus.length ? "Outras alterações" : "Alterações"} (${outros.length})</summary><ul>${outros.map(li).join("")}</ul></details>` : "")
    + `<button type="button" id="entendi">Entendi</button></section>`;
}

/* ===== TELAS DA ESCALA ===== */
const botaoDia = `<button class="ver-dia" type="button" data-dia="hoje">${icon("users")}Equipe por dia</button>`;
let modoLista = false;

function resumoMes(turnos) {
  const trabalho = turnos.filter(trabalha).length;
  const folgas = turnos.filter(v => tipo(v) === "folga").length;
  const ferias = turnos.filter(v => tipo(v) === "ferias").length;
  const outros = turnos.length - trabalho - folgas - ferias;
  return `<section class="resumo-mes">
    <h2>Resumo do mês</h2>
    <div class="distribuicao" aria-hidden="true">
      <i style="flex:${trabalho}"></i><i style="flex:${folgas}"></i><i style="flex:${ferias}"></i><i style="flex:${outros}"></i>
    </div>
    <div class="stats">
      ${stat(trabalho, "Trabalho", "clock")}${stat(folgas, "Folgas", "sun")}${stat(ferias, "Férias", "calendar")}
    </div>
    ${outros ? `<p>Outros dias no mês · ${outros}</p>` : ""}
  </section>`;
}

function cartaoTurno(p, hi, dias) {
  const dia = dias[hi];
  const amanha = dia && dias[hi + 1];
  const folgas = dias.filter(d => d.doMes && tipo(d.valor) === "folga");
  const titulo = dia ? "Hoje · " + bonito(dia.sem) + ", " + dia.data : MES[mi].nome;
  const valor = dia ? (tipo(dia.valor) === "hora" ? "Entrada " : "") + longo(dia.valor)
    : folgas.length === 1 ? "1 folga" : folgas.length + " folgas";
  return `<section class="hoje">
    <div class="paisagem">
      <h2>${esc(titulo)}</h2>
      <strong>${esc(valor)}</strong>
    </div>
    ${amanha ? `<button type="button" class="amanha" data-dia="${hi + 1}">
      ${icon("clock")}<span>Amanhã</span><b>${esc(longo(amanha.valor))}</b>${icon("arrow")}
    </button>` : ""}
    ${!dia && folgas.length ? `<div class="datas-folga">${folgas.map(d =>
      `<button type="button" data-dia="${d.indice}" aria-label="Equipe em ${esc(d.data)}"><small>${esc(bonito(d.sem))}</small>${esc(d.data)}</button>`
    ).join("")}</div>` : ""}
    ${dia ? `<div class="proxima">${icon("sun")}<div id="prox" data-k="${esc(p.nome + "|" + MES[mi].id)}"><small>Próxima folga</small><b>Consultando…</b></div></div>` : ""}
  </section>`;
}

function viewMinha(p) {
  const hi = hojeIdx();
  const dias = D.dias.map((dia, k) => ({
    ...dia, indice: k, valor: turno(p, k), doMes: idDe(dataDe(dia.data, D.id)) === D.id
  }));
  const nome = bonito(p.nome);
  let h = `<div class="personal-layout">
    <aside class="personal-resumo">
      ${cartaoTurno(p, hi, dias)}
      ${resumoMes(dias.filter(d => d.doMes).map(d => d.valor))}
    </aside>
    <section class="calendar-panel">
      <div class="section-head">
        <div class="identidade">
          <span aria-hidden="true">${esc(nome.split(/\s+/).slice(0, 2).map(n => n[0]).join(""))}</span>
          <h2>${esc(nome)}</h2>
        </div>
        <div class="modos" role="group" aria-label="Exibir escala">
          <button type="button" data-modo="mes" aria-pressed="${!modoLista}">${icon("grid")}Mês</button>
          <button type="button" data-modo="lista" aria-pressed="${modoLista}">${icon("menu")}Lista</button>
        </div>
      </div>
      <div class="cal${modoLista ? " lista" : ""}">`;
  h += SEMANA.map(s => `<div class="sem">${s}</div>`).join("");
  const vazia = '<div class="dia vz" aria-hidden="true"></div>';
  const inicio = Math.max(0, SEMANA.map(plain).indexOf(plain(dias[0].sem)));
  h += vazia.repeat(inicio);
  dias.forEach((d, k) => {
    const v = d.valor, categoria = tipo(v), t = curto(v);
    const data = d.doMes ? d.data.split("/")[0] : d.data;
    const feriado = d.feriado ? d.rotulo || "Feriado" : "";
    const descricao = d.sem + " " + d.data + ": " + longo(v) + (feriado ? ", " + feriado : "");
    const simbolo = { hora: "clock", folga: "sun", ferias: "calendar" }[categoria];
    h += `<button type="button" data-dia="${k}" class="dia c-${categoria}${d.doMes ? "" : " adjacente"}${k === hi ? " hj" : ""}" ${k === hi ? 'aria-current="date"' : ""} aria-label="${esc(descricao)}" title="${esc(descricao)}">
      <span class="data-dia"><em class="${feriado ? "fer" : ""}">${esc(data)}</em><span>${esc(bonito(d.sem))}</span></span>
      ${k === hi ? '<span class="dia-hoje">Hoje</span>' : ""}
      <b>${simbolo ? icon(simbolo) : ""}${t.sub ? `<span class="sigla">${esc(t.main)}</span><small>${esc(t.sub)}</small><span class="por-extenso">${esc(longo(v))}</span>` : esc(t.main)}</b>
      ${icon("arrow")}
    </button>`;
  });
  h += vazia.repeat((7 - (inicio + dias.length) % 7) % 7);
  return h + `</div><div class="rodape-cal">${icon("info")}<p>Selecione uma data para ver a equipe do dia.</p>${botaoDia}</div></section></div>`;
}

const primeiroDiaDoMes = () => Math.max(0, D.dias.findIndex(d => idDe(dataDe(d.data, D.id)) === D.id));

function viewTodos() {
  const hi = hojeIdx();
  const previstos = D.pessoas.reduce((total, p) => total + D.dias.filter((d, k) => trabalha(turno(p, k))).length, 0);
  const k = hi >= 0 ? hi : primeiroDiaDoMes();
  const escalados = D.pessoas.filter(p => trabalha(turno(p, k)));
  const quando = (hi >= 0 ? "Hoje" : "Dia") + " · " + D.dias[k].data;
  const iniciais = escalados.slice(0, 3).map(p => `<i>${esc(p.nome[0].toUpperCase())}</i>`).join("");
  let h = `<div class="team-resumo">
    <button type="button" data-dia="${k}" class="team-dia">
      <span class="grupo" aria-hidden="true">${iniciais || icon("users")}</span>
      <span><small>${esc(quando)}</small>
      <strong>${escalados.length} ${escalados.length === 1 ? "escalado" : "escalados"}</strong></span>
      ${icon("arrow")}
    </button>
    <div class="stats" aria-label="Resumo do período">${stat(D.pessoas.length, "Pessoas", "users")}${stat(D.dias.length, "Dias na escala", "calendar")}${stat(previstos, "Turnos", "clock")}</div>
    </div>
    <section class="team-panel"><div class="section-head"><h2>Turnos do mês</h2>
      <div class="team-tools"><label>${icon("search")}<input type="search" id="buscar" placeholder="Buscar por nome" aria-label="Buscar por nome"></label>${botaoDia}</div>
      <div class="table-nav">
        <button type="button" data-scroll="-1" aria-label="Ver dias anteriores">${icon("back")}</button>
        ${hi >= 0 ? '<button type="button" data-scroll="0">Hoje</button>' : ""}
        <button type="button" data-scroll="1" aria-label="Ver próximos dias">${icon("arrow")}</button>
      </div>
      </div>
      <p id="resultado" role="status"></p>`
    + '<div class="wrap" tabindex="0" role="region" aria-label="Escala completa. Role para consultar todos os dias."><table><caption class="visually-hidden">Escala completa de trabalho</caption><thead><tr><th class="nm" scope="col">Funcionário</th>';
  D.dias.forEach((d, k) => {
    h += `<th scope="col" class="${k === hi ? "hj" : ""}"><button type="button" aria-label="Equipe em ${esc(d.data)}" data-dia="${k}"><small>${esc(d.sem)}</small>${esc(d.data)}${d.feriado ? "<i>" + esc((d.rotulo || "feriado").toLowerCase()) + "</i>" : ""}</button></th>`;
  });
  h += "</tr></thead><tbody>";
  D.pessoas.forEach(p => {
    h += `<tr class="${p.nome === nomeSel ? "sel" : ""}"><th scope="row" class="nm"><span class="person-initial" aria-hidden="true">${esc(p.nome.charAt(0))}</span>${esc(bonito(p.nome))}</th>`;
    p.turnos.forEach((_, k) => { const v = turno(p, k); h += `<td class="c-${tipo(v)}${k === hi ? " hj" : ""}" title="${esc(longo(v))}"><span>${esc(v) || "·"}</span></td>`; });
    h += "</tr>";
  });
  return h + "</tbody></table></div></section>";
}

function moverTabela(direcao) {
  const area = $(".wrap");
  if (area.hidden) return;
  const nomes = area.querySelector("thead .nm").offsetWidth;
  const largura = area.clientWidth - nomes;
  const datas = [...area.querySelectorAll("thead th:not(.nm)")];
  const hoje = datas.find(d => d.classList.contains("hj"));
  if (!direcao && !hoje) return;
  // Alinha a primeira data visível à coluna fixa, inclusive com feriados mais largos.
  const inicio = area.scrollLeft + nomes;
  const alvo = direcao ? inicio + direcao * largura : hoje.offsetLeft - (largura - hoje.offsetWidth) / 2;
  const coluna = direcao > 0 ? datas.find(d => d.offsetLeft + d.offsetWidth > alvo) ?? datas.at(-1)
    : direcao < 0 ? datas.find(d => d.offsetLeft >= alvo) ?? datas[0]
    : datas.reduce((a, b) => Math.abs(b.offsetLeft - alvo) < Math.abs(a.offsetLeft - alvo) ? b : a);
  area.scrollLeft = coluna.offsetLeft - nomes;
}

function posicionarLista(posicao) {
  const lista = $(".cal.lista");
  if (!lista) return;
  const hoje = lista.querySelector(".hj");
  lista.scrollTop = posicao ?? hoje?.offsetTop ?? 0;
}

function render() {
  atualizarCabecalho();
  if (!D || !entrou) return;
  $("#mes").textContent = MES[mi].nome;
  $("#pagina-t").textContent = aba === "minha" ? "Minha escala" : "Escala da equipe";
  $("#status").textContent = offline ? "Sem conexão: mostrando a última versão salva em " + fmt(offline) + "."
    : atualizado ? "Atualizado às " + hhmm(atualizado) : "";
  $("#status").classList.toggle("offline", !!offline);
  $("#avisos").innerHTML = bannerHTML();
  const p = D.pessoas.find(x => x.nome === nomeSel);
  const busca = $("#buscar");
  const posicaoLista = $(".cal.lista")?.scrollTop;
  const tabela = $(".wrap");
  const scrollX = tabela?.scrollLeft, scrollY = tabela?.scrollTop;
  const cursor = busca && document.activeElement === busca ? busca.selectionStart : null;
  const focoDia = document.activeElement?.dataset.dia;
  const focoTabela = document.activeElement?.closest("thead");
  const focoCalendario = document.activeElement?.closest(".cal");
  $("#conteudo").innerHTML = aba !== "minha" ? viewTodos()
    : p ? viewMinha(p)
    : `<section class="nota"><b>${esc(bonito(nomeSel || ""))}</b> não está na escala deste mês. <button type="button" class="link" id="trocar-nome">Escolher outro nome</button></section>`;
  if (p && aba === "minha" && $("#prox")) atualizarProx(p.nome);
  if (modoLista) posicionarLista(posicaoLista);
  if (!busca && $(".wrap")) {
    moverTabela(0);
    // A fonte pode mudar a largura das colunas após a primeira pintura.
    const area = $(".wrap");
    const inicial = area.scrollLeft;
    document.fonts.ready.then(() => {
      if (area.isConnected && area.scrollLeft === inicial) moverTabela(0);
    });
  }
  if (busca && $("#buscar")) {
    $("#buscar").value = busca.value;
    filtrarEquipe(busca.value);
    $(".wrap").scrollTo(scrollX, scrollY);
    if (cursor !== null) {
      $("#buscar").focus({ preventScroll: true });
      $("#buscar").setSelectionRange(cursor, cursor);
    }
  }
  if (focoDia) $(`${focoTabela ? "thead " : focoCalendario ? ".cal " : ""}[data-dia="${focoDia}"]`)?.focus({ preventScroll: true });
  if ($("#equipe-dia").open) exibirDia($("#dia-sel").value);
}

function filtrarEquipe(valor) {
  const q = plain(valor);
  let total = 0;
  document.querySelectorAll(".team-panel tbody tr").forEach((linha, i) => {
    linha.hidden = !plain(D.pessoas[i].nome).includes(q);
    if (!linha.hidden) total++;
  });
  const oculto = $(".wrap").hidden;
  $(".wrap").hidden = !total;
  $(".table-nav").hidden = !total;
  if (oculto && total) moverTabela(0);
  $("#resultado").textContent = !q ? "" : total ? `${total} de ${D.pessoas.length} na escala` : "Nenhum nome encontrado.";
}
$("#conteudo").addEventListener("input", e => {
  if (e.target.id === "buscar") filtrarEquipe(e.target.value);
});

/* ===== CONSULTA DIÁRIA ===== */
function exibirDia(data) {
  let k = D.dias.findIndex(d => d.data === data);
  if (k < 0) k = hojeIdx();
  if (k < 0) k = primeiroDiaDoMes();
  const dia = D.dias[k];
  const sel = $("#dia-sel");
  sel.innerHTML = D.dias.map(d => `<option value="${esc(d.data)}">${esc(d.sem)} · ${esc(d.data)}</option>`).join("");
  sel.selectedIndex = k;
  $("#dia-ant").disabled = k === 0;
  $("#dia-prox").disabled = k === D.dias.length - 1;
  const pessoas = D.pessoas.map(p => ({ nome: p.nome, valor: turno(p, k) }));
  const ativos = pessoas.filter(p => trabalha(p.valor)).length;
  const folgas = pessoas.filter(p => tipo(p.valor) === "folga").length;
  $("#dia-resumo").textContent = [
    k === hojeIdx() && "Hoje",
    dia.feriado && (dia.rotulo || "Feriado"),
    ativos + (ativos === 1 ? " escalado" : " escalados"),
    folgas + " de folga"
  ].filter(Boolean).join(" · ");
  pessoas.sort((a, b) => Number(trabalha(b.valor)) - Number(trabalha(a.valor))
    || a.valor.localeCompare(b.valor, "pt-BR", { numeric: true }) || a.nome.localeCompare(b.nome, "pt-BR"));
  $("#dia-lista").innerHTML = pessoas.map(p => `<li>
    <span class="person-initial" aria-hidden="true">${esc(p.nome.charAt(0))}</span>
    <span>${esc(bonito(p.nome))}</span>
    <b class="c-${tipo(p.valor)}">${esc(longo(p.valor))}</b></li>`).join("");
}
function mudarDia(data) {
  exibirDia(data);
  $("#dia-lista").scrollTop = 0;
}
$("#dia-ant").addEventListener("click", () => mudarDia(D.dias[$("#dia-sel").selectedIndex - 1].data));
$("#dia-prox").addEventListener("click", () => mudarDia(D.dias[$("#dia-sel").selectedIndex + 1].data));
$("#dia-sel").addEventListener("change", e => mudarDia(e.target.value));
$("#dia-fechar").addEventListener("click", () => $("#equipe-dia").close());
$("#conteudo").addEventListener("click", e => {
  const modo = e.target.closest("[data-modo]");
  if (modo) {
    if (modo.getAttribute("aria-pressed") === "true") return;
    modoLista = modo.dataset.modo === "lista";
    $(".cal").classList.toggle("lista", modoLista);
    if (modoLista) posicionarLista();
    document.querySelectorAll("[data-modo]").forEach(b => b.setAttribute("aria-pressed", String(b === modo)));
    return;
  }
  const controle = e.target.closest("[data-scroll]");
  if (controle) return moverTabela(Number(controle.dataset.scroll));
  const alvo = e.target.closest("[data-dia]");
  if (!alvo) return;
  mudarDia(D.dias[alvo.dataset.dia]?.data);
  $("#equipe-dia").showModal();
});

/* ===== ENTRADA E ESCOLHA DO NOME ===== */
const dlg = $("#dlg"), inp = $("#nome");
let escolhido = null;

function prepararInicio() {
  if (nomeSel) {
    $("#intro").textContent = "Olá, " + bonito(nomeSel) + "! Confira seus turnos, folgas e os horários da equipe.";
    $("#b-outro").hidden = !D;
    $("#b-outro").textContent = "Escolher outro nome";
  }
  $("#b-minha").disabled = $("#b-todos").disabled = !D;
  $("#carr").hidden = !!D;
  $("#sync").textContent = offline ? "Cópia salva em " + fmt(offline)
    : atualizado ? "Escala atualizada às " + hhmm(atualizado) : "";
  $("#sync").classList.toggle("offline", !!offline);
}
function abrirNome() {
  inp.value = ""; escolhido = null; $("#erro-nome").textContent = "";
  $("#enviar").disabled = true;
  listar("");
  dlg.showModal();
  if (matchMedia("(pointer: fine)").matches) inp.focus();
}
function listar(filtro) {
  const q = plain(filtro);
  const lista = D.pessoas.filter(p => !q || plain(p.nome).includes(q));
  $("#opcoes").innerHTML = lista.map(p =>
    `<li><button type="button" data-nome="${esc(p.nome)}" aria-pressed="${escolhido?.nome === p.nome}"><span class="person-initial" aria-hidden="true">${esc(p.nome.charAt(0))}</span>${esc(bonito(p.nome))}</button></li>`).join("");
  $("#opcoes").hidden = !lista.length;
  return lista;
}
function mostrar(a) {
  aba = a; entrou = true;
  document.body.classList.add("entered");
  $("#page-heading").hidden = false;
  $("#leg").hidden = false;
  $("#p-inicio").hidden = true;
  $("#meses").hidden = MES.length < 2;
  $("#periodo").hidden = MES.length > 1;
  if (dlg.open) dlg.close();
  render();
  window.scrollTo(0, 0);
  $("#conteudo").focus({ preventScroll: true });
}

inp.addEventListener("input", () => {
  const lista = listar(inp.value);
  const q = plain(inp.value);
  escolhido = q ? (D.pessoas.find(p => plain(p.nome) === q) || (lista.length === 1 ? lista[0] : null)) : null;
  $("#enviar").disabled = !escolhido;
  $("#erro-nome").textContent = q && !lista.length ? "Nome não encontrado. Confira a grafia ou escolha na lista." : "";
  if (!q) listar("");
});
$("#opcoes").addEventListener("click", e => {
  const b = e.target.closest("button[data-nome]");
  if (!b) return;
  escolhido = D.pessoas.find(p => p.nome === b.dataset.nome);
  inp.value = bonito(escolhido.nome);
  $("#erro-nome").textContent = "";
  $("#enviar").disabled = false;
  listar("");
  $("#enviar").focus({ preventScroll: true });
});
$("#p-nome").addEventListener("submit", e => {
  e.preventDefault();
  if (!escolhido) return;
  nomeSel = escolhido.nome; store.set(LS.nome, nomeSel);
  mostrar("minha");
});
$("#voltar").addEventListener("click", () => dlg.close());
$("#b-minha").addEventListener("click", () => nomeSel ? mostrar("minha") : abrirNome());
$("#b-todos").addEventListener("click", () => mostrar("completa"));
$("#b-outro").addEventListener("click", abrirNome);

window.addEventListener("escala:header-action", event => {
  if (D && event.detail === "nome") return abrirNome();
  if (!D || !["minha", "completa"].includes(event.detail)) return;
  if (event.detail === "minha" && !nomeSel) return abrirNome();
  mostrar(event.detail);
});


document.addEventListener("click", e => {
  if (e.target.id === "entendi") { store.set(LS.snap + ":" + MES[mi].id, novoSnap); mudancas = []; render(); }
  if (e.target.id === "tentar") carregar();
  if (e.target.id === "recarregar") location.reload();
  if (e.target.id === "trocar-nome") abrirNome();
});

/* ===== CARREGAMENTO ===== */
const DADOS = {}; // escala de cada mês já baixada, por id

async function buscarMes(idx) {
  const m = MES[idx], kc = LS.cache + ":" + m.id;
  let novo = null, off = null, falha = null;
  try {
    const r = await fetch("/api/escala/" + m.id, { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    novo = await r.json();
    store.set(kc, { dados: novo, em: Date.now() });
  } catch (e) {
    falha = e;
    const c = store.get(kc);
    if (c && c.dados) { novo = c.dados; off = c.em; }
  }
  if (novo) { novo.em = off || Date.now(); DADOS[m.id] = novo; }
  return { novo, off, falha };
}

function valorDia(dados, nome, ds) {
  if (!dados) return undefined;
  const k = dados.dias.findIndex(d => d.data === ds), p = dados.pessoas.find(x => x.nome === nome);
  return k < 0 || !p ? undefined : p.turnos[k];
}
// Data completa de um dia ("30/11") de uma aba (id "2026-12"), cuidando da virada de ano.
function dataDe(ds, id) {
  const [dd, mm] = ds.split("/").map(Number), [ya, ma] = id.split("-").map(Number);
  const y = mm - ma > 6 ? ya - 1 : ma - mm > 6 ? ya + 1 : ya;
  return new Date(y, mm - 1, dd);
}
// Dias que aparecem em duas abas (30/11 em Novembro e em Dezembro) valem pela aba do mês mais novo.
function valorMaisNovo(nome, ds, d) {
  for (const delta of [1, 0, -1]) {
    const v = valorDia(DADOS[idDe(new Date(d.getFullYear(), d.getMonth() + delta, 1))], nome, ds);
    if (v !== undefined) return v;
  }
  return undefined;
}
// Turno do dia k da aba aberta, já considerando a regra acima.
function turno(p, k) {
  const ds = D.dias[k].data;
  const v = valorMaisNovo(p.nome, ds, dataDe(ds, MES[mi].id));
  return v === undefined ? p.turnos[k] : v;
}
// Procura a próxima folga olhando também os meses seguintes.
async function proxFolga(nome, ref = new Date()) {
  const hoje = new Date(ref); hoje.setHours(0, 0, 0, 0);
  const idHoje = idDe(hoje);
  const precisa = MES.map((m, i) => i).filter(i => MES[i].id >= idHoje).slice(0, 3);
  await Promise.all(precisa.map(i => !DADOS[MES[i].id] || Date.now() - DADOS[MES[i].id].em > CONFIG.ATUALIZAR_A_CADA_MS ? buscarMes(i) : null));
  for (let n = 1; n <= 62; n++) {
    const d = new Date(hoje); d.setDate(hoje.getDate() + n);
    const ds = d.getDate() + "/" + (d.getMonth() + 1);
    const v = valorMaisNovo(nome, ds, d);
    if (v !== undefined && tipo(v) === "folga") return { sem: SEMANA[d.getDay()], data: ds, n };
  }
  return null;
}
async function atualizarProx(nome) {
  const el = $("#prox");
  if (!el) return;
  const k = el.dataset.k;
  const r = await proxFolga(nome);
  const el2 = $("#prox");
  if (!el2 || el2.dataset.k !== k) return; // a tela mudou enquanto buscava
  el2.innerHTML = "<small>Próxima folga</small>" + (r
    ? `<b>${esc(bonito(r.sem))}, ${esc(r.data)}</b><small>${r.n === 1 ? "Amanhã" : "Em " + r.n + " dias"}</small>`
    : "<b>A definir</b>");
}

async function carregar() {
  if (!MES.length) return;
  const idx = mi;
  const { novo, off, falha } = await buscarMes(idx);
  if (idx !== mi || (novo && novo.id !== MES[mi].id)) return; // a pessoa trocou de mês durante o carregamento
  if (!novo) {
    const msg = 'Não foi possível carregar a escala. Verifique a internet. <button type="button" class="link" id="tentar">Tentar de novo</button><br><small>Detalhe técnico: '
      + esc((falha && falha.message) || falha) + (location.protocol === "file:" ? " (página aberta direto do computador)" : "") + "</small>";
    if (entrou) $("#conteudo").innerHTML = '<p class="status">' + msg + "</p>";
    else { $("#carr").hidden = false; $("#carr").innerHTML = msg; }
    return;
  }
  D = novo; offline = off;
  if (!off) atualizado = novo.atualizadoEm || Date.now();
  verificarMudancas();
  if (!entrou) prepararInicio();
  render();
  if (mi + 1 < MES.length) {
    const j = mi + 1, id = MES[j].id;
    if (!DADOS[id] || Date.now() - DADOS[id].em > CONFIG.ATUALIZAR_A_CADA_MS)
      buscarMes(j).then(r => { if (r.novo && idx === mi) render(); });
  }
}

/* ===== TROCA DE MÊS ===== */
function montarMeses() {
  const sel = $("#mes-sel");
  sel.innerHTML = MES.map((m, i) => `<option value="${i}">${esc(m.nome.charAt(0).toUpperCase() + m.nome.slice(1))}</option>`).join("");
  sel.value = mi;
  $("#mes-ant").disabled = mi <= 0;
  $("#mes-prox").disabled = mi >= MES.length - 1;
}
function trocarMes(i) {
  if (i < 0 || i >= MES.length || i === mi) return montarMeses();
  mi = i; D = null; mudancas = []; offline = null; atualizado = null;
  atualizarCabecalho();
  montarMeses();
  $("#mes").textContent = MES[mi].nome;
  $("#avisos").innerHTML = ""; $("#status").textContent = "";
  $("#conteudo").innerHTML = '<p class="status">Carregando escala...</p>';
  carregar();
}
$("#mes-sel").addEventListener("change", e => trocarMes(+e.target.value));
$("#mes-ant").addEventListener("click", () => trocarMes(mi - 1));
$("#mes-prox").addEventListener("click", () => trocarMes(mi + 1));

prepararInicio();
async function atualizarMeses() {
  let meses;
  try {
    const r = await fetch("/api/escala/meses", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    meses = await r.json();
    store.set(LS.meses, meses);
  } catch {
    if (MES.length) return carregar();
    meses = store.get(LS.meses);
    if (!meses?.length) {
      $("#carr").hidden = false;
      $("#carr").innerHTML = 'Não foi possível carregar a escala. Verifique a internet. <button type="button" class="link" id="recarregar">Tentar de novo</button>';
      return;
    }
  }
  if (!meses.length) {
    $("#carr").hidden = false;
    $("#carr").textContent = "A primeira escala ainda não foi publicada.";
    return;
  }
  const selecionado = MES[mi]?.id ?? idDe(new Date());
  MES = meses;
  mi = MES.findIndex(m => m.id === selecionado);
  if (mi < 0) mi = Math.max(0, MES.findLastIndex(m => m.id <= selecionado));
  montarMeses();
  if (entrou) {
    $("#meses").hidden = MES.length < 2;
    $("#periodo").hidden = MES.length > 1;
  }
  $("#mes").textContent = MES[mi].nome;
  carregar();
}
atualizarMeses();
setInterval(atualizarMeses, CONFIG.ATUALIZAR_A_CADA_MS);
document.addEventListener("visibilitychange", () => { if (!document.hidden) atualizarMeses(); });
})();
