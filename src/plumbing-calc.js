// Cambios 163–166 (v0.6.32): cálculos del oficio Plomería. Funciones puras (sin pantalla ni base de datos),
// para que las pruebas las verifiquen. Cada resultado trae el respaldo que lo sostiene (plumbing-norms.js).
import {
  FIXTURES, fixture, BUILDING_FACTORS, VELOCITY, PIPES, HAZEN_C, FITTINGS, BAR_TO_M, G, MAX_STATIC_M, HOUSE_RESERVE, PUMP_TANK,
  TANK_SIZES, HEATER_SIZES, TANK_SPLIT_L, SLOPES, SELF_CLEANING, COVER, CHAMBER, RAIN_FLOW, ROOF_TYPES, SEPTIC, SEPTIC_SIZES,
  TRENCH_4P, PERC_LIMITS, DISTANCES, HOT_WATER
} from './plumbing-norms.js';

export const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/* ─────────── Caudal de cálculo con simultaneidad (Guía ERAS 2.9.2) ─────────── */
/** counts: { idArtefacto: cantidad }. Devuelve n, suma de caudales, Kc, a y Qc en l/s. */
export function designFlow(counts = {}, buildingId = 'house') {
  const list = Object.entries(counts).map(([id, c]) => ({ f: fixture(id), c: Math.max(0, Math.round(num(c))) })).filter(x => x.c > 0 && FIXTURES.some(f => f.id === x.f.id));
  const n = list.reduce((a, x) => a + x.c, 0);
  const sum = list.reduce((a, x) => a + x.c * x.f.q, 0);
  const a = (BUILDING_FACTORS.find(b => b.id === buildingId) || BUILDING_FACTORS[0]).a;
  if (!n) return { n: 0, sum: 0, kc: 0, a, qc: 0 };
  const kc = n < 2 ? 1 : Math.min(1, 1 / Math.sqrt(n - 1));
  // Nunca menos que el artefacto más grande solo, ni más que todos abiertos a la vez.
  const maxOne = Math.max(...list.map(x => x.f.q));
  const qc = Math.min(sum, Math.max(maxOne, sum * kc * a));
  return { n, sum: round(sum, 3), kc: round(kc, 3), a, qc: round(qc, 3) };
}

/* ─────────── Hidráulica ─────────── */
export const pipeArea = innerMm => Math.PI * (innerMm / 1000) ** 2 / 4;
/** Velocidad en m/s para un caudal en l/s y un diámetro interior en mm. */
export const velocity = (qLs, innerMm) => (innerMm > 0 ? (qLs / 1000) / pipeArea(innerMm) : 0);
/** Pérdida unitaria de Hazen-Williams en m por m (Guía ERAS 2.12, fórmula 8). */
export const hazenJ = (qLs, innerMm, c = HAZEN_C) => (qLs > 0 && innerMm > 0 ? 10.67 * (qLs / 1000) ** 1.852 / (c ** 1.852 * (innerMm / 1000) ** 4.87) : 0);
export const fittingsKs = (fits = {}) => FITTINGS.reduce((a, f) => a + f.ks * Math.max(0, num(fits[f.id])), 0);
/** Pérdida de un tramo (m c.a.): continua + localizada. */
export function segmentLoss({ qLs, innerMm, length, fittings }) {
  const v = velocity(qLs, innerMm), j = hazenJ(qLs, innerMm);
  const friction = j * Math.max(0, num(length)), local = fittingsKs(fittings) * v * v / (2 * G);
  return { v, j, friction, local, total: friction + local };
}
/** Primer caño cuya velocidad no pasa de 3 m/s (Guía ERAS 2.12.1). */
export const pipeForFlow = qLs => PIPES.find(p => velocity(qLs, p.inner) <= VELOCITY.max) || PIPES[PIPES.length - 1];

/**
 * Tramos en serie desde la fuente (tanque, red o bomba) hasta el artefacto más desfavorable.
 * source: { headM } altura o presión disponible en m c.a. en el punto de partida, medida al nivel del último artefacto.
 * segs: [{ name, length, rise (m que sube el tramo; negativo si baja), fittings, counts, pipe (od forzado, opcional) }]
 * last: id del artefacto al final del recorrido (define la presión mínima).
 * Elige para cada tramo el caño más chico con 3 m/s o menos y, si no llega la presión, agranda el tramo que más pierde.
 */
