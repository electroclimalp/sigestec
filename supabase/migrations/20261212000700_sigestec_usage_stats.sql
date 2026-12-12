-- SIGESTEC · Cambio 172 · Contador de visitas y estadísticas de uso (solo para el dueño de la plataforma)
-- Ejecutar DESPUÉS de las migraciones 001 a 006. Se puede ejecutar más de una vez sin romper nada.
--
-- Qué guarda:
--   · sigestec_visits_daily: cuántas veces se abrió SIGESTEC cada día (un número por día, nada más).
--   · sigestec_visitors: un código al azar por equipo (no es el nombre, ni el correo, ni la IP), con la
--     primera y la última vez que se abrió. Sirve para contar equipos distintos, también en modo invitado.
--   · sigestec_user_activity: para las cuentas, solo la fecha de la última vez que se abrió la app con sesión.
-- Nadie puede leer estas tablas directamente. El resumen lo entrega get_usage_stats(), y solo a quien
-- figure en platform_admins (la cuenta del dueño, registrada a mano desde el SQL Editor).

create table if not exists public.sigestec_visits_daily (
  day date primary key,
  opens integer not null default 0 check (opens >= 0),
  new_devices integer not null default 0 check (new_devices >= 0),
  account_opens integer not null default 0 check (account_opens >= 0)
);

create table if not exists public.sigestec_visitors (
  visitor_id uuid primary key,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_counted_at timestamptz not null default now()
);
create index if not exists sigestec_visitors_last_seen_idx on public.sigestec_visitors(last_seen_at);

create table if not exists public.sigestec_user_activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists sigestec_user_activity_last_seen_idx on public.sigestec_user_activity(last_seen_at);

alter table public.sigestec_visits_daily enable row level security;
alter table public.sigestec_visitors enable row level security;
alter table public.sigestec_user_activity enable row level security;
revoke all on public.sigestec_visits_daily, public.sigestec_visitors, public.sigestec_user_activity from public, anon, authenticated;

-- Anota una apertura de la app. La llama cualquier equipo (con cuenta o como invitado).
-- Una misma apertura no se cuenta dos veces: si el equipo ya se contó en los últimos 30 minutos, no suma.
create or replace function public.record_visit(p_visitor uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_last timestamptz;
  v_is_new boolean := false;
  v_uid uuid := auth.uid();
begin
  if p_visitor is null then return false; end if;

  if v_uid is not null then
    insert into public.sigestec_user_activity as a (user_id) values (v_uid)
    on conflict (user_id) do update set last_seen_at = now();
  end if;

  select last_counted_at into v_last from public.sigestec_visitors where visitor_id = p_visitor for update;
  if not found then
    insert into public.sigestec_visitors (visitor_id) values (p_visitor) on conflict (visitor_id) do nothing;
    if not found then return false; end if;  -- otra llamada simultánea del mismo equipo ya lo anotó
    v_is_new := true;
  elsif v_last > now() - interval '30 minutes' then
    update public.sigestec_visitors set last_seen_at = now() where visitor_id = p_visitor;
    return false;
  else
    update public.sigestec_visitors set last_seen_at = now(), last_counted_at = now() where visitor_id = p_visitor;
  end if;

  insert into public.sigestec_visits_daily as d (day, opens, new_devices, account_opens)
  values (v_today, 1, case when v_is_new then 1 else 0 end, case when v_uid is not null then 1 else 0 end)
  on conflict (day) do update set
    opens = d.opens + 1,
    new_devices = d.new_devices + excluded.new_devices,
    account_opens = d.account_opens + excluded.account_opens;
  return true;
end;
$$;
revoke all on function public.record_visit(uuid) from public;
grant execute on function public.record_visit(uuid) to anon, authenticated;

-- Resumen para el dueño. Solo devuelve números, nunca correos ni nombres.
create or replace function public.get_usage_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_result jsonb;
begin
  if auth.uid() is null or not exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()) then
    raise exception 'USAGE_STATS_FORBIDDEN' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'today', v_today,
    'users', jsonb_build_object(
      'total', (select count(*) from auth.users),
      'confirmed', (select count(*) from auth.users u where u.email_confirmed_at is not null),
      'new_7', (select count(*) from auth.users u where u.created_at >= now() - interval '7 days'),
      'new_30', (select count(*) from auth.users u where u.created_at >= now() - interval '30 days'),
      'active_7', (select count(*) from auth.users u left join public.sigestec_user_activity a on a.user_id = u.id where greatest(u.last_sign_in_at, a.last_seen_at) >= now() - interval '7 days'),
      'active_30', (select count(*) from auth.users u left join public.sigestec_user_activity a on a.user_id = u.id where greatest(u.last_sign_in_at, a.last_seen_at) >= now() - interval '30 days'),
      'with_cloud_data', (select count(distinct w.owner_id) from public.workspaces w where exists (select 1 from public.sync_records r where r.workspace_id = w.id))
    ),
    'visits', jsonb_build_object(
      'today', coalesce((select opens from public.sigestec_visits_daily where day = v_today), 0),
      'last_7', coalesce((select sum(opens) from public.sigestec_visits_daily where day > v_today - 7), 0),
      'last_30', coalesce((select sum(opens) from public.sigestec_visits_daily where day > v_today - 30), 0),
      'total', coalesce((select sum(opens) from public.sigestec_visits_daily), 0),
      'since', (select min(day) from public.sigestec_visits_daily)
    ),
    'devices', jsonb_build_object(
      'total', (select count(*) from public.sigestec_visitors),
      'active_7', (select count(*) from public.sigestec_visitors where last_seen_at >= now() - interval '7 days'),
      'active_30', (select count(*) from public.sigestec_visitors where last_seen_at >= now() - interval '30 days')
    ),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', g.day, 'opens', coalesce(d.opens, 0), 'new_devices', coalesce(d.new_devices, 0)) order by g.day)
      from (select (v_today - n)::date as day from generate_series(0, 29) n) g
      left join public.sigestec_visits_daily d on d.day = g.day
    ), '[]'::jsonb),
    'signups_daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', g.day, 'count', (
        select count(*) from auth.users u where (u.created_at at time zone 'America/Argentina/Buenos_Aires')::date = g.day
      )) order by g.day)
      from (select (v_today - n)::date as day from generate_series(0, 29) n) g
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;
revoke all on function public.get_usage_stats() from public, anon;
grant execute on function public.get_usage_stats() to authenticated;

comment on table public.sigestec_visits_daily is 'Aperturas de SIGESTEC por día (hora de Argentina). Sin datos personales.';
comment on table public.sigestec_visitors is 'Código al azar por equipo para contar equipos distintos. Sin datos personales.';
comment on table public.sigestec_user_activity is 'Última apertura de la app con sesión iniciada, por cuenta. Se borra con la cuenta.';
comment on function public.record_visit(uuid) is 'Anota una apertura (como máximo una cada 30 minutos por equipo).';
comment on function public.get_usage_stats() is 'Resumen de uso solo para platform_admins.';
