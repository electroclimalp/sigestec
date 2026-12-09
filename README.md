# SIGESTEC — Cambio 108 (parte 5) · v0.6.0

Unifilar de instalación real (motor 1.1.0):
- Propuesta de distribución desde el DPMS, con ID por cantidad de térmicas y cargas inductivas repartidas.
- Dividir y renombrar circuitos.
- Transferencia red/grupo con grupo electrógeno y su ITM.
- Protector de tensión, DPS, seccionador, bornera y barras explícitas, en el orden real del TP y del TS.

Detalle: docs/CAMBIO-108-PARTE-5-INSTALACION-REAL.md.

# SIGESTEC — Cambio 108 (parte 4) · v0.5.99

Unifilar con tableros editables: diferenciales sin límite (In e IΔn separados, polos, tipo, temporización y circuitos),
diferencial del TP opcional con advertencias de coordinación, ITM principal del TS opcional, ITM con polos/curva/kA,
aviso de DPMS modificado. Detalle: docs/CAMBIO-108-PARTE-4-TABLEROS-UNIFILAR.md.

# SIGESTEC — Cambio 108 (parte 3) · v0.5.98

Documentos: abrir y salir ya no crea copias idénticas en el historial; cualquier documento se puede eliminar (uno, varios
o "Quitar copias repetidas"). Unifilar: borradores con Guardar y continuar, Salir sin guardar, Eliminar y Eliminar
definitivamente, con respaldo automático. Detalle: docs/CAMBIO-108-PARTE-3-DOCUMENTOS-BORRADORES.md.

# SIGESTEC — Cambio 108 (parte 2) · v0.5.97

Papelera conectada en todos los módulos: mediciones, protocolos SRT, instrumentos, presupuestos, listados de materiales,
ítems personalizados, materiales, cálculos DPMS, dimensionamientos TP–TS y esquemas unifilares. Entrada "Papelera" en el menú
principal; cada elemento muestra su módulo de origen y sus relaciones. Sin cambios en IndexedDB (DB_VERSION 14).
Detalle y pruebas: docs/CAMBIO-108-PAPELERA-PARTE-2.md.

# SIGESTEC — Cambio 107 · v0.5.95

## Integración inicial del motor de esquemas unifilares v1.0.0
- Se incorpora el motor gráfico independiente `src/unifilar-engine.js`, proveniente del paquete de motor v1.0.0.
- El adaptador construye un modelo desde DPMS, trabajo, cliente, inmueble, datos complementarios y alimentador TP–TS.
- Recupera la medición PAT más reciente asociada al trabajo (estado completado u observado), usando `technical.earthResistance` y `date`; no utiliza registros en borrador ni inventa valores.
- Guarda el modelo generado dentro del registro existente `unifilar_configs`, sin cambiar la versión de IndexedDB ni modificar `dpms_calculations`.
- El motor clasifica el esquema como preliminar, pendiente de verificación o validado; esta integración nunca marca automáticamente un esquema como validado.
- La salida permite vista previa, descarga SVG e impresión/Guardar PDF desde el navegador.

### Limitaciones de esta integración
- No se ha probado aún con la base IndexedDB real de Juan ni con el trabajo histórico de PAT medida.
- La asignación de diferenciales se toma de los campos actuales de la pantalla; los diferenciales dedicados y varios ID con características distintas requieren ampliación del editor.
- Curvas, polos, poder de ruptura, fases por circuito y secciones/calibres no se infieren: si faltan, el motor los deja como pendientes/errores.
- La simbología continúa siendo IEC simplificada, pendiente de contraste formal con IRAM 4504.
- La impresión PDF y el archivado en Documentación no se han validado en navegador real; la integración inicial solo conserva la impresión del SVG mediante la función del navegador.

---

# SIGESTEC — Cambio 106 · v0.5.94

## Configuración y verificación inicial de Supabase

Se incorpora en Configuración la carga local de la URL del proyecto y su clave pública (anon/publishable), con validación de formato y una comprobación de disponibilidad del endpoint de salud de Auth. La configuración se guarda en `sync_state`; no se incorpora al respaldo de negocio. La prueba solo confirma que el servicio responde y acepta la clave pública. No implementa login, no crea workspaces, no transmite registros y no habilita sincronización. No se modifica IndexedDB (permanece en v13) ni se alteran los módulos de negocio.

Ver `docs/CAMBIO-106-CONEXION-SUPABASE.md`.

---

# SIGESTEC — Cambio 105 · v0.5.93

