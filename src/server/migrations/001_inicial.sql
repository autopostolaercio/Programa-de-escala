-- Administradores que podem entrar no painel
CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nome TEXT NOT NULL,
  senha_hash TEXT NOT NULL,
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Uma linha por pessoa por dia. O nome é igual ao da planilha da escala.
CREATE TABLE presencas (
  data TEXT NOT NULL CHECK (data GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  funcionario TEXT NOT NULL,
  situacao TEXT NOT NULL CHECK (situacao IN ('presente', 'falta', 'atestado')),
  obs TEXT,
  marcado_por INTEGER REFERENCES usuarios(id),
  marcado_em TEXT NOT NULL,
  PRIMARY KEY (data, funcionario)
) WITHOUT ROWID;
CREATE INDEX presencas_funcionario_idx ON presencas (funcionario, data);

-- Histórico de toda mudança: quem marcou, quando, o que havia antes
CREATE TABLE presencas_log (
  id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  funcionario TEXT NOT NULL,
  antes TEXT,
  depois TEXT,
  usuario_id INTEGER REFERENCES usuarios(id),
  em TEXT NOT NULL
);
CREATE INDEX presencas_log_idx ON presencas_log (data, funcionario);
