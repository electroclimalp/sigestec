# SIGESTEC · Controles de seguridad operativa para GitHub y Supabase

Este documento separa la seguridad de la cuenta, el repositorio, el proyecto Supabase y los datos de cada usuario.

## GitHub — antes de subir el repositorio

1. Mantener el repositorio **privado** durante el desarrollo y antes del lanzamiento.
2. Dejar a Juan como único propietario/admin. Revisar Settings → Collaborators and teams y retirar accesos que no reconozca.
3. En la cuenta GitHub, activar 2FA y passkey; guardar recovery codes fuera de la notebook. Revisar sesiones activas y aplicaciones OAuth autorizadas.
4. En Settings → Rules → Rulesets, crear un ruleset para `main`:
   - Require a pull request before merging.
   - Require status checks (cuando estén definidos los workflows de pruebas).
   - Block force pushes.
   - Restrict deletions.
   - No permitir bypass salvo el propietario de confianza; si se exige revisión por otra persona, no habilitar esa regla hasta tener un segundo revisor real.
5. Activar Secret scanning y Push protection si el plan lo permite. Activar Dependabot alerts/security updates.
6. No guardar claves privadas, service-role, tokens personales, contraseñas OAuth ni secretos de firma en el repositorio. La clave `sb_publishable` es pública por diseño; no es un secreto.
7. Revisar GitHub Actions: permisos mínimos (`contents: read` por defecto), no ejecutar workflows de forks con secretos y proteger los secretos de publicación.
8. Mantener una copia local/externa del repositorio y los ZIP versionados. GitHub no reemplaza los respaldos.

**Límite:** un administrador del repositorio puede cambiar o quitar reglas si conserva permisos administrativos. La protección de cuenta (2FA/passkey), la revisión de sesiones y el control de colaboradores son esenciales. Si el repositorio se hace público, el código fuente deja de ser confidencial.

## Supabase — antes de habilitar sincronización

1. Proteger la cuenta del Dashboard con MFA; revisar Organization → Members y Project → Team/Access. Mantener solo integrantes reconocidos.
2. No compartir credenciales de Dashboard ni claves secretas. No colocar `service_role` o secret keys en SIGESTEC, GitHub, capturas o mensajes.
3. La clave `sb_publishable` puede estar en el cliente. Su exposición no debe dar acceso a datos si RLS, grants y funciones están bien configurados.
4. Aplicar migraciones en orden y revisar RLS/grants de cada tabla expuesta. Las funciones `SECURITY DEFINER` deben usar `search_path` fijo y validar `auth.uid()` y permisos explícitamente.
5. Habilitar confirmación de correo para altas por email. SIGESTEC utiliza correo y contraseña; no requiere configurar proveedores OAuth.
6. Registrar el propietario de plataforma manualmente en `platform_admins` desde SQL Editor, después de verificar que el email de la cuenta esté confirmado. No existe alta pública de administradores.
7. Los privilegios de plataforma requieren TOTP de Supabase Auth y AAL2. El inicio de sesión por correo y contraseña no alcanza AAL2 por sí solo; Supabase exige TOTP para los privilegios de plataforma.
8. Mantener desactivada la sincronización hasta auditar todos los almacenes, RPC, conflictos, tombstones y adjuntos.

## Qué puede y qué no puede impedir SIGESTEC

- Puede impedir que un usuario autenticado se asigne roles, lea workspaces ajenos o invoque operaciones privilegiadas sin autorización server-side.
- Puede impedir que una instalación cualquiera reclame el workspace reservado `Electroclima`.
- No puede impedir que un usuario con acceso al navegador inspeccione el JavaScript que recibe. Por eso no se incluyen secretos ni lógica de autorización confiable exclusivamente en el cliente.
- No puede impedir que alguien con control de la cuenta GitHub o Supabase Dashboard modifique el repositorio o el proyecto. Eso se mitiga protegiendo esas cuentas, limitando miembros y revisando actividad.
