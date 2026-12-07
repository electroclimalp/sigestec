# SIGESTEC — Arquitectura evolutiva para identidad, informes y sincronización

**Base inspeccionada:** SIGESTEC v0.5.74 — Cambio 80  
**Estado de este documento:** diseño previo a implementación  
**Objetivo:** evitar que la carga de identidad corporativa, el motor de informes y la sincronización multidispositivo generen estructuras incompatibles o retrabajo.

## 1. Principio rector

SIGESTEC conservará una arquitectura **local-first**: IndexedDB seguirá siendo la base operativa y la aplicación deberá continuar funcionando sin conexión. La cuenta permitirá vincular y sincronizar los datos del mismo usuario entre sus dispositivos. La nube será una capa de sincronización, no un requisito para abrir o utilizar los módulos locales.

No se implementará un backend ni se migrarán datos en esta etapa de diseño.

## 2. Hallazgos verificados en Cambio 80

### 2.1 Persistencia

- La base se llama `gestion-tecnica` y está en `DB_VERSION = 10` (`src/db.js`).
- Los almacenes actuales son: `clients`, `properties`, `jobs`, `settings`, `dpms_calculations`, `measurements`, `instruments`, `labor_regions`, `labor_custom_items`, `materials`, `material_lists`, `labor_quotes` y `srt_protocols`.
- Los almacenes operativos utilizan `id` como clave primaria; `settings` utiliza `key`.
- `db.js` no aplica normalizaciones ni reescrituras globales al abrir la base. Esta conducta debe preservarse.
- Los respaldos manuales/automáticos incluyen los almacenes actuales y se exportan como JSON. La importación incorpora registros y reemplaza los que tengan la misma clave.

### 2.2 Identidad y apariencia

- `settings/identity` ya contiene los datos básicos del profesional/empresa: nombre o razón social, nombre comercial, identificación fiscal, teléfono, email y domicilio.
- El primer inicio crea esa identidad local y la configuración permite editarla.
- `settings/appearance` guarda las preferencias visuales y la paleta personalizada.
- La imagen que se usa para extraer la paleta se conserva en `appearance.customPalette.logo`. No debe asumirse que ese dato es el logo corporativo definitivo.
- `src/dpms.js` y `src/srt.js` ya consultan `settings/identity` para completar datos de documentos. El motor futuro debe consumir una fuente común de identidad, no duplicar su propia configuración.

### 2.3 Identificadores, fechas y borrados

- Hay distintos generadores de ID: `crypto.randomUUID()` y generadores locales basados en fecha/aleatoriedad, además de IDs deterministas para elementos de biblioteca.
- Los registros no comparten todavía un contrato uniforme de `createdAt` y `updatedAt`.
- Los módulos realizan eliminaciones físicas mediante `remove()`/`delete()`; no existe una marca común de eliminación lógica.
- No se observa un `userId` o `workspaceId` común en todos los registros operativos.
- Los vínculos funcionales existentes (`clientId`, `propertyId`, `jobId`, `tradeId`, etc.) deben preservarse; no se deben regenerar claves ni reconstruir relaciones durante la preparación para sincronización.

## 3. Modelo objetivo

### 3.1 Cuenta, espacio local e identidad comercial son conceptos distintos

- **Cuenta:** identidad de autenticación del usuario en el servicio remoto. Nunca guardar contraseñas en IndexedDB ni en respaldos.
- **Espacio de trabajo:** contenedor lógico de los datos operativos de SIGESTEC que se sincronizan entre los dispositivos de una misma cuenta.
- **Identidad comercial:** datos que el usuario muestra en la aplicación y en los documentos (razón social/nombre, nombre comercial, CUIT/DNI, contacto, domicilio y logo).
- **Preferencias locales:** apariencia, densidad, tamaño de texto y otras opciones que pueden pertenecer a un dispositivo y no necesitan replicarse.

La primera versión de sincronización será individual: una cuenta personal sincroniza su espacio de trabajo entre dispositivos. No se incorporan ahora organizaciones multiusuario, roles ni equipos.