export function sizeWaterRun({ headM = 0, segs = [], last = 'shower', buildingId = 'house' }) {
  const lastFx = fixture(last), needM = lastFx.pMin * BAR_TO_M;
  const base = segs.map(s => ({ ...s, flow: designFlow(s.counts, buildingId) }));
  const chosen = base.map(s => (s.pipe ? PIPES.find(p => p.od === Number(s.pipe)) : null) || pipeForFlow(s.flow.qc));
  const evaluate = () => base.map((s, i) => ({ ...s, pipe: chosen[i], loss: segmentLoss({ qLs: s.flow.qc, innerMm: chosen[i].inner, length: s.length, fittings: s.fittings }) }));
  let rows = evaluate();
  const residual = r => num(headM) - r.reduce((a, x) => a + x.loss.total + num(x.rise), 0);
  let upsized = 0;
  // Si ni sin pérdidas alcanza la presión (falta altura), se informa y se sugiere bomba.
  const staticM = num(headM) - base.reduce((a, s) => a + num(s.rise), 0);
  const staticShort = staticM < needM;
  // Se agranda sin bajar de 1 m/s: la guía fija el rango de 1 a 3 m/s (2.12.1).
  while (residual(rows) < needM && upsized < 30) {
    const candidates = rows.map((r, i) => ({ r, i })).filter(({ i }) => { const k = PIPES.indexOf(chosen[i]); return !base[i].pipe && k < PIPES.length - 1 && velocity(base[i].flow.qc, PIPES[k + 1].inner) >= VELOCITY.min; });
    if (!candidates.length) break;
    const worst = candidates.sort((x, y) => y.r.loss.total - x.r.loss.total)[0];
    if (worst.r.loss.total < 0.01) break;
    chosen[worst.i] = PIPES[PIPES.indexOf(chosen[worst.i]) + 1]; upsized++; rows = evaluate();
  }
  const resM = residual(rows);
  return { rows, residualM: round(resM, 2), residualBar: round(resM / BAR_TO_M, 2), needM: round(needM, 2), needBar: lastFx.pMin, last: lastFx, upsized, staticM: round(staticM, 2), staticShort, ok: resM >= needM, positive: resM > 0, overStatic: num(headM) > MAX_STATIC_M };
}

/* ─────────── Reserva y tanque ─────────── */
const pickSize = (liters, sizes) => sizes.find(s => s >= liters) || null;
/** Reserva total diaria. kind 'house' (vivienda unifamiliar) u 'other' (por artefactos, edificios no residenciales). */
export function reserve({ kind = 'house', pumped = false, counts = {}, persons = 0, dotation = 0 }) {
  let total;
  if (kind === 'house') total = pumped ? HOUSE_RESERVE.pumped : HOUSE_RESERVE.direct;
  else total = Object.entries(counts).reduce((a, [id, c]) => a + Math.max(0, Math.round(num(c))) * (pumped ? fixture(id).resPump : fixture(id).resDirect), 0);
  const tank = total > 0 ? pickSize(total, TANK_SIZES) : null;
  const split = total >= TANK_SPLIT_L;
  const pumpTank = pumped && total ? { min: Math.ceil(total * PUMP_TANK.min), max: Math.ceil(total * PUMP_TANK.max) } : null;
  const daily = num(persons) * num(dotation);
  const tankForAutonomy = (tank || total);
  return { total, tank, split, pumpTank, daily, autonomyDays: daily > 0 ? round(tankForAutonomy / daily, 2) : null };
}
/** Tanque para tantos días de autonomía (cortes de agua): personas × consumo × días. */
export function autonomyTank(persons, dotation, days) {
  const liters = num(persons) * num(dotation) * num(days);
  return { liters, tank: liters ? pickSize(liters, TANK_SIZES) : null, split: liters >= TANK_SPLIT_L };
}

