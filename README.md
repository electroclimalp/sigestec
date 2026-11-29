# SIGESTEC · v0.5.71 · Cambio 77

## Cambio 71 — Generador local de temas desde logotipo

- Se incorpora carga local de logotipos PNG, JPG, WEBP y SVG.
- El archivo se procesa en el navegador mediante FileReader, Image y Canvas; no se envía a servicios externos.
- Se limita el tamaño de entrada a 8 MB y se normaliza la imagen a un lienzo de hasta 512 px.
- Se genera una paleta de marca con color dominante, color de contraste, superficie clara y tono profundo.
- Se agrega el tema «Mi marca» al selector cuando existe una paleta generada.
- La paleta puede previsualizarse y aplicarse mediante el flujo existente Aplicar / Cancelar / Restablecer.
- La preferencia se guarda en el registro existente settings/appearance, sin migración de IndexedDB.
- Se conservan los nueve temas prediseñados, estilos de botones, relieves y módulos funcionales.

## Alcance y limitaciones
- El análisis cromático es heurístico y local; no es un servicio de diseño ni garantiza que toda combinación generada cumpla WCAG. La aplicación utiliza texto claro/oscuro automático para el botón principal.
- El logotipo se conserva junto a la paleta generada para habilitar su uso posterior en documentos.
- La aplicación de la identidad del logotipo a las plantillas de impresión/PDF queda como integración siguiente; este cambio incorpora el motor de extracción y el tema de interfaz, no modifica todavía los formatos documentales.
- No se modifican módulos funcionales, cálculos, catálogos, materiales, presupuestos ni registros existentes.
- No se modifica el esquema de IndexedDB.

## Verificaciones
- Validación de sintaxis de módulos ES: corregida y repetida en Cambio 72.
- Integridad ZIP de Cambio 71: verificada al empaquetar.
- Prueba visual real en navegador: pendiente de validación del usuario.
- Caché Service Worker de Cambio 71: sigestec-shell-v78 (reemplazada por v79 en Cambio 72).

# SIGESTEC · v0.5.66 · Cambio 72

## Cambio 72 — Corrección de arranque y caché

- Se corrige la expresión regular de validación MIME del logotipo en `src/app.js`. La versión anterior contenía barras invertidas duplicadas que provocaban un `SyntaxError` y detenían la ejecución completa de la aplicación.
- Se limita la interceptación y el almacenamiento del Service Worker a solicitudes HTTP/HTTPS del mismo origen. Así se evitan intentos de guardar recursos `chrome-extension://` u otros orígenes ajenos a SIGESTEC.
- Se incrementa la versión de caché a `sigestec-shell-v79` para forzar la actualización de los recursos de la aplicación.
- No se modifican datos, esquema IndexedDB, módulos funcionales, cálculos, catálogos ni plantillas.

## Verificaciones del Cambio 72
- Sintaxis de todos los módulos JavaScript de `src/` validada en modo módulo ES.
- Sintaxis de `sw.js` validada.
- Integridad del ZIP validada después del empaquetado.
- No se realizó prueba de ejecución en un navegador real; la validación final de arranque queda pendiente de la instalación del usuario.

# SIGESTEC · v0.5.67 · Cambio 73

## Cambio 73 — Estabilización de persistencia e instalación PWA

- Se elimina el redondeo global de números en IndexedDB y en la importación de respaldos.
- Se elimina la reescritura automática de todos los registros al abrir/actualizar la base.
- Se incorporan iconos PNG reales de 192×192 y 512×512 al manifiesto PWA.
- Se corrigen el título y la versión declarada de la aplicación y de los respaldos.
- Se actualiza el Service Worker a `sigestec-shell-v80`, con actualización de navegación desde red y fallback offline.
- La limpieza del Service Worker queda limitada a cachés propias de SIGESTEC.
- Se mantiene IndexedDB en versión 10: no hay cambios de estructura.

## Preservación funcional

No se reconstruyeron módulos ni se refactorizó `labor.js` en esta entrega. Se preservan las pantallas, formularios, cálculos, catálogos, vinculaciones y contratos de datos del Cambio 72. Los cambios funcionales se limitan a la persistencia sin pérdida de precisión, restauración de respaldos y ciclo de actualización PWA.

## Verificación

Consultar `docs/AUDITORIA-ESTABILIZACION.md` y ejecutar:

```bash
node --experimental-default-type=module tests/verify.mjs
for f in src/*.js sw.js; do node --check --input-type=module < "$f" || exit 1; done
```

Las pruebas estáticas no equivalen a una prueba de instalación real en Android. La publicación debe confirmarse en GitHub Pages después del deployment.

## Advertencia sobre datos históricos

Versiones anteriores redondeaban todos los números al guardar. Los valores que ya hayan sido alterados no pueden recuperarse automáticamente. Para restaurar precisión perdida se necesita un respaldo anterior al redondeo o una fuente original verificable. Esta versión no modifica ni intenta adivinar esos datos.


# SIGESTEC · v0.5.69 · Cambio 75

## Cambio 75 — Identificación universal y ajuste de paleta de marca

