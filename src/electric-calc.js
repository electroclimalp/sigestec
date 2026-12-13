// Cambio 174 (v0.6.36): motor de la Calculadora eléctrica (sin cliente ni trabajo).
// Caída de tensión y sección de cables según AEA 90364-7-770:2026, y puesta a tierra con jabalinas.
// Funciones puras: no tocan la base ni la pantalla. Cada cálculo devuelve el resultado y el paso a paso
// (steps) que usa el «modo clase».
//
// Fuentes:
// - Corrientes admisibles: AEA 90364-7-770:2026, Tablas 770.16.I, 770.16.III y 770.16.IV (cobre, PVC/termoplástico).
// - Temperatura: Tabla 770.16.II.a (aire, base 40 °C). En suelo (base 25 °C) se usa k = √((70 − θ)/(70 − 25)),
//   la expresión con la que se arman los factores del Anexo B de AEA 90364-5-52 (IEC 60364-5-52).
// - Agrupamiento: Tabla 770.16.II.b; para más circuitos y otras formas, Tablas B52-17, B52-18 y B52-19 de AEA 90364-5-52.
// - Secciones mínimas: Tabla 770.13.I. Caídas máximas: 770.19.6 y Tabla 770.19.IV (Nota 1: seccionales ≤ 1 %).
// - Caída: 770.19.6 a) ΔU = k · I · l · (R · cos φ + X · sen φ). R a la temperatura de servicio (70 °C para PVC, 770.16.1 a)).
//   R a 20 °C: máximos de IRAM-NM 280 / IEC 60228 (clase 2 rígido, clase 5 flexible). α del cobre = 0,00393 1/°C.
//   Con estos datos se reproduce la Tabla 770.19.V (V/A·km) de la propia norma (se comprueba en las pruebas).
// - Jabalinas: resistencia de un electrodo vertical por el método de potenciales promedio (Dwight, IEEE Std 142):
//   R1 = ρ/(2πL)·(ln(4L/a) − 1). Varias jabalinas: R = (1/n²)·(n·R1 + Σ Rm), con la resistencia mutua Rm de dos
//   jabalinas paralelas calculada con el mismo método (continua para cualquier separación).
//   Radio equivalente y distancia 10 R a la tierra de servicio: Tabla 770.3.1. Mínimo: jabalina 14,6 mm × 1,5 m
//   (770.18.5.1). Resistencia máxima: 100 Ω (770.3.2 y 770.18.5.1).

export const SECTIONS = [1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120];
// Ω/km a 20 °C, cobre recocido (IRAM-NM 280 / IEC 60228, valores máximos).
export const R20 = {
  rigid: { 1: 18.1, 1.5: 12.1, 2.5: 7.41, 4: 4.61, 6: 3.08, 10: 1.83, 16: 1.15, 25: 0.727, 35: 0.524, 50: 0.387, 70: 0.268, 95: 0.193, 120: 0.153 },
  flexible: { 1: 19.5, 1.5: 13.3, 2.5: 7.98, 4: 4.95, 6: 3.30, 10: 1.91, 16: 1.21, 25: 0.780, 35: 0.554, 50: 0.386, 70: 0.272, 95: 0.206, 120: 0.161 }
};
export const ALPHA_CU = 0.00393;
export const X_DEFAULT = 0.08; // Ω/km, valor típico de catálogo de cables de BT (770.19.6, nota (2): dato del fabricante)
export const PVC_MAX_TEMP = 70;

