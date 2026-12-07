# Cambio 89 — Identidad comercial y corrección responsive

**Versión:** v0.5.78  
**Base:** Cambio 88 — v0.5.77

## Problemas corregidos

1. El banner priorizaba `displayName` y `name`, por lo que el nombre comercial podía quedar oculto.
2. La configuración pedía tres denominaciones que se solapaban: nombre/razón social, nombre personal visible y nombre comercial.
3. El botón Guardar cambios no declaraba `type="submit"`, mientras el manejador buscaba específicamente un botón de ese tipo. Esto provocaba que el guardado fallara antes de ejecutar la escritura.
4. La grilla móvil de la cabecera asignaba el control de configuración a dos filas y el selector de oficio a una zona solapada, generando una distribución alta y dispersa.

## Comportamiento nuevo

- Se simplifica la edición a dos denominaciones: **Nombre del profesional / titular** (`name`) y **Nombre comercial** (`tradeName`).
- El campo heredado `displayName` no se borra de IndexedDB, pero deja de intervenir en el banner. No se realiza migración destructiva.
- El banner muestra el nombre del profesional/titular como título y el nombre comercial como segunda línea.
- El logo institucional permanece a la derecha.
- El formulario usa un botón explícito `type="submit"`; el guardado confirma la lectura posterior de los campos principales y comunica éxito o error.
- La cabecera móvil se organiza en dos niveles: marca SIGESTEC y controles en una grilla de tres columnas; el selector de oficio ocupa una fila completa.
- Se incrementa la caché del Service Worker para forzar la actualización de recursos.

## Compatibilidad y preservación

- No cambia la estructura ni versión de IndexedDB.
- No se elimina ni transforma ningún registro existente.
- Se conservan propiedades históricas de identidad, incluido `displayName`, para compatibilidad con respaldos y documentos previos.
- No se modifican los módulos de trabajo.

## Validaciones

## Validaciones realizadas

- `node --check` sobre todos los módulos JavaScript, Service Worker y pruebas: correcto.
- `tests/verify.mjs`: correcto.
- `tests/brand-colors.test.mjs`: correcto.
- `DB_VERSION`: permanece en 10.
- Integridad del ZIP (`unzip -t`): correcta.
- No se ejecutó una prueba visual interactiva en navegador real; la comprobación final de distribución móvil queda pendiente en el dispositivo o Chrome responsive del usuario.