### 3.2 Metadatos de sincronización por registro

Diseñar un contrato común, aplicado progresivamente y sin alterar los IDs históricos:

- `id`: identificador estable existente; se conserva.
- `createdAt`: fecha de creación, cuando pueda determinarse; no inventar fechas históricas.
- `updatedAt`: fecha de última modificación local, agregada/actualizada en cada operación de escritura.
- `deletedAt`: fecha de eliminación lógica; `null` o ausente significa activo.
- `syncVersion` o equivalente: versión/revisión del registro, si el protocolo remoto lo requiere.
- `workspaceId`: ámbito lógico al que pertenece el registro, una vez que exista un espacio de trabajo vinculado.

La estrategia exacta de revisión/conflictos y el formato remoto se definirán antes de conectar el proveedor de nube. No usar la hora del dispositivo como única garantía de orden causal.

### 3.3 Metadatos centrales

Separar conceptualmente:

- datos de cuenta/autenticación (remotos y mínimos localmente);
- configuración del espacio de trabajo;
- identidad comercial;
- preferencias de interfaz por dispositivo;
- estado técnico de sincronización (última sincronización, cursor/revisión remota, errores y cola pendiente).

No mezclar credenciales ni estado efímero de sincronización dentro de `settings/identity` o `settings/appearance`.

## 4. Reglas de sincronización que deben quedar resueltas

1. **Local-first:** lectura y escritura locales no deben esperar a la red.
2. **Cola de cambios:** cada alta, modificación o eliminación genera una operación pendiente durable.
3. **Idempotencia:** repetir una operación no debe duplicar registros.
4. **Conflictos:** definir resolución por tipo de dato; no sobrescribir silenciosamente datos más recientes ni asumir que el reloj del dispositivo es infalible.
5. **Borrados:** usar tombstones (`deletedAt`) para propagar eliminaciones y permitir su recolección segura posterior.
6. **Relaciones:** sincronizar preservando IDs y relaciones; validar que los registros referenciados pertenezcan al mismo espacio de trabajo.
7. **Primera vinculación:** al iniciar sesión por primera vez desde una instalación con datos locales, ofrecer vincular/subir ese espacio local; nunca mezclarlo automáticamente con datos remotos existentes sin una decisión explícita y una copia de seguridad.
8. **Recuperación:** conservar exportación/importación de respaldo como mecanismo independiente de la sincronización.
9. **Offline y reintentos:** fallas de red no deben bloquear la aplicación; reintentos controlados y estado visible.
10. **Seguridad:** credenciales gestionadas por el proveedor de autenticación; reglas de acceso remotas limitadas al usuario/espacio autorizado.

## 5. Identidad y logo

La identidad comercial será una entidad lógica única, consultada por la interfaz y por los documentos.

- Mantener compatibilidad de lectura con `settings/identity`.
- Incorporar el logo corporativo como propiedad independiente de la imagen guardada para analizar la paleta.
- Mantener la paleta y preferencias visuales en `settings/appearance`.
- Definir antes de implementarlo cómo se almacenará el archivo (formato normalizado, límites, MIME, tamaño y estrategia de transferencia). El diseño debe permitir que el mismo recurso sea sincronizable sin incluir grandes cadenas Base64 repetidas en cada informe.
- La identidad comercial deberá poder asociarse al espacio de trabajo y viajar con la sincronización.

## 6. Motor de informes

- Consumirá la identidad comercial desde un servicio/función común, no desde campos duplicados en cada módulo.
- Al emitir un documento, conservará una **instantánea** de los datos institucionales usados (incluido logo/referencia de archivo), además de los datos técnicos y comerciales del documento.
- Una modificación posterior de la identidad no cambiará documentos ya emitidos.
- Las plantillas de DPMS, SRT y futuras se integrarán progresivamente al motor común, preservando su contenido técnico y comportamiento actual.

## 7. Ayuda integrada, tutorial inicial y preguntas frecuentes