// Tablas de corriente admisible (A). Columnas: 2 = 2 conductores cargados, 3 = 3 conductores cargados.
export const AMPACITY = {
  '770.16.I': { ref: 'Tabla 770.16.I (cables IRAM-NM 247-3 / IRAM 62267, método B1, 40 °C)', medium: 'air',
    '2': { 1: 11, 1.5: 15, 2.5: 21, 4: 28, 6: 36, 10: 50, 16: 66, 25: 88, 35: 109 },
    '3': { 1: 10, 1.5: 14, 2.5: 18, 4: 25, 6: 32, 10: 44, 16: 59, 25: 77, 35: 96 } },
  '770.16.III-B2': { ref: 'Tabla 770.16.III, método B2 (IRAM 2178-1 / IRAM 62266 en caño, 40 °C)', medium: 'air',
    '2': { 1.5: 14, 2.5: 20, 4: 26, 6: 33, 10: 45, 16: 60, 25: 78, 35: 97 },
    '3': { 1.5: 13, 2.5: 17, 4: 23, 6: 30, 10: 40, 16: 54, 25: 70, 35: 86 } },
  '770.16.III-C': { ref: 'Tabla 770.16.III, método C (sobre pared o bandeja no perforada, 40 °C)', medium: 'air',
    '2': { 1.5: 17, 2.5: 23, 4: 31, 6: 40, 10: 55, 16: 74, 25: 97, 35: 120 },
    '3': { 1.5: 15, 2.5: 21, 4: 28, 6: 36, 10: 50, 16: 66, 25: 84, 35: 104 } },
  '770.16.III-E': { ref: 'Tabla 770.16.III, método E (bandeja perforada o escalera, 40 °C)', medium: 'air',
    '2': { 1.5: 19, 2.5: 26, 4: 35, 6: 44, 10: 61, 16: 82, 25: 104, 35: 129 },
    '3': { 1.5: 16, 2.5: 22, 4: 30, 6: 37, 10: 52, 16: 70, 25: 88, 35: 110 } },
  '770.16.IV-1x': { ref: 'Tabla 770.16.IV, método D2, columna 1x: cables IRAM 2178 de un conductor directamente enterrados (25 °C, 1 K·m/W)', medium: 'ground',
    '2': { 1.5: 30, 2.5: 39, 4: 50, 6: 63, 10: 84, 16: 108 },
    '3': { 1.5: 30, 2.5: 39, 4: 50, 6: 63, 10: 84, 16: 108 } },
  '770.16.IV-dir': { ref: 'Tabla 770.16.IV, método D2, cable directamente enterrado (25 °C, 1 K·m/W)', medium: 'ground',
    '2': { 1.5: 29, 2.5: 39, 4: 51, 6: 65, 10: 88, 16: 112 },
    '3': { 1.5: 25, 2.5: 34, 4: 44, 6: 55, 10: 74, 16: 95 } },
  '770.16.IV-duct': { ref: 'Tabla 770.16.IV, método D2, cable en caño enterrado (25 °C, 1 K·m/W)', medium: 'ground',
    '2': { 1.5: 25, 2.5: 33, 4: 43, 6: 53, 10: 71, 16: 91 },
    '3': { 1.5: 20, 2.5: 27, 4: 35, 6: 44, 10: 58, 16: 75 } }
};

// Factores de agrupamiento por cantidad de circuitos (índice = circuitos; 1 = sin reducción).
export const GROUPING = {
  bunched: { ref: 'Tabla 770.16.II.b (hasta 3 circuitos) y Tabla B52-17 ítem 1 de AEA 90364-5-52', f: { 1: 1, 2: 0.80, 3: 0.70, 4: 0.65, 5: 0.60, 6: 0.57, 7: 0.54, 8: 0.52, 9: 0.50 } },
  layer: { ref: 'Tabla B52-17 ítem 2 de AEA 90364-5-52 (una capa sobre pared o bandeja no perforada)', f: { 1: 1, 2: 0.85, 3: 0.79, 4: 0.75, 5: 0.73, 6: 0.72, 7: 0.72, 8: 0.71, 9: 0.70 } },
  perforated: { ref: 'Tabla B52-17 ítem 4 de AEA 90364-5-52 (una capa en bandeja perforada)', f: { 1: 1, 2: 0.88, 3: 0.82, 4: 0.77, 5: 0.75, 6: 0.73, 7: 0.73, 8: 0.72, 9: 0.72 } },
  groundDirect: { ref: 'Tabla B52-18 de AEA 90364-5-52 (cables enterrados en contacto)', f: { 1: 1, 2: 0.75, 3: 0.65, 4: 0.60, 5: 0.55, 6: 0.50 } },
  groundDuct: { ref: 'Tabla B52-19 de AEA 90364-5-52 (caños enterrados en contacto)', f: { 1: 1, 2: 0.85, 3: 0.75, 4: 0.70, 5: 0.65, 6: 0.60 } }
};

// Tabla 770.16.II.a, termoplástico (PVC, EVA, PE), base 40 °C.
export const AIR_TEMP_FACTORS = { 10: 1.40, 15: 1.34, 20: 1.29, 25: 1.22, 30: 1.15, 35: 1.08, 40: 1, 45: 0.91, 50: 0.82, 55: 0.70, 60: 0.57 };

