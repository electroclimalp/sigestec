# SIGESTEC — Cambio 116 · v0.6.9

## Problema corregido
La pantalla de acceso solo se mostraba durante el primer inicio. Una vez guardado `access-mode=guest`, el usuario podía seguir trabajando pero no encontraba una vía permanente para crear una cuenta o iniciar sesión.

## Cambios
- Acceso global «Cuenta y acceso» en la cabecera.
- Vista de cuenta que distingue sesión autenticada y modo invitado.
- Alta con correo y contraseña, con verificación obligatoria del correo.
- Inicio de sesión y recuperación de contraseña por correo.
- Se elimina Google OAuth y cualquier opción de acceso social de las pantallas de SIGESTEC.
- Se conserva el modo invitado.
- Recuperación de contraseña mediante Supabase Auth.
- Cierre de sesión con retorno al modo invitado.
- Se conserva IndexedDB: no se borra, migra ni reinicializa ningún dato de trabajo.
- Se aclara que autenticarse no implica sincronización ni vinculación automática de registros.

## Seguridad y alcance
- No se requiere configurar Google Cloud, OAuth, dominios autorizados ni verificación de marca.
- La cuenta propietaria de plataforma se dará de alta mediante correo confirmado y asignación manual del UUID en Supabase; el privilegio sigue protegido por TOTP/AAL2.
- La autorización de plataforma continúa consultándose en Supabase; el botón de cuenta no concede roles.
- No se modifica ninguna política ni migración SQL.
- No se habilita el motor de sincronización.
- La sesión se guarda en `sync_state` como antes.
- El cierre de sesión elimina la sesión remota y la referencia de workspace activo, pero conserva los stores de datos locales.

## Verificación
Se ejecutan verificaciones estáticas de sintaxis JavaScript y la suite `tests/verify.mjs`. No se consideran probados el envío real de correo, login ni cierre de sesión contra el proyecto Supabase hasta realizar pruebas manuales con credenciales reales. La entrega de correo a usuarios externos requiere configurar SMTP; no se incluye en este cambio.
