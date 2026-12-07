// Leitura da escala publicada no Google Planilhas (TSV), com cache e regra de virada de mês.
export const norm = s => (s || "").replace(/\s+/g, " ").trim();
const ehData = c => /^\d{1,2}\/\d{1,2}$/.test(c);
const semZero = c => c.replace(/^0+(?=\d)/, "").replace(/\/0+(?=\d)/, "/");
const ABREV_MES = /^(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?$/i;
const ROTULO_MES = /^[a-zç]{3}\.?-\d{2}$/i;

// Formato esperado: uma linha com as datas (1/11, 2/11...), a linha seguinte com os dias da semana
// e, abaixo, uma linha por funcionário (nome na primeira coluna).
export function lerTSV(texto) {
  const rows = texto.split(/\r?\n/).map(l => l.split("\t").map(norm));
  const hi = rows.findIndex(r => r.filter(ehData).length >= 5);
  if (hi < 0) throw new Error("Linha de datas não encontrada na planilha");
  const cols = [];
  rows[hi].forEach((c, i) => { if (ehData(c)) cols.push(i); });
  const sem = rows[hi + 1] || [];
  const dias = cols.map(i => ({ data: semZero(rows[hi][i]), sem: sem[i] || "", feriado: false, rotulo: "" }));
  // Textos curtos acima de uma data (FERIADO, NATAL...) marcam o dia
  rows.slice(0, hi).forEach(r => r.forEach((c, i) => {
    const k = cols.indexOf(i);
    if (!c || k < 0 || ROTULO_MES.test(c) || ABREV_MES.test(c) || c.length > 20) return;
    dias[k].feriado = true;
    dias[k].rotulo = c;
  }));
  const pessoas = rows.slice(hi + 2).filter(r => r[0]).map(r => ({ nome: r[0], turnos: cols.map(i => r[i] || "") }));
  if (!pessoas.length) throw new Error("Nenhum funcionário encontrado na planilha");
  return { dias, pessoas };
}

export function tipo(v) {
  if (!v) return "vazio";
  const u = v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (u === "f") return "folga";
  if (/^cx[mtn]$/.test(u)) return "caixa";
  if (/^\d{1,2}:\d{2}$/.test(u)) return "hora";
  if (u.startsWith("ferias")) return "ferias";
  if (u.startsWith("falt")) return "falta";
  return "outro";
}
export const trabalha = v => ["hora", "caixa", "outro"].includes(tipo(v));
const ordem = v => /^\d{1,2}:\d{2}$/.test(v) ? v.split(":")[0] * 60 + +v.split(":")[1] : ({ CXM: 360, CXT: 840, CXN: 1320 })[v.toUpperCase()] || 9999;
const idMes = (a, m) => a + "-" + String(m).padStart(2, "0");

async function buscarHttp(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.text();
}

export function criarEscala({ meses, buscar = buscarHttp, cacheMs = 5 * 60 * 1000 }) {
  const cache = new Map(); // id -> { dados, em }

  // Se o Google estiver fora do ar, usa a última cópia que deu certo
  async function lerMes(id) {
    const m = meses.find(x => x.id === id);
    if (!m) return null;
    const c = cache.get(id);
    if (c && Date.now() - c.em < cacheMs) return c;
    try {
      const novo = { dados: lerTSV(await buscar(m.url)), em: Date.now() };
      cache.set(id, novo);
      return novo;
    } catch (e) {
      console.error(`Escala ${id}: ${e.message}`);
      return c || null;
    }
  }
  const mes = async id => (await lerMes(id))?.dados ?? null;

  // Quem está escalado em um dia (AAAA-MM-DD). Dia que aparece em duas abas vale pela aba do mês mais novo.
  async function escalados(dataIso) {
    const [a, m, d] = dataIso.split("-").map(Number);
    const ds = `${d}/${m}`;
    const dados = await Promise.all([1, 0, -1].map(k => { const x = new Date(a, m - 1 + k, 1); return mes(idMes(x.getFullYear(), x.getMonth() + 1)); }));
    const nomes = new Set();
    dados.forEach(x => x && x.pessoas.forEach(p => nomes.add(p.nome)));
    const lista = [];
    for (const funcionario of nomes) {
      for (const x of dados) {
        if (!x) continue;
        const k = x.dias.findIndex(dia => dia.data === ds), p = x.pessoas.find(q => q.nome === funcionario);
        if (k >= 0 && p) { if (trabalha(p.turnos[k])) lista.push({ funcionario, turno: p.turnos[k] }); break; }
      }
    }
    lista.sort((x, y) => ordem(x.turno) - ordem(y.turno) || x.funcionario.localeCompare(y.funcionario, "pt-BR"));
    return { temEscala: dados.some(Boolean), lista };
  }

  return { lerMes, mes, escalados, listar: () => meses.map(({ id, nome }) => ({ id, nome })) };
}