// Formas de instalación: cada una carga sola tabla, temperatura de referencia, agrupamiento y tipo de conductor.
export const INSTALLATIONS = [
  { id: 'embutido', label: 'Cables unipolares (IRAM-NM 247-3) en caño embutido en pared o losa', cable: 'cable unipolar IRAM-NM 247-3 / IRAM 62267', table: '770.16.I', group: 'bunched', conductor: 'flexible', flexFactor: false },
  { id: 'vista', label: 'Cables unipolares (IRAM-NM 247-3) en caño o cablecanal a la vista', cable: 'cable unipolar IRAM-NM 247-3 / IRAM 62267', table: '770.16.I', group: 'bunched', conductor: 'flexible', flexFactor: false },
  { id: 'b2', label: 'Cable subterráneo (IRAM 2178) en caño embutido o a la vista', cable: 'cable subterráneo IRAM 2178-1 / IRAM 62266', table: '770.16.III-B2', group: 'bunched', conductor: 'rigid', flexFactor: true },
  { id: 'c', label: 'Cable subterráneo (IRAM 2178) engrampado sobre pared o en bandeja no perforada', cable: 'cable subterráneo IRAM 2178-1 / IRAM 62266', table: '770.16.III-C', group: 'layer', conductor: 'rigid', flexFactor: true },
  { id: 'e', label: 'Cable subterráneo (IRAM 2178) en bandeja perforada o tipo escalera', cable: 'cable subterráneo IRAM 2178-1 / IRAM 62266', table: '770.16.III-E', group: 'perforated', conductor: 'rigid', flexFactor: true },
  { id: 'enterrado', label: 'Cable subterráneo (IRAM 2178) directamente enterrado a 0,70 m', cable: 'cable subterráneo IRAM 2178-1 / IRAM 62266', table: '770.16.IV-dir', group: 'groundDirect', conductor: 'rigid', flexFactor: true },
  { id: 'cano-enterrado', label: 'Cable subterráneo (IRAM 2178) en caño enterrado a 0,70 m', cable: 'cable subterráneo IRAM 2178-1 / IRAM 62266', table: '770.16.IV-duct', group: 'groundDuct', conductor: 'rigid', flexFactor: true },
  { id: 'unipolares-enterrados', label: 'Cables IRAM 2178 de un solo conductor (1×) directamente enterrados a 0,70 m (columna 1x de la Tabla 770.16.IV)', cable: 'cable IRAM 2178-1 / IRAM 62266 de un solo conductor (1×)', table: '770.16.IV-1x', group: 'groundDirect', conductor: 'rigid', flexFactor: true }
];

// Tipos de circuito: sección mínima (Tabla 770.13.I) y caída máxima (Tabla 770.19.IV).
export const CIRCUIT_TYPES = [
  { id: 'iug', label: 'Iluminación de uso general (IUG)', minSection: 1.5, limit: 3, twoThirds: true, limitRef: 'Tabla 770.19.IV' },
  { id: 'iug-tomas', label: 'IUG con tomacorrientes derivados', minSection: 2.5, limit: 3, twoThirds: false, limitRef: 'Tabla 770.19.IV' },
  { id: 'tug', label: 'Tomacorrientes de uso general (TUG)', minSection: 2.5, limit: 3, twoThirds: false, limitRef: 'Tabla 770.19.IV' },
  { id: 'iue', label: 'Iluminación de uso especial (IUE)', minSection: 2.5, limit: 3, twoThirds: true, limitRef: 'Tabla 770.19.IV' },
  { id: 'tue', label: 'Tomacorrientes de uso especial (TUE)', minSection: 2.5, limit: 5, twoThirds: false, limitRef: 'Tabla 770.19.IV' },
  { id: 'especifico', label: 'Uso específico o fuerza motriz (bomba, aire, motor, termotanque)', minSection: 2.5, limit: 5, twoThirds: false, limitRef: 'Tabla 770.19.IV' },
  { id: 'seccional', label: 'Circuito seccional (TP → TS)', minSection: 2.5, limit: 1, twoThirds: false, limitRef: '770.19.6, Nota 1 (se recomienda ≤ 1 %)' },
  { id: 'linea', label: 'Línea principal (medidor → TP)', minSection: 4, limit: 1, twoThirds: false, limitRef: 'criterio de diseño (la caída de 770.19.6 se cuenta desde el TP)' },
  { id: 'libre', label: 'Otro circuito (sin sección mínima)', minSection: 0, limit: 3, twoThirds: false, limitRef: 'criterio de diseño' }
];

export const SYSTEMS = {
  mono: { label: 'Alterna monofásica (fase y neutro)', k: 2, kText: '2', loaded: '2', voltage: 220 },
  bi: { label: 'Alterna bifásica (dos fases)', k: 2, kText: '2', loaded: '2', voltage: 380 },
  tri: { label: 'Alterna trifásica equilibrada', k: Math.sqrt(3), kText: '√3', loaded: '3', voltage: 380 },
  dc: { label: 'Continua (solar, baterías)', k: 2, kText: '2', loaded: '2', voltage: 24 }
};

export const BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125];

const nf = (v, d = 2) => new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(Number(v) || 0);
const n = (v, fb = 0) => { const x = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : fb; };
export const installationById = id => INSTALLATIONS.find(x => x.id === id) || INSTALLATIONS[0];
export const circuitTypeById = id => CIRCUIT_TYPES.find(x => x.id === id) || CIRCUIT_TYPES[CIRCUIT_TYPES.length - 1];

/** Valores que la forma de instalación carga sola (quedan editables en pantalla). */
export function installationDefaults(instId) {
  const inst = installationById(instId), t = AMPACITY[inst.table];
  const ground = t.medium === 'ground';
  return { medium: t.medium, ambient: ground ? 25 : 40, ambientRef: ground ? '770.16.2.1.2 b): suelo a 25 °C (resistividad térmica 1 K·m/W)' : '770.16.2.1.2 a): cables en aire, 40 °C',
    conductor: inst.conductor, groupRef: GROUPING[inst.group].ref, maxCircuits: Math.max(...Object.keys(GROUPING[inst.group].f).map(Number)) };
}

