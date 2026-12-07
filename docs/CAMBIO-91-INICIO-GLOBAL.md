# Cambio 91 — Acceso global a Inicio

**Versión:** v0.5.80  
**Base:** Cambio 90 — v0.5.79

## Cambios

- Se incorpora un botón Inicio permanente en la cabecera, junto a Configuración.
- El botón Inicio ejecuta el retorno directo al panel principal desde cualquier módulo o pantalla interna.
- La navegación contextual de las pantallas internas conserva únicamente Atrás; se elimina el acceso contextual redundante a la raíz del módulo.
- En móviles, Inicio y Configuración quedan agrupados en el extremo derecho de la fila superior de controles; conexión y selector de oficio conservan una distribución adaptable.
- En escritorio se conserva la cabecera horizontal.

## Persistencia y compatibilidad

- No se modifica IndexedDB ni su versión (permanece en 10).
- No se alteran datos ni relaciones existentes.
- Se actualiza la caché del Service Worker a `sigestec-shell-v93`.

## Verificaciones

- `node tests/verify.mjs`: correcto.
- `node tests/brand-colors.test.mjs`: correcto.
- Sintaxis JavaScript: verificada con Node.js.
- ZIP: integridad verificada con `unzip -t`.
- No se realizó prueba visual en dispositivos físicos; queda pendiente la comprobación del usuario en móvil.
