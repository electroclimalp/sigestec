# Cambio 113 — Limpieza de Configuración (v0.6.6)

## Motivo
La pantalla de Configuración mostraba paneles internos de conexión Supabase, diagnóstico de dispositivo y administración de cuenta. Esa interfaz no corresponde al usuario final y exponía complejidad de implementación.

## Cambios
- Eliminados de Configuración los paneles «Conexión con Supabase» y «Cuenta y espacio Electroclima».
- Eliminados de esa pantalla los campos de URL/clave pública, prueba de conexión, UUID del dispositivo, contadores de outbox/conflictos y administración de workspace.
- Se conserva la configuración predeterminada de Supabase en el módulo técnico y el flujo de acceso inicial (correo/Google/invitado).
- No se modifica IndexedDB, sus stores ni sus datos.
- Se incrementa el identificador de caché del Service Worker para evitar servir la interfaz anterior.
- Se actualizan las verificaciones estáticas para impedir que esos paneles reaparezcan en Configuración.

## Alcance y límites
Este cambio es exclusivamente de interfaz y separación de responsabilidades. No activa sincronización, no modifica RLS ni certifica seguridad integral. La autenticación continúa disponible en el acceso inicial; Apple permanece pendiente de configuración del proveedor.