/* ─────────── Bombas ─────────── */
/** Presurizadora: caudal de cálculo y altura manométrica para que el artefacto más exigente llegue a su presión mínima. */
export function pressurePump({ counts = {}, buildingId = 'house', most = 'shower', staticM = 0, length = 0, pipe = 25, fittings = {} }) {
  const flow = designFlow(counts, buildingId);
  const p = PIPES.find(x => x.od === Number(pipe)) || PIPES[1];
  const loss = segmentLoss({ qLs: flow.qc, innerMm: p.inner, length, fittings });
  const need = fixture(most).pMin * BAR_TO_M;
  const headM = Math.max(0, need + loss.total - num(staticM));
  return { flow, loss, needM: round(need, 2), headM: round(headM, 1), headBar: round(headM / BAR_TO_M, 2), lpm: round(flow.qc * 60, 1), m3h: round(flow.qc * 3.6, 2), needed: num(staticM) < need + loss.total };
}
/** Elevadora: llenar el tanque en el tiempo elegido; altura = desnivel + pérdidas. */
export function liftPump({ volume = 0, hours = 1, lift = 0, length = 0, pipe = 25, fittings = {} }) {
  const qLs = num(hours) > 0 ? num(volume) / (num(hours) * 3600) : 0;
  const p = PIPES.find(x => x.od === Number(pipe)) || PIPES[1];
  const loss = segmentLoss({ qLs, innerMm: p.inner, length, fittings });
  const headM = num(lift) + loss.total;
  return { qLs: round(qLs, 3), lpm: round(qLs * 60, 1), m3h: round(qLs * 3.6, 2), loss, v: loss.v, headM: round(headM, 1), fast: loss.v > VELOCITY.max };
}

/* ─────────── Agua caliente eléctrica ─────────── */
/** Litros a la temperatura de guardado que equivalen a una mezcla a la temperatura de uso. */
export const storedEquivalent = (mixL, useT, coldT, storeT) => (storeT > coldT ? mixL * (useT - coldT) / (storeT - coldT) : 0);
export function electricHeater({ persons = 1, showersPerPerson = 1, lpm = HOT_WATER.showerLpm, minutes = HOT_WATER.showerMin, useT = HOT_WATER.useTemp, coldT = HOT_WATER.coldTemp, storeT = HOT_WATER.storeTemp, otherL = 0, kw = 1.5 }) {
  const showers = Math.max(0, num(persons)) * Math.max(0, num(showersPerPerson));
  const mix = showers * num(lpm) * num(minutes) + num(otherL);
  const stored = storedEquivalent(mix, num(useT), num(coldT), num(storeT));
  const size = pickSize(Math.ceil(stored), HEATER_SIZES);
  const vol = size || Math.ceil(stored);
  const kwh = vol * (num(storeT) - num(coldT)) * HOT_WATER.kwhPerLK;
  return { showers, mix: round(mix, 0), stored: Math.ceil(stored), size, kwh: round(kwh, 2), hours: num(kw) > 0 ? round(kwh / num(kw), 2) : null, lowStore: num(storeT) < 60 };
}

/* ─────────── Desagües ─────────── */
/** Velocidad a sección llena con Manning (Guía ERAS, tabla 4: n = 0,015). D interior en m, pendiente en m/m. */
export const manningFull = (dM, slope, n = SELF_CLEANING.n) => (dM > 0 && slope > 0 ? (1 / n) * (dM / 4) ** (2 / 3) * Math.sqrt(slope) : 0);
// Diámetro interior para el cálculo: el nominal de OSN (0,100 m para 110 mm, 0,150 m para 160 mm) y el interior aproximado de los secundarios.
const DRAIN_INNER = { 40: 0.036, 50: 0.046, 63: 0.059, 110: 0.100, 160: 0.150 };
/** Tramo de desagüe: desnivel, profundidad al final, control de pendiente, velocidad y cámara. slope como «1:N» (N) o en %. */
export function drainRun({ diameter = 110, length = 0, slopeN = 0, slopePct = 0, startDepth = 0, castIron = false }) {
  const d = Number(diameter), L = Math.max(0, num(length));
  const s = num(slopeN) > 0 ? 1 / num(slopeN) : num(slopePct) / 100;
  const fall = L * s, endDepth = num(startDepth) + fall;
  const v = manningFull(DRAIN_INNER[d] || d / 1000, s);
  const lim = SLOPES[d] || null;
  const warnings = [];
  let slopeOk = null;
  if (lim && s > 0) {
    if (s > 1 / lim.steep) { slopeOk = false; warnings.push(`Pendiente mayor que 1:${lim.steep}: el agua corre y deja los sólidos. Para ${d} mm va entre 1:${lim.steep} y 1:${lim.flat}.`); }
    else if (s < 1 / lim.flat) { slopeOk = false; warnings.push(`Pendiente menor que 1:${lim.flat}: no alcanza para arrastrar. Para ${d} mm va entre 1:${lim.steep} y 1:${lim.flat}.`); }
    else slopeOk = true;
  }
  const selfClean = s > 0 ? v >= SELF_CLEANING.v : null;
  if (selfClean === false && d >= 110) warnings.push(`A sección llena la velocidad es ${round(v, 2).toString().replace('.', ',')} m/s, menos de 0,60 m/s de autolimpieza.`);
  const cover = castIron ? COVER.castIron : COVER.plastic;
  if (startDepth !== '' && num(startDepth) < cover) warnings.push(`La tapada al inicio es menor a ${String(cover).replace('.', ',')} m.`);
  if (L > CHAMBER.maxRun && d >= 110) warnings.push(`El tramo recto pasa de ${CHAMBER.maxRun} m: hace falta una cámara de inspección intermedia.`);
  const chamber = d >= 110 ? (endDepth <= CHAMBER.shallow.depth ? CHAMBER.shallow.size : CHAMBER.deep.size) : null;
  return { slope: s, slopeN: s > 0 ? round(1 / s, 1) : 0, pct: round(s * 100, 2), fall: round(fall, 3), endDepth: round(endDepth, 3), v: round(v, 2), slopeOk, selfClean, chamber, cover, warnings };
}

