# SIGESTEC — Cambio 84
## Análisis de bajas, relaciones y configuración persistida

**Versión funcional de referencia:** v0.5.74  
**Cambio:** 84  
**Naturaleza:** documental / análisis estático. No modifica código ejecutable ni datos.

## 1. Alcance y método

Se inspeccionó el código fuente incluido en la entrega del Cambio 83: `src/db.js`, `src/app.js`, `src/clients.js`, `src/properties.js`, `src/jobs.js`, `src/dpms.js`, `src/srt.js`, `src/instruments.js`, `src/labor.js` y `src/workspaces.js`.

Se relevaron las llamadas a `remove()`, las comprobaciones previas a los borrados, los vínculos por identificadores y las claves de `settings` consultadas o escritas. Es una auditoría estática del código disponible; no se ejecutó contra la base real del usuario ni se simularon operaciones en navegador.

## 2. Política de borrado observada

La función común `remove(storeName, key)` ejecuta `objectStore.delete(key)`. No conserva historial, no genera marca de baja y no notifica a otros módulos. Por lo tanto, los borrados actuales son físicos.

| Entidad / módulo | Comportamiento observado | Riesgo o consideración para sincronización |
|---|---|---|
| Clientes | Bloquea el borrado si detecta inmuebles, trabajos, listados de materiales o presupuestos asociados. Si no hay relaciones, elimina el registro. | La comprobación es una protección de interfaz, no una restricción referencial de IndexedDB. Un borrado remoto o importación debe validar relaciones también en servidor. |
| Inmuebles | Bloquea el borrado si encuentra trabajos, listados o presupuestos asociados. | Igual que clientes: no existe integridad referencial nativa entre almacenes. |
| Trabajos | Bloquea el borrado si hay listados o presupuestos asociados. Si se confirma, elimina cálculos DPMS, mediciones, protocolos SRT y finalmente el trabajo. | La cascada es secuencial y no transaccional entre todos los almacenes. Un fallo intermedio puede dejar un estado parcial. Debe convertirse en una operación atómica o recuperable antes de sincronizar. |
| Cálculos DPMS | Elimina individualmente el cálculo seleccionado. La interfaz confirma que no elimina el trabajo ni otros cálculos. | Requiere tombstone propio para replicar la baja. Revisar los registros de caída de tensión asociados, almacenados en `settings`. |
| Mediciones | Elimina individualmente el registro seleccionado. | Requiere tombstone propio. |
| Protocolos SRT | Elimina individualmente el protocolo seleccionado. | Requiere tombstone propio y política para adjuntos. |
| Instrumentos | Elimina el instrumento de la biblioteca; la interfaz indica que las mediciones anteriores conservan su identificación histórica. | Verificar si las mediciones guardan snapshot suficiente del instrumento y no dependen de resolver el instrumento eliminado. |
| Listados de materiales | Elimina el listado; el mensaje indica que no afecta presupuestos ni biblioteca. | Los presupuestos copian valores de materiales; confirmar que el listado es independiente y que no quedan referencias vivas obligatorias. |
| Presupuestos | Elimina el presupuesto seleccionado. | Requiere tombstone propio; conservar la independencia de los ítems copiados desde listados/materiales. |
| Materiales | Elimina materiales de biblioteca. La interfaz indica que los presupuestos guardados conservan sus valores. | Validar que ningún documento histórico necesite recuperar el registro de catálogo original. |
| Ítems personalizados de mano de obra | Elimina el ítem del catálogo; presupuestos guardados conservan sus datos. | Mismo criterio que materiales: el histórico debe ser autocontenido. |

### 2.1 Hallazgos específicos

- `deleteJobAndHistory()` obtiene los registros relacionados y elimina, en orden, DPMS, mediciones, protocolos SRT y trabajo. Cada `remove()` abre su propia transacción. No hay una transacción única que abarque los cinco almacenes.
- Si hay listados o presupuestos asociados al trabajo, el borrado se bloquea. El usuario debe reasignarlos o eliminarlos antes.
- Los documentos SRT pueden contener archivos como Data URL dentro del propio registro (`files.calibrationFile` y `files.sketchFile`). No existe un almacén independiente de archivos en la versión revisada.
- Los cálculos DPMS guardan datos complementarios de caída de tensión en claves de `settings` con patrón `voltage-drop:<jobId>`. La cascada de borrado del trabajo no elimina esas claves. Pueden quedar registros de configuración huérfanos.
- El borrado de cliente/inmueble se protege mediante comprobaciones de la interfaz. IndexedDB no define claves foráneas ni reglas `ON DELETE CASCADE`; las importaciones/restauraciones deben revalidar vínculos.
- El código permite borrar instrumentos, materiales y catálogos aunque existan referencias históricas. Esto puede ser correcto si los documentos conservan snapshots; debe verificarse con datos de prueba antes de fijar el contrato de sincronización.

## 3. Claves de `settings` identificadas

El almacén `settings` usa `key` como clave primaria y guarda valores heterogéneos bajo `value`. No es una entidad homogénea; antes de sincronizar debe distinguirse configuración de usuario, configuración de negocio y datos operativos.

| Clave / patrón | Uso observado | Clasificación propuesta |
|---|---|---|
| `identity` | Identidad profesional/comercial; datos del formulario de configuración y datos usados por documentos. | Identidad del espacio de trabajo/usuario. Preparar para sincronización, con snapshot institucional al emitir documentos. |
| `appearance` | Preferencias de apariencia/tema. | Preferencia local o sincronizable por usuario, no dato técnico del cliente. |
| `workspaces` | Oficios activos y oficio actual. | Configuración del usuario/espacio de trabajo. |
| `material-library-v5` | Marcador de inicialización/actualización del catálogo base de materiales. | Estado de instalación/migración local. No replicar como dato de negocio entre dispositivos sin diseño específico. |
| `voltage-drop:<jobId>` | Historial/datos guardados de caída de tensión asociados a un trabajo. | Dato operativo vinculado a trabajo. Debe salir de `settings` hacia entidad propia o tener metadatos y tombstone; incluir relación con job. |
| `labor_quote_sequence_<year>` | Contador de numeración anual de presupuestos. | Secuencia de negocio. No sincronizar como simple valor de cliente: requiere asignación central/estrategia anti-colisión para varios dispositivos. |