export function temperatureFactor(medium, theta) {
  const t = n(theta, medium === 'ground' ? 25 : 40);
  if (t >= PVC_MAX_TEMP) return 0;
  if (medium === 'ground') return Math.sqrt((PVC_MAX_TEMP - t) / (PVC_MAX_TEMP - 25));
  const keys = Object.keys(AIR_TEMP_FACTORS).map(Number).sort((a, b) => a - b);
  if (t <= keys[0]) return AIR_TEMP_FACTORS[keys[0]];
  if (t >= keys[keys.length - 1]) return Math.sqrt((PVC_MAX_TEMP - t) / (PVC_MAX_TEMP - 40));
  const lo = keys.filter(k => k <= t).pop(), hi = keys.find(k => k >= t);
  if (lo === hi) return AIR_TEMP_FACTORS[lo];
  return AIR_TEMP_FACTORS[lo] + (AIR_TEMP_FACTORS[hi] - AIR_TEMP_FACTORS[lo]) * (t - lo) / (hi - lo);
}
export function groupingFactor(group, circuits) {
  const g = GROUPING[group] || GROUPING.bunched, c = Math.max(1, Math.round(n(circuits, 1)));
  const keys = Object.keys(g.f).map(Number); const max = Math.max(...keys);
  return g.f[Math.min(c, max)];
}
export function resistanceAt(section, conductor, temp) {
  const r20 = (R20[conductor] || R20.rigid)[section];
  return r20 == null ? null : r20 * (1 + ALPHA_CU * (n(temp, PVC_MAX_TEMP) - 20));
}
export function designCurrent({ system, inputMode, power, current, voltage, cosphi }) {
  const sys = SYSTEMS[system] || SYSTEMS.mono, U = n(voltage, sys.voltage), pf = system === 'dc' ? 1 : Math.min(1, Math.max(0.01, n(cosphi, 0.85)));
  if (inputMode === 'current') return { I: n(current), formula: 'I dato', pf, U };
  const P = n(power);
  const I = system === 'tri' ? P / (Math.sqrt(3) * U * pf) : P / (U * pf);
  const formula = system === 'tri' ? 'I = P / (√3 · U · cos φ)' : system === 'dc' ? 'I = P / U' : 'I = P / (U · cos φ)';
  return { I, formula, pf, U };
}
/** Caída de tensión de un tramo (770.19.6 a)). Devuelve V, % y el término por A·km. */
export function voltageDrop({ system, I, lengthM, section, conductor, temp = PVC_MAX_TEMP, cosphi = 0.85, X = X_DEFAULT, U }) {
  const sys = SYSTEMS[system] || SYSTEMS.mono, R = resistanceAt(section, conductor, temp);
  if (R == null) return null;
  const pf = system === 'dc' ? 1 : cosphi, sin = system === 'dc' ? 0 : Math.sqrt(Math.max(0, 1 - pf * pf)), x = system === 'dc' ? 0 : n(X, X_DEFAULT);
  const perAkm = sys.k * (R * pf + x * sin); // V / (A·km)
  const dU = perAkm * I * lengthM / 1000;
  return { R, X: x, sin, perAkm, dU, pct: U > 0 ? dU / U * 100 : null, endVoltage: U - dU };
}
export function ampacityFor(instId, system, section) {
  const inst = installationById(instId), t = AMPACITY[inst.table];
  return t[SYSTEMS[system]?.loaded || '2'][section] ?? null;
}

function baseInputs(input) {
  const inst = installationById(input.installation), def = installationDefaults(inst.id), ct = circuitTypeById(input.circuitType);
  const sys = SYSTEMS[input.system] ? input.system : 'mono';
  const { I: Ib0, formula: iFormula, pf, U } = designCurrent({ ...input, system: sys });
  const twoThirds = ct.twoThirds && input.twoThirds !== false;
  const Icalc = twoThirds ? Ib0 * 2 / 3 : Ib0;
  const ambient = input.ambient === '' || input.ambient == null ? def.ambient : n(input.ambient, def.ambient);
  const ft = input.tempFactor === '' || input.tempFactor == null ? temperatureFactor(def.medium, ambient) : n(input.tempFactor, 1);
  const fa = input.groupFactor === '' || input.groupFactor == null ? groupingFactor(inst.group, input.circuits) : n(input.groupFactor, 1);
  const conductor = input.conductor === 'rigid' || input.conductor === 'flexible' ? input.conductor : def.conductor;
  const ff = inst.flexFactor && conductor === 'flexible' ? 0.95 : 1;
  const limit = input.limit === '' || input.limit == null ? ct.limit : n(input.limit, ct.limit);
  const temp = input.conductorTemp === '' || input.conductorTemp == null ? PVC_MAX_TEMP : n(input.conductorTemp, PVC_MAX_TEMP);
  const X = input.reactance === '' || input.reactance == null ? X_DEFAULT : n(input.reactance, X_DEFAULT);
  return { inst, def, ct, sys, Ib: Ib0, Icalc, iFormula, pf, U, twoThirds, ambient, ft, fa, ff, conductor, limit, temp, X, L: n(input.length) };
}
const breakerFor = I => BREAKERS.find(b => b >= I - 1e-9) || null;