SIGESTEC incorporará un centro de ayuda propio. No será una pantalla de bienvenida descartable: deberá servir tanto para orientar al usuario nuevo como para consultar funciones concretas durante el uso cotidiano.

### 7.1 Primera apertura

- Mostrar una introducción guiada una sola vez por instalación/espacio local, después de completar la configuración inicial de identidad.
- Explicar en lenguaje sencillo qué es SIGESTEC, para quién está pensado y qué problemas resuelve.
- Recorrer las áreas disponibles y explicar qué se puede hacer en cada una, sin presentar como disponibles funciones que todavía estén en desarrollo.
- Explicar cómo se relacionan clientes, inmuebles, trabajos, presupuestos, materiales, mediciones e informes, según las vinculaciones realmente implementadas.
- Permitir avanzar, volver, omitir y finalizar; no bloquear el uso normal de la aplicación.
- Ofrecer volver a ejecutar el recorrido desde el centro de ayuda.

### 7.2 Centro de ayuda permanente

- Incorporar un acceso visible y estable a «Ayuda» desde la navegación principal o el menú general.
- Incluir secciones: «Qué es SIGESTEC», «Primeros pasos», «Cómo funciona cada módulo», «Preguntas frecuentes» e «Instalar SIGESTEC».
- Mantener el contenido versionado junto con la aplicación para que también esté disponible sin conexión.
- Diferenciar claramente las funciones disponibles, las que requieren configuración y las que están previstas para futuras etapas.
- FAQ inicial: dónde se guardan los datos, cómo hacer/restaurar respaldos, cómo funciona el modo sin conexión, cómo cambiar de oficio, cómo se vinculan clientes/inmuebles/trabajos, cómo actualizar la aplicación y qué hacer si no carga. Las respuestas deberán coincidir con el comportamiento real del código.

### 7.3 Guía de instalación web/PWA

- Incluir instrucciones ilustradas o paso a paso para instalar la versión web en Windows mediante navegadores compatibles y en Android mediante Chrome.
- Explicar que la instalación PWA crea un acceso/aplicación instalable basada en la versión web; no equivale a descargar un APK ni a instalar una app desde Play Store.
- Explicar requisitos básicos: abrir la dirección publicada, conexión inicial, opción «Instalar» o «Agregar a pantalla de inicio» cuando el navegador la ofrezca y permisos de instalación.
- Añadir una sección de solución de problemas: no aparece instalar, la aplicación abre en el navegador, no actualiza o no funciona sin conexión.
- Mantener esta guía actualizada con la URL de publicación vigente y las capacidades comprobadas de la PWA.

### 7.4 Criterios de aceptación

- La introducción aparece en el primer uso y no vuelve a interrumpir al usuario en aperturas posteriores.
- El usuario puede volver a abrir el tutorial desde Ayuda.
- Ayuda y FAQ funcionan offline y se adaptan a escritorio y móvil.
- Ninguna explicación promete sincronización, login, funciones de oficio o capacidades Android que aún no estén implementadas.
- La guía de instalación distingue PWA web de futura aplicación Android nativa/Play Store.

## 8. Secuencia de implementación aprobada

### Fase 1 — Preparación de arquitectura (ahora)

- Completar inventario de almacenes, modelos y operaciones de escritura/borrado.
- Definir contrato de metadatos, alcance de datos sincronizables y separación entre datos de cuenta, espacio, identidad y preferencias locales.
- Definir migraciones aditivas y reversibles, con respaldo previo y pruebas de compatibilidad.
- No conectar nube ni cambiar todavía el esquema productivo.

### Fase 2 — Identidad comercial y logo

- Evolucionar `settings/identity` de forma compatible.
- Incorporar logo empresarial separado de la imagen de extracción cromática.
- Vista previa, reemplazo y eliminación.
- Preparar el archivo para sincronización futura sin implementar aún el servicio remoto.

### Fase 3 — Motor de informes

- Crear servicio común de identidad/documentos.
- Incorporar instantáneas históricas.
- Integrar plantillas existentes sin reconstruir sus cálculos ni formularios.

