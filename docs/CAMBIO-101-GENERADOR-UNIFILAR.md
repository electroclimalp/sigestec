# Cambio 101 — Generador de esquemas unifilares

**Versión:** SIGESTEC v0.5.89  
**Cambio:** 101  
**Base:** v0.5.88 / Cambio 100

## Ubicación
Operaciones técnicas → Electricidad → Esquemas unifilares. Es una opción independiente, al mismo nivel que DPMS y Mediciones e inspecciones; no está anidada dentro de ninguna de ellas.

## Funcionamiento
- Selección de un DPMS guardado y recuperación de trabajo, cliente, inmueble y detalle de circuitos.
- Capa complementaria para alimentación, tableros, protecciones generales/diferenciales, secciones, asignación diferencial y símbolos por circuito.
- Alta de circuitos o cargas adicionales con símbolo configurable.
- Datos de PAT: esquema, conductor PE, tipo/cantidad/longitud de electrodos, resistencia medida y fecha.
- Guardado local de la configuración por DPMS.
- Validación con errores y advertencias separados; el botón de generación permanece bloqueado si hay errores.
- Exportación SVG e impresión/guardado como PDF.

## Persistencia y compatibilidad
Se incrementa IndexedDB de versión 11 a 12 y se agrega `unifilar_configs` con índices por trabajo, cliente, inmueble y DPMS. No se modifican registros anteriores. Se amplía el respaldo para incluir configuraciones unifilares y se mantiene la restauración de respaldos anteriores sin esos almacenes opcionales.

## Límites
La generación gráfica no certifica por sí sola la instalación. El profesional debe revisar dimensionamiento, selectividad, poder de corte, ampacidad, caída de tensión, PAT y normativa aplicable. Los símbolos disponibles son un catálogo inicial ampliable.
