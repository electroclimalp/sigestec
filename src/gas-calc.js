// Cambios 148 y 149 (v0.6.30): cálculos del oficio Gas. Funciones puras, sin pantalla ni base de datos,
// apoyadas en la NAG-200 (1982) vigente (datos en gas-norms.js) y, para calefacción, en el balance de pérdidas
// de calor por transmisión e infiltración (método de las normas IRAM 11601/11604: el técnico carga los K).
import {
  gasType, FLOW_TABLES, TABLE_LENGTHS, PIPE_SIZES, FITTINGS, CYLINDER_OUTPUT, USE_FACTORS, SUPPLY_PRESSURE,
  KITCHEN_BOILER_VOLUME, applianceType, KCAL_PER_M3, KCAL_PER_M3_PER_DEGREE, KCAL_TO_W, VENT_OUTLET
} from './gas-norms.js';

export const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** Caudal en m³/h de un consumo en kcal/h (forma de usar la tabla 1: consumo ÷ poder calorífico). */
export const flowM3h = (kcal, gasId = 'natural') => num(kcal) / gasType(gasId).kcalM3;

/** Longitud equivalente de los accesorios de un tramo (tabla 18): cantidad × diámetros × diámetro del caño. */
export function fittingsLength(fittings = {}, diameterMm) {
  const d = num(diameterMm) / 1000;
  return FITTINGS.reduce((sum, f) => sum + num(fittings[f.id]) * f.d * d, 0);
}

/** Primer renglón de la tabla con longitud igual o mayor (la norma indica entrar con la longitud siguiente). */
export function tableRow(lengthM) {
  const L = num(lengthM);
  const i = TABLE_LENGTHS.findIndex(x => x >= L);
  return i === -1 ? null : i;
}

/** Diámetro mínimo de la tabla 3 o 4 que deja pasar el caudal pedido a esa longitud. */
export function pickDiameter(lengthM, flowM3hValue, gasId = 'natural') {
  const row = tableRow(lengthM);
  if (row === null) return { error: 'La tabla llega hasta 200 m. Para tramos más largos consultá a la prestadora.' };
  const table = FLOW_TABLES[gasId === 'glp' ? 'glp' : 'natural'];
  const needL = num(flowM3hValue) * 1000;
  const col = table.findIndex(c => c[row] >= needL);
  if (col === -1) return { error: 'El caudal supera lo que admite el caño de 2" a esa longitud. Consultá a la prestadora.', row, tableLength: TABLE_LENGTHS[row] };
  return { row, tableLength: TABLE_LENGTHS[row], size: PIPE_SIZES[col], capacityM3h: table[col][row] / 1000 };
}

/**
 * Dimensionamiento de una instalación por tramos, como el ejemplo del apartado 5.10:
 * cada tramo se calcula con la distancia desde el medidor hasta el artefacto más alejado que alimenta,
 * más los accesorios de ese recorrido, y con la suma de los consumos de los artefactos que alimenta
 * (5.2.8: todos funcionando a la vez, sin coeficiente de simultaneidad).
 * Si un tramo cambia de diámetro, los accesorios se recalculan con el diámetro nuevo hasta que se estabiliza.
 * segments: [{ id, name, parentId, length, fittings: {codo...}, kcal }]  (kcal: consumo de los artefactos colgados del tramo)
 */
export function sizeInstallation(segments = [], gasId = 'natural') {
  const byId = new Map(segments.map(s => [s.id, s]));
  const children = id => segments.filter(s => s.parentId === id);
  const path = s => { const out = []; let cur = s; const seen = new Set(); while (cur && !seen.has(cur.id)) { seen.add(cur.id); out.push(cur); cur = byId.get(cur.parentId); } return out; };
  const downstream = s => [s, ...children(s.id).flatMap(downstream)];
  const leaves = s => downstream(s).filter(x => !children(x.id).length);
  let sizes = Object.fromEntries(segments.map(s => [s.id, 13]));
  let result = [];
  for (let iter = 0; iter < 6; iter++) {
    const realTo = leaf => path(leaf).reduce((a, x) => a + num(x.length), 0);
    const eqTo = leaf => path(leaf).reduce((a, x) => a + fittingsLength(x.fittings, sizes[x.id]), 0);
    result = segments.map(s => {
      const kcal = downstream(s).reduce((a, x) => a + num(x.kcal), 0);
      const far = leaves(s).map(l => ({ leaf: l, real: realTo(l), eq: eqTo(l) })).sort((a, b) => (b.real + b.eq) - (a.real + a.eq))[0];
      const calcLength = far ? far.real + far.eq : num(s.length);
      const flow = flowM3h(kcal, gasId);
      const pick = kcal > 0 ? pickDiameter(calcLength, flow, gasId) : { error: 'Sin consumo' };
      return { id: s.id, name: s.name, kcal, flowM3h: round(flow, 3), realLength: round(far?.real ?? num(s.length), 2), fittingsLength: round(far?.eq ?? 0, 2), calcLength: round(calcLength, 2), farthest: far?.leaf?.name || s.name, ...pick };
    });
    const next = Object.fromEntries(result.map(r => [r.id, r.size?.mm || sizes[r.id]]));
    if (Object.keys(next).every(k => next[k] === sizes[k])) break;
    sizes = next;
  }
  return result;
}

