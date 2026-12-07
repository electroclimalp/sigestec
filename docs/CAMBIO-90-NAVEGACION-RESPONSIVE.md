# Cambio 90 — Navegación contextual y cabecera móvil

**Versión:** v0.5.79  
**Base:** Cambio 89 · v0.5.78

## Alcance

- Se elimina el botón Inicio duplicado de la cabecera global.
- El panel principal (`.welcome`) no recibe la barra contextual Atrás / raíz.
- Las pantallas internas conservan la barra contextual con Atrás y acceso a la raíz del área.
- Atrás prioriza los controles de retorno propios de cada módulo para respetar sus flujos internos; si no hay uno disponible, vuelve al panel principal.
- En móvil se compacta la cabecera: marca SIGESTEC alineada en una fila; conexión y configuración en la siguiente; selector de oficio debajo.
- La distribución de escritorio no se altera deliberadamente.

## Datos y compatibilidad

- No se modifica IndexedDB ni su versión (continúa en 10).
- No se cambian registros, identidad comercial, logo ni datos de los módulos.
- Se incrementa el nombre de caché del Service Worker para distribuir los recursos actualizados.

## Verificación

Se ejecutan pruebas estáticas y de integridad del paquete. La comprobación visual en dispositivos físicos y la navegación manual en cada módulo quedan pendientes de validación del usuario.
