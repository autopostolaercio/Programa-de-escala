import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { carregarConfig } from "../src/server/config.js";

const config = carregarConfig({ ...process.env, NODE_ENV: "" });
const origem = process.argv[2] ? path.resolve(process.argv[2]) : config.banco;
const destino = process.argv[3] ? path.resolve(process.argv[3]) : path.join(config.raiz, "data", "importar-supabase.sql");
const banco = new DatabaseSync(origem, { readOnly: true });

let dados;
try {
  banco.exec("BEGIN");
  const usuarios = banco.prepare("SELECT id, email FROM usuarios ORDER BY id").all();
  const presencas = banco.prepare("SELECT * FROM presencas ORDER BY data, funcionario").all();
  const historico = banco.prepare("SELECT * FROM presencas_log ORDER BY id").all();
  const possuiEscalas = banco.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'publicacoes'").get();
  const escalas = possuiEscalas ? banco.prepare("SELECT * FROM publicacoes ORDER BY mes").all() : [];
  dados = { usuarios, presencas, historico, escalas: escalas.map(r => ({ ...r, dados: JSON.parse(r.dados) })) };
  banco.exec("COMMIT");
} finally {
  banco.close();
}

const lista = registros => `'${JSON.stringify(registros).replaceAll("'", "''")}'::jsonb`;
const importarEscalas = dados.escalas.length ? `
insert into public.escala_publicacoes (mes, dados, versao, atualizado_em)
select mes, dados, versao, atualizado_em
from jsonb_to_recordset(${lista(dados.escalas)})
  as registro(mes text, dados jsonb, versao integer, atualizado_em timestamptz);
` : "";
const sql = `begin;
set local standard_conforming_strings = on;
lock table public.escala_presencas, public.escala_presencas_log in share row exclusive mode;

create temporary table escala_importacao_usuarios on commit drop as
select antigo.id, admin.usuario_id
from jsonb_to_recordset(${lista(dados.usuarios)}) as antigo(id bigint, email text)
join auth.users conta on lower(conta.email) = lower(antigo.email)
join public.escala_administradores admin on admin.usuario_id = conta.id;

create temporary table escala_importacao_presencas on commit drop as
select * from jsonb_to_recordset(${lista(dados.presencas)})
  as registro(data date, funcionario text, situacao text, obs text, marcado_por bigint, marcado_em timestamptz);

create temporary table escala_importacao_historico on commit drop as
select * from jsonb_to_recordset(${lista(dados.historico)})
  as registro(id bigint, data date, funcionario text, antes text, depois text, usuario_id bigint, em timestamptz);

do $$
begin
  if exists (select 1 from public.escala_presencas) or exists (select 1 from public.escala_presencas_log) then
    raise exception 'Importação cancelada: o banco de destino precisa estar vazio.';
  end if;
  if exists (
    select 1 from (
      select marcado_por as id from escala_importacao_presencas
      union
      select usuario_id as id from escala_importacao_historico
    ) referencias where id is not null and not exists (
      select 1 from escala_importacao_usuarios mapeado where mapeado.id = referencias.id
    )
  ) then
    raise exception 'Importação cancelada: cadastre no Supabase os administradores vinculados aos registros usando os mesmos e-mails.';
  end if;
end;
$$;

insert into public.escala_presencas (data, funcionario, situacao, obs, marcado_por, marcado_em)
select registro.data, registro.funcionario, registro.situacao, registro.obs, admin.usuario_id, registro.marcado_em
from escala_importacao_presencas registro
left join escala_importacao_usuarios admin on admin.id = registro.marcado_por;

insert into public.escala_presencas_log (data, funcionario, antes, depois, usuario_id, em)
select registro.data, registro.funcionario, registro.antes, registro.depois, admin.usuario_id, registro.em
from escala_importacao_historico registro
left join escala_importacao_usuarios admin on admin.id = registro.usuario_id
order by registro.id;
${importarEscalas}

commit;
`;

mkdirSync(path.dirname(destino), { recursive: true });
writeFileSync(destino, sql, { encoding: "utf8", flag: "wx", mode: 0o600 });
console.log(`Exportados ${dados.escalas.length} meses, ${dados.presencas.length} registros e ${dados.historico.length} eventos para ${destino}.`);