/** Presión de suministro medida (mm de columna de agua) contra el rango de la norma. */
export function supplyPressureCheck(mmca, gasId = 'natural') {
  const r = SUPPLY_PRESSURE[gasId === 'glp' ? 'glp' : 'natural'], p = num(mmca);
  if (!p) return null;
  if (p < r.min) return { level: 'bad', text: `Presión menor a la normal (${r.min} mm c.a. es el mínimo; normal ${r.normal}).` };
  if (p > r.max) return { level: 'bad', text: `Presión mayor a la normal (máximo ${r.max} mm c.a.; normal ${r.normal}).` };
  return { level: 'ok', text: `Dentro del rango (${r.min} a ${r.max} mm c.a.; normal ${r.normal}).` };
}

/** Temperatura mínima media → aporte de un cilindro en régimen continuo (tabla 1 del capítulo II, interpolando). */
export function cylinderOutput(tMin) {
  const t = num(tMin), T = CYLINDER_OUTPUT;
  if (t <= T[0].tMin) return T[0].kcal;
  if (t >= T[T.length - 1].tMin) return T[T.length - 1].kcal;
  for (let i = 0; i < T.length - 1; i++) {
    const a = T[i], b = T[i + 1];
    if (t >= a.tMin && t <= b.tMin) return Math.round(a.kcal + (b.kcal - a.kcal) * (t - a.tMin) / (b.tMin - a.tMin));
  }
  return T[0].kcal;
}
/** Cantidad de cilindros en uso (y otros tantos de reserva) según el consumo de cálculo (capítulo II, 2.2). */
export function cylinders(items = [], tMin = 0) {
  const factorOf = id => USE_FACTORS.find(f => f.id === id)?.factor ?? 0.5;
  const lines = items.map(i => ({ ...i, factor: factorOf(i.use), calc: num(i.kcal) * num(i.qty || 1) * factorOf(i.use) }));
  const calcKcal = lines.reduce((a, l) => a + l.calc, 0), perCylinder = cylinderOutput(tMin);
  const inUse = calcKcal > 0 ? Math.ceil(calcKcal / perCylinder - 1e-9) : 0;
  return { lines, calcKcal: Math.round(calcKcal), perCylinder, inUse, reserve: inUse, total: inUse * 2 };
}

/** Entrada de aire para la combustión (tabla 7.5.2). appliances: [{ typeId, kcal }]. Devuelve cm² del artefacto más exigente. */
export function ventInlet(appliances = []) {
  const need = appliances.map(a => {
    const t = applianceType(a.typeId), k = num(a.kcal);
    if (t.chamber === 'sealed') return { a, cm2: 0, why: 'Cámara estanca: toma el aire del exterior por su propio conducto.' };
    if (t.infrared) return { a, cm2: k <= 3000 ? 50 : k <= 6000 ? 75 : 100, why: 'Infrarrojo: abertura inferior según la potencia (6.7.4.1).' };
    if (!t.flue) return { a, cm2: t.id === 'cooker' ? 100 : 50, why: t.id === 'cooker' ? 'Cocina con horno y 3 o más hornallas' : 'Artefacto sin conducto de evacuación' };
    if (k <= 10000) return { a, cm2: 50, why: 'Con conducto de evacuación, hasta 10.000 kcal/h' };
    return { a, cm2: 50 + 3 * Math.ceil((Math.min(k, 40000) - 10000) / 1000), why: 'Con conducto, de 10.001 a 40.000 kcal/h: 50 cm² más 3 cm² cada 1.000 kcal/h' };
  });
  const max = need.reduce((m, n) => (n.cm2 > m.cm2 ? n : m), { cm2: 0 });
  return { cm2: max.cm2, detail: need };
}
/** Salida de aire viciado (tabla 7.5.1) según el local y los artefactos sin conducto. */
export function ventOutlet(roomId, appliances = []) {
  const noFlue = appliances.filter(a => { const t = applianceType(a.typeId); return t.chamber === 'open' && !t.flue && !t.infrared; });
  const cooking = noFlue.filter(a => ['cooker', 'cooktop', 'oven'].includes(a.typeId));
  if (roomId === 'kitchen') {
    if (!noFlue.length) return null;
    return VENT_OUTLET.find(v => v.id === (noFlue.length > cooking.length ? 'kitchen-other' : 'kitchen-cooking'));
  }
  if (!noFlue.length) return null;
  return VENT_OUTLET.find(v => v.id === (noFlue.length > 1 ? 'other-many' : 'other-one'));
}

