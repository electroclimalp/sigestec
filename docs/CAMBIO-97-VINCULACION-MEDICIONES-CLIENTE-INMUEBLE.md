# SIGESTEC — Cambio 97 · v0.5.85

## Objetivo
Corregir la vinculación de mediciones y ensayos para que la identidad del cliente y del inmueble no dependa obligatoriamente de una carpeta de trabajo.

## Cambios funcionales
- El alta desde el módulo de mediciones solicita cliente e inmueble.
- La asociación a un trabajo pasa a ser opcional y se filtra por el cliente/inmueble seleccionados.
- El formulario del ensayo permite consultar y modificar cliente, inmueble y trabajo asociado; ya no quedan bloqueados por el contexto de apertura.
- Cada nuevo registro guarda `clientId` y `propertyId` directamente, además del `jobId` opcional.
- La ficha del ensayo muestra cliente, datos de contacto, inmueble, dirección y trabajo asociado si existe.
- Los PDF resuelven cliente e inmueble desde los vínculos directos; para registros históricos sin esos campos, mantienen la resolución heredada a través de `jobId`.
- El historial y la biblioteca documental pueden abrir y exportar ensayos sin trabajo asociado.
- Las fichas de clientes e inmuebles incluyen las mediciones directamente vinculadas en sus contadores y bloquean la eliminación si existen registros asociados.

## Compatibilidad y persistencia
- No se cambia `DB_VERSION` (permanece en 10).
- No se reescriben registros existentes ni se migran datos automáticamente.
- Los ensayos históricos siguen usando `jobId` y resuelven cliente/inmueble a través del trabajo. Al editar y guardar, el formulario captura los vínculos directos.
- No se altera la lógica de evaluación técnica PAT ni ningún resultado profesional registrado.

## Verificación
- Pruebas estáticas específicas de vínculos directos, compatibilidad histórica y trabajo opcional.
- Sintaxis de todos los módulos y pruebas automatizadas del proyecto.
- Integridad del ZIP.
- No se declara prueba visual manual de navegador si no se ejecutó.
