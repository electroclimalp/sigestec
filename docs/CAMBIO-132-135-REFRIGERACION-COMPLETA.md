# Cambios 132 a 135 (v0.6.26) · Refrigeración completa

## 132 · Catálogo de mano de obra y materiales
- src/refrigeration-catalog.js: 20 tareas (visitas, instalación por capacidad, preinstalación, desinstalación, mantenimiento, reparaciones). Precios de referencia:
  - CAR (Cámara Argentina de Refrigeración, publicada con la Cámara Patagónica), lista de noviembre 2026 y, para lo que no tiene valor nuevo, la de principios de 2026. Datos tomados de la publicación de todoresuelto.com sobre la lista CAR (conviene confirmarlos con la cámara).
  - CAIM (Cámara Argentina de Instaladores Matriculados), septiembre–diciembre 2026, según iProfesional (11/11/2026); se usa el punto medio entre mínimo y máximo.
  - Con dos referencias se promedian. Regiones: las mismas de Electricidad; se aplica `region.factor` (Chubut y Río Negro ×1,3, estimativo). Las tareas sin referencia (metro adicional, conexión eléctrica, carga de gas sin fuga) muestran «Poner mi precio» (queda como valor regional, igual que «Editar valor regional»).
- labor-pricing.js: `itemPrice` deriva los ítems `tradeCatalog` a `tradeItemPrice`.
- Biblioteca de materiales de instalación y reparación (67 artículos; v3 con las correcciones de Juan: cinta de PVC aislante con y sin adhesivo en blanca, roja y gris; manguera cristal 5/8"; cables TPR tipo taller IRAM NM 247-5 y subterráneo IRAM 2178 de 3 × 1,5, 3 × 2,5, 3 × 4, 5 × 1,5, 5 × 2,5, 5 × 4, 7 × 1,5 y 7 × 2,5, sin instrumentos ni insumos del técnico), sembrada por `ensureTradeMaterialLibrary` con `tradeId: 'refrigeration'`; nombres distintos de la biblioteca eléctrica (la sincronización usa el nombre). El editor de listados ahora muestra solo los materiales del oficio del listado.

## 133 · Cálculo completo de frigorías (src/refrigeration-load.js)
Método simplificado por componentes: sol por ventanas por orientación (hemisferio sur) y protección, conducción por vidrio, paredes por material y orientación, techo, personas por actividad, iluminación y equipos (W × 0,86), aire exterior (sensible 0,29 × ΔT y humedad 0,72 × Δw) y margen de seguridad. Resultado en frigorías/h y W, frigorías por m² y equipo sugerido. Se guarda (cliente, inmueble y trabajo opcionales) y se imprime.

## 134 · Planilla de puesta en marcha / mantenimiento / reparación (src/refrigeration-equipment.js)
Chequeos antes y después de la puesta en marcha (OK / No / No aplica + nota), tareas de mantenimiento, falla y trabajo realizado en reparaciones; mediciones (hermeticidad, vacío, presiones en psi, temperaturas, tensión y corriente, gas agregado) con recalentamiento, subenfriamiento y salto térmico calculados; instrumentos de Refrigeración usados (copia de sus datos).

## 135 · Constancia e historial
Constancia imprimible con firmas del técnico y del cliente, e historial de cada equipo. Los equipos se unen a cliente e inmueble; las planillas, al equipo (y opcionalmente a un trabajo).

## Datos
- Almacén nuevo `refrigeration_records` (DB_VERSION 15), kinds `cooling-load`, `equipment`, `service`. Se sincroniza (no requiere SQL: el servidor acepta cualquier tipo), entra en respaldo (opcional en respaldos viejos) y en la papelera (kind `refrigeration`; un equipo se lleva sus planillas; borrar un trabajo se lleva sus cálculos y planillas; cliente e inmueble con registros quedan bloqueados).
- Documentación técnica muestra en Refrigeración las constancias e informes emitidos. La carpeta del trabajo de Refrigeración lista sus cálculos y planillas.
- SW v141. Prueba nueva: tests/e2e-refrigeracion-completa.cjs (26/26).
