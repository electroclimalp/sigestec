# SIGESTEC v0.5.92 · Cambio 104
## Preparación de sincronización y expansión

### Alcance implementado
- Se selecciona Supabase como proveedor objetivo para autenticación, PostgreSQL y almacenamiento remoto futuro.
- IndexedDB sube de versión 12 a 13 mediante creación aditiva de `sync_state`, `sync_devices`, `sync_outbox` y `sync_conflicts`.
- Se crea un identificador UUID persistente por instalación en `sync_devices`.
- Configuración muestra el estado real: preparación local; no hay conexión ni transferencia remota habilitada.
- Se agrega una migración SQL inicial con workspaces, miembros, registros versionados y políticas RLS.
- Los almacenes técnicos de sincronización se excluyen del backup de negocio; nunca contienen contraseñas ni claves privadas.

### Lo que NO está implementado todavía
- No existe proyecto Supabase provisionado ni credenciales de conexión.
- No hay login, subida/descarga, sincronización en segundo plano ni multiusuario operativo.
- No se activan operaciones automáticas en outbox: los flujos actuales de escritura y borrado todavía deben integrarse transaccionalmente con ella.
- No se ha resuelto la numeración definitiva/provisional de presupuestos, política de tombstones, archivos adjuntos ni fusiones de instalaciones con datos.
- El SQL es una base de infraestructura que requiere revisión y pruebas en un proyecto Supabase aislado antes de producción.

### Seguridad
- No incluir `service_role` key en la aplicación cliente.
- La clave `anon` tampoco se incorpora todavía; RLS debe ser la barrera real del servidor.
- No subir datos reales en este cambio.
- No mezclar automáticamente una instalación local con un workspace remoto existente.

### Próxima secuencia
1. Crear proyecto Supabase de prueba y aplicar migración SQL.
2. Verificar aislamiento RLS con dos cuentas y workspaces.
3. Implementar RPC transaccional con `baseRevision` e idempotency key.
4. Integrar outbox en todas las escrituras sincronizables, incluidas cascadas coordinadas.
5. Implementar autenticación y flujo de vinculación inicial con backup verificado.
6. Probar dos dispositivos con datos ficticios, conflictos, bajas y recuperación.
7. Solo entonces habilitar piloto con datos reales.

### Verificación de esta versión
La migración local solo crea almacenes nuevos; no reescribe datos de negocio. La conexión remota está deshabilitada por diseño. Las pruebas estáticas no equivalen a una prueba de navegador ni a una prueba real de Supabase.
