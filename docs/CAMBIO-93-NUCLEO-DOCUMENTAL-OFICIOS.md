# SIGESTEC — Cambio 93
## Núcleo documental inicial y selección de oficios

**Base:** Cambio 91 / v0.5.80, incluyendo la auditoría documental del Cambio 92.  
**Versión funcional:** v0.5.81.  
**IndexedDB:** DB_VERSION 10, sin cambios de esquema.

### 1. Núcleo documental

Se incorpora `src/document-engine.js` con funciones compartidas para:
- Capturar una copia de la identidad institucional al iniciar la generación de un paquete.
- Versionar el snapshot (`schemaVersion: 1`) e incluir tipo documental y fecha/hora de emisión.
- Renderizar la marca institucional con nombre comercial/profesional y logo, si existe.
- Renderizar un pie de emisión uniforme y estilos compartidos.

Primera integración: paquete conjunto de documentación técnica de `src/jobs.js`. Se conservan las secciones y datos especializados de DPMS, mediciones y protocolos.

**Límite explícito:** el snapshot vive durante la generación del documento y queda reflejado en el informe impreso; no se persiste todavía como historial de documentos emitidos. No se ha creado almacenamiento documental ni se afirma inmutabilidad histórica.

Presupuestos, listados de materiales, DPMS individual y SRT individual mantienen sus flujos propios en esta etapa. Su integración progresiva queda para cambios posteriores, comparando sus plantillas antes de sustituirlas.

### 2. Corrección de oficios

- Se elimina el atributo `disabled` fijo del checkbox Electricidad.
- Electricidad puede activarse y desactivarse igual que los demás oficios.
- Se conserva la validación de interfaz que impide guardar una selección sin ningún oficio activo.
- `normalizeWorkspaceConfig` diferencia una configuración antigua sin campo `activeTrades` (usa Electricidad como valor inicial) de una lista vacía explícita (no vuelve a agregar Electricidad silenciosamente).
- Al desactivar el oficio actualmente seleccionado, la aplicación selecciona el primer oficio que siga activo.

### 3. Persistencia y compatibilidad

- No se cambia DB_VERSION 10.
- No se crean stores ni se reescriben registros técnicos.
- La configuración de oficios continúa almacenada en `settings/workspaces`.
- Se mantiene la compatibilidad con alias históricos de oficios.

### 4. Verificación

Se ejecutan pruebas automatizadas de integridad PWA, persistencia, configuración de oficios y colores de marca; comprobación de sintaxis de módulos; integridad del ZIP. Las pruebas estáticas no equivalen a una prueba manual en navegador.
