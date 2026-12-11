// Cambio 132 (v0.6.26): catálogo de mano de obra y biblioteca de materiales de Refrigeración (aire acondicionado).
import { applyIpc, ipcMethodNote, ipcRegionNote } from './ipc.js';
import { GAS_LABOR, GAS_SOURCES, GAS_SOURCES_NOTE } from './gas-catalog.js';
import { CONSTRUCTION_LABOR, CONSTRUCTION_SOURCES, CONSTRUCTION_SOURCES_NOTE } from './construction-catalog.js';
import { PLUMBING_LABOR, PLUMBING_SOURCES, PLUMBING_SOURCES_NOTE } from './plumbing-catalog.js';
// Solo datos y funciones puras. Los precios son referencias publicadas por cámaras del sector: no son tarifas oficiales.
// Una tarea sin referencia queda sin precio hasta que el técnico carga el suyo («Poner mi precio»).

export const REFRIGERATION_SOURCES = Object.freeze({
  car: { name: 'CAR · Cámara Argentina de Refrigeración (con la Cámara Patagónica)', date: 'Noviembre 2026', ipcBase: '2026-11', note: 'Lista sugerida de mano de obra; no discrimina provincia.' },
  carPrev: { name: 'CAR · Cámara Argentina de Refrigeración (con la Cámara Patagónica)', date: 'Principios de 2026', ipcBase: '2026-01', note: 'Ítems de la lista de principios de 2026 que no tienen valor más nuevo publicado.' },
  caim: { name: 'CAIM · Cámara Argentina de Instaladores Matriculados', date: 'Septiembre–diciembre 2026', ipcBase: '2026-09', note: 'Valores recomendados sin materiales; se toma el punto medio entre mínimo y máximo.' }
});

const INCLUDES_3M = 'Incluye hasta 3 m de cañería según la lista de referencia. Los metros adicionales se cotizan aparte.';
// [id, categoría, tarea, unidad, {fuente: valor o [mínimo, máximo]}, nota]
const LABOR = [
  ['rf-1', 'Visitas y diagnóstico', 'Visita técnica de diagnóstico y presupuesto', 'servicio', { carPrev: 40000 }],
  ['rf-2', 'Instalación de equipos', 'Instalación de split hasta 2.250 frigorías', 'equipo', { car: 160000, caim: [200000, 220000] }, INCLUDES_3M],
  ['rf-3', 'Instalación de equipos', 'Instalación de split de 3.000 frigorías', 'equipo', { car: 160000, caim: [250000, 270000] }, INCLUDES_3M],
  ['rf-4', 'Instalación de equipos', 'Instalación de split de 4.500 frigorías', 'equipo', { car: 200000, caim: [250000, 270000] }, INCLUDES_3M],
  ['rf-5', 'Instalación de equipos', 'Instalación de split de 5.500 a 6.000 frigorías', 'equipo', { car: 250000, caim: [270000, 290000] }, INCLUDES_3M],
  ['rf-6', 'Instalación de equipos', 'Instalación de split de 6.300 a 7.999 frigorías', 'equipo', { car: 270000 }, INCLUDES_3M],
  ['rf-7', 'Instalación de equipos', 'Instalación de split de 8.000 a 8.999 frigorías', 'equipo', { car: 300000 }, INCLUDES_3M],
  ['rf-8', 'Instalación de equipos', 'Instalación de equipo central o roof-top de 9.000 a 14.999 frigorías', 'equipo', { car: 410000 }],
  ['rf-9', 'Instalación de equipos', 'Instalación de equipo de 15.000 a 18.000 frigorías', 'equipo', { carPrev: 440000 }],
  ['rf-10', 'Instalación de equipos', 'Preinstalación estándar en obra nueva', 'equipo', { carPrev: 140000 }],
  ['rf-11', 'Instalación de equipos', 'Montaje de equipo sobre preinstalación existente', 'equipo', { carPrev: 140000 }],
  ['rf-12', 'Instalación de equipos', 'Metro adicional de cañería instalada (sobre los 3 m incluidos)', 'metro', {}],
  ['rf-13', 'Instalación de equipos', 'Conexión eléctrica del equipo', 'equipo', {}],
  ['rf-14', 'Desinstalación', 'Desinstalación de split hasta 6.000 frigorías', 'equipo', { carPrev: 110000, caim: [160000, 180000] }],
  ['rf-15', 'Mantenimiento', 'Limpieza y mantenimiento de split hasta 6.000 frigorías (sin desinstalar)', 'equipo', { carPrev: 80000 }],
  ['rf-16', 'Mantenimiento', 'Limpieza y mantenimiento de split con desinstalación', 'equipo', { carPrev: 110000 }],
  ['rf-17', 'Reparaciones', 'Detección y reparación de fuga con carga de refrigerante (desde)', 'servicio', { carPrev: 110000 }],
  ['rf-18', 'Reparaciones', 'Carga de refrigerante sin reparación de fuga', 'servicio', {}],
  ['rf-19', 'Reparaciones', 'Cambio de capacitor', 'servicio', { carPrev: 80000 }],
  ['rf-20', 'Reparaciones', 'Cambio de placa electrónica', 'servicio', { carPrev: 110000 }]
];

