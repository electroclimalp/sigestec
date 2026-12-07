-- SIGESTEC · Cambio 111 · RPC transaccionales de sincronización
-- Aplicar DESPUÉS de 001_foundation y 002_rls_hardening.
-- No habilita escrituras directas en sync_records. Todas las mutaciones pasan por RPC.

create table if not exists public.sync_operation_receipts (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  operation_id uuid not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, operation_id)
);
alter table public.sync_operation_receipts enable row level security;
revoke all on public.sync_operation_receipts from anon, authenticated;

create or replace function public.apply_sync_operation(
  p_workspace_id uuid,
  p_operation_id uuid,
  p_entity_type text,
  p_entity_id text,
  p_operation text,
  p_base_revision bigint,
  p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_existing jsonb;
  v_current public.sync_records%rowtype;
  v_revision bigint;
  v_result jsonb;
  v_deleted_at timestamptz;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  if p_workspace_id is null or p_operation_id is null then raise exception 'INVALID_OPERATION_ID' using errcode='22023'; end if;
  if coalesce(length(trim(p_entity_type)),0)=0 or length(p_entity_type)>80 then raise exception 'INVALID_ENTITY_TYPE' using errcode='22023'; end if;
  if coalesce(length(trim(p_entity_id)),0)=0 or length(p_entity_id)>200 then raise exception 'INVALID_ENTITY_ID' using errcode='22023'; end if;
  if p_operation not in ('upsert','delete') then raise exception 'INVALID_OPERATION' using errcode='22023'; end if;
  if p_operation='upsert' and jsonb_typeof(coalesce(p_payload,'{}'::jsonb)) <> 'object' then raise exception 'INVALID_PAYLOAD' using errcode='22023'; end if;
  if octet_length(coalesce(p_payload,'{}'::jsonb)::text) > 1048576 then raise exception 'PAYLOAD_TOO_LARGE' using errcode='22023'; end if;

  select role into v_role from public.workspace_members
   where workspace_id=p_workspace_id and user_id=v_user;
  if v_role is null or v_role not in ('owner','admin','editor') then
    raise exception 'WORKSPACE_WRITE_FORBIDDEN' using errcode='42501';
  end if;

  -- Serializa reintentos idénticos y operaciones concurrentes sobre la misma entidad.
  perform pg_advisory_xact_lock(hashtextextended(p_workspace_id::text || ':op:' || p_operation_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_workspace_id::text || ':' || p_entity_type || ':' || p_entity_id, 0));

  -- La clave idempotente devuelve exactamente el resultado de la primera ejecución.
  select result into v_existing from public.sync_operation_receipts
   where workspace_id=p_workspace_id and operation_id=p_operation_id;
  if found then return v_existing || jsonb_build_object('idempotent',true); end if;

  select * into v_current from public.sync_records
   where workspace_id=p_workspace_id and entity_type=p_entity_type and entity_id=p_entity_id
   for update;

  if found then
    if p_base_revision is distinct from v_current.revision then
      v_result := jsonb_build_object(
        'status','conflict','operationId',p_operation_id,
        'entityType',p_entity_type,'entityId',p_entity_id,
        'expectedRevision',p_base_revision,'currentRevision',v_current.revision,
        'currentPayload',v_current.payload,'currentDeletedAt',v_current.deleted_at
      );
      insert into public.sync_operation_receipts(workspace_id,operation_id,result)
      values(p_workspace_id,p_operation_id,v_result);
      return v_result;
    end if;
    v_revision := v_current.revision + 1;
  else
    if p_base_revision is not null and p_base_revision <> 0 then
      v_result := jsonb_build_object('status','conflict','operationId',p_operation_id,
        'entityType',p_entity_type,'entityId',p_entity_id,
        'expectedRevision',p_base_revision,'currentRevision',0,
        'currentPayload',null,'currentDeletedAt',null);
      insert into public.sync_operation_receipts(workspace_id,operation_id,result)
      values(p_workspace_id,p_operation_id,v_result);
      return v_result;
    end if;
    v_revision := 1;
  end if;

  v_deleted_at := case when p_operation='delete' then now() else null end;
  insert into public.sync_records(workspace_id,entity_type,entity_id,revision,payload,deleted_at,updated_by,updated_at)
  values(p_workspace_id,p_entity_type,p_entity_id,v_revision,
    case when p_operation='delete' then coalesce(v_current.payload,'{}'::jsonb) else coalesce(p_payload,'{}'::jsonb) end,
    v_deleted_at,v_user,now())
  on conflict (workspace_id,entity_type,entity_id) do update set
    revision=excluded.revision,payload=excluded.payload,deleted_at=excluded.deleted_at,
    updated_by=excluded.updated_by,updated_at=excluded.updated_at;

  v_result := jsonb_build_object('status','applied','operationId',p_operation_id,
    'entityType',p_entity_type,'entityId',p_entity_id,'revision',v_revision,
    'deletedAt',v_deleted_at,'updatedAt',now());
  insert into public.sync_operation_receipts(workspace_id,operation_id,result)
  values(p_workspace_id,p_operation_id,v_result);
  return v_result;
end;
$$;

create or replace function public.pull_sync_changes(
  p_workspace_id uuid,
  p_since timestamptz default 'epoch'::timestamptz,
  p_limit integer default 500
) returns table (
  entity_type text, entity_id text, revision bigint, payload jsonb,
  deleted_at timestamptz, updated_by uuid, updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  if not public.is_workspace_member(p_workspace_id) then raise exception 'WORKSPACE_READ_FORBIDDEN' using errcode='42501'; end if;
  return query
    select r.entity_type,r.entity_id,r.revision,r.payload,r.deleted_at,r.updated_by,r.updated_at
    from public.sync_records r
    where r.workspace_id=p_workspace_id and r.updated_at >= coalesce(p_since,'epoch'::timestamptz)
    order by r.updated_at,r.entity_type,r.entity_id
    limit greatest(1,least(coalesce(p_limit,500),1000));
end;
$$;

revoke all on function public.apply_sync_operation(uuid,uuid,text,text,text,bigint,jsonb) from public, anon;
revoke all on function public.pull_sync_changes(uuid,timestamptz,integer) from public, anon;
grant execute on function public.apply_sync_operation(uuid,uuid,text,text,text,bigint,jsonb) to authenticated;
grant execute on function public.pull_sync_changes(uuid,timestamptz,integer) to authenticated;

comment on function public.apply_sync_operation(uuid,uuid,text,text,text,bigint,jsonb) is
'SIGESTEC: escritura transaccional con membresía, rol, revisión optimista e idempotencia. No usar escrituras directas.';
comment on function public.pull_sync_changes(uuid,timestamptz,integer) is
'SIGESTEC: lectura incremental por workspace. El cliente debe solapar el cursor temporal y deduplicar por entidad/revisión.';
