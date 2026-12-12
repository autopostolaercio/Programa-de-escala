begin;

create table public.escala_administradores (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (length(btrim(nome)) between 1 and 100),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.escala_presencas (
  data date not null,
  funcionario text not null check (length(btrim(funcionario)) between 1 and 100),
  situacao text not null check (situacao in ('presente', 'falta', 'atestado')),
  obs text check (length(obs) <= 300),
  marcado_por uuid references public.escala_administradores (usuario_id) on delete set null,
  marcado_em timestamptz not null default now(),
  primary key (data, funcionario)
);

create table public.escala_presencas_log (
  id bigint generated always as identity primary key,
  data date not null,
  funcionario text not null,
  antes text,
  depois text,
  usuario_id uuid references public.escala_administradores (usuario_id) on delete set null,
  em timestamptz not null default now()
);

create index escala_presencas_log_dia_idx on public.escala_presencas_log (data, funcionario);

alter table public.escala_administradores enable row level security;
alter table public.escala_presencas enable row level security;
alter table public.escala_presencas_log enable row level security;

revoke all on public.escala_administradores, public.escala_presencas, public.escala_presencas_log
  from public, anon, authenticated, service_role;
grant select on public.escala_administradores, public.escala_presencas to authenticated;

create policy escala_proprio_admin on public.escala_administradores for select to authenticated
  using (usuario_id = (select auth.uid()) and ativo);

create policy escala_leitura_admin on public.escala_presencas for select to authenticated
  using (exists (
    select 1 from public.escala_administradores
    where usuario_id = (select auth.uid()) and ativo
  ));

create function public.escala_admin_atual()
returns table (id uuid, nome text, email text)
language sql stable security invoker set search_path = ''
as $$
  select admin.usuario_id, admin.nome, auth.jwt() ->> 'email'
  from public.escala_administradores admin
  where admin.usuario_id = (select auth.uid()) and admin.ativo;
$$;

create function public.escala_marcar_presencas(p_data date, p_itens jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  autor uuid := auth.uid();
  item jsonb;
  pessoa text;
  nova text;
  anterior text;
  nota text;
  agora timestamptz;
begin
  if not exists (
    select 1 from public.escala_administradores where usuario_id = autor and ativo for share
  ) then
    raise exception 'Acesso administrativo necessário' using errcode = '42501';
  end if;

  if p_data is null or jsonb_typeof(p_itens) is distinct from 'array' then
    raise exception 'Data ou lista inválida' using errcode = '22023';
  end if;
  if jsonb_array_length(p_itens) not between 1 and 200 then
    raise exception 'Lista inválida' using errcode = '22023';
  end if;

  -- Serializa marcações concorrentes do mesmo dia para registrar corretamente o estado anterior.
  perform pg_advisory_xact_lock(hashtext('auto_posto_escala'), p_data - date '2000-01-01');
  agora := clock_timestamp();

  for item in select value from jsonb_array_elements(p_itens) loop
    pessoa := btrim(item ->> 'funcionario');
    nova := item ->> 'situacao';
    nota := item ->> 'obs';
    if jsonb_typeof(item -> 'funcionario') is distinct from 'string'
       or length(pessoa) not between 1 and 100
       or coalesce(jsonb_typeof(item -> 'situacao'), '') not in ('null', 'string')
       or (nova is not null and nova not in ('presente', 'falta', 'atestado'))
       or coalesce(jsonb_typeof(item -> 'obs'), 'null') not in ('null', 'string')
       or length(nota) > 300 then
      raise exception 'Marcação inválida' using errcode = '22023';
    end if;

    select situacao into anterior from public.escala_presencas
      where data = p_data and funcionario = pessoa;

    if nova is null then
      delete from public.escala_presencas where data = p_data and funcionario = pessoa;
    else
      insert into public.escala_presencas (data, funcionario, situacao, obs, marcado_por, marcado_em)
      values (p_data, pessoa, nova, nota, autor, agora)
      on conflict (data, funcionario) do update set situacao = excluded.situacao,
        obs = excluded.obs, marcado_por = excluded.marcado_por, marcado_em = excluded.marcado_em;
    end if;

    if anterior is distinct from nova then
      insert into public.escala_presencas_log (data, funcionario, antes, depois, usuario_id, em)
      values (p_data, pessoa, anterior, nova, autor, agora);
    end if;
  end loop;
end;
$$;

revoke execute on function public.escala_admin_atual(), public.escala_marcar_presencas(date, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.escala_admin_atual(), public.escala_marcar_presencas(date, jsonb)
  to authenticated;

commit;
