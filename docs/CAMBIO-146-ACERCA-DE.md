# Cambio 146 (v0.6.29): sección «Acerca de»

- Nueva pantalla «Acerca de SIGESTEC» (`src/about.js`, `css/11-acerca-de.css`) con el texto aprobado por Juan, sin cambios.
- Foto: `icons/juan-pablo-roig.webp` (320 × 320 px, ~8 KB), recorte cuadrado centrado en la cara, fondo difuminado con segmentación de persona (MediaPipe), sin estirar. Se muestra redonda junto al nombre.
- Pie de la sección: versión de la app (se lee de `meta[name=application-version]`), contacto electroclimalaplata@gmail.com, Instagram @electroclimalp y enlace a privacidad.html.
- Accesos: tarjeta «Acerca de» en el inicio (después de Configuración), enlace «Acerca de» en el pie de todas las pantallas y «Acerca de SIGESTEC» al pie de la pantalla de acceso (Atrás vuelve a la pantalla de acceso).
- SW `sigestec-shell-v150` con los archivos nuevos.
- Pruebas: `node tests/verify.mjs`; `node tests/e2e-acerca-de.cjs <raíz> [carpeta de capturas]` (PC y celular, 22 comprobaciones). Siguen pasando e2e-perfil, e2e-sw-paginas, e2e-google-acceso y e2e-eliminar-cuenta.
