# Cambio 127 · v0.6.21 — Botón «Compartir» (WhatsApp, correo, impresora)

## Qué cambia para el usuario
- Todos los documentos (presupuestos, informes de medición, protocolo SRT, listados de materiales, DPMS e historial) tienen **«Compartir»** al lado de «Imprimir / Guardar PDF».
- El **unifilar** también tiene «Compartir». El dibujo no cambia: se pone en una hoja A4.
- **En el celular** (y en Windows o iPhone, si el sistema lo permite) se abre el menú de compartir con el PDF listo: WhatsApp, correo, Drive, impresora, etc.
- **En una PC sin ese menú**, el PDF se descarga y aparecen botones «WhatsApp» y «Correo» para adjuntarlo. Si el cliente tiene su WhatsApp cargado con el 54 adelante, se abre su chat. Si no, se elige el contacto en WhatsApp. El correo usa el del cliente.
- «Imprimir / Guardar PDF» sigue igual. Es la opción para presentar un PDF con texto seleccionable.

## Cómo funciona (técnico)
- `src/document-share.js` corre en la ventana del documento. Carga `src/vendor/html2canvas.min.js` (1.4.1, MIT) y `src/vendor/jspdf.umd.min.js` (4.2.1, MIT) solo al tocar el botón. El service worker los guarda al primer uso.
- El documento se dibuja al ancho de la hoja elegida (A4, carta, oficio…, con sus márgenes) y se corta en páginas:
  respeta los saltos de hoja del documento (`page-break-after`, por ejemplo las hojas del SRT) y no corta renglones ni filas de tabla (corta en una fila blanca o debajo del borde de la fila). No agrega hojas en blanco.
- Con `navigator.canShare({files})` se usa `navigator.share`. Si no se puede, se descarga y se muestra el panel con `wa.me` y `mailto:`.
- El PDF compartido es una imagen del documento (JPEG por página). Pesa poco y se ve igual que en pantalla.

## Pruebas
- `tests/e2e-compartir.cjs` 9/9: descarga con nombre legible, 3 hojas respetando el corte del documento, WhatsApp y correo del cliente, menú del sistema simulado, unifilar.
- `e2e-unifilar-guardado` 10/10 (suma «Compartir» con el unifilar real). Revisé a ojo el PDF del presupuesto de prueba y el del unifilar.
- `e2e-documentos-borradores` 25/25, `e2e-cierre-punto12` 9/9, `e2e-aea-revision` 18/18, `e2e-sw-paginas` 6/6, `e2e-tableros-unifilar` 20/20, `verify.mjs` OK.
- **No probado** en un teléfono real (el menú de compartir de Android se simuló).

## Límites
- El texto del PDF compartido no se puede copiar ni buscar (es imagen).
- El número de WhatsApp del cliente solo se usa si tiene código de país. Adivinar la característica es arriesgado.
