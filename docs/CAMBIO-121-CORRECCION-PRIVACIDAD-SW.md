# Cambio 121 · v0.6.14 — Corrección: la política de privacidad abría SIGESTEC

## Falla
Con la app instalada o ya visitada (service worker activo), el enlace «Política de privacidad» abría otra vez SIGESTEC.
Causa: en el Cambio 120 se coló un argumento de más en `cache.put` del service worker; fallaba y respondía con la copia de `index.html`. Además, desde antes, cualquier página abierta se guardaba en la caché con el nombre `index.html`.

## Arreglo
- `sw.js` (v128): la propia app se guarda como `index.html`; las demás páginas (privacidad.html, archivo de verificación de Google) con su nombre. Sin conexión, primero busca la página pedida.
- `src/supabase-auth.js`: el aviso «La eliminación de cuentas todavía no está habilitada» solo aparece si la función no existe (PGRST202 / 404). Cualquier otro error se muestra tal cual.
- SQL 005: agrega `notify pgrst, 'reload schema';` al final (no hace falta volver a correrlo).
- Se incluye `google10df0681af15f53b.html` (verificación de Search Console) en la raíz.

## Pruebas
- Nueva `tests/e2e-sw-paginas.cjs` con el service worker activo: 6/6. Con el sw.js de v0.6.13 reproduce la falla (2 fallos).
- `e2e-eliminar-cuenta` 15/15 (nuevo caso: error de permiso muestra el error real). Suite completa en verde.
