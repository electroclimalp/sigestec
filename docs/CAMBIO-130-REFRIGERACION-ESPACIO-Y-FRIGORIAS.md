# Cambio 130 (v0.6.24) · Refrigeración: espacio propio y cálculo básico de frigorías

Primer Cambio de la etapa "completar los demás oficios", empezando por Refrigeración (aire acondicionado).

## Qué cambia
- **Operaciones técnicas** con el oficio Refrigeración ya no muestra el cartel de "espacio inicial": abre una pantalla propia (src/refrigeration.js), igual que Electricidad, con cuatro tarjetas:
  - Cálculo básico de frigorías.
  - Trabajos de refrigeración (expedientes filtrados por el oficio).
  - Presupuestos (en el oficio Refrigeración).
  - Instrumentos.
  - Un recuadro con lo que viene (catálogo, cálculo completo, planilla de puesta en marcha, constancia e historial de equipos).
- **Cálculo básico de frigorías**: varios ambientes; largo × ancho × alto × factor (50 fresco / 60 caluroso), en frigorías/h y watts (1 kcal/h = 1,163 W; a pedido de Juan no se usa BTU en el oficio), con el equipo comercial sugerido (2.250 / 3.000 / 4.500 / 5.500 / 6.000 / 7.500 / 9.000 / 12.000 / 15.000 frigorías) y total. Por ahora no se guarda: es una calculadora rápida. El cálculo completo para comercios e industrias (que se guarda en el trabajo) va en un Cambio posterior.
- Ayuda y recorrido mencionan Refrigeración. TRADE_CATALOG: refrigeration pasa a "En desarrollo".

## Lo que NO se tocó
Electricidad, unifilar y su simbología, sincronización, base de datos (DB_VERSION 14). No hace falta SQL en Supabase.

## Archivos
src/refrigeration.js (nuevo), css/10-refrigeracion.css (nuevo), src/app.js, src/help.js, src/workspaces.js, styles.css, sw.js (v139), index.html, tests/verify.mjs, tests/e2e-refrigeracion.cjs (nuevo, 14/14).
