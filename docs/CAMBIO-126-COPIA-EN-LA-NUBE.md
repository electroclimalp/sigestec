# Cambio 126 · v0.6.20 — Copia automática en la nube (estilo WhatsApp)

## Qué cambia para el usuario
- En **Configuración › Respaldo de datos › Copia en la nube**: copias automáticas (todos los días, una vez por semana o una vez por mes), «Hacer una copia ahora» y la lista de copias guardadas con «Restaurar esta».
- Activada por defecto (semanal) cuando la sincronización está activa. Se desactiva por equipo.
- Se guarda **una copia por cuenta**: si otro equipo ya hizo la copia del período, este no hace otra.
- Se conservan las **últimas 5** copias; las más viejas se borran solas.
- Restaurar usa el mismo camino que restaurar un archivo: avisa qué cambia, descarga antes una copia del estado actual si va a reemplazar datos y, con la sincronización activa, pregunta antes de pisar la cuenta.
- El «Respaldo automático en un archivo» (descarga) sigue igual.

## Cómo funciona (técnico)
- `src/cloud-backup.js`: arma la copia con `buildBackup()` (mismo formato y control SHA-256 que el archivo), la comprime con `CompressionStream('gzip')` y la sube a `sigestec-archivos/<workspace>/copias/SIGESTEC-copia-<fecha>.json.gz`.
- Decide si corresponde mirando la copia más nueva de la carpeta (de cualquier equipo). Revisa 20 s después de abrir y cada hora con la app abierta.
- `src/cloud-backup-ui.js`: la sección de Configuración. `src/backup.js` exporta `buildBackup` y `restoreBackupObject` (el import de archivo ahora usa esta función).
- Configuración local en `sync_state` clave `cloud-backup` ({enabled, intervalDays, lastAt, lastSize, lastError}).
- Al eliminar la cuenta también se borra la carpeta `copias`.

## SQL
Ninguno nuevo: usa el bucket y las políticas del SQL 006 (Cambio 125).

## Pruebas
- `tests/e2e-copia-nube.cjs` (Supabase y Storage simulados): 12/12.
- `e2e-sincronizacion` 57/57, `e2e-perfil` 27/27, `e2e-eliminar-cuenta` 15/15, `e2e-sw-paginas` 6/6, `e2e-papelera` 20/20, `verify.mjs` OK.
- **No probado** contra el Supabase real.

## Límites
- 25 MB por copia comprimida (límite del bucket). Plan gratis de Supabase: 1 GB en total.
- Drive y OneDrive quedan para más adelante (decisión de Juan).