No se detectó en esta revisión otro literal/patrón de clave de `settings` usado desde los módulos inspeccionados. La búsqueda estática puede no detectar claves construidas indirectamente o código futuro.

## 4. Archivos y adjuntos

### Situación actual

- Los adjuntos de protocolos SRT se serializan como Data URL dentro del mismo registro del protocolo.
- No se identificó un almacén general `files` o `attachments` en IndexedDB v10.
- La identidad comercial actual no contiene todavía un logo persistido en la versión funcional inspeccionada; su incorporación futura debe seguir el diseño aprobado y no alterar documentos históricos ya emitidos.
- La exportación/importación de respaldo incluye los 13 almacenes conocidos, incluido `settings`; los adjuntos Data URL quedan incluidos dentro de los registros que los contienen.

### Política objetivo recomendada

1. Separar metadatos del archivo y contenido binario: `id`, `ownerType`, `ownerId`, `name`, `mimeType`, `size`, `createdAt`, `updatedAt`, `deletedAt`, `contentHash` y referencia al blob.
2. Mantener los archivos en almacenamiento local compatible con IndexedDB (por ejemplo, un almacén específico de blobs), evitando inflar registros operativos con cadenas Data URL.
3. Sincronizar metadatos y contenido como tareas coordinadas: no declarar un adjunto sincronizado hasta verificar hash y disponibilidad del contenido.
4. Aplicar bajas lógicas a adjuntos y retención suficiente para que otros dispositivos reciban la eliminación.
5. Mantener compatibilidad de lectura con los SRT históricos que todavía contienen Data URL. La migración debe ser gradual, reversible y nunca borrar el contenido original hasta verificar la copia nueva.
6. Definir límites de tamaño, tipos permitidos, tratamiento de imágenes/PDF y recuperación de cargas interrumpidas.

Esta política es una propuesta arquitectónica, no una implementación.

## 5. Escenarios de prueba necesarios

Las pruebas deben ejecutarse con una base ficticia o una copia de respaldo restaurable, nunca con la única base real.

1. Cliente con inmuebles y trabajos: el borrado debe bloquearse y conservar todos los registros.
2. Cliente con listado/presupuesto directo y sin inmueble/trabajo: el borrado debe bloquearse.
3. Inmueble con trabajo y documentos técnicos: el borrado debe bloquearse.
4. Trabajo con DPMS, mediciones y SRT: comprobar cascada completa, recuentos y ausencia de registros huérfanos.
5. Trabajo con listado o presupuesto: comprobar bloqueo y que no se borre ningún registro relacionado.
6. Simular fallo entre pasos de la cascada: documentar si queda estado parcial y validar mecanismo de recuperación.
7. Eliminar cálculo DPMS con historial de caída de tensión: comprobar la relación con `voltage-drop:<jobId>` y definir limpieza/retención.
8. Eliminar instrumento/material/ítem personalizado: abrir después los documentos históricos y comprobar que conservan la información necesaria.
9. Eliminar SRT con adjuntos: verificar recuperación del respaldo y eliminación íntegra del contenido.
10. Restaurar respaldo con relaciones inválidas deliberadas: el proceso debe detectar y reportar inconsistencias, no descartarlas silenciosamente.
11. Crear presupuestos en dos dispositivos sin conexión: comprobar que la numeración no colisiona al sincronizar.
12. Simular baja lógica en un dispositivo y edición antigua en otro: comprobar que el registro eliminado no reaparece.

## 6. Decisiones recomendadas antes de la sincronización

- No añadir todavía `deletedAt` de forma masiva a todos los registros: primero definir qué entidades son sincronizables y cómo se resuelven conflictos.
- Diseñar una operación de baja lógica común, con tombstones durables y política de retención; los borrados de relaciones deben ser coordinados.
- Convertir la cascada de eliminación de trabajo en una operación transaccional multi-store o en un proceso recuperable con estado explícito.
- Tratar `voltage-drop:<jobId>` como información operativa, no como una preferencia genérica; planificar su migración a una entidad propia sin perder historiales.
- Separar contadores de presupuestos del almacenamiento local antes de habilitar creación simultánea en varios dispositivos.
- Definir un modelo de archivos antes de sincronizar SRT y logo.
- Validar relaciones tanto en la interfaz como en la capa de persistencia/servidor; la interfaz no es una frontera de integridad suficiente.

## 7. Límites de esta auditoría

- No se ejecutó la aplicación en navegador ni se inspeccionó la IndexedDB real.
- No se probaron fallos de escritura, cierres inesperados, restauración ni concurrencia.
- No se certificó que todos los snapshots históricos sean autocontenidos; solo se identificaron los mensajes y estructuras observables en el código.
- La clasificación de `settings` es una propuesta basada en los usos encontrados, no una migración aprobada.
- No se implementó sincronización, login, tombstones, almacén de archivos ni cambios de esquema.

## 8. Resultado del Cambio 84

Se completó un análisis estático más profundo de bajas, relaciones, claves de `settings` y adjuntos. Se documentaron riesgos concretos y escenarios de prueba previos a la sincronización. La aplicación conserva exactamente su comportamiento funcional y su versión **v0.5.74**.
