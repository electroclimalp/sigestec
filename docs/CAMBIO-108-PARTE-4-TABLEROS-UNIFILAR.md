# Cambio 108 (parte 4) – Tableros editables del unifilar · v0.5.99

Base: v0.5.98. Bloque 1, puntos 1 (parcial), 2, 3 y 6. Motor unifilar v1.0.1 (v1.0.0 + rótulo "S (selectivo)" en el ID;
sin otros cambios, no se reconstruyó). IndexedDB sin cambio de estructura (DB_VERSION 14).

## Qué cambia en el editor
- **Tablero principal (TP):** protección general con In, polos, curva y poder de corte.
  **Diferencial del TP opcional** (No / Sí) con identificación, In (A), IΔn (mA), polos, tipo AC/A/F/B y
  temporización (instantáneo o selectivo S).
- **Tablero seccional (TS):** ITM principal del TS opcional (segunda termomagnética principal) con In, polos, curva y kA.
- **Diferenciales del TS sin límite:** Agregar, Quitar y ordenar (↑ ↓). Cada uno con identificación, In (A),
  IΔn (mA), polos, tipo y temporización, y la lista de circuitos asociados. In e IΔn son campos separados; si se cargan
  con el mismo número se avisa para revisar que no se hayan confundido.
- **Circuitos:** se asigna y reasigna cada circuito a un ID por su nombre, o "Sin ID (justificar)". ITM con In, polos,
  curva y poder de corte; polos/curva/kA se cargan una vez para todos y se pueden cambiar en cada circuito.
  Los circuitos agregados a mano se pueden renombrar y quitar, y ahora SÍ se dibujan (antes se omitían del esquema).
- **Coordinación diferencial TP → TS:** advertencias orientativas, nunca "cumple". Criterio: aguas arriba selectivo (S),
  IΔn aguas arriba ≥ 3 × IΔn aguas abajo, y tipo de aguas arriba no inferior (AC < A < F < B). Un valor mayor en mA por
  sí solo no se toma como selectividad. Siempre se aclara que hay que confirmar con las curvas del fabricante.
- **DPMS modificado:** se guarda la huella del DPMS. Si cambió, aviso con circuitos agregados/quitados y botón
  "Actualizar conservando lo personalizado". No se sobrescribe nada solo. Los datos de cada circuito se emparejan por
  nombre, así un DPMS reordenado no mezcla datos de un circuito con otro.

## Compatibilidad
- Configuración `configVersion: 2`. Los unifilares guardados antes se leen con `migrateConfig()` SIN reescribirlos:
  cada texto de protección (ID 1, ID 2, ID dedicado) pasa a ser un ID propio con la In y el tipo comunes de antes y
  30 mA (lo que dibujaba la versión anterior); se marca "revisá In, IΔn, polos y tipo". Se guardan en v2 recién cuando
  el usuario guarda.

## Pruebas ejecutadas
- `node tests/unifilar-config.test.mjs`: 18/18. Cubre del punto 12: TP sin ID, TP con ID, TP selectivo + TS
  instantáneos, varios ID en TS, tres o más ID, dos termomagnéticas principales, monofásico, trifásico, PAT medida,
  PAT sin medición, DPMS modificado, recuperación de configuraciones; más migración v1, selectividad y validaciones.
- `tests/e2e-tableros-unifilar.cjs` (clics, Chromium): 20/20. Tres ID con datos de Juan (IUG 10 A 1,5 mm², TUG 16 A
  2,5 mm², TUE 20 A 4 mm²), ordenar, ID del TP con advertencias y sin ellas, ITM del TS, guardar, generar SVG, cerrar
  y reabrir el navegador, quitar ID, DPMS modificado y actualizar, unifilar viejo convertido sin reescribirlo.
- Regresión: tests/trash.test.html 28/28, e2e-papelera 20/20, e2e-documentos-borradores 25/25, verify.mjs OK.

## Pendiente (v0.6.0, obligatorio)
Grupo electrógeno, llave de transferencia red/grupo (dos fuentes), ITM del grupo, protector de tensión, protector de
sobretensiones transitorias, borneras uni/bipolares, barras N/PE explícitas, seccionador en el editor. Requiere ampliar
el motor (v1.1.0). El criterio de selectividad usado acá es orientativo y Juan debe confirmarlo.
