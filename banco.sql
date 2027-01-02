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

-- Espaço compartilhado do Meu mundo: cada pessoa participa de um espaço; só quem participa lê e escreve nele.
create table public.mundo_espacos (id uuid primary key default gen_random_uuid(), dono uuid references auth.users(id) on delete set null, criado_em timestamptz not null default now());
create table public.mundo_membros (user_id uuid primary key references auth.users(id) on delete cascade, espaco uuid not null references public.mundo_espacos(id) on delete cascade, nome text not null check (length(trim(nome)) between 1 and 40), cor text not null default 'azul' check (cor in ('azul','coral','amarelo','creme')), entrou_em timestamptz not null default now());
create index mundo_membros_espaco on public.mundo_membros (espaco);
create table public.mundo_convites (espaco uuid primary key references public.mundo_espacos(id) on delete cascade, codigo bytea not null unique, expira_em timestamptz not null);
create table public.mundo_dados (
  espaco uuid not null references public.mundo_espacos(id) on delete cascade,
  colecao text not null check (colecao in ('casa','contas','pagos','auto','tarefas','compras','ideias')),
  id text not null check (length(id) between 1 and 200),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) < 300000),
  atualizado_em timestamptz not null default now(),
  primary key (espaco, colecao, id));
alter table public.mundo_espacos enable row level security;
alter table public.mundo_membros enable row level security;
alter table public.mundo_convites enable row level security;
alter table public.mundo_dados enable row level security;
revoke all on public.mundo_espacos, public.mundo_membros, public.mundo_convites, public.mundo_dados from anon, authenticated;
grant select, update (nome, cor) on public.mundo_membros to authenticated;
grant select, insert, update, delete on public.mundo_dados to authenticated;

create function public.mundo_meu_espaco() returns uuid language sql stable security definer set search_path = '' as $$ select espaco from public.mundo_membros where user_id = (select auth.uid()) $$;
create policy mundo_membros_ver on public.mundo_membros for select to authenticated using (espaco = (select public.mundo_meu_espaco()));
create policy mundo_membros_eu on public.mundo_membros for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy mundo_dados_ver on public.mundo_dados for select to authenticated using (espaco = (select public.mundo_meu_espaco()));
-- 'auto' é o que cada uma publica do próprio extrato: só ela mesma altera
create policy mundo_dados_criar on public.mundo_dados for insert to authenticated with check (espaco = (select public.mundo_meu_espaco()) and (colecao not in ('auto','humor','saude') or id = (select auth.uid())::text));
create policy mundo_dados_mudar on public.mundo_dados for update to authenticated using (espaco = (select public.mundo_meu_espaco()) and (colecao not in ('auto','humor','saude') or id = (select auth.uid())::text)) with check (espaco = (select public.mundo_meu_espaco()) and (colecao not in ('auto','humor','saude') or id = (select auth.uid())::text));
create policy mundo_dados_apagar on public.mundo_dados for delete to authenticated using (espaco = (select public.mundo_meu_espaco()) and (colecao not in ('auto','humor','saude') or id = (select auth.uid())::text));

-- convite de uso único, vale 7 dias; o banco guarda só o resumo do código
create function public.mundo_convidar() returns text language plpgsql security definer set search_path = '' as $$
declare e uuid := public.mundo_meu_espaco(); c text := ''; b bytea; i int; letras constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if e is null then raise exception 'sem_espaco'; end if;
  if (select count(*) from public.mundo_membros where espaco = e) >= 2 then raise exception 'espaco_completo'; end if;
  b := extensions.gen_random_bytes(10);
  for i in 0..9 loop c := c || substr(letras, 1 + get_byte(b, i) % length(letras), 1); end loop;
  insert into public.mundo_convites values (e, sha256(convert_to(c, 'UTF8')), now() + interval '7 days')
    on conflict (espaco) do update set codigo = excluded.codigo, expira_em = excluded.expira_em;
  return c;
end $$;
create function public.mundo_aceitar(codigo_convite text, meu_nome text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); e uuid;
begin
  if u is null then raise exception 'sem_login'; end if;
  if exists (select 1 from public.mundo_membros where user_id = u) then raise exception 'ja_participa'; end if;
  delete from public.mundo_convites where codigo = sha256(convert_to(upper(regexp_replace(codigo_convite, '[^A-Za-z0-9]', '', 'g')), 'UTF8')) and expira_em > now() returning espaco into e;
  if e is null then raise exception 'convite_invalido'; end if;
  if (select count(*) from public.mundo_membros where espaco = e) >= 2 then raise exception 'espaco_completo'; end if;
  insert into public.mundo_membros (user_id, espaco, nome, cor) values (u, e, left(trim(meu_nome), 40), 'coral');
  insert into public.financas_donos (user_id) values (u) on conflict do nothing;
