# Cambio 171: firma en los documentos

Pedido de Juan (2026-12-11): poder firmar los documentos cuando todo se hace en digital, sin imprimir. La firma es
**opcional en cada documento**: si se va a imprimir, se firma a mano y queda el espacio vacío. Si se agrega la firma,
también se puede completar la aclaración (nombre y apellido, y matrícula si hay) y el lugar y la fecha.

No es una firma digital certificada (Ley 25.506), que la app no puede emitir: es la imagen de la firma manuscrita.

## Mi perfil › Mi firma (`src/profile-signature.js`)
- Se dibuja en un recuadro (dedo, lápiz o mouse) o se importa una imagen PNG/JPG/WEBP.
- Una foto o escaneo sin transparencia pierde el papel blanco (queda solo el trazo) y se recorta al trazo (máx. 900 × 300).
- Se guarda como PNG en `settings.identity.signature`: viaja con la sincronización y entra en los respaldos igual que el logotipo.
- «Mis datos» suma **Matrícula o registro** (`license`) y **Localidad** (`locality`, para «Lugar y fecha»).

## Documentos (`src/document-engine.js`, `src/document-signature.js`)
- `signatureBlockMarkup()` arma el bloque común: «Lugar y fecha: ____», firma del técnico con aclaración y, si corresponde, la del cliente.
- Cualquier elemento con `data-sg-sign="tech"` es un lugar de firma del técnico; `data-sg-place-date` es un «Lugar y fecha»
  (`="line"`: renglón con la leyenda debajo, el dato va arriba de la línea).
- La ventana del documento suma la barra **Firma y fecha**: «Agregar mi firma», «Aclaración» (nombre y matrícula editables),
  «Lugar y fecha» (lugar y fecha editables; por defecto, la localidad de Mi perfil y hoy). Por defecto, sin firma ni lugar y fecha.
  La elección se recuerda en el equipo para el próximo documento. La barra no se imprime; Imprimir y Compartir toman lo que se ve.
- La copia histórica del documento se guarda sin firma: al reabrirla se elige de nuevo.
- Si el documento no tiene lugares de firma (listado de materiales para el proveedor), la barra no aparece.

Documentos con firma: presupuestos (todos los oficios, nuevo), constancias de service de refrigeración y de gas, historiales
de equipo y de artefacto (nuevo), cálculo de carga térmica (nuevo), informe DPMS (nuevo), presupuesto de obra, parte diario,
libro de obra y controles de construcción, impresión conjunta (nuevo), informes de mediciones y documentación técnica
(«Fecha» pasa a «Lugar y fecha»), protocolo SRT 900/15 (las 3 hojas, con «Lugar y fecha»).
No se tocó el unifilar (aprobado por Juan en v0.6.0).

Prueba: `node tests/e2e-firma.cjs <raíz> [carpeta de capturas]` (24/24).
