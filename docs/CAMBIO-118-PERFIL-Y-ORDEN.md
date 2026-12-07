# Cambio 118 · v0.6.11 — Mi perfil y orden de arquitectura (parte 2)

## Mi perfil (pedido de Juan, 2026-12-07)
Toda la personalización del usuario queda en un solo lugar, fácil de encontrar después del login:
- **Dónde:** botón de la cabecera (silueta, ahora «Mi perfil»), tarjeta «Mi perfil» en el inicio y tarjeta «Editar perfil» arriba de Configuración.
- **Qué tiene:** resumen (logotipo o iniciales, nombre, nombre comercial y estado de la cuenta) y cuatro secciones con accesos rápidos:
  1. Cuenta y acceso: con cuenta muestra el correo y «Cerrar sesión»; como invitado, «Crear cuenta» e «Iniciar sesión» (con recuperación de contraseña).
  2. Mis datos: nombre, nombre comercial, CUIT/DNI, teléfono, correo y domicilio (antes en Configuración). Si hay cuenta y el correo está vacío, propone el de la cuenta.
  3. Logotipo de la empresa (antes en Configuración).
  4. Mis colores: genera la paleta desde el logotipo de la empresa y permite asignar la función de cada color (antes «Crear tema desde un logotipo» en Apariencia, con un segundo logo aparte). Vista previa, «Descartar» y «Usar mis colores».
- Invitado y cuenta usan lo mismo: los datos se guardan en este dispositivo (settings `identity` y `appearance`; sin cambios de esquema).
- **Configuración** conserva las paletas predefinidas, estilo de botones, tamaño de texto y espaciado, oficios y respaldo. «Mi marca» aparece como opción si ya generaste tus colores, con enlace a Mi perfil. Elegir una paleta predefinida ya no borra tus colores: podés volver a «Mi marca» cuando quieras.
- Ayuda: nueva pregunta «¿Dónde cambio mis datos, mi logotipo o mis colores?».

## Orden de arquitectura
- `app.js` 73 KB → 16 KB: arranque, navegación e inicio. Nuevos: `app-context.js` (estado compartido), `account.js` (pantalla de acceso, cuenta, administración de plataforma), `settings.js` (configuración inicial y Configuración), `profile.js` (Mi perfil), `backup.js` (respaldo), `appearance.js` (temas).
- `styles.css` 104 KB → índice de `@import` de 7 hojas en `css/` (mismo contenido y mismo orden; 07-perfil.css es nuevo). index.html y los informes DPMS siguen cargando `styles.css`.
- El motor DPMS no se tocó.

## Verificación (contenedor, Chromium headless)
- La división de app.js se comparó antes de agregar Mi perfil: 39 pasos de acceso, configuración, apariencia, logotipo, paleta de marca, oficios y respaldo idénticos a v0.6.10.
- Recorrido de presupuestos, trabajos, mediciones y documentación (65 pasos, 14 impresiones): idéntico a v0.6.10 salvo el nombre del botón de la cabecera.
- Nueva `tests/e2e-perfil.cjs`: 27/27 (invitado, datos, logotipo, colores, Configuración, cuenta simulada y cierre de sesión).
- Todas las pruebas: verify, unifilar-config, aea-review, unifilar-boards, brand-colors, print-engine, papelera 28/28 y 9 E2E (178 comprobaciones).
- verify.mjs: tope de 40 KB por archivo de src/ (excepto unifilar.js, unifilar-engine.js, dpms.js y el archivo de datos de materiales) y control de que styles.css importe y el SW precargue todas las hojas de css/.

## Limitaciones
- La sesión real con Supabase no se probó en este contenedor (sin red): se simuló la respuesta del servidor.
