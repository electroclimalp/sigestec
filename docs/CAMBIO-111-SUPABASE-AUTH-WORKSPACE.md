# SIGESTEC v0.6.4 · Cambio 111
## Autenticación Supabase, workspace Electroclima y RPC iniciales

**Base:** v0.6.3 · Cambio 110. **IndexedDB:** permanece en versión 14. No se reescriben ni migran datos de negocio.

### Implementado en la aplicación
- Alta de cuenta mediante Supabase Auth.
- Inicio y cierre de sesión.
- Renovación de sesión mediante refresh token.
- Recuperación de contraseña por correo.
- Sesión persistida en `sync_state` (fuera de los respaldos de negocio).
- Consulta de workspaces asociados al usuario.
- Creación del workspace y selección local del workspace activo.
- La clave pública se utiliza como `apikey`; la contraseña se envía a Supabase Auth por HTTPS y no se persiste.
- La transferencia de datos de negocio sigue desactivada. Este cambio no vincula ni sube automáticamente los datos locales.

### Migración SQL nueva
`supabase/migrations/20261201000300_sigestec_sync_rpc.sql`

Agrega:
- `sync_operation_receipts`: recibos idempotentes por workspace/operation UUID, inaccesibles directamente desde roles cliente.
- `apply_sync_operation(...)`: escritura transaccional con autenticación, membresía, rol owner/admin/editor, control de `baseRevision`, tombstone para delete, tamaño máximo de payload de 1 MiB y bloqueo transaccional para serializar operaciones concurrentes.
- `pull_sync_changes(...)`: lectura incremental acotada por workspace, membresía y límite máximo de 1000 filas.
- Permisos EXECUTE solo para `authenticated`; no habilita INSERT/UPDATE directo en `sync_records`.

### Cómo aplicar en Supabase
1. Abrir el proyecto SIGESTEC en Supabase.
2. Ir a **SQL Editor → New query**.
3. Copiar el contenido completo de `supabase/migrations/20261201000300_sigestec_sync_rpc.sql`.
4. Ejecutar una sola vez. La migración usa `CREATE OR REPLACE`/`IF NOT EXISTS` y es repetible.
5. Comprobar en **Database → Functions** que aparecen `apply_sync_operation` y `pull_sync_changes`.
6. No ejecutar nuevamente las migraciones 001 ni 002: ya fueron aplicadas en el proyecto.

### Prueba de cuenta/workspace
1. Publicar/servir la versión v0.6.4 por HTTPS o localhost.
2. En SIGESTEC → Configuración, verificar URL y clave pública (anon/publishable).
3. Crear cuenta o iniciar sesión.
4. Si el proyecto exige confirmación de correo, confirmar desde el mensaje recibido y después iniciar sesión.
5. Crear el workspace `Electroclima`.
6. Cerrar sesión y volver a entrar; comprobar que el workspace vuelve a aparecer.

### Límites expresos de este cambio
- No implementa todavía el escritor local de outbox ni llama a las RPC desde el cliente.
- No descarga ni sube entidades de negocio.
- No sincroniza `trash`, `document_archives`, adjuntos ni blobs.
- No resuelve todavía conflictos en interfaz.
- La sincronización continúa desactivada hasta completar la integración local de outbox, pull, tombstones, archivos y pruebas reales con dos dispositivos.

### Verificación local realizada
- Sintaxis de `src/app.js` y `src/supabase-auth.js`.
- `tests/verify.mjs`.
- Pruebas unitarias AEA 21/21, unifilar 34/34, tableros 12/12, impresión e identidad visual.
- No se ejecutó una llamada real contra el proyecto Supabase ni pruebas de navegador de autenticación en este entorno.
