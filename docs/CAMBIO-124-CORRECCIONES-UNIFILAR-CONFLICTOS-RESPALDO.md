# SIGESTEC — Cambio 124 · v0.6.18
## Correcciones pedidas por Juan (2026-12-08) y hallazgos de la auditoría de v0.6.17

**Base:** v0.6.17. **IndexedDB:** 14. **SQL:** ninguno nuevo.

### 1. Unifilar
- **Electrodo de PAT:** en la medición PAT el tipo de electrodo es texto libre; en el unifilar es una lista (Jabalina, Anillo, Malla, Fundación, Otro). Antes, cada vez que se abría el unifilar se copiaba el texto de la medición encima de lo elegido y, si no coincidía letra por letra, la lista quedaba vacía. Ahora lo elegido en el unifilar se respeta; la medición solo lo completa si está vacío, llevando el texto a la opción que corresponde (`normalizeElectrodeType`: «jabalina 1,5 m» → Jabalina).
- **Esquema guardado:** «Generar» ahora guarda el unifilar (con fecha de generación) y muestra el esquema. Al reabrir un unifilar guardado, el esquema se dibuja solo desde el modelo guardado. Si el DPMS cambió, no se muestra hasta actualizarlo (aviso existente). El dibujo no cambia: mismo motor y mismo modelo.

### 2. Conflictos de sincronización en palabras (`src/sync-describe.js`, nuevo)
- Título: tipo de registro y su nombre; para unifilares y dimensionamientos TP–TS, el código del trabajo y el cliente.
- Tabla solo con datos que el usuario reconoce, con nombre en castellano (Nombre, Teléfono, Oficios activos…) y valores legibles (fechas, Sí/No, «Una imagen», oficios por su nombre). Identificadores, huellas y fechas técnicas no se muestran; si solo difieren datos internos, se dice así.
- Oficios activos distintos ya no generan conflicto: se juntan los de los dos equipos.

### 3. Copia de respaldo
- Antes de restaurar se calcula qué cambia: cuántos registros se agregan y cuántos reemplazan a uno distinto. La copia preventiva del estado actual solo se descarga si se va a reemplazar algo (antes se descargaba siempre, aunque fuera idéntica).
- **Grave (auditoría, punto 1):** con la sincronización activa, restaurar una copia vieja subía la versión vieja a la cuenta y a todos los equipos sin preguntar. Ahora la comparación posterior a una restauración trata cada diferencia con la cuenta como conflicto «de la copia restaurada» (botones «Usar la de la copia» / «Mantener la de la cuenta»).
- La copia guarda la versión real de SIGESTEC (antes decía 0.5.92). «Verificar integridad» usa nombres comunes.

### 4. Textos
- Ayuda, preguntas frecuentes, recorrido inicial y «Estado de las funciones» reescritos en lenguaje simple y al día con la sincronización (sin IndexedDB, Service Worker, PWA, JSON).
- Papelera: aclara que cada equipo tiene la suya. Cuenta, logotipo, ítems personalizados y respaldo: textos al día.
- Logotipo: se achica automáticamente hasta ~650 KB para que pueda sincronizarse; si aun así no entra, se avisa.
- `privacidad.html` reescrita en lenguaje simple. Se mantienen textual el párrafo legal de la Ley 25.326 (AAIP) y la frase de uso limitado de las API de Google.

### Pruebas
- `tests/e2e-unifilar-guardado.cjs` (nuevo) 9/9.
- `tests/e2e-sincronizacion.cjs` 48/48 (conflicto en palabras, restaurar copia igual sin descarga, copia vieja con sincronización → conflicto, oficios unidos).
- verify.mjs, unitarias, papelera y los demás E2E.
- No probado contra el Supabase real.