## Seguridad y respaldo · primera etapa

Se fortalece el respaldo local con formato v2, manifiesto SHA-256, conteo de registros y verificación previa a la restauración. Se conserva la lectura de respaldos v1 anteriores. La restauración valida estructura, claves e identificadores duplicados antes de escribir y descarga primero una copia preventiva del estado actual. Se incorpora una revisión local de almacenes, duplicados y algunas relaciones principales. No se cambia IndexedDB (permanece en v12) ni se implementa autenticación: la aplicación sigue siendo local-first y sin control de acceso por usuario.

Ver `docs/CAMBIO-103-SEGURIDAD-RESPALDO.md`.

# SIGESTEC — Cambio 102 · v0.5.90

Se incorpora un centro de ayuda integrado con guías de uso, preguntas frecuentes con búsqueda y un recorrido inicial de cinco pasos. El recorrido aparece una sola vez por instalación/perfil local después de completar la identidad, puede omitirse y repetirse desde Ayuda. El contenido se incluye en la precarga offline. No se modifica IndexedDB ni se alteran los registros existentes.

Ver `docs/CAMBIO-100-AYUDA-TUTORIALES.md`.

---

# SIGESTEC — Cambio 97 · v0.5.85

Se corrige la vinculación de mediciones y ensayos: cada registro queda asociado directamente a un cliente y un inmueble, mientras que el vínculo con un trabajo pasa a ser opcional. Los formularios permiten editar esas asociaciones, las fichas de cliente e inmueble reconocen los registros vinculados y los PDF resuelven los datos desde las relaciones directas. Se conserva la compatibilidad con mediciones históricas asociadas únicamente mediante trabajo.

Ver `docs/CAMBIO-95-LIMPIEZA-PDF.md`.

---

# SIGESTEC — Cambio 94 · v0.5.82

Se extiende el núcleo documental común a presupuestos y listados de materiales. Ambos documentos capturan la identidad institucional al iniciar la impresión, incorporan el logotipo cuando existe y comparten estilos y pie de emisión. Se conservan los contenidos, cálculos y tablas propios de cada plantilla.

Ver `docs/CAMBIO-94-INTEGRACION-PRESUPUESTOS-MATERIALES.md`.

---

# SIGESTEC — Cambio 93 · v0.5.81

Se incorpora el núcleo documental inicial y se corrige la selección de oficios. Ver `docs/CAMBIO-93-NUCLEO-DOCUMENTAL-OFICIOS.md`.

---

# SIGESTEC — Cambio 90 · v0.5.79

Corrección de navegación contextual y cabecera responsive. Ver `docs/CAMBIO-90-NAVEGACION-RESPONSIVE.md`.

## Documentación de evolución

- `docs/CAMBIO-92-AUDITORIA-MOTOR-DOCUMENTAL.md` — auditoría del sistema de documentos y especificación del motor común (sin cambios funcionales).


## Cambio 93 — Núcleo documental y selección de oficios

- Se incorpora un núcleo compartido para snapshot de identidad, marca institucional y pie de emisión en el paquete documental técnico.
- La identidad utilizada en cada generación se copia a un snapshot de esquema 1; todavía no se persiste como historial inmutable en IndexedDB.
- Electricidad deja de estar bloqueada en Configuración y puede desactivarse cuando permanece al menos otro oficio activo.
- La normalización respeta listas vacías explícitas y no reactiva Electricidad silenciosamente.
- IndexedDB v12 agrega el almacén documental histórico de forma aditiva.


Cambio 99 (v0.5.87): biblioteca documental ampliada e historial de documentos emitidos en IndexedDB v12.


## Cambio 101 — Generador de esquemas unifilares
Se incorpora una opción independiente en Operaciones técnicas → Electricidad. Parte de un DPMS guardado, permite completar distribución de protecciones, conductores y PAT, conserva la configuración en IndexedDB y bloquea la generación si faltan campos obligatorios. Exporta SVG y permite imprimir/guardar como PDF.


## Cambio 102 — Vinculación automática del alimentador al unifilar

El generador recupera el dimensionamiento TP–TS guardado en DPMS y asociado al mismo registro: protección de referencia, sección según material seleccionado, longitud y tipo de tendido. La recuperación solo completa campos vacíos y conserva los valores complementarios cargados manualmente.


## Cambio 104 · Preparación de sincronización

SIGESTEC v0.5.92 incorpora el registro local de dispositivo y almacenes técnicos reservados para cola, estado y conflictos de sincronización. La conexión Supabase permanece desactivada hasta aprovisionar el proyecto remoto y validar políticas RLS.


