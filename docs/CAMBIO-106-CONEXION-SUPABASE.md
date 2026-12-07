# SIGESTEC v0.5.94 · Cambio 106
## Configuración y verificación inicial de Supabase

### Alcance implementado
- Se agrega un módulo aislado para validar la URL base del proyecto Supabase y la clave pública `anon` / `publishable`.
- Se rechazan URL inválidas, credenciales embebidas, parámetros, fragmentos y conexiones HTTP no locales.
- Configuración permite guardar URL y clave pública en el almacén técnico local `sync_state`.
- Se incorpora una prueba explícita contra `/auth/v1/health`, con límite de espera de 10 segundos y mensajes de error orientativos.
- Se registra localmente la fecha de la última comprobación exitosa.
- Se actualiza la caché del Service Worker y su precarga para incluir el nuevo módulo.

### Seguridad y límites
- Solo se debe ingresar la clave pública `anon` / `publishable` del proyecto. Nunca `service_role`, contraseñas ni secretos.
- La clave pública se almacena localmente en IndexedDB para la configuración de esta instalación. No se incluye en los respaldos de negocio.
- La comprobación es una consulta de disponibilidad; no crea sesiones ni autentica a una persona.
- No se crean workspaces ni membresías desde SIGESTEC.
- No se leen ni escriben registros de negocio en Supabase.
- La sincronización continúa desactivada y IndexedDB permanece en versión 13.

### Próximo paso
Implementar autenticación de usuario mediante Supabase Auth, con persistencia y renovación segura de sesión, cierre de sesión y pruebas de acceso. Luego se podrá crear/vincular el workspace Electroclima mediante operaciones controladas.

### Verificación
Se verificó sintaxis de los módulos JavaScript, pruebas unitarias existentes y pruebas estáticas del proyecto. La conexión real requiere que Juan ingrese la URL y clave pública de su proyecto Supabase en Configuración y ejecute la prueba desde la aplicación publicada o servida por HTTPS/localhost. No se declara probada la conexión real en esta entrega.
