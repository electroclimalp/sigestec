# Cambio 107 — Integración inicial del motor de unifilares v1.0.0

**Versión:** SIGESTEC v0.5.95  
**Base:** v0.5.94 / Cambio 106  
**Alcance:** integración inicial y reversible del motor gráfico como módulo independiente.

## Cambios
- Se incorpora `src/unifilar-engine.js` sin dependencias externas.
- `src/unifilar.js` construye el modelo eléctrico a partir del DPMS y de los datos complementarios existentes.
- Se conserva la pantalla actual y el almacén `unifilar_configs`; el modelo normalizado se guarda en el campo `model` junto con `config`.
- El alimentador TP–TS continúa recuperándose desde `settings` con clave `voltage-drop:<jobId>` mediante la función existente.
- La PAT se busca en `measurements` por `jobId` y `type === 'pat'`. Se usa `technical.earthResistance` y la fecha `date`, solo para registros que no estén en borrador. Tipo/cantidad/longitud de electrodo se recuperan de `technical.electrodeType`, `technical.electrodeCount` y `technical.electrodeLength` cuando estén disponibles.
- Si no hay registro PAT utilizable, el modelo envía `resistance.status = 'none'`; no completa una resistencia estimada ni medida.
- El motor genera SVG y determina el estado. La aplicación no marca `verification.validated` como verdadero.

## Persistencia y compatibilidad
- No se modifica `src/db.js` ni `DB_VERSION` (permanece en 13).
- No se reescriben ni migran registros existentes.
- No se modifica `dpms.js` ni los resultados de DPMS.
- No se activa ni modifica Supabase.

## Verificaciones ejecutadas
- Integridad del ZIP de motor Claude: aprobada.
- Suite original del motor: 59 pruebas aprobadas.
- `node --check` sobre `src/unifilar.js` y `src/unifilar-engine.js`: aprobado.
- Pendiente: pruebas de integración en navegador con IndexedDB real, trabajo histórico de Juan, PDF y archivo documental.

## Limitaciones conocidas
- El editor existente solo dispone de una configuración común de ID (corriente asignada y tipo) y una selección simple por circuito. No modela aún características distintas por diferencial dedicado.
- No se completan automáticamente curvas, polos, poder de ruptura, ni fases individuales.
- No se incorpora todavía detección visual de DPMS desactualizado al abrir el esquema.
- No se archiva aún el SVG/PDF en `document_archives`.
- Simbología IEC simplificada pendiente de validación IRAM 4504.

**Estado:** integración inicial para prueba controlada; no declarar lista para emisión profesional hasta completar las verificaciones pendientes.
