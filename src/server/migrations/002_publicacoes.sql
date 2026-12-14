CREATE TABLE publicacoes (
  mes TEXT PRIMARY KEY,
  dados TEXT NOT NULL CHECK (json_valid(dados)),
  versao INTEGER NOT NULL DEFAULT 1 CHECK (versao > 0),
  atualizado_em TEXT NOT NULL
);