## Cambio 105 · Endurecimiento inicial Supabase

SIGESTEC v0.5.93 incorpora una segunda migración SQL que crea automáticamente la membresía propietaria al crear un workspace y cierra las escrituras directas de registros/membresías desde clientes. Las escrituras remotas quedan bloqueadas hasta implementar una RPC transaccional con control de revisión e idempotencia. No hay conexión ni transferencia de datos desde la aplicación. Ver `docs/CAMBIO-105-ENDURECIMIENTO-SUPABASE.md`.

## Cambio 112 · v0.6.6 — Acceso opcional y autenticación inicial
- Se incorpora una pantalla de bienvenida para instalaciones nuevas con registro por correo, inicio de sesión, acceso Google y modo invitado.
- El modo invitado no requiere conexión ni cuenta; mantiene el uso local y advierte que debe conservarse un respaldo local.
- El registro por correo informa la confirmación obligatoria y el inicio de sesión rechaza cuentas cuyo correo no esté verificado.
- Se incorpora la configuración pública del proyecto Supabase en la aplicación. Solo contiene URL y clave publishable; no incluye `service_role`.
- Se procesa el retorno OAuth de Supabase para sesiones Google.
- El diagnóstico de dispositivo y sincronización queda dentro de un desplegable técnico.
- Se conserva IndexedDB y no se activa la transferencia de datos de negocio.
- Apple queda visible como opción futura deshabilitada hasta configurar credenciales y probar el proveedor Apple en Supabase.


### Configuración requerida en Supabase para el acceso
1. En Authentication → Settings, mantener activada la confirmación de correo electrónico.
2. Para habilitar registros de usuarios externos, configurar un proveedor SMTP propio. El servicio de correo predeterminado de Supabase tiene límites de prueba.
3. No se requiere callback OAuth, dominio autorizado de Google ni configuración de Apple.
4. La autenticación no habilita sincronización de datos. La transferencia sigue desactivada en este cambio.

# SIGESTEC — Cambio 114 · v0.6.7 · Seguridad de plataforma

Se incorpora identidad privilegiada separada de las cuentas de trabajo. El propietario/desarrollador se registra manualmente en Supabase `platform_admins`, nunca por coincidencia de correo ni desde el navegador. La pantalla privada de administración consulta el rol en PostgreSQL y exige TOTP de Supabase Auth (AAL2) para elevar privilegios. Se reserva el nombre de workspace `Electroclima` para esa identidad y se valida que el propietario de cada workspace coincida con `auth.uid()`.

Aplicar la migración `supabase/migrations/20261205000400_sigestec_platform_owner_security.sql` después de 001, 002 y 003. Seguir `docs/CAMBIO-114-SEGURIDAD-PLATAFORMA.md` para el alta inicial segura y `docs/SEGURIDAD-GITHUB-SUPABASE.md` para endurecer las cuentas y el repositorio. No se habilita sincronización de negocio ni se incluyen claves secretas.


## Cambio 116 · v0.6.9 — Acceso permanente por correo

- Se agrega acceso permanente a «Cuenta y acceso» desde la cabecera.
- Invitados pueden crear una cuenta o iniciar sesión con correo y contraseña después de completar la configuración inicial. La verificación del correo es obligatoria; se elimina Google OAuth de la interfaz.
- Usuarios autenticados pueden consultar su cuenta y cerrar sesión.
- Se agrega recuperación de contraseña por correo mediante Supabase Auth. No se requieren credenciales OAuth ni configuración de Google Cloud.
- Cerrar sesión conserva los datos de trabajo en IndexedDB; solo elimina la sesión autenticada y la selección de workspace remoto almacenada en `sync_state`.
- No se habilita sincronización ni importación automática de datos locales al workspace.
- No se modifica el esquema IndexedDB ni se agrega una migración SQL.
- Se incrementa la caché del Service Worker para distribuir el cambio.


## Cambio 117 · v0.6.10 — Orden de arquitectura (presupuestos, trabajos y mediciones)

- `labor.js` (143 KB) se divide en 8 archivos `labor*.js`; la biblioteca de materiales pasa a un archivo de datos.
- `jobs.js` (101 KB) se divide en trabajos, mediciones, formularios técnicos, impresión de mediciones y documentación.
- Sin cambios de comportamiento ni de datos: mismas pantallas e impresiones que v0.6.9 (ver `docs/CAMBIO-117-ORDEN-ARQUITECTURA.md`).
- Se incrementa la caché del Service Worker (v124) y se precargan los módulos nuevos.

