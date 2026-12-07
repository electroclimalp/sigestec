# SIGESTEC — Cambio 94
## Integración del motor documental en presupuestos y listados de materiales

**Versión funcional:** v0.5.82  
**Base:** Cambio 93 / v0.5.81.  
**IndexedDB:** DB_VERSION 10, sin cambios de esquema.

### Alcance
- Presupuestos: captura de snapshot de identidad al iniciar la impresión; incorporación de marca institucional y logo opcional; pie de emisión común.
- Listados de materiales: misma integración, manteniendo la tabla de materiales, unidades, cantidades, especificaciones, notas y aclaración de que no incluye precios.
- Se mantienen los cálculos, descuentos, impuestos, ajustes comerciales, referencias, cliente, inmueble y expediente de la plantilla de presupuestos.
- Se abre la ventana de impresión sincrónicamente desde la acción del usuario antes de leer la identidad, para evitar que la lectura asíncrona de IndexedDB provoque el bloqueo de ventanas emergentes.

### Límites
- No se cambia el modelo de datos ni se agregan stores.
- El snapshot se usa para la emisión actual; no se conserva como historial inmutable.
- La biblioteca documental central y la exportación múltiple de presupuestos/listados quedan para una etapa posterior, ya que algunos listados pueden existir sin cliente o trabajo asociado.
- No se ha probado todavía la impresión real en todos los navegadores ni la paginación física.

### Verificación
Se comprueba sintaxis, importaciones, pruebas automatizadas existentes y nuevas aserciones estáticas de integración. La impresión y el resultado visual deben validarse manualmente en navegador.
