-- SIGESTEC · Cambio 105 · endurecimiento de permisos
-- Aplicar DESPUÉS de 20261201000100 en un proyecto Supabase NUEVO de pruebas.
-- Aún no habilita escrituras de negocio desde la aplicación: se harán mediante RPC transaccional.

-- Cada workspace nuevo debe crear su membresía de propietario en la misma transacción.
create or replace function public.add_workspace_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

revoke all on function public.add_workspace_owner_membership() from public, anon, authenticated;

drop trigger if exists trg_workspace_owner_membership on public.workspaces;
create trigger trg_workspace_owner_membership
after insert on public.workspaces
for each row execute function public.add_workspace_owner_membership();

-- Evita que un usuario con rol viewer pueda modificar registros directamente.
-- Las escrituras quedan cerradas hasta implementar RPC con revisión e idempotencia.
drop policy if exists sync_records_member_insert on public.sync_records;
drop policy if exists sync_records_member_update on public.sync_records;
revoke insert, update, delete on public.sync_records from anon, authenticated;
grant select on public.sync_records to authenticated;

-- Solo el propietario/admin puede insertar workspaces desde la API autenticada.
drop policy if exists workspace_insert_owner on public.workspaces;
create policy workspace_insert_owner
on public.workspaces for insert to authenticated
with check (owner_id = auth.uid());

-- La membresía solo se crea desde el trigger protegido. Los clientes pueden leer
-- membresías propias/de su workspace, pero no autoasignarse roles.
drop policy if exists members_read_same_workspace on public.workspace_members;
create policy members_read_same_workspace
on public.workspace_members for select to authenticated
using (public.is_workspace_member(workspace_id));
revoke insert, update, delete on public.workspace_members from anon, authenticated;
grant select on public.workspace_members to authenticated;

-- La función auxiliar no puede usarse para modificar datos; solo informa membresía.
revoke all on function public.is_workspace_member(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;
