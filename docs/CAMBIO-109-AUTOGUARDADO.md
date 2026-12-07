# SIGESTEC · Cambio 109 · v0.6.2 · Copia de respaldo automática en mediciones, SRT, presupuestos y listados

Fecha: 2026-12-05. Base: v0.6.1 (cierre del Cambio 108). Entrega: `SIGESTEC-Cambio-109-v0.6.2-AUTOGUARDADO.zip`.
No reemplaza a la v0.6.1.

## Qué hace
Es el mismo criterio que ya tenía el unifilar desde la v0.5.98, ahora también en:
- mediciones (todos los tipos, incluida la matriz de ensayos del diferencial);
- protocolo SRT 900/15;
- presupuestos;
- listados de materiales.

Cómo funciona:
- Mientras escribís, a los 0,7 s se guarda sola una **copia de respaldo**. La copia no es el registro.
- Si se cierra la ventana, se corta la luz o se navega a otra pantalla sin guardar, al volver a abrir el mismo formulario
  aparece la barra «Hay cambios sin guardar del …» con dos botones:
  - **Continuar con esos cambios**;
  - **Descartarlos**.
- **Guardar** guarda el registro y borra la copia.
- **Salir sin guardar** (Cancelar o ✕ en mediciones y SRT; «Nuevo presupuesto» con cambios; volver de un listado) pide
  confirmación si hay cambios, no guarda nada y borra la copia.
- Si lo escrito vuelve a ser igual a lo guardado, la copia se borra sola.

## Dónde se guarda
- En el almacén `settings`, con la clave `form-autosave:<módulo>:<id>`.
  - Los módulos son `measurement`, `srt`, `quote` y `material-list`.
  - Un formulario nuevo usa `new:<tipo y vínculo>` en lugar del id.
- **Sin almacenes nuevos ni migración**: IndexedDB sigue en la versión 14 (verificado en la prueba E2E).

## Archivos
| Archivo | Cambio |
|---|---|
| `src/form-autosave.js` (nuevo) | Leer, escribir y borrar copias; programador con retardo; barra de recuperación. |
| `src/jobs.js` | Formulario de medición: copia, recuperación (incluye filas de la matriz del ID, ajustes y rampa) y salir sin guardar. |
| `src/srt.js` | Formulario SRT: copia, recuperación (incluye los puntos de medición) y salir sin guardar. |
| `src/labor.js` | Presupuesto y listado en edición: copia del estado, recuperación al volver a abrirlos y confirmación al descartar. El nombre y las observaciones del listado se conservan al cambiar el cliente (antes se perdían al redibujar). |
| `styles.css`, `index.html`, `sw.js` (`sigestec-shell-v116`), `tests/verify.mjs` | Versión 0.6.2. |
| `tests/e2e-autoguardado.cjs` (nuevo) | 23 pruebas con clics. |

## Pruebas (2026-12-05, Chromium real con IndexedDB real)
- `e2e-autoguardado`: 23/23. Para cada módulo prueba:
  - escribir y recargar la página sin guardar (cierre accidental);
  - reabrir: ofrece recuperar;
  - Continuar recupera todo;
  - Guardar borra la copia;
  - Descartar vuelve al último estado guardado;
  - Salir sin guardar pide confirmación.
  - Además: IndexedDB sigue en la versión 14 y no hay errores de consola.
- Regresión completa:
  - `verify.mjs`: OK.
  - `aea-review`: 21/21.
  - `unifilar-config`: 34/34.
  - `print-engine` y `brand-colors`: OK.
  - Papelera: 28/28 y 20/20.
  - Documentos y borradores: 25/25.
  - Tableros: 20/20.
  - Instalación real: 16/16.
  - Revisión AEA: 18/18.
  - Cierre punto 12: 9/9.

## Limitaciones
- **Los archivos adjuntos del SRT** (certificado de calibración y croquis) no entran en la copia: el navegador no deja
  guardar el archivo elegido sin guardarlo de verdad. La barra lo avisa.
- Hay una copia por formulario: un presupuesto nuevo por oficio y una por cada presupuesto guardado. Si empezás otro
  presupuesto nuevo y escribís, reemplaza la copia del nuevo anterior. «Nuevo presupuesto» avisa antes.
- El botón «← Mis listados» está oculto por la navegación general de la app. Si salís de un listado con el menú, la copia
  queda y se ofrece al volver a abrirlo.
- No probado:
  - en GitHub Pages;
  - la actualización real del Service Worker de v115 a v116 (en `localhost:8000` hay que recargar con Ctrl+F5).
- La copia es local, como el resto de los datos; no se sincroniza. Las copias viejas quedan en `settings` hasta que se
  guarde o se descarte ese formulario.