### Fase 4 — Ayuda integrada y experiencia de incorporación
- Implementar tutorial de primera apertura, centro de ayuda permanente, FAQ y guía de instalación PWA.
- Validar cada explicación contra las funciones efectivamente disponibles en esa versión.
- Mantener contenidos accesibles sin conexión y desde móvil.

### Fase 5 — Login y sincronización real

- Autenticación y recuperación de cuenta.
- Vinculación segura del espacio local existente.
- Sincronización incremental, cola offline, conflictos, tombstones y archivos.
- Pruebas de dos dispositivos, reconexión, duplicados, restauración y pérdida de sesión.

## 9. Condiciones para modificar IndexedDB

No se incrementará `DB_VERSION` ni se agregarán campos masivamente hasta completar el inventario de cada almacén y sus flujos de escritura. Toda migración deberá:

- ser aditiva y no destructiva;
- conservar claves primarias y relaciones existentes;
- poder ejecutarse más de una vez sin duplicar ni corromper datos;
- contar con pruebas sobre una copia de una base real de Cambio 80;
- validar exportación y restauración antes y después;
- incluir un procedimiento de recuperación.

## 10. Riesgos identificados que requieren tratamiento

- Registros históricos sin `updatedAt` uniforme.
- Generadores de ID heterogéneos y elementos de catálogo con IDs deterministas.
- Borrado físico actual sin registro replicable.
- Datos globales y preferencias mezclados en el almacén `settings`.
- Archivos adjuntos embebidos como Data URL en algunos protocolos.
- Importación de respaldos que reemplaza por clave, mecanismo que no resuelve conflictos multi-dispositivo.
- Dependencia de timestamps locales si se los utiliza sin una revisión/versión adicional.

## 10. Criterio de aceptación

La arquitectura estará lista para pasar a la implementación del logo cuando exista un mapa completo de los almacenes y operaciones, un contrato de metadatos aprobado técnicamente, una estrategia de archivos y una estrategia de migración compatible con los datos de Cambio 80. Hasta entonces, el código funcional permanece intacto.


## 11. Compatibilidad futura con Android

La aplicación actual ya declara un manifiesto PWA y un Service Worker. Esto permite evaluar su instalación como aplicación web progresiva en Android, pero no significa que exista todavía una aplicación Android publicada ni que se haya validado su comportamiento en todos los dispositivos.

Criterios para preservar desde ahora:
- Interfaz adaptable a pantallas táctiles y tamaños móviles.
- Persistencia local y funcionamiento offline sin depender de servicios remotos.
- Gestión explícita de archivos, permisos y almacenamiento; no asumir que las APIs del navegador de escritorio se comportan igual en Android.
- Respaldos exportables y restaurables antes de cualquier migración.
- Separación del núcleo funcional respecto de APIs específicas del navegador, para facilitar una eventual envoltura con Capacitor/TWA u otra alternativa evaluada técnicamente.
- Antes de elegir tecnología final, realizar una prueba de concepto Android con datos de prueba y validar instalación, actualización, almacenamiento, archivos, impresión/PDF, cámara y sincronización.

La decisión de empaquetado Android se tomará cuando la versión web esté funcionalmente estabilizada. No se mantendrán dos implementaciones independientes del negocio.


## 12. Inventario detallado de persistencia — Cambio 83

El detalle de almacenes, relaciones, escrituras, eliminaciones, metadatos y verificaciones pendientes se mantiene en `INVENTARIO-PERSISTENCIA-RELACIONES.md`. Ese documento complementa este diseño y distingue hallazgos estáticos de pruebas dinámicas aún no realizadas.


## Cambio 84 — Bajas, configuración y adjuntos

Ver `ANALISIS-BAJAS-SETTINGS-ARCHIVOS.md`. La revisión estática identificó borrados físicos, cascada de trabajo no atómica, claves operativas dentro de `settings`, secuencias anuales de presupuestos y adjuntos SRT como Data URL. No se habilita sincronización ni se modifica IndexedDB. Antes de avanzar se requiere validar escenarios con una base ficticia o copia restaurable y definir tombstones, archivos y numeración sin colisiones.


