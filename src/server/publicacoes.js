// A versão zero representa um mês que ainda não foi publicado.
export function criarPublicacoes(db) {
  const meses = db.prepare("SELECT mes FROM publicacoes ORDER BY mes");
  const selecionar = db.prepare("SELECT * FROM publicacoes WHERE mes IN (SELECT value FROM json_each(?))");
  const inserir = db.prepare(`
    INSERT INTO publicacoes (mes, dados, atualizado_em) VALUES (?, ?, ?)
    ON CONFLICT (mes) DO NOTHING`);
  const atualizar = db.prepare(`
    UPDATE publicacoes SET dados = ?, atualizado_em = ?, versao = versao + 1
    WHERE mes = ? AND versao = ?`);

  return {
    listar: () => meses.all().map(r => r.mes),
    ler(ids) {
      return selecionar.all(JSON.stringify(ids)).map(r => ({ ...r, dados: JSON.parse(r.dados) }));
    },
    publicar(mes, dados, versao) {
      const json = JSON.stringify(dados);
      const agora = new Date().toISOString();
      const resultado = versao === 0 ? inserir.run(mes, json, agora) : atualizar.run(json, agora, mes, versao);
      return resultado.changes === 1;
    }
  };
}