function sectionRow(b, s) {
  const It = ampacityFor(b.inst.id, b.sys, s);
  const Iz = It == null ? null : It * b.ft * b.fa * b.ff;
  const d = voltageDrop({ system: b.sys, I: b.Icalc, lengthM: b.L, section: s, conductor: b.conductor, temp: b.temp, cosphi: b.pf, X: b.X, U: b.U });
  return { section: s, It, Iz, ...d };
}

/** Modo «Elegir cable»: sección mínima por corriente, por caída y por norma; resultado = la mayor. */
export function chooseCable(input) {
  const b = baseInputs(input);
  if (!(b.Ib > 0) || !(b.L > 0) || !(b.U > 0)) return { error: 'Cargá la potencia o la corriente, la tensión y el largo del circuito.' };
  const table = SECTIONS.filter(s => ampacityFor(b.inst.id, b.sys, s) != null).map(s => sectionRow(b, s));
  const In = breakerFor(b.Ib);
  const byCurrent = table.find(r => r.Iz >= (In || b.Ib) - 1e-9) || null;
  const byDrop = table.find(r => r.pct <= b.limit + 1e-9) || null;
  const byMin = table.find(r => r.section >= b.ct.minSection) || null;
  const candidates = [byCurrent, byDrop, byMin];
  const outOfRange = candidates.some(c => !c);
  const chosen = outOfRange ? null : candidates.reduce((a, c) => c.section > a.section ? c : a);
  const lastSection = table[table.length - 1]?.section;
  const reason = chosen ? [byCurrent.section === chosen.section && 'corriente admisible', byDrop.section === chosen.section && 'caída de tensión', byMin.section === chosen.section && 'sección mínima de la norma'].filter(Boolean) : [];
  const steps = buildCableSteps(b, { In, byCurrent, byDrop, byMin, chosen, mode: 'choose' });
  return { mode: 'choose', b, table, In, byCurrent, byDrop, byMin, chosen, reason, outOfRange, lastSection, maxLength: chosen ? maxLengthFor(b, chosen) : null, steps };
}
/** Modo «Verificar cable»: caída y corriente admisible de una sección elegida. */
export function verifyCable(input) {
  const b = baseInputs(input), s = n(input.section);
  if (!(b.Ib > 0) || !(b.L > 0) || !(b.U > 0) || !SECTIONS.includes(s)) return { error: 'Cargá la potencia o la corriente, la tensión, el largo y la sección a verificar.' };
  const row = sectionRow(b, s), In = breakerFor(b.Ib);
  const dropOk = row.pct <= b.limit + 1e-9;
  const currentOk = row.Iz == null ? null : row.Iz >= (In || b.Ib) - 1e-9;
  const minOk = s >= b.ct.minSection;
  const steps = buildCableSteps(b, { In, row, mode: 'verify' });
  return { mode: 'verify', b, row, In, dropOk, currentOk, minOk, maxLength: maxLengthFor(b, row), steps };
}
function maxLengthFor(b, row) { const perM = row.perAkm * b.Icalc / 1000; return perM > 0 ? (b.limit / 100 * b.U) / perM : null; }

