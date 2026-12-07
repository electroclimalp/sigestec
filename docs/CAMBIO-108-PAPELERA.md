# Cambio 108 (parte 1) – Papelera central

Base: v0.5.95 (Motor Unifilar). Esta entrega cubre el BLOQUE 2, puntos 7-9 y 11 de la especificación.
No incluye el Bloque 1 (editor avanzado de unifilares) ni el punto 10 (borradores).

## Diagnóstico de los conflictos con IndexedDB
1. Conexiones sin cerrar: al subir DB_VERSION, `onupgradeneeded` queda bloqueado mientras otra conexión
   (otra pestaña/ventana o una conexión que no se cerró) siga abierta. Reproducido en Chromium.
   Solución: una sola conexión compartida (`connectionPromise`), `onversionchange` la cierra y avisa,
   `onblocked` emite el evento `sigestec-db-blocked`.
2. Restaurar un respaldo no conocía el almacén nuevo: se agregó `trash` como almacén opcional y `reconcileTrash`.
3. Códigos de trabajo (`TR-AAAA-NNNN`) se reutilizaban al borrar el último: `nextCode` ahora considera `trashedJobCodes()`.
4. Registros huérfanos al purgar (unifilar_configs, ajustes `voltage-drop:<jobId>`): se limpian en la misma transacción.

## Diseño
- Almacén aditivo `trash` (DB_VERSION 14). Mover = copiar a `trash` y borrar del almacén original, en UNA transacción atómica.
- No se usa `deletedAt`: obligaría a filtrar ~100 lecturas `all()` y afectaría respaldo/sincronización.
- Reglas de bloqueo idénticas a las actuales (cliente/inmueble con relaciones, trabajo con listados o presupuestos).
- Cascada: trabajo -> cálculos DPMS, mediciones, protocolos SRT, unifilar y ajustes de caída de tensión asociados.
- Restaurar: verifica padres (ofrece restaurarlos juntos), conflicto de código (ofrece renumerar), sin duplicar.
- Eliminar definitivamente: informa dependencias en papelera y pide confirmación; Vaciar papelera con confirmación.
- La papelera es solo local; no se sincroniza (no hay tombstones todavía).

## Archivos
src/db.js, src/trash.js, src/trash-ui.js (nuevos/modificados), src/app.js, src/clients.js, src/properties.js,
src/jobs.js, sw.js (cache v110 + assets), tests/trash.test.html, tests/verify.mjs.

## Pruebas ejecutadas (Chromium real, IndexedDB real)
- tests/trash.test.html: 17/17.
- tests/verify.mjs: todas las verificaciones existentes + las de papelera: OK.
- E2E con clics reales (14/14): borrar trabajo, verlo en papelera, restaurar, cascada con DPMS y medición,
  eliminar definitivamente, cliente con relaciones bloqueado, cliente libre a papelera y restaurado,
  persistencia tras cerrar y reabrir, vaciar papelera, sin errores de consola.
- Arranque de la app sobre datos v13 existentes: sin errores.

## NO verificado / limitaciones
- Solo cliente, inmueble y trabajo están conectados a la papelera. Pendientes (mismo patrón `trashRecord`):
  srt.js:24, instruments.js:15, labor.js:164/260/286/337, dpms.js:239, jobs.js:159, mediciones, presupuestos,
  listados de materiales, unifilares. La entrada TP–TS de dpms.js:197 no está cubierta.
- Materiales de biblioteca: pueden re-sembrarse al restaurar.
- Primera migración 13->14: cerrar otras ventanas de SIGESTEC antes de abrir.
- Instalación en GitHub Pages y actualización real del Service Worker: no probadas.
- Sin sección "Papelera" en el menú principal: está en Configuración -> Papelera.
