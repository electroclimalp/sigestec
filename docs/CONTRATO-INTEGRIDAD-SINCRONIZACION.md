# SIGESTEC — Cambio 85
## Contrato de integridad y sincronización multidispositivo

**Base inspeccionada:** Cambio 84 · SIGESTEC v0.5.74 · IndexedDB v10  
**Naturaleza:** diseño arquitectónico/documental. No implementa login, servidor, sincronización, migraciones ni cambios funcionales.

## 1. Objetivo y límites

Definir reglas verificables para que una misma cuenta pueda utilizar SIGESTEC en más de un dispositivo, conservando el funcionamiento local sin conexión y evitando pérdidas, duplicados, relaciones cruzadas o resurrección de registros eliminados.

La sincronización inicial se limita a un único usuario y su espacio de trabajo personal. No incluye equipos, permisos por rol ni edición colaborativa multiusuario. El proveedor remoto y su tecnología quedan deliberadamente sin elegir: primero se fija el contrato independiente del proveedor.

## 2. Conceptos que no deben mezclarse

| Concepto | Función | Ubicación prevista |
|---|---|---|
| Cuenta | Autenticar al usuario | Servicio de autenticación remoto; nunca guardar contraseña en IndexedDB ni en respaldos |
| Workspace | Agrupar los datos de trabajo sincronizados | Identificador estable remoto, asociado a la cuenta |
| Dispositivo | Identificar una instalación y su cola/cursor | Estado local de sincronización |
| Entidad | Cliente, inmueble, trabajo, medición, presupuesto, etc. | IndexedDB local y réplica remota |
| Operación pendiente | Cambio local que todavía debe confirmarse en remoto | Outbox local durable |
| Tombstone | Baja lógica que debe propagarse | Entidad sincronizable y réplica remota |
| Archivo | Contenido binario asociado a una entidad | Almacén local de blobs y almacenamiento remoto de objetos |
| Preferencia local | Apariencia u opción propia de un dispositivo | IndexedDB local, fuera de la sincronización de negocio |

La identidad comercial (`settings/identity`) es información del workspace, no credencial de cuenta. `settings/appearance` es preferencia local. `settings/workspaces` requiere una decisión de producto: configuración de oficios compartida dentro del workspace, mientras que el último oficio seleccionado puede ser preferencia local por dispositivo.

## 3. Ámbito de sincronización

### 3.1 Entidades de negocio incluidas en el diseño

- `clients`
- `properties`
- `jobs`
- `dpms_calculations`
- `measurements`
- `instruments` (biblioteca del workspace; los snapshots históricos permanecen autónomos)
- `labor_regions`
- `labor_custom_items`
- `materials`
- `material_lists`
- `labor_quotes`
- `srt_protocols`
- `identity` y los datos de negocio extraídos de `settings`
- Historiales `voltage-drop:<jobId>`, que deben convertirse en entidad operativa identificable antes de sincronizarse

### 3.2 Datos que no se replican como entidades de negocio

- `appearance` y selección de tema: locales por dispositivo.
- `material-library-v5`: marcador técnico de inicialización/migración local.
- `labor_quote_sequence_<year>`: no replicar como contador local; sustituir por asignación segura de numeración en el servicio cuando haya conectividad. El trabajo offline debe poder crear un presupuesto provisional sin colisión.
- Tokens, contraseñas y secretos: nunca forman parte del workspace ni del backup.
- Estado de red, último intento y errores transitorios: estado local de sincronización.

El catálogo base distribuido por la aplicación debe tratarse como semilla versionada, separada de las altas y modificaciones propias del usuario. No se deben subir automáticamente las filas de catálogo estándar como si fueran datos creados por el usuario.

## 4. Identificadores y metadatos

### 4.1 Identificador estable

- Conservar el `id` de cada registro histórico; no regenerarlo al vincular una cuenta ni al subir datos.
- Las nuevas entidades deben usar identificadores globalmente únicos (UUID v4/UUID equivalente criptográficamente aleatorio).
- Los IDs deterministas de catálogo/semillas se mantienen dentro de su namespace y no se confunden con IDs de registros creados por usuarios.
- No usar fecha + aleatoriedad débil como garantía de unicidad entre dispositivos. Los generadores locales existentes deben reemplazarse gradualmente para nuevas altas, no mediante reescritura masiva de IDs antiguos.

### 4.2 Sobre de sincronización objetivo

Los metadatos deben estar separados conceptualmente del contenido funcional, aunque su representación física final puede ser campos del registro:

