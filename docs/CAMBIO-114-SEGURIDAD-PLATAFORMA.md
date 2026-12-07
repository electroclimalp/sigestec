# SIGESTEC — Cambio 114 · Seguridad de plataforma

## Objetivo
Separar la identidad normal de trabajo de los privilegios de propietario/desarrollador. Los privilegios de plataforma no se asignan por correo, nombre, dispositivo ni código cliente: se asignan manualmente desde el SQL Editor del proyecto Supabase a un UUID de Auth de una cuenta con correo electrónico confirmado.

## Cambios
- Tabla `platform_admins`, sin permisos directos para `anon` ni `authenticated` y con RLS habilitado.
- RPC `get_my_platform_access()` que solo informa el rol de la identidad que llama.
- Función `is_platform_admin()` que exige pertenencia a `platform_admins` y JWT con `aal2`.
- Trigger que exige que `owner_id` coincida con `auth.uid()` y reserva el workspace `Electroclima` para el propietario de plataforma.
- Pantalla de administración visible solo cuando el servidor devuelve un rol privilegiado.
- Alta TOTP de Supabase Auth dentro del panel privado; los privilegios quedan bloqueados hasta verificar el segundo factor.
- Sin cambios en IndexedDB ni en los datos locales.

## Alta inicial del propietario (hacer una sola vez)
1. Crear la cuenta propietaria desde SIGESTEC usando el correo de Electroclima y una contraseña segura.
2. Confirmar el correo desde el mensaje enviado por Supabase e iniciar sesión con esa cuenta. No crear el workspace Electroclima todavía.
3. En Supabase → SQL Editor, identificar el UUID de la cuenta con este SELECT, reemplazando el correo por el correo exacto confirmado:

```sql
select u.id, u.email, u.email_confirmed_at
from auth.users u
where lower(u.email)=lower('CORREO_PROPIETARIO_ELECTROCLIMA')
  and u.email_confirmed_at is not null;
```

4. Revisar que devuelva exactamente una fila, con el correo correcto y confirmado.
5. Si la consulta devolvió exactamente una fila, ejecutar este alta controlada, reemplazando el correo. La sentencia vuelve a comprobar que el correo esté confirmado; no acepta una cuenta sin verificar:

```sql
insert into public.platform_admins(user_id, role, granted_by)
select u.id, 'platform_owner', 'alta inicial manual desde SQL Editor'
from auth.users u
where lower(u.email)=lower('CORREO_PROPIETARIO_ELECTROCLIMA')
  and u.email_confirmed_at is not null
  and not exists (select 1 from public.platform_admins pa where pa.user_id=u.id)
returning user_id, role, granted_at;
```

La salida `RETURNING` debe mostrar una sola fila con el UUID correcto. Si no devuelve filas, detenerse y revisar el correo y su estado de confirmación; no improvisar un alta manual.

6. Cerrar sesión y volver a entrar con correo y contraseña o recargar para que SIGESTEC consulte el rol. Abrir Administración de plataforma y configurar TOTP con una aplicación autenticadora. Guardar el secreto y registrar un segundo autenticador de respaldo. La administración solo se habilita con sesión AAL2.
7. Crear el workspace `Electroclima` desde la cuenta propietaria cuando esa función esté habilitada.

**No** ejecutar el INSERT con un UUID que no se haya verificado. No insertar usuarios por correo sin comprobar que el email esté confirmado. Nunca distribuir la clave `service_role`.

## Límites conocidos
- El inicio de sesión con correo y contraseña alcanza AAL1. Por eso el privilegio de plataforma exige TOTP propio de Supabase Auth (AAL2).
- La clave `sb_publishable` está diseñada para estar en el cliente. La protección real de datos está en RLS, grants y funciones SQL. Una clave pública expuesta no concede permisos administrativos.
- El panel web solo muestra el estado. La autorización real se debe mantener en PostgreSQL/RLS/RPC para cada operación privilegiada futura.
- Esta migración no configura reglas de GitHub ni cambia la seguridad de la cuenta Dashboard de Supabase.
