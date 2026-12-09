# Cambio 125 · v0.6.19 — Papelera, documentos emitidos y archivos sincronizados

## Qué cambia para el usuario
- **Papelera compartida.** Con la sincronización activa, borrar algo en un equipo lo manda a la papelera de todos. Restaurarlo en cualquiera lo devuelve en todos y lo saca de todas las papeleras. Resuelve el punto 5 de la auditoría v0.6.17.
- **Documentos emitidos** (historial de documentos) pasan entre equipos.
- **Archivos grandes**: logotipos de cualquier tamaño, adjuntos de protocolos SRT o instrumentos y el HTML de los documentos emitidos.

## Cómo funciona (técnico)
- `SYNC_STORES` suma `document_archives` y `trash`.
- `src/sync-blobs.js`: antes de subir, todo texto de 100 000 caracteres o más se guarda en Supabase Storage
  (bucket privado `sigestec-archivos`, ruta `<workspace_id>/<sha256>`) y el registro lleva `{ $sigestecBlob: sha256, h: huella, n: largo }`.
  Si el registro sigue pasando de ~900 KB, viaja completo como archivo: `{ $sigestecPayload: sha256, h: contentHash, n }`.
- Las huellas (`contentHash`) tratan igual un texto grande y su referencia, así que comparar versiones no obliga a descargar.
- Al bajar, solo se descargan los archivos de lo que realmente se va a aplicar. Si un archivo no se puede bajar, el cursor no avanza y se reintenta.
- Los archivos tienen nombre por contenido (SHA-256): el mismo archivo no se sube dos veces.
- Sin el SQL 006 el servidor responde «Bucket not found»: el envío queda en error con el aviso «Falta preparar el lugar para archivos en Supabase (SQL 006…)» y «Reintentar» lo sube cuando esté.
- Al eliminar la cuenta, la app borra antes los archivos de los espacios propios con la API de Storage (Supabase no permite borrarlos desde SQL).

## SQL
`supabase/migrations/20261209000600_sigestec_sync_files.sql`: crea el bucket privado (25 MB por archivo) y las políticas:
lectura y subida para miembros del espacio (subida solo owner/admin/editor), borrado solo el dueño. Se puede volver a ejecutar.

## Pruebas
- `tests/e2e-sincronizacion.cjs` (Supabase y Storage simulados): 57/57, con 11 comprobaciones nuevas del Cambio 125.
- `run-trash-tests` 28/28, `e2e-papelera` 20/20, `e2e-documentos-borradores` 25/25, `e2e-eliminar-cuenta` 15/15, `e2e-perfil` 27/27, `e2e-unifilar-guardado` 9/9, `e2e-sw-paginas` 6/6, `verify.mjs` OK.
- **No probado** contra el Supabase real (políticas de Storage y respuesta exacta de errores).

## Límites conocidos
- Los archivos que dejan de usarse quedan en Storage (no se limpian solos). Plan gratis de Supabase: 1 GB.
- Las firmas digitales no existen todavía en SIGESTEC como dato propio (el protocolo SRT imprime una línea para firmar).
