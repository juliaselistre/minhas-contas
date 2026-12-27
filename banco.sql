-- Estrutura usada pelo app no Supabase (já aplicada).
create table public.financas_donos (user_id uuid primary key references auth.users(id) on delete cascade, criado_em timestamptz not null default now());
alter table public.financas_donos enable row level security;
revoke all on public.financas_donos from anon, authenticated;
grant select on public.financas_donos to authenticated;
create policy financas_donos_ver on public.financas_donos for select to authenticated using (user_id = (select auth.uid()));

create table public.financas_dados (
  dono uuid not null default auth.uid() references auth.users(id) on delete cascade,
  colecao text not null check (colecao in ('lotes','imoveis','config','notas')),
  id text not null check (length(id) between 1 and 200),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) < 1000000),
  atualizado_em timestamptz not null default now(),
  primary key (dono, colecao, id));
alter table public.financas_dados enable row level security;
revoke all on public.financas_dados from anon, authenticated;
grant select, insert, update, delete on public.financas_dados to authenticated;
create policy financas_dados_dono on public.financas_dados for all to authenticated using (dono = (select auth.uid()))
  with check (dono = (select auth.uid()) and exists (select 1 from public.financas_donos d where d.user_id = (select auth.uid())));

create view public.financas_lancamentos with (security_invoker = true) as
select d.dono, d.dados->>'banco' as banco, case d.dados->>'tipo' when 'cartao' then 'Cartão' else 'Conta' end as tipo, d.dados->>'mes' as mes,
  (t.value->>'d')::date as data, coalesce(t.value->>'e', t.value->>'s') as descricao, (t.value->>'v')::numeric as valor, (t.value->>'p')::int as parcela,
  (t.value->>'n')::int as total_parcelas, t.value->>'c' as categoria_escolhida, d.id as lote, t.key as lancamento
from public.financas_dados d cross join lateral jsonb_each(coalesce(d.dados->'txs','{}'::jsonb)) t where d.colecao = 'lotes';
revoke all on public.financas_lancamentos from anon, authenticated;
grant select on public.financas_lancamentos to authenticated;