export const REFRIGERATION_LABOR = Object.freeze(LABOR.map(([id, category, name, unit, tradePrices, note]) =>
  Object.freeze({ id, tradeId: 'refrigeration', tradeCatalog: true, category, name, unit, tradePrices, note: note || '' })));

// Cambio 152: también el catálogo de Gas (src/gas-catalog.js). Cada oficio con sus fuentes.
const TRADE_CATALOGS = { refrigeration: REFRIGERATION_LABOR, gas: GAS_LABOR, construction: CONSTRUCTION_LABOR, plumbing: PLUMBING_LABOR };   // Cambio 161: Construcción · Cambio 168: Plomería
const ALL_SOURCES = { ...REFRIGERATION_SOURCES, ...GAS_SOURCES, ...CONSTRUCTION_SOURCES, ...PLUMBING_SOURCES };
export const ALL_TRADE_SOURCES = ALL_SOURCES;  // Cambio 170: cada fuente con su mes (ipcBase)
export const tradeLaborCatalog = tradeId => TRADE_CATALOGS[tradeId] || [];
export const TRADE_SOURCES_NOTE = Object.freeze({
  refrigeration: 'Fuentes: lista sugerida de la Cámara Argentina de Refrigeración junto con la Cámara Patagónica (noviembre 2026 y principios de 2026) y valores recomendados de la Cámara Argentina de Instaladores Matriculados (septiembre–diciembre 2026, punto medio). Cuando hay dos referencias se promedian. Son listas nacionales: en cada provincia se aplica el factor de su zona según la escala salarial de la UOCRA. No constituyen tarifas oficiales. Las tareas sin referencia quedan para que cargues tu precio.',
  gas: GAS_SOURCES_NOTE,
  construction: CONSTRUCTION_SOURCES_NOTE,
  plumbing: PLUMBING_SOURCES_NOTE
});
/** Texto del ajuste regional (Cambio 153: zona de la escala salarial UOCRA). */
export const regionalAdjustLabel = (region = {}) => { const f = Number(region.factor) || 1; if (f === 1) return ''; const n = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(f); return region.uocraZone ? `Ajuste por zona ${region.uocraZone} de la UOCRA (×${n})` : `Ajuste regional (×${n})`; };