end $$;
-- quem criou o espaço fica com ele; a outra pessoa passa a ter um espaço novo e vazio
create function public.mundo_separar() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); e uuid := public.mundo_meu_espaco(); sai uuid; n uuid;
begin
  if e is null then raise exception 'sem_espaco'; end if;
  if (select dono from public.mundo_espacos where id = e) = u then select user_id into sai from public.mundo_membros where espaco = e and user_id <> u; else sai := u; end if;
  if sai is null then return; end if;
  insert into public.mundo_espacos (dono) values (sai) returning id into n;
  update public.mundo_membros set espaco = n where user_id = sai;
  delete from public.mundo_dados where espaco = e and colecao = 'auto' and id = sai::text;
  delete from public.mundo_convites where espaco = e;
end $$;
revoke all on function public.mundo_meu_espaco(), public.mundo_convidar(), public.mundo_aceitar(text, text), public.mundo_separar() from public, anon;
grant execute on function public.mundo_meu_espaco(), public.mundo_convidar(), public.mundo_aceitar(text, text), public.mundo_separar() to authenticated;

alter table public.financas_dados drop constraint financas_dados_colecao_check;
alter table public.financas_dados add constraint financas_dados_colecao_check check (colecao in ('lotes','imoveis','config','notas','tarefas','ideias','metas'));

-- Avisos no celular, humor, rotina da casa, agenda e remédios.
-- As coleções aceitas passaram a incluir: em mundo_dados, humor, rotina, feitos e agenda; em financas_dados, remedios, tomados e agenda.
-- 'auto' e 'humor' só podem ser escritos pela própria pessoa.
-- mundo_aparelho_vivo(e): diz se este aparelho segue inscrito.
-- mundo_aparelhos (inscrições de aviso), mundo_enviados (para não repetir aviso), mundo_segredos (chaves do servidor) e mundo_vitrines
-- (link do widget, só o resumo) têm RLS ligada e nenhuma permissão para o app: só o servidor acessa, ou funções próprias
-- (mundo_registrar_aparelho, mundo_tirar_aparelho, mundo_vitrine). O pg_cron chama a função a cada minuto.
-- Fotos de perfil: mundo_fotos (só quem está no mesmo espaço vê; só a própria pessoa troca, pela função mundo_foto) e mundo_membros.foto_em, que avisa quando mudou.
-- mundo_conectar_widget(): gera o código do aplicativo do widget, até 3 celulares por pessoa (mundo_vitrines.tipo = 'app').
-- Histórico e notificações: mundo_recados. O gatilho mundo_registra_humor grava toda troca de carinha (app ou widget);
-- a função do servidor grava carinhos, tarefas, casa e lembretes. Lembrete (para) só aparece para a destinatária. Cada uma pode apagar o que é seu.
-- Coleção plano: uma linha por tarefa da casa na semana (id = segunda-feira~código). st: 'ped' espera aceite, 'sim' aceita, 'nao' recusada com mot.
-- Saúde: ficha e cuidados ficam em financas_dados (só da pessoa). O que ela escolhe mostrar vai para mundo_dados/saude, que só ela escreve e some ao separar.
-- Coleções aceitas hoje: financas_dados (lotes, imoveis, config, notas, tarefas, ideias, metas, remedios, tomados, agenda, eu, score, gratidao, ficha, cuidados)
-- e mundo_dados (casa, contas, pagos, auto, tarefas, compras, ideias, humor, rotina, feitos, agenda, plano, saude).
-- Rotina por cômodo: mundo_dados aceita também comodos (nome, desenho, cor) e produtos (nome, cômodos, se acabou). Cada tarefa da rotina guarda o cômodo em cm.
-- ocorre: registro de tarefas adiadas, não feitas e excluídas (em mundo_dados as da casa e compartilhadas; em financas_dados as particulares).
-- mundo_agendas: endereço secreto da Google Agenda e código do endereço que o Google assina. Só o servidor lê. mundo_feed_agenda() gera o código.

-- Finanças da casa: contas (fincontas) e o que foi pago em cada mês (finmes, id = mês~conta)
alter table public.mundo_dados drop constraint mundo_dados_colecao_check;
alter table public.mundo_dados add constraint mundo_dados_colecao_check check (colecao in ('casa','contas','pagos','auto','tarefas','compras','ideias','humor','rotina','feitos','agenda','plano','saude','comodos','produtos','ocorre','fincontas','finmes','lacos','anos','habitos','habfeitos'));
-- private: financas_dados aceita tambem ciclo, habitos e habfeitos

-- Compras pelas notificações: mundo_captura_chaves guarda só o hash do endereço de cada pessoa; mundo_capturas é a caixa de entrada (só a dona lê e apaga).
-- O celular manda para a função com ?n=código, que chama mundo_receber_captura: descarta o que não tem R$ e o que parece código ou senha.
-- O app transforma em lançamento e apaga o texto. Funções da pessoa: mundo_conectar_captura, mundo_estado_captura, mundo_parar_captura.
