# Cambio 186 (v0.6.43): mudanza a sigestec.electroclima.ar

## Qué hace
- **Dirección vieja** (`electroclimalp.github.io/sigestec/`): aviso «SIGESTEC se muda» una vez por día hasta la fecha de mudanza (16/12/2026); desde esa fecha, «SIGESTEC se mudó» en cada apertura. Botones: **Llevar mis datos a la dirección nueva** (abre la nueva en otra pestaña y le pasa todo directo, sin archivos), **Abrir la dirección nueva**, **Descargar mi copia** y **Recordarme mañana**. En la bienvenida, franja para que los nuevos empiecen en la dirección nueva.
- **Dirección nueva**: en la bienvenida (equipo vacío), «¿Ya usabas SIGESTEC en la dirección anterior?»: con cuenta, iniciar sesión; como invitado, «Llevar mis datos» desde la vieja o «Restaurar mi copia» con el archivo.
- Ninguna dirección se corta: la vieja sigue funcionando y siempre deja sacar los datos.
- Todo está en `src/mudanza.js`; la fecha y las direcciones, en `MUDANZA` al principio del archivo.
- En localhost no aparece nada. Para verlo: `http://localhost:8000/?probar-mudanza=vieja` o `?probar-mudanza=nueva` (dura hasta cerrar la pestaña).
- Seguridad del pase de datos: la pestaña nueva solo acepta datos de `https://electroclimalp.github.io` y la vieja solo los manda a `https://sigestec.electroclima.ar`. Antes de restaurar se pide confirmación, como en cualquier restauración.

## Cómo se publica la dirección nueva (sin tocar GitHub Pages)
La dirección nueva se sirve con **Cloudflare Pages** desde el mismo repo (gratis, igual que el aula). GitHub Pages sigue sirviendo la vieja.
**No se pone el dominio en GitHub → Settings → Pages**: eso redirige la vieja a la nueva y deja a los invitados sin forma de sacar sus datos.

1. Cloudflare → Workers y Pages → Crear → Pages → Conectar a Git → `electroclimalp/sigestec`. Rama de producción `main`. Preset de framework: ninguno. Comando de compilación: vacío. Directorio de salida: `/`.
2. En el proyecto de Pages → Dominios personalizados → `sigestec.electroclima.ar`. Cloudflare crea solo el registro DNS (la zona ya está en Cloudflare). No tocar `aula`.
3. Supabase de SIGESTEC (`kzjbgspoqljwvibvviaf`) → Authentication → URL Configuration: **Site URL** = `https://sigestec.electroclima.ar/`; en **Redirect URLs** agregar `https://sigestec.electroclima.ar/**` y dejar la vieja.
4. Google Cloud (si el ingreso con Google está activo) → Credenciales → cliente OAuth → Orígenes autorizados de JavaScript: agregar `https://sigestec.electroclima.ar`. El URI de redirección (el de Supabase) no cambia.
5. Probar la dirección nueva: abre, iniciar sesión con Google y con correo, sincroniza.
6. Recién ahí hacer Merge de la PR: aparece el aviso en la vieja.
7. (Opcional) Search Console: agregar la propiedad nueva; el archivo `google10df0681af15f53b.html` ya viaja con la app.

## Después de la mudanza
Cuando ya nadie use la vieja (por ejemplo en febrero), se puede reemplazar lo de GitHub Pages por una página que solo diga «SIGESTEC se mudó» con «Llevar mis datos», o apagar Pages.