| Campo | Regla |
|---|---|
| `id` | ID estable existente |
| `workspaceId` | Workspace propietario; obligatorio para entidades sincronizadas tras vinculación |
| `createdAt` | ISO UTC si se conoce; para históricos desconocidos se deja ausente/null, sin inventar fecha |
| `updatedAt` | Marca local informativa; no se usa sola para decidir quién gana |
| `deletedAt` | Tombstone; ausente/null = activo |
| `syncRevision` | Revisión monotónica asignada/confirmada por servidor |
| `syncUpdatedAt` | Hora de confirmación del servidor, informativa |
| `schemaVersion` | Versión del formato de entidad/protocolo, no de IndexedDB |

No todos los registros históricos tendrán estos campos desde el comienzo. La incorporación debe ser progresiva, idempotente y compatible con los registros sin metadatos. `DB_VERSION` no se incrementa hasta que exista una migración concreta, probada sobre copias y con rollback definido.

## 5. Outbox: registro durable de cambios

Cada escritura sincronizable deberá producir una operación pendiente durable con un identificador único. La escritura del registro y la creación de la operación deben ocurrir en la misma transacción IndexedDB multi-store; si una no se confirma, ninguna debe quedar confirmada.

Sobre de operación propuesto:

- `operationId`: UUID único e idempotency key.
- `workspaceId`, `deviceId`.
- `entityType`, `entityId`.
- `operation`: `upsert` o `delete`.
- `baseRevision`: revisión remota conocida al editar; null en alta inicial.
- `payload` o snapshot necesario para aplicar el cambio; no incluir credenciales.
- `localSequence`: contador monotónico local para ordenar la cola del dispositivo.
- `createdAt`: hora local informativa.
- `status`: pendiente, en_proceso o error_reintentable; confirmadas se compactan/retiran según política.
- `attemptCount` y `lastErrorCode` acotado, sin datos sensibles.

Reglas:
1. Reintentar una operación con el mismo `operationId` no puede duplicar el efecto.
2. La cola no se elimina hasta recibir confirmación durable del servidor.
3. Los fallos de red no bloquean lecturas ni escrituras locales.
4. Las operaciones de una entidad se envían en orden causal local; el servidor rechaza una base de revisión obsoleta o devuelve conflicto.
5. No crear una operación por cada cambio visual de formulario: solo al confirmar una escritura persistida.
6. Las escrituras compuestas (por ejemplo, borrar trabajo e historial) se registran como una unidad lógica con sus efectos y dependencias, no como una secuencia parcialmente confirmada sin recuperación.

## 6. Reglas de conflicto

No se adopta «gana el reloj más reciente» como regla general. Los relojes de dispositivos pueden estar desfasados, ajustados o incorrectos.

### 6.1 Control de concurrencia

El servidor mantiene una revisión monotónica por entidad. Cada operación informa la `baseRevision` que el dispositivo leyó. Si coincide, se acepta y el servidor genera la siguiente revisión. Si no coincide, se devuelve el estado vigente y se inicia resolución de conflicto; no se sobrescribe silenciosamente.

### 6.2 Resolución

- Cambios en campos independientes: se puede hacer merge automático únicamente si el motor puede demostrar que no se modificó el mismo campo y que la combinación conserva invariantes.
- Cambios simultáneos en el mismo campo: conservar ambas versiones y solicitar resolución, sin descartar silenciosamente ninguna.
- Datos técnicos, cálculos, mediciones, presupuestos emitidos y protocolos: priorizar integridad e historial; no hacer merge campo a campo automático en la primera versión. Conservar snapshot en conflicto y permitir elegir versión o guardar una copia derivada.
- Entidades padre y relaciones: validar el workspace y la existencia del padre antes de aceptar. Nunca vincular automáticamente registros de distintos workspaces.
- Catálogos editables: pueden usar el mismo control de revisión; las semillas oficiales se actualizan por versión de aplicación, no mediante sobrescritura remota.

El conflicto debe quedar visible y recuperable. El usuario debe poder revisar la versión local y remota antes de resolver. La interfaz no debe mostrar «sincronizado» mientras haya conflictos pendientes.

## 7. Bajas lógicas y cascadas

