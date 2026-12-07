# Cambio 108 (parte 3) – Documentos sin copias repetidas y borradores del unifilar · v0.5.98

Base: v0.5.97. Cubre el reclamo de Juan sobre la v0.5.97 y el punto 10 (borradores) para el unifilar.
IndexedDB: sin cambio de estructura (sigue DB_VERSION 14). Lo nuevo se guarda en almacenes existentes.

## 1. Causa de la "lista interminable de documentos idénticos"
`renderDocumentPrint()` (document-engine.js) guardaba una copia en `document_archives` CADA VEZ que se abría
un documento para ver/imprimir, aunque fuera idéntico. Reabrir una copia histórica creaba otra copia más.
Corrección:
- `archiveDocument()`: guarda la copia solo si no existe una idéntica del mismo documento (mismo tipo, mismo registro
  de origen y misma huella de contenido). La fecha/hora de emisión del pie no cuenta para comparar.
  Si el documento cambió (otro contenido), sí se guarda una nueva copia: es el historial.
- Reabrir una copia histórica pasa `archive:false`: no crea otra.
- La comparación y el guardado van en una sola transacción: tres aperturas simultáneas dejan una sola copia.

## 2. Eliminar cualquier documento guardado (Documentación)
- Botón **Eliminar** en cada fila: cálculos DPMS, mediciones, protocolos SRT, presupuestos, listados y copias históricas.
- **Eliminar seleccionados (N)** con las casillas que ya existían.
- **Quitar copias repetidas (N)**: aparece solo si hay copias idénticas (las que ya generó la v0.5.97). Conserva la
  más antigua de cada documento y manda el resto a la papelera como UNA entrada por documento
  («4 copias repetidas de …»), para no llenar la papelera. Restaurar esa entrada devuelve todas.
- Todo va a la papelera (tipo nuevo `archive`, módulo «Documentación · Historial emitido»).

## 3. Borradores y guardado del unifilar (punto 10)
- Botones: **Guardar y continuar** · **Salir sin guardar** · **Eliminar** (papelera) · **Eliminar definitivamente**.
- Estado visible: Sin guardar / Borrador (incompleto) / Guardado. El selector de cálculos marca cuáles son borradores.
- "Agregar circuito" ya no guarda solo.
- Copia de respaldo automática mientras se edita (settings `unifilar-autosave:<id>`), separada del último guardado.
  Al reabrir: "Hay cambios sin guardar del …: Continuar / Descartarlos".
- Reabrir un borrador: Continuar / Descartar borrador (a la papelera).
- Salir sin guardar pide confirmación si hubo cambios y vuelve al último estado guardado.
- Los unifilares guardados antes de v0.5.98 se leen igual: con esquema generado = Guardado; sin él = Borrador.

## Pruebas ejecutadas (Chromium real, IndexedDB real)
- tests/trash.test.html: 28/28 (25 anteriores + 3 nuevas de historial: sin copias, limpieza de repetidas, eliminar/restaurar copia).
- tests/verify.mjs: OK (verificaciones nuevas de esta parte).
- tests/e2e-documentos-borradores.cjs (clics): 25/25. Imprimir el informe DPMS 3 veces = 1 copia; reabrir copia histórica
  no crea otra; quitar 5 repetidas; eliminar presupuesto, seleccionados (medición + DPMS) y una copia histórica;
  borrador del unifilar: respaldo automático, recuperar tras cierre, guardar como borrador, salir sin guardar,
  persistencia tras cerrar el navegador, descartar borrador, eliminar definitivamente; sin errores de consola.
- tests/e2e-papelera.cjs (clics, v0.5.97): 20/20 sin regresiones.

## NO verificado / limitaciones
- Borradores con respaldo automático: hechos para el unifilar. Mediciones, SRT, presupuestos y listados siguen guardando
  solo con su botón (no tienen respaldo automático todavía).
- Ventana de impresión: se verificó que se crea la copia correcta; el diálogo de impresión del navegador no se probó.
- Pendiente obligatorio: editor avanzado de unifilares (v0.5.99 y v0.6.0). No se deja a medias.
