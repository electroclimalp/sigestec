# Cambio 108 (parte 2) – Papelera en todos los módulos · v0.5.97

Base: v0.5.96 (Cambio 108 parte 1, papelera). Cubre lo pendiente de los puntos 7, 8 y 9 del Bloque 2.
No incluye el punto 10 (borradores) ni el Bloque 1 (editor avanzado de unifilares).
IndexedDB: sin cambios de estructura (sigue DB_VERSION 14, almacén `trash`). No hay migración nueva.

## Qué cambia
1. **Todas las acciones "Eliminar" pasan por la papelera** (antes borraban directo):
   - Mediciones (carpeta del trabajo) · `jobs.js`
   - Protocolos SRT 900/15 · `srt.js`
   - Instrumentos · `instruments.js`
   - Presupuestos, listados de materiales, ítems personalizados y materiales de la biblioteca · `labor.js`
   - Cálculos DPMS (se llevan su unifilar guardado) · `dpms.js`
   - Dimensionamientos TP–TS (antes "eliminar definitivamente") · `dpms.js`
   - Esquema unifilar guardado: botón nuevo "Eliminar esquema guardado" en el generador · `unifilar.js`
   Todas usan `moveToTrash(kind, id, nombre, {note})` de `trash-ui.js`: verifica bloqueos, informa qué se lleva consigo,
   pide confirmación y mueve en una transacción atómica.
2. **"Papelera" en el menú principal** (tarjeta en el panel principal). Sigue disponible en Configuración → Papelera.
3. **Cada elemento muestra**: tipo, nombre, fecha, **módulo de origen** y **relaciones** (cliente, inmueble, trabajo, cálculo DPMS)
   con su estado actual: activo, "también en la papelera" o "ya no existe". También muestra qué otros elementos de la
   papelera dependen de él. Funciona con entradas creadas por la v0.5.96 (se resuelve al listar).
4. **Vaciar papelera con confirmación reforzada**: hay que escribir VACIAR.
5. **Eliminar definitivamente** informa también lo que la entrada incluye (p. ej. "1 esquema unifilar").
6. **Materiales de biblioteca**: si al restaurar ya hay un material activo con el mismo nombre (la biblioteca lo volvió a cargar),
   se avisa y se puede elegir restaurarlo igual o dejarlo en la papelera. Así no se duplica sin querer.

## Diseño (trash.js v1.1.0)
- Nuevos tipos: `unifilar` (padres: trabajo y cálculo DPMS) y `voltageDrop`.
- `voltageDrop` no es un registro propio: es un elemento de la lista `settings['voltage-drop:<jobId>']`. Al eliminar se quita
  SOLO ese elemento; al restaurar se reinserta ordenado por fecha. Su padre es el trabajo: si el trabajo también está en la
  papelera, se ofrece restaurar los dos juntos (primero el trabajo con su lista, después el elemento).
- Al eliminar se guarda el nombre de cada padre (`parents[].label`), para mostrarlo aunque luego se elimine definitivamente.
- `listTrash()` devuelve `module`, `relations[]` (status active/trash/purged) y `dependents[]`.
- Reglas de bloqueo: sin cambios. Los nuevos tipos no bloquean (ninguno tiene registros que dependan de él, salvo DPMS→unifilar,
  que viaja en cascada como antes).
- No se tocó el cálculo DPMS: en `dpms.js` solo cambiaron los dos manejadores del botón Eliminar.
- No se tocó Supabase ni la sincronización. La papelera sigue siendo solo local.

## Pruebas ejecutadas (Chromium real, IndexedDB real)
- `tests/trash.test.html`: **25/25** (las 17 anteriores + 8 nuevas: ida y vuelta idéntica de presupuesto, listado, ítem,
  material, SRT, medición e instrumento; unifilar con DPMS en papelera; TP–TS solo y con su trabajo; conflicto de nombre de
  material; origen y relaciones; acción Eliminar de los módulos; pantalla y vaciado reforzado).
  Ejecutar: `node tests/run-trash-tests.cjs <carpeta-sigestec>` (necesita Playwright) o abrir el HTML con un servidor local.
- `tests/verify.mjs`: OK, con verificaciones nuevas (ningún módulo borra directo; entrada en el menú; SW v111).
- `tests/brand-colors.test.mjs`, `tests/print-engine.test.mjs`: OK.
- E2E con clics reales en la app (`tests/e2e-papelera.cjs`): **20/20**. Eliminar desde cada pantalla (instrumento, medición,
  SRT, presupuesto, listado, TP–TS, DPMS con unifilar, unifilar desde el generador), cerrar el navegador y reabrir con 7
  elementos en la papelera, origen y relaciones visibles, restaurar todo, eliminar definitivamente, vaciar, sin errores de consola.

## NO verificado / limitaciones
- Material de biblioteca e ítem personalizado: probados en las pruebas unitarias, no con clics en su pantalla.
- "Expedientes" son los trabajos (mismo registro); no hay un almacén aparte.
- Documentación emitida (`document_archives`) no se envía a la papelera: es el historial inmutable de documentos emitidos.
- Instalación desde GitHub Pages y actualización real del Service Worker (v110 → v111): no probadas.
- La papelera es solo local; no se sincroniza (no hay tombstones).
- Pendiente del Cambio 108: punto 10 (borradores) y Bloque 1 (editor avanzado de unifilares).
