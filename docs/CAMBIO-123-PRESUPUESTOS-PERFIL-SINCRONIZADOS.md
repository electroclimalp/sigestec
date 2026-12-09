# SIGESTEC — Cambio 123 · v0.6.17
## Numeración de presupuestos entre equipos y perfil sincronizado

**Base:** v0.6.16 (Cambio 122, sincronización probada por Juan con Supabase real en teléfono y PC). **IndexedDB:** 14. **SQL:** ninguno nuevo.

### Numeración de presupuestos
- El número sigue siendo `NNNN/AAAA` y se calcula igual (el mayor entre el contador local `labor_quote_sequence_<año>` y los presupuestos existentes, más uno).
- Nuevo: si la sincronización está activa y hay conexión, `nextQuoteNumber` primero sincroniza (espera hasta 6 s) para contar también los presupuestos creados en los otros equipos.
- Sin conexión no se puede garantizar: si dos equipos numeran a la vez sin internet, al sincronizar quedan dos presupuestos con el mismo número. La lista «Presupuestos guardados» lo marca en rojo con «Darle un número nuevo»: asigna el siguiente número libre y guarda el anterior en `previousNumbers`. No se renumera nada solo, porque un presupuesto ya pudo haberse enviado al cliente.
- El contador local no se sincroniza: un número de un presupuesto eliminado en otro equipo podría volver a usarse. Para evitarlo del todo hace falta numerar en el servidor (requiere SQL); queda como mejora posible.

### Perfil y oficios activos
- `settings/identity` (datos del profesional o empresa y logotipo) viaja como una entidad más. Si el mismo perfil es distinto en dos equipos (por ejemplo, al vincular un equipo nuevo donde se completó el perfil inicial), aparece como conflicto «Mi perfil» para elegir.
- Logotipo de más de 700 KB (en texto base64): no viaja, para no superar el límite de 1 MiB por registro del servidor; el resto del perfil sí. Cada equipo conserva su logotipo.
- `settings/workspaces`: solo viajan los oficios activos. El oficio elegido en el momento (`currentTrade`) es de cada equipo; cambiarlo no sube nada.
- Al recibir el perfil o los oficios, se actualizan solos el inicio y el selector de oficio de la cabecera.
- Siguen siendo de cada equipo: apariencia y colores.

### Archivos
`src/sync-entities.js` (claves de settings, `outgoingPayload`, `mergeIncoming`), `src/sync.js`, `src/sync-ui.js`, `src/labor-pricing.js`, `src/labor.js`, `css/08-sincronizacion.css`, `privacidad.html` (sección 1 bis).

### Pruebas
`tests/e2e-sincronizacion.cjs` pasó de 30 a 41 comprobaciones (perfil con conflicto inicial, logotipo, logotipo pesado, oficios activos sin pisar el elegido, numeración con conexión, número repetido sin conexión y renumerar desde la pantalla). El resto de la suite se volvió a correr. No probado contra el Supabase real.
