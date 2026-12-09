# Íconos de SIGESTEC

Todos los íconos de la app están en esta carpeta. Para cambiar la imagen institucional,
reemplazá estos archivos por otros con el **mismo nombre y tamaño** (PNG):

| Archivo | Tamaño | Dónde se ve |
|---|---|---|
| icon-192.png | 192 × 192 | Cabecera de la app, pantalla de acceso y acceso directo |
| icon-512.png | 512 × 512 | Acceso directo e instalación en PC |
| icon-maskable-512.png | 512 × 512 | Acceso directo en Android. El dibujo tiene que quedar dentro del círculo central (dejá un margen de 10 % de cada lado con el color de fondo) |
| apple-touch-icon.png | 180 × 180 | Acceso directo en iPhone / iPad |
| favicon-32.png | 32 × 32 | Pestaña del navegador |
| logo-sigestec.png | 512 × 512 | Logo completo con el nombre, en la pantalla de acceso (esquinas transparentes) |

Después de reemplazarlos hay que cambiar `sw.js` (subir el número de caché) para que los equipos los tomen.

Cambio 136: logo final (petróleo #0F7A7A, turquesa #19B3B3, ámbar #F4B73F, marfil #F5E9D8). Los íconos chicos y el
maskable llevan solo el «SG» porque el texto no se lee en 32–192 px; el maskable deja el dibujo dentro del círculo central.

Cambio 138: las rutas a los íconos llevan `?v=136` (en index.html, manifest.webmanifest, sw.js, src/account.js y
privacidad.html). Si se vuelven a cambiar los íconos, subir ese número en todos esos lugares además del caché de `sw.js`.