- Se reemplaza el muestreo fijo 64×64 estirado y el ranking RGB simple por un analizador de color dedicado (`src/brand-colors.js`).
- El análisis conserva la proporción de la imagen, trabaja con muestras representativas, ignora píxeles transparentes y reduce la influencia de fondos neutros/blancos/negros cuando encuentra colores cromáticos.
- Se contemplan logotipos monocromáticos o con pocos colores: se conservan los tonos detectados y se completa la paleta con colores de respaldo estables.
- La paleta ahora distingue color principal, secundario y acento, además de superficie clara y tono profundo. Los tres colores de marca se aplican a roles visibles de la interfaz.
- Se incorporan controles manuales para ajustar los cinco colores antes de aplicar el tema.
- Se corrige un defecto de aplicación: las variables CSS de acento se establecían y luego se eliminaban dentro de la misma función, por lo que el color identificado no llegaba a la interfaz.
- Se mantiene compatibilidad con paletas guardadas por versiones anteriores (`main` + `contrast` + `soft` + `deep`), adaptándolas al nuevo esquema al leerlas. No se cambia IndexedDB ni se migran registros.
- Se agrega el nuevo módulo al precache y se incrementa el Service Worker a `sigestec-shell-v82`.

## Verificaciones del Cambio 75

- Pruebas unitarias del analizador: transparencias, logotipo multicolor, imagen con fondo neutro complejo, logo monocromático y normalización HEX.
- Pruebas de integridad PWA heredadas actualizadas a v0.5.69/v82.
- Validación sintáctica de todos los módulos JavaScript.
- No se modifican clientes, inmuebles, trabajos, cálculos, catálogos ni estructura IndexedDB.
- La extracción es heurística y local. Una imagen con fondo fotográfico complejo puede contener colores ajenos al logotipo; por eso se ofrecen ajustes manuales. No se promete una identificación semántica perfecta de cualquier imagen.


## Cambio 75 · v0.5.69 — Editor de identidad de marca

- La extracción devuelve hasta cinco colores representativos para permitir elegir prioridades y no imponer automáticamente los tonos intermedios del degradado.
- Cada color detectado puede editarse y asignarse como Principal, Secundario, Acento, Superficie, Profundo o No usar.
- Se conserva el logotipo normalizado en `settings/appearance.customPalette.logo` y se reconstruye la vista previa al volver a Configuración.
- Se conserva la lista de colores detectados y sus asignaciones dentro de la misma preferencia existente; no cambia IndexedDB ni se crea un almacén nuevo.
- El color secundario ahora se aplica también a los controles secundarios; el color de acento y los tonos de superficie mantienen funciones diferenciadas.
- Caché del Service Worker: `sigestec-shell-v82`.
- Pruebas: extracción cromática, transparencias, imágenes monocromáticas, sintaxis ES modules, manifiesto, PWA, rutas y persistencia numérica.


## Cambio 76 · v0.5.70 — Asignación coherente de colores

- Cada función (principal, secundario, acento, superficie y profundo) queda asignada a un solo color a la vez.
- Si se asigna una función que ya utiliza otro color, las funciones se intercambian en lugar de sobrescribirse silenciosamente.
- Los cambios de color y función actualizan la paleta y la vista previa inmediatamente.
- Se conserva la persistencia del logotipo y de la paleta incorporada en el Cambio 75.
- No se modifican módulos funcionales ni el esquema de IndexedDB.
- Caché del Service Worker: `sigestec-shell-v83`.
- Verificación: sintaxis ES modules, pruebas de regresión de colores, integridad del ZIP y comparación de módulos funcionales sin cambios. No se declara prueba de navegador real.


## Cambio 77 · v0.5.71 — Selector híbrido de oficios

- Se incorpora un selector persistente de espacio de trabajo en la cabecera, disponible sin volver a Configuración.
- Se agrega catálogo inicial de Electricidad, Aire acondicionado, Electrónica, Refrigeración, Plomería y Albañilería.
- La activación de espacios se guarda en el registro existente `settings/workspaces`; no se modifica el esquema IndexedDB ni se reescriben datos históricos.
- Electricidad permanece activo y disponible por defecto. Los demás espacios pueden habilitarse y seleccionarse, pero se identifican claramente como espacios iniciales cuyas herramientas específicas se incorporarán en sus respectivas etapas.
- Los trabajos nuevos ofrecen únicamente los oficios habilitados y guardan `specialty` y `tradeId` con el mismo identificador seleccionado. Se corrige el comportamiento previo que forzaba `tradeId='electricity'` incluso si el trabajo tenía otra especialidad.
- La lista de trabajos incorpora filtro por oficio; «Todos los oficios» permite consultar el conjunto completo sin ocultar registros.
- Se conserva el acceso compartido a clientes e inmuebles. No se migran ni modifican trabajos existentes.
- Se corrige la condición de filtrado documental para priorizar `specialty` sobre el `tradeId` histórico cuando ambos discrepan.
- No se modifican módulos de cálculo, instrumentos, materiales, mano de obra ni plantillas documentales. La segmentación de esos catálogos queda para etapas posteriores, cuando se definan sus relaciones de oficio sin afectar registros actuales.
- No se modifica el esquema de IndexedDB (permanece en versión 10).
- Service Worker: `sigestec-shell-v84`.

## Verificación Cambio 77
- Sintaxis ES Modules de todos los archivos JavaScript.
- Pruebas de regresión de persistencia, manifiesto, iconos, rutas e imports.
- Pruebas estáticas específicas del selector, persistencia de oficios, filtro de trabajos y asignación correcta de `tradeId`.
- Integridad del ZIP y comprobación de una única carpeta de versión.
- No se declara prueba interactiva en navegador real.


## Cambio 78 — v0.5.74
- El botón de retorno en Gestión documental prioriza la clasificación documental y deja de mostrar Electricidad en Presupuestos.
- Se simplifica el catálogo inicial de oficios: Electricidad, Refrigeración, Plomería y Albañilería.
- Se elimina Electrónica de las opciones iniciales sin borrar registros históricos.
- Aire acondicionado pasa a mostrarse como Refrigeración; los datos históricos con `air_conditioning` se normalizan al nuevo espacio sin reescribir trabajos existentes.
- No se modifica el esquema IndexedDB.
