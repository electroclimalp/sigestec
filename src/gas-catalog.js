// Cambio 152 (v0.6.30): catálogo de mano de obra y biblioteca de materiales de Gas (con calefacción).
// Solo datos. Precios: lista de precios mínimos sugeridos del Círculo Argentino de Gasistas y Plomeros (CAGP),
// mayo 2026, sin materiales, viáticos ni movilidad (publicada por La Gaceta el 29/05/2026). No son tarifas oficiales.
// Una tarea sin referencia queda sin precio hasta que el técnico carga el suyo («Poner mi precio»).

export const GAS_SOURCES = Object.freeze({
  cagp: { name: 'CAGP · Círculo Argentino de Gasistas y Plomeros', date: 'Mayo 2026', ipcBase: '2026-05', note: 'Precios mínimos sugeridos, sin materiales, viáticos ni movilidad.' }
});

// [id, categoría, tarea, unidad, {fuente: valor o [mínimo, máximo]}, nota]
const LABOR = [
  ['gas-01', 'Cañerías', 'Cañería enterrada o embutida (epoxi o termofusión)', 'metro', { cagp: 56461 }, 'Incluye zanjeo o canaleta.'],
  ['gas-02', 'Cañerías', 'Cañería a la vista, amurada a vigas o techos', 'metro', { cagp: 37646.62 }],
  ['gas-03', 'Cañerías', 'Conexión básica por boca', 'boca', { cagp: 301164.10 }],
  ['gas-04', 'Artefactos', 'Instalación de estufa sin salida al exterior', 'unidad', { cagp: 96244.51 }],
  ['gas-05', 'Artefactos', 'Instalación de pantalla infrarroja o leño a gas', 'unidad', { cagp: 85924.17 }, 'La lista lo publica como valor «desde».'],
  ['gas-06', 'Artefactos', 'Instalación de calefactor de tiro balanceado horizontal (TBH)', 'unidad', { cagp: 128475.57 }],
  ['gas-07', 'Artefactos', 'Instalación de calefactor de tiro balanceado en U (TBU)', 'unidad', { cagp: 188224.16 }],
  ['gas-08', 'Artefactos', 'Instalación de calefón de tiro natural', 'unidad', { cagp: 128475.52 }],
  ['gas-09', 'Artefactos', 'Instalación de calefón de tiro balanceado', 'unidad', { cagp: 188224.16 }],
  ['gas-10', 'Artefactos', 'Instalación de termotanque (base)', 'unidad', { cagp: 131763.24 }],
  ['gas-11', 'Artefactos', 'Conexión de cocina o anafe', 'unidad', {}],
  ['gas-12', 'Calefacción', 'Instalación de calefactor central', 'unidad', { cagp: 527025.87 }],
  ['gas-13', 'Calefacción', 'Montaje de caldera con salida de conducto y codo hasta 1 m', 'unidad', { cagp: 285841.50 }],
  ['gas-14', 'Calefacción', 'Puesta en marcha de calefacción con purgado, hasta 10 radiadores', 'unidad', { cagp: 207047.47 }],
  ['gas-15', 'Calefacción', 'Instalación de radiador', 'unidad', {}],
  ['gas-16', 'Mantenimiento', 'Service de estufa y limpieza de hollín', 'unidad', { cagp: [75186.90, 94116.55] }, 'Según el modelo; se toma el punto medio.'],
  ['gas-17', 'Mantenimiento', 'Mantenimiento de calefón', 'unidad', { cagp: 75284.31 }],
  ['gas-18', 'Mantenimiento', 'Mantenimiento de termotanque', 'unidad', { cagp: 94116.55 }],
  ['gas-19', 'Mantenimiento', 'Revisión de artefacto con planilla y constancia', 'unidad', {}],
  ['gas-20', 'Reparaciones', 'Cambio de termocupla (cocina o calefón)', 'unidad', { cagp: 56461 }],
  ['gas-21', 'Reparaciones', 'Cambio de diafragma de calefón', 'unidad', { cagp: 90468.01 }],
  ['gas-22', 'Pruebas y trámites', 'Prueba manométrica de hermeticidad, hasta 3 artefactos', 'prueba', { cagp: 112939.85 }],
  ['gas-23', 'Pruebas y trámites', 'Trámite completo de instalación, hasta 3 bocas', 'trámite', { cagp: 489388.26 }, 'Lo hace y firma el gasista matriculado ante la distribuidora.'],
  ['gas-24', 'Pruebas y trámites', 'Trámite completo de instalación, hasta 10 bocas', 'trámite', { cagp: 677612.42 }, 'Lo hace y firma el gasista matriculado ante la distribuidora.']
];
export const GAS_LABOR = Object.freeze(LABOR.map(([id, category, name, unit, tradePrices, note]) =>
  Object.freeze({ id, tradeId: 'gas', tradeCatalog: true, category, name, unit, tradePrices, note: note || '' })));