- Una eliminación sincronizable crea un tombstone; no borra físicamente la entidad al primer clic.
- La baja conserva `entityId`, `workspaceId`, revisión, fecha de baja y referencia a la operación que la originó.
- Un dispositivo que reciba un tombstone oculta el registro en vistas normales, pero conserva lo necesario para sincronizar y restaurar desde backup durante la retención definida.
- Una edición antigua recibida después de un tombstone no resucita el registro automáticamente. Se informa conflicto de edición contra baja.
- La baja física solo puede ejecutarse cuando se cumplan conjuntamente: confirmación remota, propagación a todos los dispositivos activos conocidos o vencimiento de una política explícita de retención, y existencia de backup recuperable. La política para dispositivos perdidos/inactivos debe definirse en producto antes de activar purga.
- Las cascadas de trabajo deben ser operaciones lógicas coordinadas. La baja del trabajo y las bajas de DPMS/mediciones/SRT relacionadas deben poder confirmarse o recuperarse como conjunto.
- La política actual de bloqueo para cliente/inmueble con dependencias se mantiene como regla funcional; el servidor vuelve a validar las relaciones, no confía en la interfaz.
- Las claves `voltage-drop:<jobId>` no pueden quedar fuera de la cascada. Antes de sincronización deben migrarse a entidad propia relacionada con `jobId` y cada registro DPMS correspondiente.

## 8. Integridad relacional

Validaciones mínimas del servidor y de la capa de dominio:

- `properties.clientId` debe referir a un cliente del mismo workspace.
- `jobs.clientId` y `jobs.propertyId` deben ser coherentes; si hay inmueble, su `clientId` debe coincidir con el cliente del trabajo.
- `dpms_calculations.jobId`, `measurements.jobId` y `srt_protocols.jobId` deben referir a un trabajo del mismo workspace.
- `material_lists` y `labor_quotes` deben conservar coherencia entre `clientId`, `propertyId` y `jobId` cuando estén presentes.
- Los IDs referenciados deben ser estables; sincronizar padre antes que hijo o mantener hijos pendientes hasta resolver el padre.
- Restauraciones/importaciones se validan en lote y generan un informe de inconsistencias; no descartan silenciosamente ni reescriben vínculos.
- Las referencias históricas a instrumentos, materiales o mano de obra no deben depender de que siga existiendo la fila del catálogo. Los snapshots guardados en documentos se preservan.

## 9. Primera vinculación de una instalación local

Nunca mezclar automáticamente una base local con datos remotos ya existentes.

Flujo obligatorio:
1. Usuario inicia sesión.
2. Se detecta si el dispositivo contiene datos locales y si la cuenta ya tiene workspace remoto.
3. Se ofrece una decisión explícita: crear workspace remoto a partir de los datos locales, descargar el workspace remoto en una instalación vacía, o cancelar.
4. Si ambos lados tienen datos, no se fusionan automáticamente: generar backup local, mostrar resumen de cantidades y ofrecer un proceso de importación/fusión controlado en una etapa posterior.
5. Antes de la primera subida o reemplazo, crear y verificar un backup local exportable.
6. No borrar ni reemplazar datos locales hasta confirmar que la operación remota terminó y que puede leerse de vuelta.

## 10. Numeración de presupuestos

El contador `labor_quote_sequence_<year>` es local y no garantiza unicidad multidispositivo. La numeración definitiva debe reservarse en servidor mediante una operación atómica. Para modo offline:

- generar un identificador provisional único no confundible con número definitivo;
- conservar fecha, workspace y dispositivo de origen;
- al recuperar conectividad, solicitar numeración definitiva;
- si el documento ya fue compartido/emitido con número provisional, no renumerarlo silenciosamente: pedir confirmación y conservar trazabilidad.

La política de numeración visible (por ejemplo, prefijo por dispositivo o reserva de rangos) queda pendiente de decisión de producto; no se debe implementar un contador central sin definir el comportamiento offline.

## 11. Archivos y adjuntos

- Mantener lectura de Data URL históricas de SRT hasta migración verificada.
- Nuevo modelo: metadatos de archivo separados del blob, con `fileId`, `workspaceId`, `ownerType`, `ownerId`, nombre, MIME, tamaño, hash criptográfico, fechas y tombstone.
- El contenido binario vive en almacén local de blobs y almacenamiento de objetos remoto; los registros de negocio guardan referencias, no cadenas Base64 repetidas.
- Subida en dos fases: cargar/verificar blob por hash y luego confirmar la referencia de entidad. No marcar sincronizado si falta el blob.
- Descarga también verifica hash/tamaño antes de exponer el adjunto.
- Cargas interrumpidas son reintentables e idempotentes; limpiar temporales solo después de confirmar que no existe referencia válida.
- Definir límites de tamaño y MIME permitido, con validación real del contenido además de extensión. Rechazar SVG/HTML ejecutable como adjunto activo o servirlo como descarga segura.
- El logo corporativo se almacena como archivo de identidad, separado de `appearance.customPalette.logo`. Los documentos emitidos conservan snapshot de identidad/logo utilizado.

## 12. Seguridad y aislamiento

