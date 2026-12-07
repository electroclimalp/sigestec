# Cambio 99 — Integración integral de datos y gestión documental

## Alcance
- Se incrementa IndexedDB de versión 10 a 11 mediante creación aditiva del almacén `document_archives`; los 13 almacenes existentes y sus registros no se reescriben.
- Cada salida que utiliza `renderDocumentPrint` guarda una copia HTML de emisión con fecha, título, tipo, identidad opcional y relaciones opcionales. La copia se conserva separada del registro operativo.
- La biblioteca central incorpora presupuestos y listados de materiales además de DPMS, mediciones y SRT.
- Las copias históricas se pueden abrir y reimprimir sin regenerarlas desde datos operativos actuales.
- Los accesos de exportación integral por cliente, inmueble y trabajo se conservan.

## Limitaciones conocidas
- La copia histórica almacena el HTML imprimible y no un archivo PDF binario; las preferencias del navegador pueden variar al reimprimir.
- La asociación histórica con cliente/inmueble/trabajo depende de que el emisor entregue esos metadatos; los documentos generados sin metadatos quedan igualmente archivados, pero con relaciones nulas.
- Las copias históricas se abren individualmente; no se mezclan en una exportación conjunta dinámica para evitar alterar su contenido original.
- La integración de biblioteca muestra los registros operativos existentes. No realiza una reparación automática ni reasignación de relaciones históricas incompletas.

## Seguridad de datos
La migración es aditiva e idempotente. No se ejecuta backfill destructivo ni se modifican registros previos.