/** Potencia máxima de 50 kcal/h por m³ (+2,5 por m³ y por grado bajo cero de temperatura media). 6.7 h y 6.7.4.1. */
export function maxPowerByVolume(volumeM3, tMin = 0) {
  const v = num(volumeM3), t = num(tMin), extra = t < 0 ? -t * KCAL_PER_M3_PER_DEGREE : 0;
  return Math.round(v * (KCAL_PER_M3 + extra));
}

/**
 * Verificación de ubicación del artefacto en el local, según el capítulo VI de la NAG-200 (1982).
 * Devuelve una lista de avisos { level: 'bad' | 'warn' | 'ok', text, ref }.
 */
export function locationCheck({ typeId, roomId, kcal, roomVolume, gasId = 'natural', tMin = 0 } = {}) {
  const t = applianceType(typeId), k = num(kcal), v = num(roomVolume), out = [];
  const bad = (text, ref) => out.push({ level: 'bad', text, ref }), warn = (text, ref) => out.push({ level: 'warn', text, ref });
  if (['bedroom', 'bathroom'].includes(roomId) && t.chamber === 'open') bad('En dormitorios y baños no se pueden instalar artefactos de cámara abierta. Solo de cámara estanca (tiro balanceado).', 'NAG-200 (1982), 6.7 g y 6.7.4 b');
  if (t.boiler) {
    if (t.chamber === 'sealed' && ['bedroom', 'meters'].includes(roomId)) bad('La caldera de cámara estanca no puede ir en dormitorios ni en locales con medidores de gas o luz.', 'NAG-200 (1982), 6.7.3.2');
    if (t.chamber === 'open' && ['bedroom', 'passage', 'bathroom', 'meters', 'studio'].includes(roomId)) bad('La caldera de cámara abierta no puede ir en dormitorios, pasos, baños ni locales con medidores. Preferentemente, en un local exclusivo.', 'NAG-200 (1982), 6.7.3.2');
    if (t.chamber === 'open' && roomId === 'kitchen') {
      const need = KITCHEN_BOILER_VOLUME.find(([p]) => k <= p);
      if (!need) bad('La tabla de calderas en cocina llega a 40.000 kcal/h.', 'NAG-200 (1982), 6.7.3.2');
      else if (!v) warn(`Cargá el volumen de la cocina: para ${k.toLocaleString('es-AR')} kcal/h se piden al menos ${need[1]} m³.`, 'NAG-200 (1982), 6.7.3.2');
      else if (v < need[1]) bad(`La cocina tiene ${v} m³ y para esta caldera se piden al menos ${need[1]} m³.`, 'NAG-200 (1982), 6.7.3.2');
    }
    if (roomId === 'bathroom' && t.chamber === 'sealed') warn('Caldera estanca en baño: extremar las precauciones con la instalación eléctrica.', 'NAG-200 (1982), 6.7.3.2');
  }
  if (t.waterHeater && roomId === 'kitchen' && v && v < 7) bad('Para un calefón o termotanque en la cocina, el local tiene que tener al menos 7 m³ y la ventilación del capítulo VII.', 'NAG-200 (1982), 6.7.3.1 a');
  if (t.waterHeater && roomId === 'kitchen' && !v) warn('Cargá el volumen de la cocina: para un calefón o termotanque se piden al menos 7 m³.', 'NAG-200 (1982), 6.7.3.1 a');
  if (t.heater && t.id === 'heaterNoFlue') warn('La norma pide que todas las estufas ventilen al exterior. Una estufa sin salida solo si el modelo está aprobado para eso y lo acepta la prestadora.', 'NAG-200 (1982), 6.7.4 a');
  if (t.infrared) {
    if (roomId === 'passage') bad('En pasos comunicados con dormitorios no se pueden instalar infrarrojos.', 'NAG-200 (1982), 6.7 h');
    if (v && v < 15) bad('El infrarrojo necesita un ambiente de al menos 15 m³ que linde con el exterior.', 'NAG-200 (1982), 6.7.4.1');
    if (v && k > maxPowerByVolume(v, tMin)) bad(`Supera las 50 kcal/h por m³: para ${v} m³ el máximo es ${maxPowerByVolume(v, tMin).toLocaleString('es-AR')} kcal/h.`, 'NAG-200 (1982), 6.7.4.1');
  }
  if (roomId === 'passage' && t.heater && t.chamber === 'open' && !t.infrared) {
    if (!t.flue) bad('En el paso a dormitorios solo se admite calefactor de cámara abierta con conducto a los cuatro vientos (o uno de tiro balanceado).', 'NAG-200 (1982), 6.7 h');
    else warn(`Calefactor de tiro natural en paso: con dispositivo de seguridad, rejilla de 390 cm² al ambiente contiguo y potencia de hasta 50 kcal/h por m³ de dormitorios + paso${v ? ` (con ${v} m³: hasta ${maxPowerByVolume(v, tMin).toLocaleString('es-AR')} kcal/h)` : ''}.`, 'NAG-200 (1982), 6.7 h');
    if (v && k > maxPowerByVolume(v, tMin)) bad(`La potencia supera el máximo de ${maxPowerByVolume(v, tMin).toLocaleString('es-AR')} kcal/h para ${v} m³.`, 'NAG-200 (1982), 6.7 h');
  }
  if (t.heater && t.chamber === 'open' && !['bedroom', 'bathroom'].includes(roomId)) warn('Calefactor de cámara abierta: con dispositivo de seguridad por corte total de llama (quemador y piloto).', 'NAG-200 (1982), 6.7.4 b');
  if (gasId === 'glp' && roomId === 'basement') bad('Con gas envasado (más pesado que el aire) los artefactos no pueden ir en subsuelos.', 'NAG-200 (1982), 6.7 d');
  if (roomId === 'garage' && t.chamber === 'open') warn('En garajes: quemadores y pilotos a 0,15 m o más sobre el nivel del cordón de la vereda y ventilación permanente.', 'NAG-200 (1982), 6.7 e');
  if (roomId === 'studio' && t.waterHeater && t.chamber === 'open' && k > 9000) bad('En ambientes únicos solo se admiten calentadores de agua de hasta 9.000 kcal/h, con dispositivo de seguridad y local de 30 m³ o más.', 'NAG-200 (1982), 6.7.3.1 b');
  if (!out.some(o => o.level === 'bad')) out.unshift({ level: 'ok', text: 'La ubicación es admitida por la norma con lo cargado.', ref: 'NAG-200 (1982), capítulo VI' });
  return out;
}

