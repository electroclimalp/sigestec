-- SIGESTEC · Cambio 114 · Identidad privilegiada y protección del workspace Electroclima
-- Ejecutar DESPUÉS de las migraciones 001, 002 y 003 en el proyecto existente.
-- La cuenta propietaria se registra manualmente desde SQL Editor después de confirmar su correo electrónico.

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role text not null check (role in ('platform_owner','platform_developer')),
  granted_at timestamptz not null default now(),
  granted_by text not null default 'supabase_sql_editor'
);

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated;

-- Esta función solo revela el rol del usuario que realiza la llamada.
-- Los privilegios de plataforma requieren AAL2 (segundo factor verificado en Supabase Auth).
create or replace function public.get_my_platform_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when pa.user_id is null then null::jsonb else
    jsonb_build_object(
      'role', pa.role,
      'user_id', pa.user_id,
      'aal', coalesce(auth.jwt()->>'aal','aal1'),
      'mfa_required', coalesce(auth.jwt()->>'aal','aal1') <> 'aal2'
    ) end
  from (select auth.uid() as uid) caller
  left join public.platform_admins pa on pa.user_id=caller.uid
$$;
revoke all on function public.get_my_platform_access() from public, anon;
grant execute on function public.get_my_platform_access() to authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id=auth.uid()
      and coalesce(auth.jwt()->>'aal','aal1')='aal2'
  )
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- No se permite crear workspaces a nombre de otro usuario.
-- El nombre reservado Electroclima solo puede ser creado por el propietario de plataforma,
-- una vez que su identidad haya sido concedida manualmente desde el Dashboard SQL.
create or replace function public.guard_workspace_creation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or new.owner_id is distinct from auth.uid() then
    raise exception 'WORKSPACE_OWNER_MUST_MATCH_AUTH_USER' using errcode='42501';
  end if;
  if lower(trim(new.name))='electroclima' and not public.is_platform_admin() then
    raise exception 'RESERVED_WORKSPACE_NAME' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_workspace_creation() from public, anon, authenticated;
drop trigger if exists trg_guard_workspace_creation on public.workspaces;
create trigger trg_guard_workspace_creation
before insert on public.workspaces
for each row execute function public.guard_workspace_creation();

comment on table public.platform_admins is
'Privilegios internos de SIGESTEC. Sin acceso directo desde Data API; administrar exclusivamente desde Supabase SQL Editor.';
comment on function public.get_my_platform_access() is
'Devuelve exclusivamente el rol del usuario autenticado y si su sesión alcanzó AAL2.';
comment on function public.is_platform_admin() is
'Autorización de servidor para privilegios de plataforma. Exige rol registrado y JWT AAL2.';
