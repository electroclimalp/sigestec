# Cambios 183 y 184 (v0.6.41): recibo de cobro

Pedido de Juan (2026-12-15/16): un recibo de cobro sin valor de factura, para quien no puede facturar y le sirve
"un poquitito de formalidad". Solo recibo (sin remito) y sin firma del cliente.

## Cambio 183: el recibo
- Almacén nuevo `receipts` (IndexedDB v20). Viaja con la sincronización sin SQL nuevo (el servidor guarda cualquier tipo de entidad), va a la papelera (`receipt`) y entra en el respaldo.
- `src/receipts.js`: numeración propia `R-0001/AAAA` (aparte de los presupuestos, con aviso de números repetidos y «Darle un número nuevo»), importe en letras («pesos ciento veinte mil con 50/100»), saldo de un presupuesto, datos del cliente.
- `src/receipts-ui.js`: lista y editor. Se entra desde Presupuestos (pestaña «Recibos», botón «Emitir recibo» en cada presupuesto guardado y en el presupuesto en edición ya guardado) o desde la ficha del cliente («＋ Recibo suelto»). Guardar no saca de la pantalla.
- `src/receipt-print.js`: PDF con «DOCUMENTO NO VÁLIDO COMO FACTURA» arriba (RG AFIP 1415), «Recibí de… la suma de pesos… en concepto de…», forma de pago y referencia, total / cobrado antes / este recibo / saldo cuando viene de un presupuesto, detalle del presupuesto opcional, firma del técnico (barra «Firma y fecha» del Cambio 171) y una línea al pie: no reemplaza a la factura cuando la ley la exige.

## Cambio 184: estado de cobro
- Cada presupuesto guardado muestra «Sin cobrar», «Cobrado en parte: $ X de $ Y · saldo $ Z» o «Cobrado».
- La lista de recibos muestra los presupuestos con saldo pendiente y «Cobrar saldo».
- Ficha del cliente: tarjeta «Recibos de cobro» con sus recibos y el saldo pendiente; el estado de cobro de cada presupuesto.
- Documentos: filtro «Recibos», «Ver recibo» y el recibo dentro del PDF conjunto y de «Exportar toda la documentación».
- Un cliente, inmueble o trabajo con recibos no se borra (avisa), igual que con presupuestos.

Pruebas: `tests/verify.mjs` (importe en letras, saldo, numeración, PDF) y `tests/e2e-recibos.cjs` (35 pruebas; `MOBILE=1` para celular).

## Cambio 185 (v0.6.42): «Cobrar el saldo» que no hacía nada
Prueba de Juan en el celular: con el importe ya igual al saldo, el botón «Cobrar el saldo» no cambiaba nada y parecía roto.
Ahora el botón («Poner el saldo completo como importe») aparece solo si el importe es distinto del saldo. Si ya es el saldo,
se ve «✓ Este recibo cobra todo el saldo. Para que quede, tocá «Guardar recibo» al final.», o «ya está guardado» si no hay cambios
sin guardar. Al tocar el botón, un aviso recuerda guardar.
