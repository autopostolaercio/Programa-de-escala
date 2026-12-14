export const norm = s => (s || "").replace(/\s+/g, " ").trim();
const ehData = c => /^\d{1,2}\/\d{1,2}$/.test(c);
const semZero = c => c.replace(/^0+(?=\d)/, "").replace(/\/0+(?=\d)/, "/");
const ABREV_MES = /^(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?$/i;
const ROTULO_MES = /^[a-zç]{3}\.?-\d{2}$/i;

// Formato esperado: uma linha com as datas (1/11, 2/11...), a linha seguinte com os dias da semana
// e, abaixo, uma linha por funcionário (nome na primeira coluna).
export function lerGrade(grade) {
  const rows = grade.map(l => l.map(c => norm(String(c ?? ""))));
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

const formatoMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
export function nomeMes(id) {
  const nome = formatoMes.format(new Date(id + "-01T00:00:00Z"));
  return nome[0].toUpperCase() + nome.slice(1);
}

export function criarEscala(publicacoes) {
  async function lerMes(id) {
    const [registro] = await publicacoes.ler([id]);
    return registro ?? null;
  }

  // Quem está escalado em um dia (AAAA-MM-DD). Dia que aparece em duas abas vale pela aba do mês mais novo.
  async function escalados(dataIso) {
    const [a, m, d] = dataIso.split("-").map(Number);
    const ds = `${d}/${m}`;
    const meses = [1, 0, -1].map(k => {
      const x = new Date(Date.UTC(a, m - 1 + k, 1));
      return idMes(x.getUTCFullYear(), x.getUTCMonth() + 1);
    });
    const registros = await publicacoes.ler(meses);
    const dados = meses.map(id => registros.find(r => r.mes === id)?.dados)
      .filter(escala => escala?.dias.some(dia => dia.data === ds));
    const nomes = new Set();
    dados.forEach(x => x.pessoas.forEach(p => nomes.add(p.nome)));
    const lista = [];
    for (const funcionario of nomes) {
      for (const x of dados) {
        const k = x.dias.findIndex(dia => dia.data === ds), p = x.pessoas.find(q => q.nome === funcionario);
        if (k >= 0 && p) { if (trabalha(p.turnos[k])) lista.push({ funcionario, turno: p.turnos[k] }); break; }
      }
    }
    lista.sort((x, y) => ordem(x.turno) - ordem(y.turno) || x.funcionario.localeCompare(y.funcionario, "pt-BR"));
    return { temEscala: dados.length > 0, lista };
  }

  return {
    lerMes, escalados,
    mes: async id => (await lerMes(id))?.dados ?? null,
    listar: async () => (await publicacoes.listar()).map(id => ({ id, nome: nomeMes(id) }))
  };
}
