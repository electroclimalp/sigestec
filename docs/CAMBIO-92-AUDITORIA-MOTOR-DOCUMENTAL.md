# SIGESTEC — Cambio 92
## Auditoría documental y especificación del motor común

**Base inspeccionada:** SIGESTEC v0.5.80 — Cambio 91.  
**Tipo de entrega:** análisis técnico y especificación; no modifica código ejecutable ni datos.  
**Versión funcional:** permanece en v0.5.80.

## 1. Objetivo

Preparar la unificación progresiva de la generación de documentos PDF sin reconstruir funciones existentes, perder información técnica, alterar registros históricos ni imponer una plantilla visual uniforme a formularios que deben conservar su estructura propia.

## 2. Inventario observado en el código

| Área | Generación actual | Observación |
|---|---|---|
| Biblioteca de documentación (`jobs.js`) | HTML en ventana nueva + impresión del navegador | Ya dispone de selección múltiple y un PDF conjunto para DPMS, mediciones y SRT asociados a trabajos del oficio activo. |
| Historial de mediciones (`jobs.js`) | Informe individual o agrupado | Tiene selección múltiple propia y composición técnica detallada. |
| DPMS | Se incorpora al paquete central | Conserva resultados, circuitos y, cuando existe, cálculo de caída de tensión relacionado. |
| Mediciones | Informe individual/paquete | Incluye campos técnicos según tipo de ensayo e información del instrumento. |
| Protocolos SRT 900/15 (`srt.js`) | Plantilla HTML independiente de tres hojas | Debe preservar su estructura y contenido normativo; no debe convertirse en una ficha genérica. |
| Presupuestos (`labor.js`) | Impresión individual | Plantilla propia con ítems, cantidades, precios, descuentos, impuestos, ajustes y total final. |
| Listados de materiales (`labor.js`) | Impresión individual | Plantilla propia; no incluye precios y puede ser independiente de cliente/expediente. |

## 3. Brechas concretas

1. **No existe un único motor de renderizado.** Hay varias funciones que abren ventanas, escriben HTML y llaman a `window.print()`.
2. **La biblioteca central no contiene todos los documentos.** En la implementación inspeccionada enumera DPMS, mediciones y SRT; no incorpora presupuestos ni listados de materiales.
3. **La identidad se aplica parcialmente.** El paquete central usa `identity.name` y `identity.tradeName` como texto, pero no renderiza el logo institucional.
4. **No hay snapshot institucional al emitir.** El paquete lee la identidad vigente al generar el PDF. Los presupuestos y listados no consumen de forma uniforme la identidad institucional.
5. **No hay archivo PDF persistido por el motor.** La salida observada depende de la impresión del navegador y de que el usuario seleccione “Guardar como PDF”.
6. **Las plantillas y los datos están acoplados.** La construcción HTML, la consulta de datos y la impresión ocurren dentro de módulos funcionales distintos.
7. **La biblioteca depende de relaciones.** El paquete central filtra documentos por trabajo existente y oficio activo; los documentos independientes no pueden incorporarse sin definir cómo se presentan.

## 4. Decisiones de arquitectura propuestas

### 4.1 Separación en capas

- **Datos:** recibe registros y relaciones ya resueltos por el módulo de origen.
- **Snapshot:** congela identidad institucional y metadatos del documento en el momento de emisión.
- **Plantilla:** transforma datos en contenido HTML imprimible; cada tipo conserva sus secciones y requisitos.
- **Presentación:** aplica componentes comunes (cabecera institucional, logo, pie, márgenes, tipografía, paginación y estilos de impresión).
- **Salida:** abre vista previa/impresión y permite guardar mediante el diálogo del navegador. No afirmar descarga directa de PDF si no se incorpora una biblioteca PDF real.

### 4.2 Contrato de identidad del documento

Al emitir un documento, capturar una copia independiente de los datos institucionales disponibles:

- nombre del profesional/titular;
- nombre comercial;
- logo institucional (contenido o referencia estable y recuperable);
- datos de contacto y fiscales que estén configurados;
- fecha/hora de emisión;
- versión del esquema de snapshot.

El snapshot pertenece al documento emitido, no debe apuntar dinámicamente a `settings/identity`. Cambiar la identidad posteriormente no debe alterar documentos ya emitidos. La captura no debe modificar automáticamente los registros técnicos originales.

### 4.3 Plantillas especializadas

- Presupuesto: conservar desglose económico, ajustes, impuestos y total.
- Materiales: conservar especificaciones y cantidades, sin introducir precios que el documento actual no contempla.
- DPMS: conservar cálculos, parámetros, circuitos y referencias asociadas.
- Mediciones: conservar campos específicos por ensayo e información de instrumentos.
- SRT: preservar las tres hojas, campos y tablas del protocolo. La identidad comercial se integrará solo en espacios compatibles, sin alterar su carácter de formulario técnico.

### 4.4 Biblioteca documental

Ampliar la biblioteca existente, no crear otra. Incorporar presupuestos y listados de materiales, diferenciando:

- documentos vinculados a un trabajo;
- documentos vinculados a cliente/inmueble pero sin trabajo;
- documentos independientes.

La selección múltiple debe conservar el orden elegido o un orden cronológico explícito y generar un paquete con separadores de página. Los documentos originales no se modifican.

## 5. Secuencia de implementación recomendada

1. Crear el módulo común de identidad/snapshot y presentación imprimible, sin cambiar todavía las plantillas existentes.
2. Integrar primero el presupuesto y el listado de materiales, por ser plantillas independientes y claramente delimitadas.
3. Integrar DPMS y mediciones al motor común conservando sus datos y estructura.
4. Integrar SRT con una adaptación específica y revisión comparativa de las tres hojas.
5. Ampliar la biblioteca central para incluir los documentos faltantes y sus relaciones opcionales.
6. Probar documentos individuales, paquetes mixtos, datos incompletos, logo ausente/presente y cambios posteriores de identidad.

## 6. Pruebas obligatorias antes de considerar terminado el motor

- Logo presente, ausente, reemplazado y eliminado.
- Cambio de nombre profesional/comercial después de emitir: el documento anterior mantiene su snapshot.
- Presupuesto con descuentos, impuestos, ajuste manual y materiales “a cotizar”.
- Listado independiente sin cliente ni trabajo.
- DPMS con y sin caída de tensión asociada.
- Cada tipo de medición, incluyendo matriz de ensayos diferenciales.
- SRT de tres hojas con todos los campos y tablas; comparación de contenido antes/después.
- Paquete mixto con documentos de varias clases, sin duplicados ni pérdida de páginas.
- Impresión A4, saltos de página, tablas largas y uso en escritorio/móvil.
- Ventana emergente bloqueada y recuperación del flujo sin perder datos.

## 7. Fuera de alcance de esta entrega

- No se cambia IndexedDB ni su versión.
- No se crean snapshots ni nuevos almacenes todavía.
- No se modifica ninguna plantilla existente.
- No se declara implementado un motor común.
- No se promete descarga PDF directa: la salida actual utiliza impresión del navegador.

## 8. Criterio de aceptación de la etapa

El motor común se considerará integrado cuando todos los tipos documentales previstos utilicen las capas compartidas de identidad, snapshot, presentación y salida, manteniendo sus contenidos especializados; cuando la biblioteca pueda reunirlos sin perder documentos independientes; y cuando las pruebas anteriores se hayan ejecutado con resultados verificables.