/* ─────────── Pluviales ─────────── */
export function rainDownpipes(area, roofId = 'pitched') {
  const A = Math.max(0, num(area)), t = ROOF_TYPES.find(r => r.id === roofId) || ROOF_TYPES[1];
  return { area: A, qLs: round(A * RAIN_FLOW, 2), n100: A ? Math.ceil(A / t.a100) : 0, n150: A ? Math.ceil(A / t.a150) : 0, roof: t };
}

/* ─────────── Cámara séptica y absorción ─────────── */
export function septicTank(persons) {
  const p = Math.max(0, Math.round(num(persons)));
  const volume = p ? Math.max(SEPTIC.min, p * SEPTIC.perPerson) : 0;
  const row = SEPTIC_SIZES.find(r => r[0] >= volume);
  const dims = row ? { length: row[1], depth: row[2], width: row[3], from: 'table' } : (() => { const depth = 1.2, w = Math.sqrt(volume / 1000 / depth / 3); return { length: round(3 * w, 1), depth, width: round(w, 1), from: 'ratio' }; })();
  return { persons: p, volume, dims: volume ? dims : null };
}
/** Ensayo de infiltración: descenso en cm durante el intervalo (min) de cada pozo → minutos por centímetro. */
export function percolation(drops = [], minutes = 30) {
  const rates = drops.map(num).filter(d => d > 0).map(d => num(minutes) / d);
  if (!rates.length) return null;
  const rate = rates.reduce((a, r) => a + r, 0) / rates.length;
  return { rate: round(rate, 1), rates: rates.map(r => round(r, 1)), fast: rate < PERC_LIMITS.min, slow: rate > PERC_LIMITS.max, ok: rate >= PERC_LIMITS.min && rate <= PERC_LIMITS.max };
}
/** Largo de zanjas para tantas personas (tabla 3 del manual FREPLATA, columna de 4 personas por persona). */
export function trenchLength(rate, persons) {
  const r = Math.ceil(num(rate)); if (r < PERC_LIMITS.min || r > PERC_LIMITS.max) return null;
  const per = TRENCH_4P[Math.max(2, r)] / 4, total = Math.ceil(per * Math.max(1, Math.round(num(persons))));
  return { perPerson: round(per, 2), total, trenches: Math.ceil(total / CHAMBER.maxRun) };
}
/** Control de distancias medidas en el terreno (m). system: 'septic' | 'trench' | 'pit'. */
export function distanceChecks(values = {}, system = 'trench') {
  const col = system === 'septic' ? 2 : system === 'pit' ? 4 : 3;
  return DISTANCES.filter(d => String(values[d[0]] ?? '').trim() !== '').map(d => ({ id: d[0], label: d[1], min: d[col], value: num(values[d[0]]), ok: num(values[d[0]]) >= d[col], ref: d[5] }));
}