function buildCableSteps(b, r) {
  const st = [], sysName = SYSTEMS[b.sys].label;
  st.push({ title: 'Corriente de proyecto', formula: b.iFormula, values: b.iFormula === 'I dato' ? `I = ${nf(b.Ib)} A` : `${sysName}: I = ${nf(b.Ib)} A (U = ${nf(b.U)} V${b.sys === 'dc' ? '' : `, cos φ = ${nf(b.pf)}`})` });
  if (b.twoThirds) st.push({ title: 'Iluminación: 2/3 de la carga en el extremo', formula: 'I caída = 2/3 · I', values: `${nf(b.Ib)} A × 2/3 = ${nf(b.Icalc)} A`, ref: 'AEA 770.19.6 (circuitos de iluminación)' });
  const t = AMPACITY[b.inst.table];
  st.push({ title: 'Corriente admisible corregida', formula: `Iz = I tabla · k temperatura · k agrupamiento${b.ff !== 1 ? ' · 0,95 (flexible)' : ''}`,
    values: `k temperatura = ${nf(b.ft, 3)} (${t.medium === 'ground' ? 'suelo' : 'aire'} a ${nf(b.ambient)} °C) · k agrupamiento = ${nf(b.fa, 2)}${b.ff !== 1 ? ' · 0,95' : ''}`,
    ref: `${t.ref}; ${t.medium === 'ground' ? 'k = √((70 − θ)/(70 − 25)), Anexo B de AEA 90364-5-52' : 'Tabla 770.16.II.a'}; ${GROUPING[b.inst.group].ref}${b.ff !== 1 ? '; nota de la tabla para conductor flexible (clase 5)' : ''}` });
  if (r.In) st.push({ title: 'Protección', formula: 'Ib ≤ In ≤ Iz', values: `Ib = ${nf(b.Ib)} A → ITM normalizado In = ${r.In} A; el cable tiene que admitir al menos ${r.In} A`, ref: 'AEA 90364-4-43 / 770 (coordinación cable-protección)' });
  st.push({ title: 'Resistencia del conductor a la temperatura de servicio', formula: 'R = R20 · (1 + 0,00393 · (θ − 20))', values: `θ = ${nf(b.temp)} °C → R = R20 × ${nf(1 + ALPHA_CU * (b.temp - 20), 4)} (conductor ${b.conductor === 'flexible' ? 'flexible clase 5' : 'rígido clase 2'})`, ref: 'IRAM-NM 280 / IEC 60228; AEA 770.16.1 a) y 770.19.6 nota (1)' });
  const row = r.mode === 'verify' ? r.row : r.chosen || r.byDrop;
  st.push({ title: 'Caída de tensión', formula: `ΔU = ${SYSTEMS[b.sys].kText} · I · l · (R · cos φ + X · sen φ)`,
    values: row ? `S = ${nf(row.section)} mm²: R = ${nf(row.R, 3)} Ω/km${b.sys === 'dc' ? '' : `, X = ${nf(row.X, 3)} Ω/km, sen φ = ${nf(row.sin, 2)}`} → ΔU = ${SYSTEMS[b.sys].kText} × ${nf(b.Icalc)} A × ${nf(b.L / 1000, 4)} km × ${nf(row.R * (b.sys === 'dc' ? 1 : b.pf) + row.X * row.sin, 4)} Ω/km = ${nf(row.dU)} V = ${nf(row.pct)} %` : 'Ninguna sección de la tabla cumple la caída.',
    ref: 'AEA 770.19.6 a)' });
  st.push({ title: 'Límite de caída', formula: 'ΔU % ≤ límite', values: `${nf(b.limit)} % · ${b.ct.label}`, ref: b.ct.limitRef });
  if (r.mode === 'choose') {
    st.push({ title: 'Sección adoptada', formula: 'S = mayor entre S por corriente, S por caída y S mínima', values: `Corriente: ${r.byCurrent ? nf(r.byCurrent.section) + ' mm²' : 'fuera de tabla'} · Caída: ${r.byDrop ? nf(r.byDrop.section) + ' mm²' : 'fuera de tabla'} · Mínima: ${b.ct.minSection ? nf(b.ct.minSection) + ' mm²' : 'sin mínimo'} → ${r.chosen ? nf(r.chosen.section) + ' mm²' : 'revisar'}`, ref: 'Tabla 770.13.I (secciones mínimas)' });
  }
  return st;
}

/* ───────────────────────── Puesta a tierra ───────────────────────── */

export const SOILS = [
  { id: 'fertil', label: 'Suelo fértil, terraplén compacto y húmedo (valor medio de cálculo)', rho: 50 },
  { id: 'arido', label: 'Suelo árido, grava, terraplén no uniforme ni compactado (valor medio de cálculo)', rho: 500 },
  { id: 'pedregoso', label: 'Suelo pedregoso desnudo, arena seca, roca fisurada (valor medio de cálculo)', rho: 3000 },
  { id: 'pantanoso', label: 'Terreno pantanoso (1 a 30 Ω·m)', rho: 30 },
  { id: 'humus', label: 'Humus, tierra negra (10 a 150 Ω·m)', rho: 100 },
  { id: 'limo', label: 'Limo, aluvión (20 a 100 Ω·m)', rho: 100 },
  { id: 'arcilla', label: 'Arcilla plástica (50 Ω·m)', rho: 50 },
  { id: 'marga', label: 'Margas y arcillas compactas (100 a 200 Ω·m)', rho: 200 },
  { id: 'arena-arcillosa', label: 'Arena arcillosa (50 a 500 Ω·m)', rho: 500 },
  { id: 'arena-silicea', label: 'Arena silícea (200 a 3000 Ω·m)', rho: 3000 },
  { id: 'pedregoso-cesped', label: 'Suelo pedregoso con césped (300 a 500 Ω·m)', rho: 500 },
  { id: 'caliza-blanda', label: 'Calizas blandas (100 a 300 Ω·m)', rho: 300 },
  { id: 'granito-alterado', label: 'Granito y gres muy alterados (100 a 600 Ω·m)', rho: 600 },
  { id: 'medida', label: 'Resistividad medida (telurímetro, método Wenner)', rho: null },
  { id: 'manual', label: 'Otro valor (lo escribo yo)', rho: null }
];
export const SOIL_REF = 'Valores de referencia de resistividad de la serie IEC 60364-5-54 / NF C 15-100 (anexo informativo). En rangos se toma el valor alto, del lado seguro. Lo que manda es la medición del terreno.';
export const RODS = [
  { id: '12.6', label: '1/2" (12,6 mm)', d: 12.6 }, { id: '14.6', label: '5/8" (14,6 mm)', d: 14.6 }, { id: '16.2', label: '3/4" (16,2 mm)', d: 16.2 }
];
// Tabla 770.3.1: 10 R (m) por diámetro y largo.
export const TEN_R = { '12.6': { 1.5: 3.2, 2: 4.0, 3: 5.4, 4.5: 7.6, 6: 9.8 }, '14.6': { 1.5: 3.2, 2: 4.0, 3: 5.6, 4.5: 7.8, 6: 10.0 }, '16.2': { 1.5: 3.4, 2: 4.2, 3: 5.8, 4.5: 8.0, 6: 10.2 } };
export const TARGETS = [
  { id: '100', label: '100 Ω · AEA 90364-7-770 (770.3.2 y 770.18.5.1)', value: 100 },
  { id: '40', label: '40 Ω · referencia AEA 90364-7-771 / SRT 900/15 (verificar ámbito)', value: 40 },
  { id: 'ul', label: 'Por tensión límite: R ≤ UL / IΔn (esquema TT)', value: null },
  { id: 'manual', label: 'Otro valor', value: null }
];