- Toda operación remota se autoriza en servidor por cuenta y workspace; el `workspaceId` enviado por cliente nunca se considera prueba de autorización.
- Cada consulta/lectura/escritura debe filtrar por workspace autorizado; las relaciones se validan dentro del mismo ámbito.
- Tokens de sesión con almacenamiento y renovación gestionados por el proveedor; nunca exportar tokens en backups.
- Validar esquema, tamaño, tipos y referencias en servidor; no confiar en validaciones de interfaz.
- Usar transporte HTTPS, controles de frecuencia y límites razonables de payload.
- Evitar insertar contenido remoto no confiable mediante `innerHTML`; renderizar texto con APIs seguras y escapar contenido en plantillas.
- Registrar auditoría técnica mínima de operación, actor/dispositivo, entidad, revisión y resultado, sin almacenar secretos ni datos innecesarios.
- El cliente local puede ser manipulado por quien controla el navegador; la integridad compartida debe depender de validaciones del servidor y backups, no de confiar en el código cliente.

## 13. Backup, restauración y recuperación

La sincronización no reemplaza el backup.

- Mantener exportación/importación manual actual como vía independiente.
- Antes de vinculación inicial, migración de esquema, importación masiva y purga de tombstones, crear backup.
- El backup incluye datos y adjuntos referenciados, pero excluye credenciales/tokens y estado efímero de sincronización.
- Incluir versión de formato, versión de aplicación, fecha de exportación y workspace cuando exista.
- Restaurar primero en modo de validación: revisar duplicados, relaciones, tipos, tamaños y hashes; luego confirmar la operación.
- Permitir restaurar sobre instalación vacía y recuperar registros borrados solo mediante flujo explícito, respetando tombstones y mostrando conflictos.
- Probar recuperación real en otra instalación antes de considerar el backup válido.

## 14. Estado de sincronización que verá el usuario

Estados mínimos: **Solo en este dispositivo**, **Pendiente**, **Sincronizando**, **Sincronizado**, **Necesita atención** (error/conflicto) y **Sin conexión**. Debe distinguirse «guardado localmente» de «confirmado en la nube». Los errores deben ofrecer reintentar y no bloquear el trabajo.

## 15. Secuencia de implementación futura

1. Resolver decisiones de producto pendientes: numeración offline, retención/purga, tratamiento de dos instalaciones con datos, política de archivos y proveedor remoto.
2. Construir pruebas de dominio y simulador de dos dispositivos con datos ficticios.
3. Diseñar backup/restore compatible con metadatos y blobs, sin tocar datos reales.
4. Implementar capa local de metadatos y outbox en una migración incremental, primero con sincronización desactivada.
5. Validar tombstones, cascadas, conflictos, importación y recuperación.
6. Elegir/provisionar autenticación y backend; aplicar reglas de aislamiento por workspace.
7. Activar sincronización piloto con workspace de prueba y dos dispositivos.
8. Habilitar vinculación de datos reales solo después de backup verificado y pruebas de ida/vuelta.

## 16. Decisiones todavía abiertas (no asumir)

- Proveedor de autenticación/backend y almacenamiento de blobs.
- Política final de numeración de presupuestos offline.
- Retención de tombstones y qué ocurre con dispositivos que permanecen meses sin conectarse.
- Si `workspaces` completo es compartido o si `currentTrade` queda local por dispositivo.
- Límites concretos de tamaño/MIME para adjuntos.
- Experiencia de resolución de conflictos y restauración de documentos emitidos.

Estas decisiones deben resolverse antes de implementar la sincronización, pero no impiden avanzar con prototipos aislados y pruebas automatizadas.

## 17. Criterios de aceptación previos a activar sincronización

- Repetir una operación no crea duplicados.
- Dos dispositivos pueden editar entidades distintas sin bloquearse.
- Dos ediciones concurrentes del mismo dato producen conflicto recuperable, sin pérdida silenciosa.
- Una baja se propaga y una edición antigua no resucita el registro.
- No se aceptan relaciones entre workspaces diferentes ni relaciones rotas.
- Una cascada interrumpida se recupera sin estado parcial invisible.
- Un adjunto solo se marca sincronizado después de validar hash y contenido.
- La primera vinculación no mezcla datos locales/remotos sin consentimiento.
- Backup restaurado en otra instalación conserva cantidades, relaciones, adjuntos y precisión numérica.
- La app sigue permitiendo trabajar sin red y distingue estado local del estado remoto.
- Las reglas de autorización se verifican en servidor, no solo en interfaz.

## 18. Resultado del Cambio 85

Se define un contrato de arquitectura para IDs, metadatos, outbox, revisiones, conflictos, tombstones, relaciones, numeración, archivos, seguridad, backups y primera vinculación. Es un diseño, no una implementación: la aplicación sigue en **v0.5.74**, IndexedDB continúa en versión 10 y no se modifican datos ni código ejecutable.
