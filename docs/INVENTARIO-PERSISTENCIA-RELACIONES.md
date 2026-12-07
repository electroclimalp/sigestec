# SIGESTEC — Inventario técnico de persistencia y relaciones

**Base examinada:** paquete Cambio 82, código funcional SIGESTEC v0.5.74 (núcleo funcional heredado de Cambio 80).  
**Tipo de entrega:** documentación técnica; no modifica módulos ni datos.  
**Propósito:** completar la Fase 1 antes de diseñar migraciones y sincronización.

## 1. Alcance y límites de la inspección

Se inspeccionaron `src/db.js` y las referencias a `all`, `get`, `put` y `remove` en `app.js`, `clients.js`, `properties.js`, `jobs.js`, `dpms.js`, `labor.js`, `instruments.js` y `srt.js`. También se revisaron los flujos visibles de eliminación de clientes, inmuebles y trabajos.

Este inventario es estático: describe las operaciones identificables en el código. No representa una prueba dinámica con una base real del usuario, no mide cuántos registros existen y no certifica que cada relación histórica esté completa. Los campos opcionales y relaciones deben validarse con datos de prueba representativos antes de cualquier migración.

## 2. Almacenes IndexedDB identificados

La base es `gestion-tecnica`, versión `10`. `settings` usa clave primaria `key`; los demás almacenes usan `id`.

| Almacén | Función identificada | Relaciones/campos observados | Tratamiento previsto |
|---|---|---|---|
| `clients` | Clientes/personas/empresas | `id`; relacionado desde inmuebles y trabajos por `clientId` | Sincronizable |
| `properties` | Inmuebles | `clientId` | Sincronizable; depende de cliente |
| `jobs` | Carpetas de trabajo | `clientId`, `propertyId`, especialidad/oficio | Sincronizable; depende de cliente y opcionalmente inmueble |
| `dpms_calculations` | Cálculos DPMS y registros asociados de caída de tensión | `jobId`, `propertyId`, `propertySnapshot`, datos/resultados | Sincronizable; preservar snapshots |
| `measurements` | Mediciones e inspecciones | `jobId`, instrumento referenciado/copiado según flujo | Sincronizable; preservar historia |
| `instruments` | Biblioteca de instrumentos | `id`, categorías, estado, fechas | Sincronizable |
| `material_lists` | Listados de materiales | `clientId`, `propertyId` y/o `jobId` según flujo | Sincronizable; validar cada combinación histórica |
| `labor_quotes` | Presupuestos de mano de obra | `clientId`, `propertyId`, `jobId`, oficio | Sincronizable; validar vínculos |
| `materials` | Catálogo de materiales | categoría y datos comerciales/técnicos | Sincronizable como catálogo del espacio |
| `labor_regions` | Tarifarios/regiones de mano de obra | región, oficio y valores | Sincronizable como configuración del espacio |
| `labor_custom_items` | Conceptos personalizados de mano de obra | oficio/concepto | Sincronizable |
| `srt_protocols` | Protocolos SRT 900/15 | `jobId`, mediciones y adjuntos Data URL | Sincronizable; archivos requieren estrategia específica |
| `settings` | Identidad, apariencia, oficios/espacios y configuración | clave `key`; valores heterogéneos | No sincronizar completo a ciegas; clasificar cada clave |

**Total: 13 almacenes.** La estructura existente debe preservarse. No se propone renombrar ni recrear almacenes.

## 3. Relaciones funcionales observadas

```text
Cliente (clients)
 ├── Inmuebles (properties.clientId)
 └── Trabajos (jobs.clientId)
      ├── Inmueble (jobs.propertyId, opcional)
      ├── Cálculos DPMS (dpms_calculations.jobId)
      ├── Mediciones (measurements.jobId)
      ├── Listados de materiales (material_lists.jobId, además de cliente/inmueble)
      ├── Presupuestos de mano de obra (labor_quotes.jobId, además de cliente/inmueble)
      └── Protocolos SRT (srt_protocols.jobId)
```

La pantalla de detalle de trabajo reúne cálculos, mediciones, listados, presupuestos y protocolos filtrando por `jobId`. Los módulos de cliente e inmueble también consultan registros asociados antes de permitir ciertas eliminaciones. La relación exacta debe respetar registros existentes, incluidos los que tengan campos ausentes o vínculos antiguos.

## 4. Escrituras y eliminaciones

### 4.1 Escrituras

Las escrituras se realizan desde los módulos funcionales mediante `put(storeName, record)`. El helper de `db.js` persiste el objeto recibido tal como llega; no añade automáticamente `createdAt`, `updatedAt`, `deletedAt`, `workspaceId` ni una cola de sincronización.

Algunos flujos ya generan `createdAt`/`updatedAt` (por ejemplo DPMS, instrumentos y protocolos SRT); otros registros no tienen contrato uniforme. Hay usos de `crypto.randomUUID()` y generadores locales basados en fecha/aleatoriedad. Por tanto, no se debe imponer una migración masiva que asuma que todos los registros poseen los mismos metadatos.

### 4.2 Eliminaciones observadas

