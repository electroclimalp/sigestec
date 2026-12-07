# Guía · Habilitar «Continuar con Google» en SIGESTEC (Cambio 119)

La app ya tiene el botón. Para que funcione, falta crear la credencial en Google y cargarla en Supabase. Se hace una sola vez y lleva unos 15 minutos.
Hasta que esté hecho, el botón avisa «El ingreso con Google todavía no está habilitado» y la app sigue funcionando con correo o como invitado.

Datos de tu proyecto:
- URL de Supabase: `https://kzjbgspoqljwvibvviaf.supabase.co`
- Dirección de retorno que va en Google (redirect URI): `https://kzjbgspoqljwvibvviaf.supabase.co/auth/v1/callback`

## 1. Google Cloud (https://console.cloud.google.com)
1. Arriba a la izquierda, creá un proyecto nuevo, por ejemplo «SIGESTEC».
2. Menú → **Google Auth Platform** (puede figurar como «APIs y servicios › Pantalla de consentimiento de OAuth») → **Comenzar**.
   - Nombre de la app: SIGESTEC. Correo de asistencia: el tuyo.
   - Público (Audience): **Externo**.
   - Datos de contacto: tu correo. Aceptá y creá.
3. **Acceso a datos (Data Access)**: dejá solo los permisos básicos `openid`, `.../auth/userinfo.email` y `.../auth/userinfo.profile`. Con estos permisos básicos Google no exige verificación.
4. **Clientes (Clients) → Crear cliente**:
   - Tipo: **Aplicación web**.
   - Orígenes autorizados de JavaScript: `http://localhost:8000` (y más adelante la dirección pública de la app, por ejemplo `https://TU-USUARIO.github.io`).
   - URI de redireccionamiento autorizados: `https://kzjbgspoqljwvibvviaf.supabase.co/auth/v1/callback`
   - Crear. Copiá el **ID de cliente** y el **Secreto del cliente** (el secreto va solo en Supabase, nunca en la app).
5. **Público (Audience)**: mientras esté «En prueba», solo pueden entrar los correos que agregues como usuarios de prueba. Cuando quieras abrirlo a todos, tocá **Publicar app** → En producción. Con permisos básicos no hace falta pagar ni esperar verificación. La verificación de marca (logo y nombre) es opcional.

## 2. Supabase (https://supabase.com/dashboard → tu proyecto)
1. **Authentication → Sign In / Providers → Google**: activá «Enable Sign in with Google», pegá el ID de cliente y el secreto, y guardá.
2. **Authentication → URL Configuration**:
   - Site URL: la dirección principal de la app (por ahora puede ser `http://localhost:8000`).
   - Redirect URLs: agregá `http://localhost:8000/**` y, cuando la publiques, también la dirección pública con `/**` al final.

## 3. Probar
1. Abrí `http://localhost:8000/` (recargá con Ctrl+F5 para tomar la versión 0.6.12).
2. Tocá **Ingresar** en la cabecera → **Continuar con Google** → elegí tu cuenta.
3. Volvés a SIGESTEC con la sesión iniciada: el botón de la cabecera muestra tus iniciales (o tu logo) y «Mi perfil». En Mi perfil › Cuenta y acceso dice «Ingresás con: Google».

## Notas
- Si alguien ya tenía cuenta por correo y entra con Google usando el mismo Gmail, Supabase lo vincula a la misma cuenta (el correo verificado es el mismo).
- En la pantalla de Google va a figurar `kzjbgspoqljwvibvviaf.supabase.co`. Para que figure tu dominio hace falta un dominio propio en Supabase, que es pago. Es opcional.
- Correo de verificación: el servidor de correo que Supabase trae por defecto solo envía a direcciones del equipo del proyecto, y pocos mensajes por hora. Para clientes reales que se registren por correo hay que configurar un SMTP propio (por ejemplo Brevo o Resend, que tienen planes gratuitos) en Authentication → Emails → SMTP Settings. Quienes entran con Google no necesitan ese correo.