export const GAS_SOURCES_NOTE = 'Fuente: lista de precios mínimos sugeridos del Círculo Argentino de Gasistas y Plomeros, mayo 2026, sin materiales, viáticos ni movilidad. Es una lista nacional: en cada provincia se aplica el factor de su zona según la escala salarial de la UOCRA. No constituye una tarifa oficial. Las tareas sin referencia quedan para que cargues tu precio.';

// Biblioteca de materiales de instalación de gas y calefacción. Los nombres no repiten los de otros oficios
// (la sincronización identifica estos artículos por el nombre).
const M = (category, unit, name, standard = '') => ({ category, unit, name, standard });
export const GAS_MATERIAL_LIBRARY = Object.freeze([
  ...['1/2"', '3/4"', '1"', '1 1/4"'].map(d => M('Cañería', 'metro', `Caño de acero con revestimiento epoxi para gas ${d}`)),
  ...['20 mm', '25 mm', '32 mm'].map(d => M('Cañería', 'metro', `Caño para gas por termofusión ${d}`)),
  ...['1/2"', '3/4"', '1"'].flatMap(d => [M('Accesorios', 'unidad', `Codo epoxi para gas ${d}`), M('Accesorios', 'unidad', `Te epoxi para gas ${d}`), M('Accesorios', 'unidad', `Cupla epoxi para gas ${d}`), M('Accesorios', 'unidad', `Unión doble para gas ${d}`)]),
  ...['20 mm', '25 mm'].flatMap(d => [M('Accesorios', 'unidad', `Codo termofusión para gas ${d}`), M('Accesorios', 'unidad', `Te termofusión para gas ${d}`)]),
  ...['1/2"', '3/4"', '1"'].map(d => M('Llaves', 'unidad', `Llave de paso para gas ${d}`)),
  M('Llaves', 'unidad', 'Conector flexible para artefacto de gas'),
  M('Accesorios', 'unidad', 'Sellador para roscas de gas'),
  M('Accesorios', 'unidad', 'Pintura epoxi para reparación de revestimiento'),
  ...['10 × 20 cm', '15 × 15 cm', '20 × 20 cm', '20 × 30 cm'].map(s => M('Ventilación', 'unidad', `Rejilla de ventilación fija ${s}`)),
  ...['3"', '4"', '5"'].flatMap(d => [M('Conductos', 'metro', `Conducto de chapa galvanizada para gas ${d}`), M('Conductos', 'unidad', `Codo de chapa para conducto ${d}`), M('Conductos', 'unidad', `Sombrerete para conducto ${d}`)]),
  M('Gas envasado', 'unidad', 'Regulador para cilindro de gas envasado'),
  M('Gas envasado', 'unidad', 'Colector para batería de cilindros'),
  M('Gas envasado', 'unidad', 'Chicote flexible para cilindro'),
  M('Calefacción', 'elemento', 'Elemento de radiador de aluminio'),
  M('Calefacción', 'unidad', 'Válvula termostatizable para radiador'),
  M('Calefacción', 'unidad', 'Detentor para radiador'),
  M('Calefacción', 'unidad', 'Purgador para radiador'),
  M('Calefacción', 'juego', 'Ménsulas para radiador'),
  ...['16 mm', '20 mm', '25 mm'].map(d => M('Calefacción', 'metro', `Caño multicapa para calefacción ${d}`)),
  M('Calefacción', 'unidad', 'Vaso de expansión para calefacción'),
  M('Calefacción', 'unidad', 'Colector de distribución para calefacción'),
  M('Repuestos', 'unidad', 'Termocupla universal'),
  M('Repuestos', 'unidad', 'Diafragma (membrana) para calefón'),
  M('Repuestos', 'unidad', 'Piloto para artefacto de gas'),
  M('Repuestos', 'unidad', 'Válvula de seguridad para artefacto de gas')
]);
