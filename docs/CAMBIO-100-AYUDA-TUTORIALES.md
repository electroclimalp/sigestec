# Cambio 100 — Centro de ayuda y tutoriales

**Versión:** SIGESTEC v0.5.88  
**Base:** Cambio 99 — v0.5.87

## Implementación
- Acceso permanente a Ayuda desde la cabecera general.
- Recorrido inicial de cinco pasos después de completar la identidad.
- El recorrido puede finalizarse, omitirse y repetirse desde el centro de ayuda.
- El estado se guarda en `settings` con la clave `help-tour-completed`.
- Centro de ayuda con guías de uso y preguntas frecuentes filtrables por texto.
- Contenido incluido en el precache del Service Worker para consulta offline.
- Se explicita el alcance real: almacenamiento local, respaldo/restauración y ausencia actual de sincronización y publicación en Play Store.

## Persistencia y compatibilidad
No se modifica `DB_VERSION` ni se crean almacenes. Se agrega únicamente una clave independiente en el almacén `settings`; los datos anteriores no se reescriben.

## Verificación
Se ejecutan comprobaciones estáticas, sintaxis JavaScript, pruebas automatizadas existentes y validación del ZIP. La interacción visual debe confirmarse en navegador de escritorio y móvil; no se declara una prueba manual si no se realizó.