const sourceValue = v => (Array.isArray(v) ? (Number(v[0]) + Number(v[1])) / 2 : Number(v));
/** Precio de una tarea del catálogo de un oficio (no Electricidad) para una región. null si no hay referencia. */
export function tradeItemPrice(item, region = {}) {
  const factor = Number(region.factor) || 1;
  // Cambio 170: cada referencia se lleva desde el mes de su lista al último IPC publicado (si el ajuste está activo).
  const refs = Object.entries(item.tradePrices || {}).filter(([k, v]) => ALL_SOURCES[k] && v != null)
    .map(([k, v]) => { const adj = applyIpc(sourceValue(v) * factor, ALL_SOURCES[k].ipcBase); return { key: k, label: ALL_SOURCES[k].name, date: ALL_SOURCES[k].date, value: Math.round(adj.value), ipc: adj.ipc }; });
  if (!refs.length) return null;
  const value = Math.round(refs.reduce((n, r) => n + r.value, 0) / refs.length);
  const adj = regionalAdjustLabel(region);
  return { value, ipc: refs.find(r => r.ipc)?.ipc || null, refs: refs.map(r => ({ ...r, label: `${r.label} (${r.date})` })), method: (refs.length > 1 ? 'Promedio simple de referencias publicadas' : 'Referencia publicada') + (adj ? ` · ${adj.charAt(0).toLowerCase()}${adj.slice(1)}` : '') + ipcMethodNote(refs.map(r => r.ipc)) };
}
export function tradeRegionInfo(tradeId, region = {}) {
  const info = tradeRegionInfoBase(tradeId, region), note = ipcRegionNote();
  return note ? { ...info, refs: [...info.refs, note] } : info;
}
function tradeRegionInfoBase(tradeId, region = {}) {
  const adj = regionalAdjustLabel(region);
  if (tradeId === 'construction') return { date: CONSTRUCTION_SOURCES.utn.date, refs: [`CECCDU UTN Venado Tuerto (${CONSTRUCTION_SOURCES.utn.date.toLocaleLowerCase('es')})`, `UOCRA (${CONSTRUCTION_SOURCES.uocra.date.toLocaleLowerCase('es')})`, ...(adj ? [adj] : [])] };
  if (tradeId === 'plumbing') return { date: PLUMBING_SOURCES.utnSan.date, refs: [`CECCDU UTN Venado Tuerto, rubro 26 (${PLUMBING_SOURCES.utnSan.date.toLocaleLowerCase('es')})`, `UOCRA (${PLUMBING_SOURCES.uocraSan.date.toLocaleLowerCase('es')})`, ...(adj ? [adj] : [])] };   // Cambio 168
  if (tradeId === 'gas') return { date: GAS_SOURCES.cagp.date, refs: [`CAGP (${GAS_SOURCES.cagp.date.toLocaleLowerCase('es')})`, ...(adj ? [adj] : [])] };
  return { date: 'Noviembre–diciembre 2026', refs: ['CAR con Cámara Patagónica (noviembre 2026)', 'CAIM (septiembre–diciembre 2026)', ...(adj ? [adj] : [])] };
}

