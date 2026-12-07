// Acesso ao banco para presenças. Toda mudança fica registrada em presencas_log.
export function criarPresencas(db) {
  const obter = db.prepare("SELECT situacao FROM presencas WHERE data = ? AND funcionario = ?");
  const upsert = db.prepare(`
    INSERT INTO presencas (data, funcionario, situacao, obs, marcado_por, marcado_em) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (data, funcionario) DO UPDATE SET
      situacao = excluded.situacao, obs = excluded.obs, marcado_por = excluded.marcado_por, marcado_em = excluded.marcado_em`);
  const apagar = db.prepare("DELETE FROM presencas WHERE data = ? AND funcionario = ?");
  const log = db.prepare("INSERT INTO presencas_log (data, funcionario, antes, depois, usuario_id, em) VALUES (?, ?, ?, ?, ?, ?)");
  const doDia = db.prepare("SELECT funcionario, situacao, obs, marcado_em FROM presencas WHERE data = ?");
  const doIntervalo = db.prepare("SELECT data, funcionario, situacao, obs FROM presencas WHERE data >= ? AND data < ? ORDER BY data DESC, funcionario");

  const transacao = fn => {
    db.exec("BEGIN");
    try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
  };
  // situacao null = desfazer a marcação
  function aplicar({ data, funcionario, situacao, obs = null }, usuarioId) {
    const agora = new Date().toISOString();
    const antes = obter.get(data, funcionario)?.situacao ?? null;
    if (situacao === null) apagar.run(data, funcionario);
    else upsert.run(data, funcionario, situacao, obs, usuarioId, agora);
    if (antes !== situacao) log.run(data, funcionario, antes, situacao, usuarioId, agora);
  }
  return {
    doDia: data => doDia.all(data),
    doIntervalo: (ini, fim) => doIntervalo.all(ini, fim),
    marcar: (item, usuarioId) => transacao(() => aplicar(item, usuarioId)),
    marcarLote: (itens, usuarioId) => transacao(() => itens.forEach(i => aplicar(i, usuarioId)))
  };
}