## 10. Contrato de integridad y sincronización — Cambio 85

El diseño detallado y sus criterios de aceptación se documentan en `CONTRATO-INTEGRIDAD-SINCRONIZACION.md`. Allí se fijan los conceptos de cuenta/workspace/dispositivo, alcance sincronizable, IDs, metadatos, outbox transaccional, revisiones, conflictos, tombstones, validación relacional, primera vinculación, numeración offline, archivos, seguridad y recuperación.

**Estado:** diseño previo a implementación. No se eligió proveedor, no se agregó backend, no se modificó IndexedDB v10 y no se activó sincronización. Las decisiones abiertas y los criterios de aceptación del contrato deben resolverse antes de habilitar datos reales.


## Cambio 92 — Motor documental

Se completó la auditoría de generación de documentos y se definió una arquitectura por capas con snapshot institucional y plantillas especializadas. La especificación está en `CAMBIO-92-AUDITORIA-MOTOR-DOCUMENTAL.md`. Esta entrega no modifica código ejecutable ni IndexedDB; la implementación se realizará progresivamente.


## Cambio 93 — Núcleo documental inicial

Se incorpora `src/document-engine.js` como capa compartida de snapshot de identidad, marca institucional y pie de emisión, integrada inicialmente en el paquete conjunto de documentación técnica. La persistencia histórica del snapshot queda pendiente: esta etapa no crea stores ni modifica IndexedDB. También se corrige la selección de oficios para que Electricidad no esté bloqueada y la normalización no la reactive cuando exista una lista vacía explícita.


## Cambio 94 — Integración de presupuestos y materiales

Se integra el motor documental compartido en las salidas imprimibles de presupuestos y listados de materiales. Las plantillas conservan sus campos, importes, totales, cantidades y observaciones; la identidad institucional se captura al iniciar cada impresión y se presenta mediante marca, logo opcional y pie común. No se modifica IndexedDB ni se crea historial de emisiones. La biblioteca documental central todavía requiere una etapa posterior para incorporar estos tipos con asociaciones opcionales y selección múltiple.


## Cambio 96 — Sistema unificado de impresión

Se incorpora un configurador común de impresión para presupuestos, listados de materiales, documentación técnica, DPMS y protocolo SRT. Permite elegir tamaño A4/A5/Carta/Legal/Oficio, orientación vertical u horizontal y márgenes estrechos/normales/amplios/extra amplios. La configuración es temporal y no modifica IndexedDB. Se conserva la estructura de tres hojas del protocolo SRT. La vista de impresión reemplaza la URL about:blank por la URL de la aplicación; para quitar por completo los encabezados y pies automáticos de Chrome, el usuario debe desactivar esa opción en el diálogo de impresión.


## Cambio 97 — Vínculos directos de mediciones (v0.5.85)

Las mediciones pueden vincularse directamente a `clientId` y `propertyId`; `jobId` queda como relación opcional. No se agregan stores ni índices ni se modifica DB_VERSION 10. Los informes resuelven primero las relaciones directas y conservan fallback a través de `jobId` para registros históricos. Las fichas de cliente e inmueble contabilizan mediciones directas y evitan eliminar entidades referenciadas.


## Cambio 98 — Exportación integral e impresión (v0.5.86)

Se agregan acciones de exportación de legajo completo desde trabajo, cliente e inmueble. El recolector reúne registros técnicos, presupuestos y listados de materiales mediante relaciones directas o heredadas por trabajo. La exportación no modifica registros ni exige crear asociaciones nuevas. En informes técnicos, los datos de identificación del profesional/empresa se ubican en el encabezado y el sector inferior se reserva para firma y fecha. La ventana de impresión se abre con una URL del mismo origen para evitar `about:blank` en los encabezados automáticos. IndexedDB permanece en versión 10.


## Cambio 99 — Historial documental y biblioteca integral
IndexedDB v11 agrega `document_archives` para conservar copias HTML de emisión separadas de los registros operativos. La biblioteca central agrega presupuestos, listados y copias históricas. No hay backfill automático de documentos anteriores.


