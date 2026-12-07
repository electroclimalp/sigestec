# SIGESTEC v0.5.93 · Cambio 105
## Endurecimiento inicial de permisos Supabase

### Alcance
- Se agrega una segunda migración SQL para el proyecto Supabase de pruebas.
- La creación de un workspace genera automáticamente la membresía `owner` dentro de la misma transacción.
- Se cierran las escrituras directas de `sync_records` desde clientes autenticados. Los cambios de negocio solo se habilitarán mediante una RPC transaccional que valide `baseRevision` e idempotency key.
- Los clientes no pueden autoasignarse roles ni insertar/editar/eliminar membresías.
- Se conserva la lectura según membresía y RLS.
- La aplicación local no se conecta ni transmite información.

### Por qué se hizo antes de crear el proyecto remoto
La migración inicial era una base de infraestructura. Esta revisión evita dos problemas antes de aplicarla: que el usuario creador no quede automáticamente asociado como propietario del workspace y que un miembro con rol `viewer` pueda escribir directamente en la tabla de registros.

### Preparación del entorno de prueba
1. Crear un proyecto Supabase nuevo, separado de cualquier dato real.
2. Abrir SQL Editor.
3. Ejecutar primero `20261201000100_sigestec_sync_foundation.sql`.
4. Ejecutar después `20261201000200_sigestec_rls_hardening.sql`.
5. No cargar datos de SIGESTEC ni pegar claves privadas en la aplicación.
6. La conexión desde SIGESTEC seguirá desactivada hasta completar RPC, autenticación y pruebas RLS con dos cuentas.

### No incluido
- No se habilita login en SIGESTEC.
- No se transmiten datos.
- No hay sincronización ni multiusuario operativo todavía.
- No se implementa la RPC de escritura hasta definir y probar la estrategia de idempotencia y conflictos.

### Verificación
Las comprobaciones de esta versión son estáticas: sintaxis JS, pruebas existentes, inspección de migraciones y ZIP. No se ejecutó PostgreSQL/Supabase real ni una prueba de navegador.