/** Promedio de 1/r entre dos segmentos paralelos de largo ℓ separados s (potenciales promedio). */
function meanInvDistance(l, s) { return 2 * (l * Math.asinh(l / s) - Math.sqrt(l * l + s * s) + s) / (l * l); }
/** Resistencia de una jabalina vertical desde la superficie (Ω). d en mm. */
export function rodResistance(rho, L, dmm) { const a = dmm / 2000; return rho / (2 * Math.PI) * meanInvDistance(2 * L, a); }
/** Resistencia mutua entre dos jabalinas iguales separadas s (m). */
export function mutualResistance(rho, L, s) { return rho / (2 * Math.PI) * meanInvDistance(2 * L, s); }
export function rodPositions(count, spacing, layout) {
  const c = Math.max(1, Math.round(count)), s = spacing;
  if (layout === 'ring' && c >= 3) { const r = s / (2 * Math.sin(Math.PI / c)); return Array.from({ length: c }, (_, i) => [r * Math.cos(2 * Math.PI * i / c), r * Math.sin(2 * Math.PI * i / c)]); }
  return Array.from({ length: c }, (_, i) => [i * s, 0]);
}
export function groupResistance({ rho, L, d, count, spacing, layout = 'line' }) {
  const R1 = rodResistance(rho, L, d), c = Math.max(1, Math.round(count));
  if (c === 1) return { R1, R: R1, mutualSum: 0, efficiency: 1, pairs: [] };
  const pts = rodPositions(c, spacing, layout); let sum = 0; const pairs = new Map();
  for (let i = 0; i < c; i++) for (let j = 0; j < c; j++) if (i !== j) {
    const dist = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); const m = mutualResistance(rho, L, dist); sum += m;
    const key = dist.toFixed(2); if (!pairs.has(key)) pairs.set(key, { dist, Rm: m, count: 0 }); pairs.get(key).count++;
  }
  const R = (c * R1 + sum) / (c * c);
  return { R1, R, mutualSum: sum, efficiency: R1 / (c * R), pairs: [...pairs.values()].map(p => ({ ...p, count: p.count / 2 })).sort((a, b) => a.dist - b.dist) };
}
export function soilResistivity(input) {
  const soil = SOILS.find(s => s.id === input.soil) || SOILS[0];
  if (soil.id === 'medida') { const a = n(input.wennerA), Rw = n(input.wennerR); return { rho: 2 * Math.PI * a * Rw, soil, wenner: { a, R: Rw } }; }
  if (soil.id === 'manual') return { rho: n(input.rho), soil };
  return { rho: soil.rho, soil };
}
export function patTarget(input) {
  const t = TARGETS.find(x => x.id === input.target) || TARGETS[0];
  if (t.id === 'ul') { const UL = n(input.ul, 24), Idn = n(input.idn, 0.03); return { value: Idn > 0 ? UL / Idn : null, label: `UL / IΔn = ${nf(UL)} V / ${nf(Idn, 3)} A`, ref: 'AEA 90364-4-41, esquema TT: RA · IΔn ≤ UL' }; }
  if (t.id === 'manual') return { value: n(input.targetValue), label: 'valor elegido', ref: 'criterio propio' };
  return { value: t.value, label: t.label, ref: t.label.split('·')[1]?.trim() || '' };
}
export const MAX_RODS = 40;