## Cambio 100 — Centro de ayuda y recorrido inicial (v0.5.88)
Se incorpora un centro de ayuda integrado con guías, FAQ buscables y recorrido inicial opcional/repetible. El estado de finalización se guarda como una clave independiente en `settings`, sin migración de IndexedDB. Los contenidos se precargan para consulta offline. La ayuda aclara que la sincronización y la publicación en Play Store no están disponibles.


## Cambio 101 — Generador de esquemas unifilares (v0.5.89)

Se incorpora en Operaciones técnicas → Electricidad como opción independiente, al mismo nivel que DPMS y Mediciones e inspecciones. El módulo parte de un cálculo DPMS guardado y recupera sus circuitos, cargas, trabajo e inmueble. Una capa complementaria permite cargar alimentación TP–TS, protecciones generales y diferenciales, distribución individual de circuitos, secciones, símbolos/cargas personalizadas y datos de PAT.

La configuración se persiste en el nuevo almacén IndexedDB `unifilar_configs` (DB_VERSION 12), creado de forma aditiva. La validación bloquea la generación mientras falte cualquier campo obligatorio de alimentación, circuito o PAT; las advertencias se muestran separadas de los errores. El generador produce SVG vectorial y ofrece impresión/guardado como PDF desde el navegador. El almacén nuevo se incluye en los respaldos y las copias antiguas siguen siendo restaurables.

Alcance: esta primera versión implementa el flujo de carga, validación y generación vectorial. La simbología incluye luminaria, tomacorriente, motor, resistencia, bomba, climatización y carga genérica; los datos y símbolos personalizados se pueden incorporar por circuito. El esquema generado requiere revisión profesional y no sustituye verificaciones de coordinación, cortocircuito, ampacidad ni cumplimiento normativo.


## Cambio 102 — Vinculación DPMS–alimentador–unifilar (v0.5.90)

El generador unifilar ahora consulta el registro `settings` con clave `voltage-drop:<jobId>` y selecciona exclusivamente el cálculo TP–TS cuyo `result.dpms.recordId` coincide con el DPMS elegido. Completa protección de referencia, sección del material elegido, longitud y tipo de tendido, sin sobrescribir valores manuales ya guardados. La selección de cobre/aluminio actualiza la sección correspondiente. No requiere migración de IndexedDB.


## Actualización — Cambio 103 (v0.5.91)

- Seguridad y respaldo: formato de respaldo v2 con SHA-256, validación previa, compatibilidad de lectura v1, descarga preventiva antes de restaurar y revisión local básica de integridad.
- IndexedDB permanece en v12; no se realiza migración ni reescritura de registros.
- El control de acceso multiusuario queda reservado para una arquitectura con autenticación y autorización del lado servidor; no se simula seguridad con un PIN local.
- Pendiente: pruebas dinámicas de restauración en navegador sobre una copia de base de datos, prueba de fallos de descarga, ampliación de integridad referencial y diseño de recuperación completa.
- Próxima fase: especificación de sincronización multi-dispositivo y roles, sin implementarla hasta cerrar las pruebas de respaldo.

## Cambio 104 · v0.5.92 — Preparación Supabase
Se elige Supabase como proveedor objetivo. Se agregan almacenes locales reservados para estado/dispositivo/cola/conflictos, identificador persistente de dispositivo, panel informativo y migración SQL inicial con RLS. No se habilita sincronización remota ni login. La outbox aún no está conectada a todos los flujos CRUD; la siguiente fase debe hacerlo antes de transferir datos reales.

## Cambio 106 · v0.5.94 — Configuración y verificación inicial de Supabase
Se incorpora la configuración local de URL y clave pública del proyecto, validación de URL/HTTPS y una comprobación explícita del endpoint de salud de Supabase Auth. Esta operación no autentica usuarios, no crea workspaces ni transmite datos de negocio. La sincronización continúa desactivada; IndexedDB permanece en v13. Próximo paso: implementar Supabase Auth con sesión segura y pruebas de acceso.
