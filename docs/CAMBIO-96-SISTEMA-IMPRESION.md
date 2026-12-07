# Cambio 96 — Sistema unificado de impresión

## Objetivo
Unificar las salidas impresas para que el usuario pueda elegir papel, orientación y márgenes antes de generar el PDF.

## Cambios
- Motor común en `src/document-engine.js`: apertura de vista de impresión, controles de papel, orientación y márgenes, y aplicación de reglas `@page`.
- Integración en presupuestos, listados de materiales, paquete de documentación técnica, DPMS y protocolo SRT.
- Ajuste de espaciados y márgenes de los informes técnicos para aprovechar mejor la hoja y reducir saltos innecesarios.
- El protocolo SRT mantiene sus tres hojas explícitas y sus campos normativos.
- Título alternativo descriptivo para cálculos DPMS sin título personalizado.
- La ventana de impresión reemplaza `about:blank` por la URL de la aplicación mediante History API. Para eliminar los encabezados/pies añadidos por el navegador (incluida URL/fecha), se indica desactivar “Encabezados y pies de página” en Más ajustes del diálogo de Chrome.

## Persistencia y compatibilidad
No se modifica IndexedDB, `DB_VERSION` ni los registros existentes. Las preferencias de impresión son temporales por documento y no se guardan.

## Verificación
Se ejecutan comprobaciones de sintaxis, pruebas del proyecto, integridad del ZIP y prueba de arranque en Chromium. La paginación final debe verificarse en la impresora/PDF del usuario con el papel y márgenes elegidos, porque depende del motor y de las opciones del navegador.
