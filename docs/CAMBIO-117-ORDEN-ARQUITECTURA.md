# Cambio 117 · v0.6.10 — Orden de arquitectura (parte 1: presupuestos, trabajos y mediciones)

Objetivo: dividir los dos archivos más grandes sin cambiar nada de lo que el usuario ve ni de lo que se guarda.
No se tocó el motor DPMS, el unifilar, Supabase ni el esquema de IndexedDB (DB_VERSION sin cambios).

## labor.js (143 KB → 32 KB)

| Archivo | Contenido |
|---|---|
| `src/labor.js` | Pantalla de presupuestos: catálogo de mano de obra, presupuesto en edición, lista de presupuestos y apertura directa (`quoteId`, `materialListId`). Sigue exportando `renderLabor`. |
| `src/labor-shared.js` | Utilidades: formato de moneda, nombre de cliente, escape HTML, ids, búsqueda normalizada, oficio. |
| `src/labor-catalog-data.js` | Fuentes (AAIERIC, Electro Instalador, EPAC) y catálogo maestro de mano de obra. Solo datos. |
| `src/labor-pricing.js` | Regiones iniciales, cálculo de precios por fuente/región, numeración de presupuestos y totales. |
| `src/labor-print.js` | Impresión del presupuesto y del listado de materiales. |
| `src/labor-material-library-data.js` | Biblioteca base de materiales (v5). Era una sola línea de 60 KB dentro de `renderLabor`. Solo datos. |
| `src/labor-material-library.js` | Carga inicial de la biblioteca (`material-library-v5`), igual que antes. |
| `src/labor-materials-ui.js` | Biblioteca de materiales, listados guardados y editor de listados. Recibe el estado de `renderLabor` por un objeto `ctx` (getters/setters de `activeMaterialList` y `listRecovery`). |

## jobs.js (101 KB → 23 KB)

| Archivo | Contenido |
|---|---|
| `src/jobs.js` | Trabajos: lista, ficha, formulario, borrado con historial y exportación por expediente. Reexporta `renderMeasurementsHub` y `renderDocumentsHub` para que `app.js`, `clients.js`, `properties.js` y las pruebas sigan importando desde `jobs.js`. |
| `src/jobs-shared.js` | Escape HTML, nombre de cliente, estados, especialidades, fechas y renglón de detalle. |
| `src/measurements.js` | Mediciones: historial por trabajo, centro de mediciones, ficha y formulario especializado. |
| `src/measurement-forms.js` | Nombres de tipos y estados, formularios técnicos por tipo y matriz de ensayos de diferenciales. |
| `src/measurement-print.js` | PDF de mediciones seleccionadas. |
| `src/documents-hub.js` | Documentación central: selección múltiple, exportación conjunta, duplicados y papelera. |

## Cómo se verificó

- El código se movió por rangos de líneas con un script, sin reescribirlo. ESLint (`no-undef`) confirma que no quedó ninguna variable sin definir.
- Pruebas de siempre: verify.mjs, unifilar-config, aea-review, unifilar-boards, brand-colors, print-engine, papelera (28/28) y las 8 E2E (151 comprobaciones). Todas pasan.
- Las E2E anteriores al Cambio 111 esperaban la configuración inicial y no la pantalla de acceso: ahora entran como invitado primero.
- `tests/comparar-pantallas.cjs` recorre 65 pasos (presupuestos, biblioteca, listados, trabajos, 8 tipos de medición, documentación) y guarda el HTML de cada pantalla y de 14 impresiones. v0.6.9 y v0.6.10 dan idéntico. La única diferencia es el id aleatorio de un informe archivado, que también cambia entre dos corridas de v0.6.9.
  Uso: `node tests/comparar-pantallas.cjs <carpeta> salida.json` en cada versión y `python3 tests/comparar-pantallas.py a.json b.json`.
- verify.mjs ahora controla que todo archivo de `src/` esté precargado por el Service Worker y que ninguno supere 40 KB (excepto app.js, unifilar.js, dpms.js, unifilar-engine.js y el archivo de datos de materiales).

## Pendiente

- Cambio 118: sacar de `app.js` el acceso/cuenta, configuración y respaldo; dividir `styles.css`. Unificar «Cuenta y acceso» con los datos del usuario (nombre, nombre comercial, CUIT, teléfono, correo, dirección), también en modo invitado.
- Cambio 119: login con Google + correo. Cambio 120: eliminar cuenta.