## Cambio 118 · v0.6.11 — Mi perfil y orden de app.js y estilos

- Nueva pantalla «Mi perfil» (cabecera, inicio y Configuración): cuenta y acceso, datos del usuario, logotipo y colores propios en un solo lugar, también como invitado.
- Configuración queda con paletas predefinidas, oficios, respaldo y preferencias.
- `app.js` se divide en app-context, account, settings, profile, backup y appearance; `styles.css` pasa a importar 7 hojas de `css/` en el mismo orden.
- Ver `docs/CAMBIO-118-PERFIL-Y-ORDEN.md`. Caché del Service Worker v125.

## Cambio 119 · v0.6.12 — Ingreso con Google, botón «Ingresar / Mi perfil» y mostrar contraseña

- «Continuar con Google» (Supabase Auth, PKCE) en la pantalla de acceso y en Mi perfil; se mantienen la cuenta por correo con verificación y el modo invitado.
- El botón de la cabecera dice «Ingresar» sin sesión y muestra iniciales o logo + «Mi perfil» con sesión.
- Mostrar/ocultar contraseña al iniciar sesión y al crear cuenta.
- Para habilitar Google: `docs/GUIA-GOOGLE-LOGIN.md`. Detalle: `docs/CAMBIO-119-GOOGLE-Y-ACCESO.md`. Caché del Service Worker v126.

## Cambio 120 · v0.6.13 — Eliminar la cuenta

- Mi perfil › Cuenta y acceso › «Eliminar mi cuenta»: hay que escribir ELIMINAR; borra en el servidor la cuenta, el acceso con Google y los espacios de trabajo propios.
- Los datos del dispositivo se conservan (sigue como invitado), salvo que se marque «Borrar también todos los datos de SIGESTEC de este dispositivo».
- Enlace a `privacidad.html` en la pantalla de acceso y en Mi perfil.
- Requiere aplicar en Supabase `supabase/migrations/20261207000500_sigestec_delete_account.sql` (ver `docs/GUIA-ELIMINAR-CUENTA-SUPABASE.md`). Detalle: `docs/CAMBIO-120-ELIMINAR-CUENTA.md`. Caché del Service Worker v127.

## Cambio 121 · v0.6.14 — Corrección del enlace de privacidad

- El service worker ya no responde con la app al abrir `privacidad.html`. Mensajes de error reales al eliminar cuenta. Incluye el archivo de verificación de Google. Detalle: `docs/CAMBIO-121-CORRECCION-PRIVACIDAD-SW.md`. Caché del Service Worker v128.

## Cambio 122 · v0.6.15 — Sincronización entre dispositivos (parte 1) y cabecera móvil

- Mi perfil › Sincronización entre equipos (o tocando el indicador de la cabecera): activar, sincronizar ahora, conflictos.
- Cola de cambios en la misma transacción que cada escritura; sincronización automática; funciona sin conexión.
- Conflictos: nunca se pisa nada; el usuario elige qué versión conservar.
- Viajan los datos de trabajo, unifilares y dimensionamientos TP–TS. Todavía no: perfil/logotipo, numeración de presupuestos, documentos archivados.
- Cabecera móvil ordenada (Mi perfil y «?» ya no se superponen). Política de privacidad actualizada.
- Sin SQL nuevo. Detalle: `docs/CAMBIO-122-SINCRONIZACION.md`. Caché del Service Worker v129.

## Cambio 122 · v0.6.16 — Corrección al activar la sincronización

- «Activar sincronización» fallaba con *new row violates row-level security policy for table "workspaces"*: el espacio se creaba pidiendo la fila de vuelta (`return=representation`) y la política de lectura la rechazaba antes de que existiera la membresía. Ahora el ID se genera en la app y se usa `return=minimal`. Sin SQL nuevo. Caché del Service Worker v130.

## Cambio 123 · v0.6.17 — Presupuestos sin números repetidos y perfil sincronizado

- Con la sincronización activa y conexión, antes de numerar un presupuesto se traen los de los otros equipos: no se repite el número.
- Si dos equipos numeraron sin conexión al mismo tiempo, la lista de presupuestos guardados lo avisa y ofrece «Darle un número nuevo» (el número anterior queda registrado).
- Viajan entre equipos los datos del perfil con el logotipo (si pesa menos de 700 KB) y los oficios activos. Los colores y el oficio elegido en el momento siguen siendo de cada equipo.
- Sin SQL nuevo. Detalle: `docs/CAMBIO-123-PRESUPUESTOS-PERFIL-SINCRONIZADOS.md`. Caché del Service Worker v131.

