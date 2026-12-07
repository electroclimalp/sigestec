# Cambio 95 — Limpieza de presentación PDF

## Cambios
- Presupuestos: la marca institucional muestra la identidad comercial una sola vez; el título del documento queda en el encabezado principal.
- Presupuestos: se reemplaza la nota regional extensa por: “Los valores de mano de obra son orientativos y pueden variar según las condiciones y el alcance de cada trabajo. Los materiales se detallan cuando fueron incorporados al presupuesto.”
- Documentación técnica: se elimina la etiqueta superior que repetía “Documentación técnica” junto a la marca.
- Informes técnicos y paquete documental: se elimina la exposición de UUID internos en los PDF. Los identificadores siguen conservados en los datos internos de SIGESTEC.
- No se modifica IndexedDB, sus stores ni sus registros.

## Verificación
Se ejecutan comprobaciones de sintaxis, tests del proyecto y controles específicos para evitar la reaparición de textos redundantes o UUID en los PDF. La inspección visual final de impresión debe confirmarse en Chrome.
