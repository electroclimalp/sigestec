# Cambio 102 — Vinculación automática del alimentador TP–TS

**Versión:** SIGESTEC v0.5.90

## Problema corregido
El generador unifilar importaba los circuitos del DPMS, pero no consultaba el cálculo TP–TS guardado por separado en `settings` bajo `voltage-drop:<jobId>`.

## Solución
Al seleccionar un DPMS, busca el registro de alimentador asociado por `result.dpms.recordId` y recupera:
- Protección termomagnética de referencia.
- Sección calculada para el material seleccionado (cobre o aluminio).
- Longitud TP–TS.
- Tipo de tendido (aéreo o subterráneo).

Solo completa campos vacíos; no pisa información manual ya guardada. Al cambiar cobre/aluminio actualiza la sección según el cálculo correspondiente.

## Persistencia y compatibilidad
No cambia la estructura de IndexedDB ni modifica registros existentes. La consulta es de solo lectura; los valores se guardan en la configuración unifilar cuando el usuario pulsa «Guardar datos complementarios».

## Verificación
Se ejecutan comprobaciones estáticas y pruebas unitarias de la resolución de datos. No equivale a una prueba visual real en navegador.
