# Cambio 103 — Seguridad y respaldo

**Versión:** 0.5.91  
**Base:** Cambio 102 · v0.5.90  
**IndexedDB:** permanece en versión 12; no hay migración ni reescritura de datos.

## Cambios

- Nuevo formato de respaldo v2 con SHA-256 sobre el contenido completo de `stores`, conteo total de registros y cantidad de almacenes.
- Compatibilidad de lectura con respaldos v1 previos (sin checksum); se informa expresamente que no tienen verificación criptográfica.
- Validación previa de estructura, almacenes requeridos, claves primarias e identificadores duplicados dentro de cada almacén.
- Verificación SHA-256 y conteo antes de habilitar restauración v2. Un archivo alterado o dañado se rechaza antes de escribir.
- Antes de restaurar se genera y descarga un respaldo preventivo del estado actual. Si falla la creación/verificación de ese respaldo, no se inicia la restauración.
- La restauración conserva el comportamiento aditivo anterior: reemplaza registros con igual clave y conserva los restantes; la escritura se realiza en una transacción IndexedDB.
- Nueva revisión local de integridad que informa conteos, claves duplicadas y algunas referencias principales sin modificar registros.
- Versionado visible 0.5.91 y caché PWA v105.

## Límites conocidos

- La descarga automática depende de los permisos y comportamiento del navegador. La aplicación no puede confirmar que el usuario haya guardado físicamente el archivo.
- El checksum detecta alteraciones accidentales; no cifra el respaldo ni autentica quién lo creó.
- La revisión de relaciones es preliminar y cubre referencias principales; no certifica integridad referencial completa.
- No se agrega login/PIN local. Un PIN guardado dentro de una PWA local no sería una frontera de seguridad real. Los controles de acceso multiusuario requieren identidad y autorización en servidor, etapa de sincronización.
- No se realizó prueba de restauración sobre la base real del usuario ni prueba visual manual en navegador.

## Verificaciones

Se ejecutan verificaciones estáticas de sintaxis y pruebas automatizadas del proyecto. La restauración dinámica, descarga real en navegador y recuperación desde una copia deben probarse en una instalación de ensayo antes de considerar cerrada la etapa.
