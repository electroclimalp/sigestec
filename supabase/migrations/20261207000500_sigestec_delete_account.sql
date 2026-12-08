-- SIGESTEC · Cambio 120 (v0.6.13) · Eliminar la propia cuenta desde la aplicación
-- Ejecutar en Supabase › SQL Editor DESPUÉS de las migraciones 001, 002, 003 y 004.
-- La función solo puede borrar la cuenta de quien la llama (auth.uid()); nunca recibe un id de usuario.
-- Las cuentas de administración de plataforma (platform_admins) no se pueden borrar desde la app.

create or replace function public.delete_my_account(confirmation text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  owned_workspaces integer := 0;
begin
  if caller is null then
    raise exception 'Iniciá sesión para eliminar tu cuenta.' using errcode = '28000';
  end if;
  if confirmation is distinct from 'ELIMINAR' then
    raise exception 'Para eliminar la cuenta escribí ELIMINAR.' using errcode = '22023';
  end if;
  if exists (select 1 from public.platform_admins pa where pa.user_id = caller) then
    raise exception 'La cuenta de administración de plataforma no se puede eliminar desde la aplicación.' using errcode = '42501';
  end if;

  -- Espacios de trabajo propios: se borran con sus miembros, registros y comprobantes (on delete cascade).
  select count(*) into owned_workspaces from public.workspaces w where w.owner_id = caller;
  delete from public.workspaces w where w.owner_id = caller;

  -- Registros que la persona modificó en espacios ajenos: quedan a nombre del dueño de ese espacio
  -- (sync_records.updated_by no admite nulos y apunta a auth.users).
  update public.sync_records r
     set updated_by = w.owner_id
    from public.workspaces w
   where r.workspace_id = w.id and r.updated_by = caller;

  -- Membresías en espacios ajenos, identidades, sesiones y factores se borran en cascada con auth.users.
  delete from auth.users u where u.id = caller;

  return jsonb_build_object('deleted', true, 'workspaces_deleted', owned_workspaces);
end;
$$;

revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
notify pgrst, 'reload schema';