## Cambio 124 · v0.6.18 — Correcciones: unifilar guardado, conflictos claros, respaldo y ayuda

- Unifilar: «Generar» lo guarda y al volver a abrirlo se muestra solo. El tipo de electrodo de PAT elegido ya no se borra (la medición PAT, que lo tiene como texto libre, solo lo completa si está vacío).
- Conflictos de sincronización explicados en palabras: qué registro es (con su trabajo y cliente) y qué datos son distintos, sin códigos internos. Los oficios activos distintos se juntan sin preguntar.
- Copia de respaldo: ya no descarga una copia idéntica al restaurar; avisa cuántos registros agrega o reemplaza. Con la sincronización activa, una copia vieja no pisa la cuenta: pregunta.
- Ayuda, recorrido inicial, papelera, perfil y política de privacidad reescritos en lenguaje simple y al día con la sincronización. El logotipo se achica solo para poder sincronizarse.
- Sin SQL nuevo. Detalle: `docs/CAMBIO-124-CORRECCIONES-UNIFILAR-CONFLICTOS-RESPALDO.md`. Caché del Service Worker v133.
- Logo de SIGESTEC en la cabecera, en la pantalla de ingreso y como ícono de la app instalada (Android, iPhone, PC y pestaña del navegador). Todos los íconos están en `icons/` (ver `icons/LEEME.md`) para cambiarlos fácilmente.

## Cambio 125 · v0.6.19 — Papelera, documentos emitidos y archivos sincronizados

- La papelera es la misma en todos tus equipos: lo que borrás en uno se recupera desde cualquiera, y al restaurarlo vuelve en todos.
- Los documentos emitidos (historial) pasan a los otros equipos.
- Los archivos grandes (logotipo pesado, adjuntos como certificados o croquis, el contenido de los documentos emitidos) viajan aparte, en un lugar privado para archivos en Supabase. Un registro de más de 1 MB ya no queda trabado.
- **Requiere ejecutar una vez** `supabase/migrations/20261209000600_sigestec_sync_files.sql` en Supabase › SQL Editor. Sin eso, todo lo demás sigue sincronizando y los archivos esperan con un aviso claro.
- Detalle: `docs/CAMBIO-125-PAPELERA-DOCUMENTOS-ARCHIVOS.md`. Caché del Service Worker v134.

## Cambio 126 · v0.6.20 — Copia automática en la nube

- Como en WhatsApp: con la sincronización activa, SIGESTEC guarda solo una copia completa y comprimida de tus datos en tu cuenta (por defecto una vez por semana) y conserva las últimas 5. Se hace, se ve y se restaura en Configuración › Respaldo de datos › Copia en la nube.
- Una copia por cuenta: si ya la hizo otro de tus equipos, este no hace otra.
- Sin SQL nuevo (usa el del Cambio 125). Detalle: `docs/CAMBIO-126-COPIA-EN-LA-NUBE.md`. Caché del Service Worker v135.

## Cambio 127 · v0.6.21 — Botón «Compartir»

- Documentos y unifilar tienen «Compartir». En el celular se abre el menú del teléfono (WhatsApp, correo, Drive, impresora) con el PDF. En una PC sin ese menú, se descarga el PDF y aparecen botones para WhatsApp y correo.
- «Imprimir / Guardar PDF» sigue igual. Bibliotecas nuevas en `src/vendor/` (html2canvas y jsPDF, MIT).
- Sin SQL. Detalle: `docs/CAMBIO-127-COMPARTIR.md`. Caché del Service Worker v136.

## Cambio 128 · v0.6.22 — Clientes y contactos

- En Clientes: traer contactos del teléfono (Android con Chrome), importar un archivo .vcf y «Guardar todos en contactos». En la ficha: «Guardar en contactos». Los repetidos no se duplican.
- Sin SQL. Detalle: `docs/CAMBIO-128-CLIENTES-Y-CONTACTOS.md`. Caché del Service Worker v137.

## Cambio 129 · v0.6.23 — Equipo nuevo sin conflicto de «Mi perfil»

- Al activar la sincronización en un equipo nuevo, toma directamente el perfil de la cuenta (sin preguntar). Lo que la cuenta tenía vacío y el equipo sí, se conserva y pasa a la cuenta. Restaurar una copia vieja sigue preguntando.
- Sin SQL. Caché del Service Worker v138.
