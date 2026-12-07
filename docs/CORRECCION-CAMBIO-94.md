# Corrección del Cambio 94 — SIGESTEC v0.5.82

## Incidente
La función `printQuote` de `src/labor.js` declaraba dos veces la constante `w` dentro del mismo ámbito. El navegador detenía la carga del módulo con `SyntaxError: Identifier 'w' has already been declared`, impidiendo iniciar SIGESTEC.

## Corrección
Se eliminó la segunda apertura/declaración de ventana. Se conserva la primera apertura síncrona, antes de la lectura asíncrona de identidad desde IndexedDB, para evitar el bloqueo de ventanas emergentes.

Se incrementó la caché del Service Worker a `sigestec-shell-v96` para forzar la actualización de los archivos de la aplicación. Se agregó una aserción de regresión para comprobar que `printQuote` declara una sola ventana.

## Datos y alcance
- No se modificó IndexedDB ni su versión (DB_VERSION 10).
- No se modificaron registros ni se ejecutaron migraciones.
- No se alteraron cálculos ni estructura del presupuesto.
- Esta corrección no incorpora las funciones previstas para el Cambio 95.

## Verificación
Se deben registrar aquí los resultados de las verificaciones automatizadas ejecutadas al empaquetar. La impresión visual en Chrome debe confirmarse manualmente.

Resultados automatizados ejecutados:
- `node --check` sobre todos los archivos JavaScript de `src/`, `sw.js` y `tests/`: correcto.
- `node tests/verify.mjs`: correcto, incluida la nueva aserción de ventana única en `printQuote`.
- `node tests/brand-colors.test.mjs`: correcto.
- Integridad del ZIP: verificada al empaquetar.

No se realizó una prueba visual/manual en navegador en este entorno.