// Envases de gas refrigerante como se venden (pedido de Juan). AN22 plus es el reemplazo del R22.
export const REFRIGERANT_PACKS = Object.freeze([
  ['R22', ['1 kg', '3,4 kg', '6,8 kg', '13,6 kg']],
  ['R410A', ['650 g', '1 kg', '2,8 kg', '5,6 kg', '11,3 kg']],
  ['R32', ['650 g', '3 kg', '9,5 kg']],
  ['AN22 plus (reemplazo del R22)', ['2,7 kg', '6 kg', '11,3 kg']]
]);
// Medidas de cable que pidió Juan (TPR / tipo taller y subterráneo).
export const REFRIGERATION_CABLE_SIZES = Object.freeze(['3 × 1,5', '3 × 2,5', '3 × 4', '5 × 1,5', '5 × 2,5', '5 × 4', '7 × 1,5', '7 × 2,5']);
// Biblioteca de materiales de instalación y reparación (sin instrumentos ni insumos del técnico).
// Los nombres no repiten los de la biblioteca eléctrica: la sincronización identifica estos artículos por el nombre.
const M = (category, unit, name, standard = '') => ({ category, unit, name, standard });
export const REFRIGERATION_MATERIAL_LIBRARY = Object.freeze([
  ...['1/4"', '3/8"', '1/2"', '5/8"', '3/4"'].map(d => M('Cañería de cobre', 'metro', `Caño de cobre para refrigeración ${d}`, 'ASTM B280')),
  ...['1/4"', '3/8"', '1/2"', '5/8"', '3/4"'].map(d => M('Aislación de cañería', 'metro', `Aislación elastomérica para caño de cobre ${d}`)),
  ...['con adhesivo', 'sin adhesivo'].flatMap(a => ['blanca', 'roja', 'gris'].map(c => M('Aislación de cañería', 'rollo', `Cinta de PVC aislante ${a} ${c} para cañería`))),
  ...['1/4"', '3/8"', '1/2"', '5/8"'].map(d => M('Uniones y accesorios', 'unidad', `Tuerca flare de bronce ${d}`)),
  ...['1/4"', '3/8"', '1/2"', '5/8"'].map(d => M('Uniones y accesorios', 'unidad', `Unión doble de bronce flare ${d}`)),
  ...['1/4"', '3/8"', '1/2"', '5/8"'].map(d => M('Uniones y accesorios', 'unidad', `Codo de cobre 90° para soldar ${d}`)),
  ...['42', '49', '52', '55', '62', '80'].map(cm => M('Soportes y montaje', 'par', `Ménsula para unidad exterior ${cm} cm`)),
  M('Soportes y montaje', 'unidad', 'Base de piso para unidad exterior'),
  M('Soportes y montaje', 'juego', 'Tacos antivibratorios para unidad exterior'),
  M('Soportes y montaje', 'juego', 'Bulones y tarugos de anclaje para ménsula'),
  M('Desagote', 'metro', 'Manguera cristal para desagote 5/8"'),
  M('Desagote', 'unidad', 'Bomba de condensado para aire acondicionado'),
  M('Canalización y terminación', 'metro', 'Cubrecañería plástico para aire acondicionado 80 mm'),
  M('Canalización y terminación', 'unidad', 'Curva para cubrecañería de aire acondicionado'),
  M('Canalización y terminación', 'unidad', 'Pasamuro con tapa para cañería de aire acondicionado'),
  ...REFRIGERATION_CABLE_SIZES.flatMap(size => [
    M('Conexión eléctrica', 'metro', `Cable TPR tipo taller ${size} mm² para aire acondicionado`, 'IRAM NM 247-5'),
    M('Conexión eléctrica', 'metro', `Cable subterráneo ${size} mm² para aire acondicionado`, 'IRAM 2178')]),
  M('Conexión eléctrica', 'unidad', 'Interruptor termomagnético 2 × 16 A para aire acondicionado'),
  M('Conexión eléctrica', 'unidad', 'Interruptor termomagnético 2 × 20 A para aire acondicionado'),
  ...REFRIGERANT_PACKS.flatMap(([gas, sizes]) => sizes.map(size => M('Gas refrigerante', 'envase', `Gas refrigerante ${gas} envase de ${size}`))),
  M('Repuestos', 'unidad', 'Capacitor de marcha para compresor de aire acondicionado'),
  M('Repuestos', 'unidad', 'Capacitor para motor ventilador de aire acondicionado'),
  M('Repuestos', 'unidad', 'Placa electrónica para aire acondicionado (según modelo)'),
  M('Repuestos', 'unidad', 'Control remoto para aire acondicionado'),
  M('Repuestos', 'unidad', 'Válvula de servicio para unidad exterior'),
  M('Repuestos', 'unidad', 'Filtro deshidratador para aire acondicionado'),
  M('Repuestos', 'unidad', 'Motor ventilador para unidad interior o exterior'),
  M('Repuestos', 'unidad', 'Contactor para compresor de aire acondicionado')
]);
