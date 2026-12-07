# Cambio 98 — Exportación integral e impresión documental

## Objetivo
Facilitar la entrega de legajos completos sin obligar a exportar cada registro desde su módulo. Consolidar la identificación profesional en la parte superior de los informes y reservar el sector inferior para la firma.

## Funcionalidades
- En cada expediente de trabajo se agrega **Exportar carpeta completa**.
- En la ficha de cliente se agrega **Exportar toda la documentación**, reuniendo registros directos, de sus inmuebles y de sus trabajos.
- En la ficha de inmueble se agrega **Exportar toda la documentación**, reuniendo registros directos y de sus trabajos.
- El paquete puede reunir cálculos DPMS, mediciones/ensayos, protocolos SRT, presupuestos y listados de materiales.
- Se conservan los registros originales: la exportación solo los lee y compone un PDF conjunto.
- Los datos profesionales/comerciales pasan al encabezado; al pie de cada informe quedan los espacios de firma y fecha.
- La ventana de impresión se abre con la URL actual de SIGESTEC para evitar `about:blank` en los encabezados automáticos del navegador. Chrome puede seguir agregando fecha/paginación si el usuario mantiene habilitados sus encabezados y pies.

## Persistencia y compatibilidad
- No se agregan stores ni índices.
- IndexedDB permanece en DB_VERSION 10.
- Se resuelven relaciones directas por `clientId` y `propertyId`, y relaciones heredadas a través de `jobId`.
- Presupuestos y listados se incluyen cuando están asociados por cliente, inmueble o trabajo.

## Verificación
- Se ejecutan pruebas de sintaxis de todos los módulos y pruebas automáticas del proyecto.
- La prueba de navegador/impresión física debe completarse en Chrome instalado por el usuario; no se declara como verificada si el entorno automatizado no permite abrir Chromium.