- **Trabajo:** `deleteJobAndHistory()` elimina cálculos DPMS, mediciones, protocolos SRT y el trabajo. El flujo revisado también consulta listados y presupuestos; debe confirmarse el tratamiento exacto de esos registros en el resto de la función antes de cambiarlo.
- **Cliente:** el módulo verifica asociaciones con inmuebles y registros operativos antes de permitir la eliminación. El borrado no debe convertirse en cascada automática.
- **Inmueble:** se impide la eliminación cuando existen trabajos, cálculos, listados o presupuestos relacionados, salvo que primero se reasignen o eliminen.
- **Instrumento:** se elimina de la biblioteca, mientras las mediciones anteriores conservan la identificación histórica.
- **Cálculo DPMS:** se elimina un cálculo individual, sin eliminar el trabajo ni los demás cálculos.
- **Protocolo SRT y registros de mano de obra/materiales:** existen acciones de eliminación propias de cada módulo.

La eliminación física actual es un comportamiento funcional ya existente. No se sustituirá todavía por borrado lógico: primero se definirá cómo preservar la semántica de cada acción, sus confirmaciones y sus dependencias.

## 5. Contrato objetivo de metadatos

Se propone el siguiente contrato para nuevas escrituras y migraciones graduales, sujeto a prueba y aprobación antes de implementarlo:

| Campo | Propósito | Regla |
|---|---|---|
| `id` | Identidad del registro | Mantener siempre el ID actual; nunca regenerarlo en migración |
| `createdAt` | Creación | Conservar el valor existente; no inventar fecha si falta |
| `updatedAt` | Última modificación local | Establecer en nuevas escrituras y modificaciones; backfill solo si hay fuente fiable |
| `deletedAt` | Marca de eliminación replicable | Solo introducir cuando el flujo de sincronización esté diseñado y probado |
| `workspaceId` | Espacio lógico del usuario | Agregar cuando exista vinculación de cuenta/espacio; no asignar arbitrariamente |
| `syncRevision` | Revisión para orden/conflictos | Definir con el protocolo remoto; no confiar solo en el reloj del dispositivo |

Los metadatos no deben añadirse a `settings` como si todos sus valores fueran registros operativos. La clasificación de configuración se documenta en la sección siguiente.

## 6. Clasificación inicial de `settings`

El almacén `settings` contiene valores de naturaleza distinta. Como mínimo, el diseño debe separar:

- **Identidad comercial:** `identity`; compartible dentro del espacio de trabajo.
- **Apariencia/paleta:** `appearance`; decidir si se replica o queda por dispositivo. La imagen usada para extraer paleta no equivale al logo corporativo.
- **Configuración de oficios/espacios:** `workspaces`; probablemente compartida entre dispositivos del mismo usuario.
- **Estado de interfaz y preferencias locales:** clasificar clave por clave; no sincronizar automáticamente.
- **Estado técnico futuro de sincronización:** almacenamiento separado conceptualmente; nunca mezclar credenciales con identidad comercial.

Esta lista es preliminar: antes de implementar se debe enumerar cada clave efectivamente escrita/consultada por la versión objetivo.

## 7. Archivos y documentos

`src/srt.js` convierte adjuntos seleccionados a Data URL y los guarda dentro del registro `srt_protocols`. Esta estrategia funciona localmente, pero puede inflar las operaciones de sincronización y los respaldos. El logo corporativo futuro también debe almacenarse como recurso independiente, no duplicarse como Base64 en cada documento.

Antes de sincronizar archivos se debe definir: tamaño máximo, MIME permitido, normalización de imágenes, identificador de recurso, hash/verificación, carga reintentable y política de eliminación. No cambiar el formato actual de adjuntos SRT en esta fase documental.

## 8. Riesgos y decisiones técnicas

1. **IDs heterogéneos:** conservar los actuales; usar UUID para nuevas entidades cuando corresponda, sin romper catálogos con IDs deterministas.
2. **Fechas incompletas:** no fabricar fechas históricas; agregar metadatos al escribir y planificar backfill con cautela.
3. **Borrado físico:** no activar sincronización hasta contar con tombstones y política de retención que respete cada flujo de eliminación.
4. **Relaciones:** validar integridad referencial antes de subir datos; no crear ni borrar registros relacionados de forma implícita.
5. **Configuración mixta:** clasificar `settings` por clave.
6. **Adjuntos:** separar metadatos de archivos y transferir recursos por un canal específico.
7. **Respaldo:** conservar exportación/importación independiente de sincronización; probar restauración antes de cualquier migración.
8. **Seguridad e integridad:** el servidor futuro debe autorizar cada operación por cuenta/espacio; el cliente no puede ser la única barrera.

## 9. Próximas verificaciones antes de implementar

- Construir bases de prueba con registros vinculados y casos históricos incompletos.
- Verificar cada flujo de borrado completo, incluyendo listados y presupuestos asociados a trabajos.
- Enumerar todas las claves de `settings` y definir alcance de sincronización.
- Definir política de archivos y adjuntos.
- Diseñar migración aditiva, idempotente y recuperable; probar sobre copia de datos, nunca sobre la única base productiva.
- Probar exportación e importación antes/después de la migración.

## 10. Conclusión de Fase 1

El inventario identifica los 13 almacenes y los principales vínculos operativos. La arquitectura está suficientemente documentada para avanzar en la especificación detallada de identidad comercial y logo, pero **todavía no está autorizada una migración masiva ni la sincronización real**. Quedan pendientes las pruebas de integridad referencial, clasificación completa de `settings`, política de archivos y verificación exhaustiva de cascadas de borrado.

**Estado:** inventario estático completado; validación dinámica y pruebas con copias de datos pendientes.
