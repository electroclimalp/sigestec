# Cambio 120 · v0.6.13 — Eliminar la cuenta

## Qué cambia para el usuario

- **Mi perfil › Cuenta y acceso** (solo con sesión iniciada) tiene una zona plegada **«Eliminar mi cuenta»**.
- Explica qué se borra y que no se puede deshacer; recomienda descargar una copia de seguridad antes.
- Hay que escribir **ELIMINAR** (mayúsculas o minúsculas) para habilitar el botón.
- Casilla opcional **«Borrar también todos los datos de SIGESTEC de este dispositivo»**:
  - sin marcar: se elimina la cuenta, los datos locales quedan y la app sigue en modo invitado, con el aviso «Tu cuenta fue eliminada…»;
  - marcada: pide una confirmación extra, borra la base local (IndexedDB) y las preferencias `sigestec*` de localStorage, y recarga en la pantalla de bienvenida.
- Si el servidor todavía no tiene la función SQL, muestra un mensaje claro con el correo de contacto y no cierra la sesión.
- Enlace a la **Política de privacidad** en la pantalla de acceso y en Mi perfil (con y sin sesión). `privacidad.html` punto 6 actualizado.

## Archivos

- Nuevo `supabase/migrations/20261207000500_sigestec_delete_account.sql`: función `public.delete_my_account(confirmation text)` (security definer, `search_path = ''`, solo rol `authenticated`).
- Nuevo `src/local-wipe.js`: `wipeLocalData()`.
- `src/supabase-auth.js`: `deleteMyAccount(confirmation)` (RPC; borra la sesión guardada y el espacio activo).
- `src/db.js`: `databaseName()`.
- `src/account.js`: zona de eliminar, enlace de privacidad.
- `css/07-perfil.css`: estilos `.account-danger`, `.account-delete-local`, `.privacy-link`.
- `privacidad.html`, `index.html` (0.6.13), `sw.js` (v127, precachea `local-wipe.js` y `privacidad.html`), `tests/verify.mjs`.
- Pruebas nuevas: `tests/e2e-eliminar-cuenta.cjs`, `tests/sql/mock-auth.sql`, `tests/sql/eliminar-cuenta-escenario.sql`.

## Pruebas hechas

- **SQL** en PostgreSQL 16 local con un esquema `auth` simulado (users, identities, sessions con cascada; `auth.uid()` desde el claim) y las migraciones 001 a 005 aplicadas:
  - anon: *permission denied*;
  - sin sesión: «Iniciá sesión…»;
  - confirmación incorrecta: rechazada;
  - administrador de plataforma: rechazado;
  - usuario A: se borran A, sus identidades y sesiones, su espacio (miembros, registros, recibos); en el espacio de B, el registro editado por A pasa a B y A deja de ser miembro; B y el admin intactos;
  - repetir la llamada: no falla.
- **E2E** (Supabase simulado): 14/14.
- **Suite completa**: todas las pruebas pasan.

## No verificado

- No se ejecutó contra el Supabase real (el esquema `auth` real tiene más tablas; se espera que borren en cascada como en el simulado, que es el comportamiento documentado de Supabase). Hay que probarlo con una cuenta de prueba (ver `GUIA-ELIMINAR-CUENTA-SUPABASE.md`).
- Archivos en Supabase Storage: SIGESTEC no los usa hoy; si en el futuro se suben archivos, habrá que borrarlos también.
- El token de acceso ya emitido sigue siendo válido hasta que vence (hasta 1 hora), pero el usuario ya no existe y la app lo descarta.
