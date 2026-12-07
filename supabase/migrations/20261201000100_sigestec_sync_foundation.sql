-- SIGESTEC · Supabase foundation · Cambio 104
-- Apply only to a NEW Supabase project after reviewing the migration.
create extension if not exists pgcrypto;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'SIGESTEC',
  owner_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','editor','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id,user_id)
);

create table if not exists public.sync_records (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  entity_type text not null,
  entity_id text not null,
  revision bigint not null default 1 check (revision > 0),
  payload jsonb not null default '{}'::jsonb,
  deleted_at timestamptz,
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (workspace_id,entity_type,entity_id)
);
create index if not exists sync_records_workspace_updated_idx on public.sync_records(workspace_id,updated_at);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.workspace_members m where m.workspace_id=target_workspace and m.user_id=auth.uid()) $$;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.sync_records enable row level security;

drop policy if exists workspace_read_member on public.workspaces;
create policy workspace_read_member on public.workspaces for select to authenticated using (public.is_workspace_member(id));
drop policy if exists workspace_insert_owner on public.workspaces;
create policy workspace_insert_owner on public.workspaces for insert to authenticated with check (owner_id=auth.uid());
drop policy if exists members_read_same_workspace on public.workspace_members;
create policy members_read_same_workspace on public.workspace_members for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists sync_records_member_read on public.sync_records;
create policy sync_records_member_read on public.sync_records for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists sync_records_member_insert on public.sync_records;
create policy sync_records_member_insert on public.sync_records for insert to authenticated with check (public.is_workspace_member(workspace_id) and updated_by=auth.uid());
drop policy if exists sync_records_member_update on public.sync_records;
create policy sync_records_member_update on public.sync_records for update to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id) and updated_by=auth.uid());

-- Deliberately no anon access, service-role key in client, or automatic conflict overwrite.
revoke all on public.workspaces, public.workspace_members, public.sync_records from anon;
grant select,insert on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select,insert,update on public.sync_records to authenticated;
