# SIGESTEC — Auditoría de estabilización

Base inspeccionada: Cambio 72 · v0.5.66.
Entrega de correcciones: Cambio 73 · v0.5.67.

## Correcciones aplicadas en Cambio 73

1. **Precisión de datos:** se eliminó el redondeo global de la capa IndexedDB. `put()` guarda los valores recibidos sin alterarlos. Se retiró la migración que recorría y reescribía todos los registros al abrir/actualizar el esquema. La función `normalizeStoredValue` se conserva como identidad por compatibilidad, pero ya no modifica valores.
2. **Importación de respaldos:** se eliminó la normalización destructiva al restaurar registros.
3. **PWA:** el manifiesto ahora declara iconos PNG reales de 192×192 y 512×512, con el de 512 preparado también para máscara. Se agregaron referencias de icono al HTML.
4. **Versionado:** título, metadato de versión y versión declarada en los respaldos actualizados a 0.5.67.
5. **Service Worker:** caché incrementada a v80; precarga explícita de iconos; activación inmediata y toma de control; actualización de navegación desde red con fallback offline; limpieza limitada a cachés cuyo nombre comienza con `sigestec-`, sin borrar cachés ajenas del mismo origen.
6. **Actualización del SW:** el registro usa `updateViaCache: 'none'` y solicita una comprobación de actualización.
7. **Esquema de datos:** IndexedDB permanece en versión 10 porque no se modificó la estructura de object stores ni índices.

## Riesgo histórico de precisión

Versiones anteriores ejecutaban redondeo a un decimal al guardar y durante ciertas migraciones. Ese proceso pudo haber cambiado valores ya persistidos. Esta corrección evita nuevas alteraciones, pero **no puede reconstruir automáticamente los decimales originales que ya se hayan perdido**. Para recuperar esos valores se necesitaría un respaldo anterior al redondeo u otra fuente verificable. No se ejecuta ninguna restauración automática ni se inventan decimales.

## Revisión de mantenibilidad y seguridad

- `src/labor.js` concentra una gran cantidad de lógica en un archivo extenso y comprimido. Se mantiene sin refactorizar en esta entrega para reducir el riesgo de regresión funcional. La separación debe hacerse por responsabilidades, con pruebas de equivalencia y en cambios incrementales posteriores.
- El análisis estático contabiliza 69 asignaciones a `innerHTML`, 43 llamadas a `alert()` y 13 llamadas a `confirm()` en `src/`. No se reemplazan masivamente. En varios módulos forman parte del flujo actual; su sustitución transversal podría alterar eventos, validaciones y navegación. Deben revisarse por contexto, especialmente los puntos donde se interpolan datos de usuario.
- Se conserva la estructura de módulos, los stores, índices y contratos de datos existentes.

## Verificaciones automatizadas incorporadas

Ejecutar desde la carpeta raíz:

```bash
node --experimental-default-type=module tests/verify.mjs
for f in src/*.js sw.js; do node --check --input-type=module < "$f" || exit 1; done
```

La prueba estática verifica manifiesto, presencia y dimensiones de iconos, rutas, precarga del Service Worker, versiones, imports relativos y ausencia de redondeo/migración destructiva en la capa de persistencia.

## Verificaciones no declaradas

No se declara como realizada una prueba real en Android ni una instalación efectiva desde Chrome. Tampoco se afirma que GitHub Pages haya desplegado esta entrega: eso debe ocurrir después de subir el ZIP y confirmar el deployment. La validación automatizada no sustituye la prueba de instalación en el dispositivo.
