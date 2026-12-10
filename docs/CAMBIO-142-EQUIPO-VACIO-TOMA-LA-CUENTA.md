# Cambio 142: un equipo vacío que inicia sesión trae solo los datos de la cuenta

## Qué pasaba
Juan abrió SIGESTEC en la PC después de actualizar y la vio «como recién instalada»: sin cuenta, sin perfil y sin sincronizar.
La actualización no borra nada: la base local solo suma un almacén nuevo (versión 15, Refrigeración), y se probó subir
de v0.6.23 a main con datos cargados: los datos siguen. La pantalla de bienvenida aparece solo cuando ese navegador no tiene
ningún dato de SIGESTEC (ni perfil, ni modo de acceso, ni sesión). Eso pasa cuando se abre otra dirección
(otro puerto, 127.0.0.1 en vez de localhost, otro navegador) o se borraron los datos del sitio: cada dirección
tiene sus propios datos.

## Qué cambia
Antes, en un equipo vacío, después de iniciar sesión había que volver a cargar «Mi perfil» y después activar la
sincronización a mano. Ahora, si el equipo nunca completó «Mi perfil» y la cuenta ya tiene su espacio de trabajo,
SIGESTEC se vincula solo, baja todo (perfil, clientes, trabajos, documentos) y entra directo al inicio.

- `src/sync.js`: `autoLinkFreshDevice()` (no actúa si la sincronización ya está activa, si el perfil local está completo,
  si no hay sesión, o si la cuenta tiene cero o más de un espacio).
- `src/account.js`: `restoreFromAccount()` con el mensaje «Trayendo tus datos…»; lo usan el inicio de sesión con correo
  y la vuelta de Google (`src/app.js`).
- `sw.js`: un comentario nuevo para que los equipos tomen los archivos nuevos.

## Pruebas
- e2e-sincronizacion 61/61 (4 nuevas: el equipo vacío C no pide «Mi perfil», queda sincronizado sin conflictos, trae
  perfil y clientes, y lo que carga llega al otro equipo).
- e2e-copia-nube 13/13 (el segundo equipo ahora se vincula solo).
- Resto de las pruebas sin cambios, todas bien.
- No probado todavía con el Supabase real ni en la PC de Juan.
