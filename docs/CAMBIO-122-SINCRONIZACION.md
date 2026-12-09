# SIGESTEC — Cambio 122 · v0.6.15
## Sincronización entre dispositivos (parte 1: motor) y cabecera móvil

**Base:** v0.6.14 · Cambio 121. **IndexedDB:** sigue en versión 14 (no se crean ni migran stores). **SQL:** no hace falta ninguna migración nueva; usa las RPC de la migración 003 (`apply_sync_operation`, `pull_sync_changes`).

### Qué hace
- **Mi perfil › Sincronización entre equipos** (también se abre tocando el indicador de conexión de la cabecera): activar en este equipo, «Sincronizar ahora», desactivar, ver pendientes, errores y conflictos.
- Al activarla: usa el espacio de trabajo de la cuenta (o crea «Mi espacio de trabajo» si no hay ninguno; si hay varios, deja elegir).
- **Primera vinculación:** compara todos los registros locales con los del servidor. Lo que falta de un lado se copia al otro; lo idéntico no se toca; si un registro difiere, se resuelve con la revisión conocida o queda como conflicto.
- **Cola de cambios (`sync_outbox`):** cada alta, modificación o baja de un registro sincronizable se anota en la misma transacción IndexedDB que la escritura (`db.js`: `put`, `remove` y `transact`, incluida la papelera). Una anotación por registro: si se vuelve a editar antes de subirla, se reemplaza.
- **Automática:** al abrir, al volver la conexión, 4 s después de un cambio, al volver a la pestaña (si pasó más de 1 min) y cada 5 min. Sin conexión todo sigue funcionando y la cola espera.
- **Bajas (tombstones):** mandar a la papelera sube una baja; en el otro equipo el registro desaparece y no revive. Restaurar desde la papelera lo vuelve a crear en todos lados.
- **Conflictos:** si el mismo registro cambió en dos equipos, no se pisa nada. En este equipo queda su versión y la pantalla muestra los campos distintos con «Quedarme con la de este equipo» / «Usar la del otro equipo» (o «Aceptar la eliminación» cuando en el otro se borró).
- **Indicador de la cabecera:** Sincronizado · N cambios por subir · Sincronizando… · N conflictos · Sin conexión · Revisar sincronización.
- Cerrar sesión o eliminar la cuenta desactiva la sincronización en el equipo (los datos locales quedan).
- Restaurar un respaldo marca una comparación completa para la próxima sincronización (la restauración escribe sin pasar por la cola).

### Qué viaja
clients, properties, jobs, dpms_calculations, measurements, instruments, labor_regions, labor_custom_items, materials, material_lists, labor_quotes, srt_protocols, **unifilar_configs** y los dimensionamientos TP–TS (`settings` con clave `voltage-drop:<jobId>`).

Biblioteca de materiales: los artículos sin datos propios (sin precio, marca ni proveedor) no se suben; son la semilla de cada equipo. Los editados viajan identificados por su nombre (`lib:<nombre normalizado>`), porque el ID local depende del orden en que se cargó la biblioteca en cada equipo.

### Qué NO viaja todavía
- Perfil e identidad comercial (incluido el logotipo), oficios activos y demás `settings` → Cambio 123.
- Numeración de presupuestos: dos equipos pueden generar el mismo número si trabajan sin conexión a la vez → Cambio 123.
- `document_archives` (documentos emitidos), papelera y adjuntos → Cambio 124 (requiere Storage y SQL).
- Un registro borrado desde otro equipo se borra aquí sin pasar por la papelera de este equipo (queda en la papelera del equipo donde se borró).

### Detalles técnicos
- `src/sync-entities.js`: qué se sincroniza, identificador de entidad, huella de contenido (cyrb53 sobre JSON con claves ordenadas).
- `src/sync.js`: motor (subir, bajar, primera vinculación, conflictos, automática). Revisión conocida por registro en `sync_state` con clave `m|<workspace>|<tipo>|<id>`.
- `src/sync-ui.js`: pantalla, indicador y aviso «Llegaron N cambios de otro equipo».
- Bajar: cursor `updated_at` con 2 min de solapamiento (las transacciones del servidor pueden confirmar fuera de orden); se deduplica por revisión.
- Subir: `operation_id` por anotación (idempotente al reintentar). Si un envío se aplicó pero la respuesta se perdió y después se volvió a editar, se reconoce la versión propia y no se crea un conflicto falso.
- Si una pestaña ya está sincronizando, las demás no duplican el trabajo (Web Locks).
- Registros de más de 1 MiB: el servidor los rechaza; quedan como «no se pudieron subir» con botón Reintentar.

### Cabecera móvil
Desde el Cambio 119 el botón «Mi perfil» y la ayuda «?» quedaban fuera de la grilla móvil y se superponían con el logo. `css/09-cabecera-movil.css` ordena la cabecera hasta 760 px: fila 1 = estado · Mi perfil · Inicio · Configuración · Ayuda; fila 2 = Oficio. Hasta 480 px el botón de cuenta muestra solo el avatar. El escritorio no cambia.

### Política de privacidad
`privacidad.html` se actualizó (sección «1 bis»): la política anterior decía que la sincronización no existía y que se avisaría antes de activarla. Revisá el texto antes de publicarlo.

### Pruebas realizadas (en el entorno de desarrollo)
- `tests/e2e-sincronizacion.cjs` (nuevo): dos navegadores con la misma cuenta y un Supabase simulado que reproduce las reglas de las RPC. 30/30 (activar desde la pantalla, primera vinculación, edición y subida automática, conflicto en los dos sentidos, papelera y restauración, sin conexión, respuesta perdida, borrado contra edición, unifilar, biblioteca de materiales con IDs distintos, cierre de sesión).
- `tests/verify.mjs`, unitarias (AEA, unifilar, tableros, impresión, colores), `run-trash-tests.cjs` 28/28 y los 12 E2E anteriores: todos pasan.
- **No probado:** contra el proyecto Supabase real ni en dos equipos físicos. Hacelo con la guía de prueba del documento de continuidad.

### Corrección v0.6.16 (2026-12-08)
Con el Supabase real, «Activar sincronización» fallaba con `new row violates row-level security policy for table "workspaces"`. Causa: `createWorkspace` insertaba con `Prefer: return=representation`; PostgreSQL aplica la política de lectura `workspace_read_member` a la fila devuelta, y `is_workspace_member()` (STABLE) no ve todavía la membresía que crea el trigger en ese mismo INSERT. Arreglo en `src/supabase-auth.js`: el ID se genera con `crypto.randomUUID()` y se inserta con `return=minimal`. No requiere SQL. El Supabase simulado de `tests/e2e-sincronizacion.cjs` ahora rechaza `return=representation` igual que el real.
