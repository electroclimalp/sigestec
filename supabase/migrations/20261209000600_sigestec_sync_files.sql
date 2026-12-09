-- SIGESTEC · Cambio 125 (v0.6.19) · Archivos de la sincronización (documentos emitidos, logotipos, adjuntos)
-- Ejecutar UNA vez en Supabase › SQL Editor, DESPUÉS de las migraciones 001 a 005.
-- Crea un lugar privado para archivos («bucket» sigestec-archivos). Cada archivo va en la carpeta de su espacio de
-- trabajo (<workspace_id>/<huella SHA-256>) y solo los miembros de ese espacio pueden leerlo o subirlo.
-- Solo el dueño del espacio puede borrar archivos (lo hace la app al eliminar la cuenta).
-- Se puede volver a ejecutar sin problema.

insert into storage.buckets (id, name, public, file_size_limit)
values ('sigestec-archivos', 'sigestec-archivos', false, 26214400)   -- 25 MB por archivo
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- Espacio de trabajo dueño de un archivo, según la primera carpeta de su nombre (null si no es un UUID).
create or replace function public.sigestec_file_workspace(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when split_part(object_name, '/', 1) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
              then split_part(object_name, '/', 1)::uuid end
$$;
revoke all on function public.sigestec_file_workspace(text) from public, anon;
grant execute on function public.sigestec_file_workspace(text) to authenticated;

drop policy if exists sigestec_files_member_read on storage.objects;
create policy sigestec_files_member_read on storage.objects for select to authenticated
  using (bucket_id = 'sigestec-archivos' and public.is_workspace_member(public.sigestec_file_workspace(name)));

drop policy if exists sigestec_files_member_insert on storage.objects;
create policy sigestec_files_member_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sigestec-archivos'
    and exists (
      select 1 from public.workspace_members m
       where m.workspace_id = public.sigestec_file_workspace(name)
         and m.user_id = auth.uid()
         and m.role in ('owner', 'admin', 'editor')
    )
  );

drop policy if exists sigestec_files_owner_delete on storage.objects;
create policy sigestec_files_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'sigestec-archivos'
    and exists (select 1 from public.workspaces w where w.id = public.sigestec_file_workspace(name) and w.owner_id = auth.uid())
  );
