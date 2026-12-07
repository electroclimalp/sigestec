# Cambio 119 · v0.6.12 — Ingreso con Google, botón «Ingresar / Mi perfil» y mostrar contraseña

## Qué cambia
- **Continuar con Google** en la pantalla de acceso y en Mi perfil › Cuenta y acceso, junto a crear cuenta / iniciar sesión por correo (verificación de correo obligatoria, igual que antes) y el modo invitado.
  - Flujo PKCE de Supabase Auth (`src/supabase-auth.js`): verificador aleatorio guardado en `sync_state` (`oauth-pkce`), redirección a `/auth/v1/authorize?provider=google&code_challenge_method=s256`, vuelta a la misma dirección con `?code=` y canje en `/auth/v1/token?grant_type=pkce`. Sin secretos en el navegador.
  - Antes de salir de la app consulta `/auth/v1/settings`: si Google no está habilitado en Supabase avisa y no redirige.
  - Al volver: guarda la sesión, limpia la dirección y, si es el primer inicio, propone nombre y correo de la cuenta de Google. Errores (cancelación, código usado u otra ventana) se muestran en Mi perfil o en la pantalla de acceso.
  - Mi perfil muestra con qué se ingresa («Ingresás con: Google»).
- **Botón de la cabecera**: sin sesión dice «Ingresar» (ícono de entrada); con sesión muestra tus iniciales o tu logotipo y «Mi perfil». En los dos casos abre Mi perfil, donde están las opciones de ingreso y tus datos. Reemplaza el símbolo ♙.
- **Mostrar / ocultar contraseña** en iniciar sesión y crear cuenta (pantalla de acceso y Mi perfil). Al crear cuenta se recuerda el mínimo de 8 caracteres.
- Guía para habilitar Google: `docs/GUIA-GOOGLE-LOGIN.md`.

## Verificación (contenedor, Chromium headless; Supabase y Google simulados)
- `tests/e2e-google-acceso.cjs` 20/20: botón sin habilitar, parámetros PKCE, desafío = SHA-256 del verificador, limpieza de la dirección, sesión y modo cuenta, propuesta de nombre/correo, cabecera Ingresar ↔ Mi perfil, cierre de sesión, error de Google y código reutilizado, mostrar/ocultar contraseña.
- Todas las pruebas anteriores pasan (verify, unitarias, papelera 28/28 y 10 E2E, 198 comprobaciones).
- verify.mjs: se invierten las comprobaciones del Cambio 116 que exigían que no hubiera Google, y se agregan las del flujo PKCE y del botón.

## Limitaciones
- El ingreso real con Google no se pudo probar desde el contenedor (sin red). Hace falta crear la credencial y probarlo en localhost:8000 siguiendo la guía.
