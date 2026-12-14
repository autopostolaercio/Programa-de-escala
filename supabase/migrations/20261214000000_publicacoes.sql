begin;

-- Apenas dados que o portal de funcionários pode exibir publicamente.
create table public.escala_publicacoes (
  mes text primary key check (mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  dados jsonb not null check (
    jsonb_typeof(dados) = 'object'
    and dados ?& array['dias', 'pessoas']
    and jsonb_array_length(dados -> 'dias') between 28 and 45
    and jsonb_array_length(dados -> 'pessoas') between 1 and 200
  ),
  versao integer not null default 1 check (versao > 0),
  atualizado_em timestamptz not null default now()
);

alter table public.escala_publicacoes enable row level security;
revoke all on public.escala_publicacoes from public, anon, authenticated, service_role;
grant select on public.escala_publicacoes to anon, authenticated;
create policy escala_consulta_publica on public.escala_publicacoes
  for select to anon, authenticated using (true);

create function public.escala_publicar(p_mes text, p_dados jsonb, p_versao integer)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.escala_administradores
    where usuario_id = auth.uid() and ativo for share
  ) then
    raise exception 'Acesso administrativo necessário' using errcode = '42501';
  end if;

  -- O próprio comando verifica a versão, inclusive com publicações simultâneas.
  if p_versao = 0 then
    insert into public.escala_publicacoes (mes, dados) values (p_mes, p_dados)
    on conflict (mes) do nothing;
  else
    update public.escala_publicacoes
    set dados = p_dados, versao = versao + 1, atualizado_em = clock_timestamp()
    where mes = p_mes and versao = p_versao;
  end if;
  return found;
end;
$$;

revoke execute on function public.escala_publicar(text, jsonb, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.escala_publicar(text, jsonb, integer) to authenticated;

commit;