/** Calcula la resistencia del conjunto (modo «resistencia») o cuántas jabalinas hacen falta (modo «cantidad»). */
export function calculatePat(input) {
  const { rho, soil, wenner } = soilResistivity(input);
  const L = n(input.length), d = n(input.diameter), spacing = n(input.spacing), layout = input.layout === 'ring' ? 'ring' : 'line';
  if (!(rho > 0) || !(L > 0) || !(d > 0)) return { error: 'Cargá la resistividad del suelo, el largo y el diámetro de la jabalina.' };
  const target = patTarget(input);
  let count = Math.max(1, Math.round(n(input.count, 1))), reachable = true;
  if (input.mode === 'count') {
    if (!(target.value > 0)) return { error: 'Elegí la resistencia que querés lograr.' };
    if (!(spacing > 0)) return { error: 'Cargá la separación entre jabalinas.' };
    count = 1; while (count < MAX_RODS && groupResistance({ rho, L, d, count, spacing, layout }).R > target.value) count++;
    reachable = groupResistance({ rho, L, d, count, spacing, layout }).R <= target.value;
  } else if (count > 1 && !(spacing > 0)) return { error: 'Cargá la separación entre jabalinas.' };
  const g = groupResistance({ rho, L, d, count, spacing, layout });
  const series = Array.from({ length: Math.min(MAX_RODS, Math.max(6, count + 2)) }, (_, i) => ({ count: i + 1, ...groupResistance({ rho, L, d, count: i + 1, spacing: spacing || L * 2, layout }) }));
  const tenR = TEN_R[String(d)]?.[L] ?? null;
  const warnings = [];
  if (L < 1.5 || d < 14.6 - 1e-9) warnings.push('La AEA pide como mínimo una jabalina de 14,6 mm × 1,5 m (770.18.5.1, IRAM 2309).');
  if (count > 1 && spacing < L) warnings.push(`Con jabalinas separadas menos que su largo (${nf(spacing)} m < ${nf(L)} m) se pisan entre sí y rinden poco. Conviene separarlas al menos un largo; mejor dos.`);
  if (target.value > 0 && g.R > 100) warnings.push('El resultado supera los 100 Ω que admite la AEA 90364-7-770 (770.3.2).');
  const steps = buildPatSteps({ rho, soil, wenner, L, d, spacing, layout, count, g, target, input });
  return { rho, soil, L, d, spacing, layout, count, reachable, target, ...g, ok: target.value > 0 ? g.R <= target.value : null, series, tenR, warnings, steps };
}
function buildPatSteps({ rho, soil, wenner, L, d, spacing, layout, count, g, target, input }) {
  const st = [];
  st.push(wenner ? { title: 'Resistividad del suelo (Wenner)', formula: 'ρ = 2π · a · R', values: `ρ = 2π × ${nf(wenner.a)} m × ${nf(wenner.R)} Ω = ${nf(rho, 1)} Ω·m`, ref: 'Método de Wenner, 4 picas equidistantes (AEA 95501 / IEEE Std 81)' }
    : { title: 'Resistividad del suelo', formula: 'ρ', values: `${nf(rho)} Ω·m · ${soil.label}`, ref: soil.id === 'manual' ? 'dato del usuario' : SOIL_REF });
  st.push({ title: 'Una jabalina', formula: 'R1 = ρ / (2π · L) · (ln(4L / a) − 1)', values: `a = ${nf(d / 2, 2)} mm (radio) → R1 = ${nf(rho)} / (2π × ${nf(L)}) × (ln(${Math.round(4 * L / (d / 2000))}) − 1) = ${nf(g.R1, 1)} Ω`, ref: 'Dwight, IEEE Std 142 (método de potenciales promedio)' });
  if (count > 1) {
    st.push({ title: 'Resistencia mutua entre jabalinas', formula: 'Rm = ρ / (2π) · ⟨1/r⟩ entre jabalinas a distancia s', values: g.pairs.map(p => `s = ${nf(p.dist)} m → Rm = ${nf(p.Rm, 2)} Ω (${nf(p.count, 0)} par${p.count === 1 ? '' : 'es'})`).join(' · '), ref: `Disposición ${layout === 'ring' ? 'en anillo (polígono)' : 'en línea'} con separación ${nf(spacing)} m` });
    st.push({ title: `${count} jabalinas en paralelo`, formula: 'R = (n · R1 + Σ Rm) / n²', values: `R = (${count} × ${nf(g.R1, 1)} + ${nf(g.mutualSum, 1)}) / ${count * count} = ${nf(g.R, 2)} Ω · aprovechamiento ${nf(g.efficiency * 100, 0)} % (en paralelo ideal sería ${nf(g.R1 / count, 2)} Ω)` });
  }
  if (target.value > 0) st.push({ title: input.mode === 'count' ? 'Cantidad necesaria' : 'Comparación con el objetivo', formula: 'R ≤ R objetivo', values: `${nf(g.R, 2)} Ω ${g.R <= target.value ? '≤' : '>'} ${nf(target.value, 1)} Ω (${target.label})`, ref: target.ref });
  return st;
}
