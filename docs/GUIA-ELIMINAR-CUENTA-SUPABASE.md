# Guía · Habilitar «Eliminar mi cuenta» en Supabase (Cambio 120)

Sin este paso, el botón funciona pero avisa: «La eliminación de cuentas todavía no está habilitada en el servidor. Escribinos a electroclimalaplata@gmail.com…». No se rompe nada.

## Pasos (una sola vez)

1. Entrá a https://supabase.com/dashboard → tu proyecto de SIGESTEC.
2. Menú izquierdo → **SQL Editor** → **New query**.
3. Abrí el archivo `supabase/migrations/20261207000500_sigestec_delete_account.sql`, copiá todo el contenido y pegalo.
4. Tocá **Run**. Tiene que decir *Success. No rows returned*.
5. Listo. Si la app estaba abierta, recargala.

## Cómo comprobar que quedó

- En **Database → Functions** tiene que aparecer `delete_my_account`.
- Prueba real recomendada: creá una cuenta de prueba (otro correo o Google), ingresá, andá a **Mi perfil › Cuenta y acceso › Eliminar mi cuenta**, escribí ELIMINAR y confirmá. Después, en **Authentication → Users** ese usuario ya no tiene que estar.
- **No pruebes con tu cuenta de administración de plataforma**: está bloqueada a propósito (la función la rechaza).

## Qué hace la función

- Solo la puede ejecutar un usuario con sesión iniciada, y únicamente sobre su propia cuenta (`auth.uid()`). Los usuarios anónimos no tienen permiso.
- Exige el texto `ELIMINAR`.
- Rechaza las cuentas de `platform_admins`.
- Borra los espacios de trabajo de los que el usuario es dueño (y con ellos sus miembros, registros y recibos de sincronización).
- En espacios ajenos donde el usuario editó registros, esos registros pasan a figurar como editados por el dueño del espacio (no se pierden datos de otros).
- Borra el usuario de `auth.users`; Supabase borra en cascada sus identidades (correo, Google) y sesiones.

## Si da error al ejecutarla

- *permission denied for table users*: el SQL Editor tiene que correr como el rol `postgres` (es lo normal). Avisame con el texto exacto del error.
- Si querés deshacerla: `drop function public.delete_my_account(text);`
