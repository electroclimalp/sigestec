# Instalar la versión web de SIGESTEC (PWA)

**Documento de referencia para la versión web actual.** La disponibilidad exacta de la opción de instalación depende del navegador, su versión y el dispositivo.

## Antes de empezar

- Abrí la dirección oficial publicada de SIGESTEC en un navegador compatible.
- La primera apertura requiere conexión para descargar la aplicación y sus recursos.
- La versión web utiliza almacenamiento local del navegador. Instalarla no equivale a sincronizar automáticamente los datos entre dispositivos.
- Antes de cambiar de navegador, borrar datos del sitio o cambiar de dispositivo, generá una copia de seguridad desde Configuración.

## Windows — Chrome o Edge

1. Abrí SIGESTEC desde su dirección web oficial.
2. Esperá a que termine de cargar.
3. En Chrome, buscá el icono de instalación en la barra de direcciones o la opción de instalación en el menú del navegador. En Edge, buscá «Aplicaciones» y la opción para instalar este sitio como aplicación.
4. Confirmá la instalación.
5. Abrí SIGESTEC desde el acceso creado en el menú Inicio o escritorio, según las opciones del navegador.

Si no aparece la opción, comprobá que estés usando la dirección web publicada mediante HTTPS y un navegador actualizado. También podés continuar usando SIGESTEC directamente desde el navegador.

## Android — Chrome

1. Abrí Chrome y entrá a la dirección web oficial de SIGESTEC.
2. Esperá a que cargue completamente.
3. Abrí el menú de Chrome (tres puntos).
4. Si aparece «Instalar aplicación», elegí esa opción y confirmá. En algunos dispositivos o versiones puede aparecer «Agregar a pantalla principal».
5. Buscá el icono de SIGESTEC en la pantalla de inicio o en el listado de aplicaciones.

La opción disponible depende de Chrome y del dispositivo. Si no aparece, actualizá Chrome y volvé a abrir la dirección web. También podés usar SIGESTEC desde el navegador.

## Qué significa instalar la PWA

La PWA instala un acceso de aplicación que utiliza la versión web de SIGESTEC y sus capacidades de almacenamiento/caché del navegador. No instala un APK independiente ni significa que SIGESTEC esté publicada en Google Play. Tampoco activa por sí sola la sincronización entre PC y teléfono.

## Funcionamiento sin conexión

La aplicación incorpora un Service Worker y recursos almacenados en caché para ofrecer funcionamiento sin conexión después de una primera carga correcta. Algunas funciones que dependen de servicios externos pueden no estar disponibles offline. La disponibilidad offline debe probarse después de cada actualización importante.

## Si algo no funciona

- **No aparece «Instalar»:** verificá HTTPS, navegador actualizado y que la página haya terminado de cargar.
- **Se abre como pestaña del navegador:** puede haberse agregado un acceso directo en lugar de instalar la PWA; revisá el menú del navegador.
- **No ves una actualización:** cerrá SIGESTEC, volvé a abrirla con conexión y esperá la actualización del Service Worker. No borres los datos del sitio como primer intento: podrías perder la base local.
- **No carga sin conexión:** conectate, abrí SIGESTEC y esperá a que termine de cargar todos los recursos; después probá nuevamente.
- **Vas a cambiar de equipo o navegador:** exportá primero una copia de seguridad y guardala fuera del dispositivo.

## Importante

Esta guía describe la instalación de la versión web/PWA. Una futura aplicación Android empaquetada o distribuida por Play Store será una etapa distinta y requerirá pruebas específicas de almacenamiento, archivos, actualización y restauración de datos.