/* ─────────── Calefacción (Cambio 149) ─────────── */
// Aire: 1,2 kg/m³ × 0,24 kcal/kg°C ≈ 0,29 kcal/m³°C (calor específico volumétrico del aire).
export const AIR_KCAL_M3C = 0.29;
/**
 * Pérdidas de calor de un ambiente: transmisión Σ K·A·ΔT más infiltración (renovaciones por hora × volumen × 0,29 × ΔT).
 * surfaces: [{ area, k }] con K en kcal/h·m²·°C (= W/m²·K ÷ 1,163). Devuelve kcal/h y W.
 */
export function roomHeatLoss({ surfaces = [], tIn = 20, tOut = 0, volume = 0, airChanges = 1 } = {}) {
  const dT = num(tIn) - num(tOut);
  const transmission = surfaces.reduce((a, s) => a + num(s.area) * num(s.k) * dT, 0);
  const infiltration = num(volume) * num(airChanges) * AIR_KCAL_M3C * dT;
  const kcal = Math.max(0, transmission + infiltration);
  return { dT, transmission: Math.round(transmission), infiltration: Math.round(infiltration), kcal: Math.round(kcal), watts: Math.round(kcal * KCAL_TO_W) };
}
/** Emisión real de un radiador a partir de la de catálogo con ΔT 50 °C (EN 442): Q = Q50 × (ΔT/50)^n. */
export function radiatorOutput({ q50, n = 1.3, tFlow = 70, tReturn = 60, tRoom = 20 } = {}) {
  const dT = (num(tFlow) + num(tReturn)) / 2 - num(tRoom);
  if (dT <= 0 || !num(q50)) return 0;
  return num(q50) * (dT / 50) ** (num(n) || 1.3);
}
/** Elementos necesarios para cubrir la pérdida del ambiente. */
export function radiatorElements(kcal, opts) {
  const per = radiatorOutput(opts);
  return per > 0 ? { perElement: Math.round(per), elements: Math.ceil(num(kcal) / per - 1e-9) } : null;
}
export const wToKcal = w => num(w) / KCAL_TO_W;
