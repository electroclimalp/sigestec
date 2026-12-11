// Cambios 155–157 (v0.6.31): cálculos de cómputo de Construcción. Funciones puras (sin pantalla ni base de datos),
// probadas en tests/verify.mjs. Cada resultado trae sus materiales con nombre y unidad, listos para el presupuesto.
// Las cantidades geométricas son exactas; las conversiones de mezclas son reglas de práctica editables (construction-norms.js).
import { JOINT, MORTARS, UNITS, PLAIN_MIXES, RENDERS, MIX_DEFAULTS, STEEL_DENSITY, BAR_LENGTH, SURFACE_R, AIR_GAP, K_MAX_WINTER, FOOT_M, DRYWALL_DEFAULTS, SHEET_DEFAULTS, SWELL_DEFAULT, EXPOSURE, WALL_LIMITS } from './construction-norms.js';

export const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const r3 = n => Math.round(n * 1000) / 1000;
const up = n => Math.ceil(n - 1e-9);

/* ─── Nombres de materiales (coinciden con la biblioteca de Construcción) ─── */
export const MAT = Object.freeze({
  cement: { name: 'Cemento portland (bolsa de 50 kg)', unit: 'bolsa' },
  lime: { name: 'Cal hidratada (bolsa de 25 kg)', unit: 'bolsa' },
  sand: { name: 'Arena gruesa', unit: 'm³' },
  fineSand: { name: 'Arena fina', unit: 'm³' },
  gravel: { name: 'Piedra partida 6-20', unit: 'm³' },
  rubble: { name: 'Cascote', unit: 'm³' },
  waterproof: { name: 'Hidrófugo inorgánico para mortero', unit: 'litro' },
  film: { name: 'Film de polietileno 200 micrones', unit: 'm²' },
  adhesive: { name: 'Adhesivo cementicio para cerámicos (bolsa de 30 kg)', unit: 'bolsa' },
  board: { name: 'Placa de yeso estándar 12,5 mm (1,20 × 2,40 m)', unit: 'unidad' },
  stud: { name: 'Montante de chapa galvanizada 69 mm (2,60 m)', unit: 'unidad' },
  track: { name: 'Solera de chapa galvanizada 70 mm (2,60 m)', unit: 'unidad' },
  mesh: { name: 'Malla electrosoldada', unit: 'unidad' }
});
const mat = (key, qty, extra = {}) => ({ ...MAT[key], key, qty, ...extra });
export const barName = d => `Barra de acero ADN 420 Ø${d} mm (12 m)`;
export const readyMixName = cls => `Hormigón elaborado ${cls}`;

/** Materiales sueltos para un volumen de mezcla con proporciones en volumen. */
export function mixMaterials(volumeM3, parts = {}, opts = {}) {
  const o = { ...MIX_DEFAULTS, ...opts };
  const v = num(volumeM3); if (!(v > 0)) return [];
  const total = Object.values(parts).reduce((a, b) => a + num(b), 0); if (!total) return [];
  const dry = v * (o.concrete ? o.dryFactorConcrete : o.dryFactorMortar);
  const vol = k => dry * num(parts[k]) / total;
  const out = [];
  if (parts.cement) out.push(mat('cement', up(vol('cement') * o.cementDensity / o.cementBag), { exact: r2(vol('cement') * o.cementDensity / o.cementBag) }));
  if (parts.lime) out.push(mat('lime', up(vol('lime') * o.limeDensity / o.limeBag), { exact: r2(vol('lime') * o.limeDensity / o.limeBag) }));
  if (parts.sand) out.push(mat(o.fineSand ? 'fineSand' : 'sand', r2(vol('sand'))));
  if (parts.gravel) out.push(mat('gravel', r2(vol('gravel'))));
  if (parts.rubble) out.push(mat('rubble', r2(vol('rubble'))));
  return out;
}
/** Suma materiales con el mismo nombre y unidad. Las bolsas y unidades se redondean hacia arriba al final. */
export function mergeMaterials(list = []) {
  const map = new Map();
  for (const m of list) { const k = `${m.name}|${m.unit}`, q = num(m.exact ?? m.qty); const cur = map.get(k); if (cur) cur.qty += q; else map.set(k, { ...m, qty: q }); }
  return [...map.values()].map(m => { const { exact, ...rest } = m; return { ...rest, qty: ['bolsa', 'unidad', 'barra', 'caja'].includes(m.unit) ? up(m.qty) : r2(m.qty) }; });
}

/* ─── C1: cómputo por ambientes ─── */
/** rooms: [{id,name,length,width,height}]; openings: [{roomId,width,height,count,type:'door'|'window'}].
 *  deductOver: solo se descuentan las aberturas de más de esa superficie (m²); 0 = se descuentan todas. */
export function roomTakeoff(rooms = [], openings = [], { deductOver = 0 } = {}) {
  const rows = rooms.map(r => {
    const L = num(r.length), W = num(r.width), H = num(r.height);
    const own = openings.filter(o => o.roomId === r.id);
    const gross = 2 * (L + W) * H;
    const deducted = own.reduce((a, o) => { const s = num(o.width) * num(o.height); return a + (s > num(deductOver) ? s * Math.max(1, num(o.count) || 1) : 0); }, 0);
    const doorWidth = own.filter(o => o.type === 'door').reduce((a, o) => a + num(o.width) * Math.max(1, num(o.count) || 1), 0);
    return { id: r.id, name: r.name || 'Ambiente', floor: r2(L * W), ceiling: r2(L * W), perimeter: r2(2 * (L + W)), wallsGross: r2(gross), openings: r2(deducted), walls: r2(Math.max(0, gross - deducted)), skirting: r2(Math.max(0, 2 * (L + W) - doorWidth)), volume: r2(L * W * H) };
  });
  const sum = k => r2(rows.reduce((a, x) => a + x[k], 0));
  return { rows, totals: { floor: sum('floor'), ceiling: sum('ceiling'), walls: sum('walls'), openings: sum('openings'), skirting: sum('skirting'), volume: sum('volume') } };
}

/* ─── C2: mampostería ─── */
export function masonry({ unitId = 'common', L, H, W, joint = JOINT.def, area = 0, bond = 'stretcher', mortarId = 'N6', waste = 5, mix = {} } = {}) {
  const u = UNITS.find(x => x.id === unitId) || UNITS[0];
  const l = num(L) || u.L, h = num(H) || u.H, w = num(W) || u.W, j = num(joint) || JOINT.def;
  const header = bond === 'header' && !u.hollow;   // a tizón: el muro tiene el largo del ladrillo de espesor
  const face = header ? w : l, thick = header ? l : w;   // mm
  const perM2 = 1e6 / ((face + j) * (h + j));
  const A = num(area);
  const mortarPerM2 = Math.max(0, (thick / 1000) - perM2 * (l * h * w) / 1e9);   // m³ por m²: muro menos mampuestos (junta llena en todo el espesor)
  const mortar = MORTARS.find(m => m.id === mortarId) || MORTARS[MORTARS.length - 1];
  const units = up(A * perM2 * (1 + num(waste) / 100));
  const mortarM3 = r3(A * mortarPerM2);
  const warnings = [];
  if (j < JOINT.min || j > JOINT.max) warnings.push(`La junta de ${j} mm está fuera de los 10 a 15 mm que pide el ${JOINT.ref}.`);
  if (u.hollow) warnings.push('En bloques huecos el mortero se calcula con la junta llena en todo el espesor: el consumo real suele ser menor.');
  const limits = WALL_LIMITS.find(x => thick >= x.from && thick <= x.to);
  return { unit: u, perM2: r2(perM2), thicknessMm: thick, units, mortarPerM2: r3(mortarPerM2), mortarM3, mortar, volumeM3: r3(A * thick / 1000), limits,
    materials: A > 0 ? [{ name: u.label, unit: 'unidad', qty: units, key: `unit:${u.id}` }, ...mixMaterials(mortarM3, mortar.parts, mix)] : [], warnings };
}

/* ─── C3: hormigón ─── */
/** Volumen de un elemento: prisma (largo × ancho × alto × cantidad) o placa (superficie × espesor en cm). */
export function concreteVolume({ shape = 'prism', length, width, height, count = 1, area, thick } = {}) {
  if (shape === 'slab') return r3(num(area) * num(thick) / 100);
  return r3(num(length) * num(width) * num(height) * Math.max(1, num(count) || 1));
}
export function concrete({ volume, mode = 'ready', cls = 'H-20', mixId = 'lean', waste = 5, exposureId = 'A1', mix = {} } = {}) {
  const v = num(volume), order = r2(v * (1 + num(waste) / 100));
  const exp = EXPOSURE.find(e => e.id === exposureId) || EXPOSURE[0];
  const rank = c => Number(String(c).replace(/\D/g, '')) || 0;
  const warnings = [];
  if (mode === 'ready' && rank(cls) < rank(exp.minClass)) warnings.push(`Para la clase de exposición ${exp.id} la CIRSOC 201-2025 pide como mínimo ${exp.minClass} (relación agua/cemento ≤ ${String(exp.wc).replace('.', ',')}).`);
  if (exp.air) warnings.push('Clase con congelamiento y deshielo: pedí el hormigón con aire intencionalmente incorporado (CIRSOC 200-2024, tabla 4.3) y protegelo de las heladas durante el curado.');
  if (mode === 'ready') return { volume: v, order, exposure: exp, warnings, materials: v > 0 ? [{ name: readyMixName(cls), unit: 'm³', qty: order, key: `ready:${cls}` }] : [] };
  const m = PLAIN_MIXES.find(x => x.id === mixId) || PLAIN_MIXES[0];
  return { volume: v, order, exposure: exp, mix: m, warnings: [...warnings, 'Dosificación de práctica: solo para hormigón no estructural (contrapisos, veredas, limpieza).'], materials: mixMaterials(order, m.parts, { ...mix, concrete: true }) };
}

/* ─── C4: acero ─── */
export const barMass = d => r3(Math.PI * (num(d) / 1000) ** 2 / 4 * STEEL_DENSITY);   // kg/m
/** rows: [{d, length (m por barra cortada), count}]. waste: % por empalmes y recortes (regla de práctica). */
export function rebar(rows = [], { waste = 5 } = {}) {
  const byD = new Map();
  for (const r of rows) { const d = num(r.d), len = num(r.length) * Math.max(0, num(r.count)); if (d > 0 && len > 0) byD.set(d, (byD.get(d) || 0) + len); }
  const lines = [...byD].sort((a, b) => a[0] - b[0]).map(([d, len]) => { const withWaste = len * (1 + num(waste) / 100); return { d, length: r2(len), kgPerM: barMass(d), kg: r2(withWaste * barMass(d)), bars: up(withWaste / BAR_LENGTH) }; });
  return { lines, kg: r2(lines.reduce((a, l) => a + l.kg, 0)), materials: lines.map(l => ({ name: barName(l.d), unit: 'barra', qty: l.bars, key: `bar:${l.d}` })) };
}
export function mesh({ area, panelWidth = 2.4, panelLength = 6, lap = 15 } = {}) {
  const panel = num(panelWidth) * num(panelLength); if (!(panel > 0) || !(num(area) > 0)) return { panels: 0, materials: [] };
  const panels = up(num(area) * (1 + num(lap) / 100) / panel);
  return { panels, materials: [mat('mesh', panels, { name: `Malla electrosoldada ${String(panelWidth).replace('.', ',')} × ${String(panelLength).replace('.', ',')} m` })] };
}

/* ─── C5 y C6: revoques, carpetas, contrapisos y revestimientos ─── */
export function render({ area, layers = ['coarse', 'fine'], thick = {}, mix = {} } = {}) {
  const A = num(area); const out = [];
  for (const id of layers) {
    const r = RENDERS.find(x => x.id === id); if (!r) continue;
    const t = num(thick[id]) || r.thick, v = r3(A * t / 100);
    const mats = mixMaterials(v, r.parts, { ...mix, fineSand: id === 'fine' });
    if (r.waterproof) { const bags = mats.find(m => m.key === 'cement')?.exact || 0; if (bags) mats.push(mat('waterproof', r2(bags * num(mix.hydrophobicPerBag ?? MIX_DEFAULTS.hydrophobicPerBag)))); }
    out.push({ id, label: r.label, thickCm: t, volume: v, materials: mats });
  }
  return { layers: out, materials: mergeMaterials(out.flatMap(l => l.materials)) };
}
export function subfloor({ area, thick = 10, mixId = 'rubble', film = true, mix = {} } = {}) {
  const A = num(area), v = r3(A * num(thick) / 100), m = PLAIN_MIXES.find(x => x.id === mixId) || PLAIN_MIXES[0];
  return { volume: v, mix: m, materials: [...mixMaterials(v, m.parts, { ...mix, concrete: true }), ...(film && A > 0 ? [mat('film', r2(A * 1.1))] : [])] };
}
export function tiles({ area, waste = 10, m2PerBox, adhesiveKgM2 = 5, bagKg = 30, name = 'Cerámico' } = {}) {
  const A = num(area) * (1 + num(waste) / 100), box = num(m2PerBox);
  const out = [{ name, unit: box > 0 ? 'caja' : 'm²', qty: box > 0 ? up(A / box) : r2(A), key: 'tile' }];
  if (num(adhesiveKgM2) > 0 && num(bagKg) > 0) out.push(mat('adhesive', up(num(area) * num(adhesiveKgM2) / num(bagKg)), { name: `Adhesivo cementicio para cerámicos (bolsa de ${num(bagKg)} kg)` }));
  return { area: r2(A), materials: num(area) > 0 ? out : [] };
}

/* ─── C7: pintura ─── */
export function paint({ area, coats = 2, yieldM2L, product = 'Pintura látex', cans = [20, 10, 4, 1] } = {}) {
  const y = num(yieldM2L); if (!(y > 0) || !(num(area) > 0)) return { liters: 0, cans: [], materials: [] };
  const liters = r2(num(area) * Math.max(1, num(coats)) / y);
  // Combinación de envases que cubre los litros con el menor sobrante (de mayor a menor).
  let rest = liters; const pack = [];
  const sizes = [...cans].map(num).filter(x => x > 0).sort((a, b) => b - a);
  for (const s of sizes) { const n = s === sizes[sizes.length - 1] ? up(rest / s) : Math.floor(rest / s); if (n > 0) { pack.push({ size: s, count: n }); rest = r2(rest - n * s); } }
  return { liters, cans: pack, materials: pack.map(p => ({ name: `${product} (envase de ${p.size} l)`, unit: 'unidad', qty: p.count, key: `paint:${product}:${p.size}` })) };
}

/* ─── C8: cubiertas ─── */
export function roofSheets({ slopeLength, width, sheetLength, usefulWidth = SHEET_DEFAULTS.usefulWidth, overlap = SHEET_DEFAULTS.overlap, waste = SHEET_DEFAULTS.waste, name = 'Chapa' } = {}) {
  const Ls = num(slopeLength), Wd = num(width), sl = num(sheetLength), uw = num(usefulWidth), ov = num(overlap);
  if (!(Ls > 0 && Wd > 0 && sl > ov && uw > 0)) return { sheets: 0, area: 0, materials: [] };
  const columns = up(Wd / uw), rows = Ls <= sl ? 1 : up((Ls - ov) / (sl - ov));
  const sheets = up(columns * rows * (1 + num(waste) / 100));
  return { columns, rows, sheets, area: r2(Ls * Wd), materials: [{ name: `${name} (largo ${String(sl).replace('.', ',')} m)`, unit: 'unidad', qty: sheets, key: `sheet:${name}:${sl}` }] };
}
export const boardFeet = ({ widthIn, thickIn, lengthM, count = 1 } = {}) => r2(num(widthIn) * num(thickIn) * (num(lengthM) / FOOT_M) / 12 * Math.max(1, num(count) || 1));

/* ─── C9: construcción en seco ─── */
export function drywall({ length, height, faces = 2, layers = 1, studSpacing = DRYWALL_DEFAULTS.studSpacing, profileLength = DRYWALL_DEFAULTS.profileLength, waste = DRYWALL_DEFAULTS.waste, ceiling = false } = {}) {
  const L = num(length), H = num(height); if (!(L > 0 && H > 0)) return { area: 0, materials: [] };
  const area = L * H, boardArea = DRYWALL_DEFAULTS.board[0] * DRYWALL_DEFAULTS.board[1];
  const boards = up(area * Math.max(1, num(faces)) * Math.max(1, num(layers)) * (1 + num(waste) / 100) / boardArea);
  const studLines = up(L / num(studSpacing)) + 1;
  const studs = up(studLines * H / num(profileLength));
  const tracks = up((ceiling ? 2 * (L + H) : 2 * L) / num(profileLength));
  return { area: r2(area), boards, studs, tracks, materials: [mat('board', boards), mat('stud', studs), mat('track', tracks)] };
}

/* ─── C11: excavación ─── */
export function excavation({ length, width, depth, count = 1, swell = SWELL_DEFAULT, truck = 4 } = {}) {
  const v = r3(num(length) * num(width) * num(depth) * Math.max(1, num(count) || 1)), loose = r2(v * (1 + num(swell) / 100));
  return { volume: v, loose, trucks: num(truck) > 0 ? up(loose / num(truck)) : 0 };
}

/* ─── C10: verificación térmica (IRAM 11601 / 11605) ─── */
/** layers: [{thickMm, lambda}] o [{r}] o [{airGapMm}]. kind: 'wall' | 'roof'. ted: temperatura exterior de diseño (°C). */
export function thermal({ layers = [], kind = 'wall', ted } = {}) {
  const s = SURFACE_R[kind] || SURFACE_R.wall;
  const parts = layers.map(l => {
    if (num(l.r) > 0) return { ...l, R: num(l.r) };
    if (num(l.airGapMm) > 0) { const g = [...AIR_GAP].reverse().find(x => num(l.airGapMm) >= x.mm) || AIR_GAP[0]; return { ...l, R: kind === 'roof' ? g.roof : g.wall }; }
    return { ...l, R: num(l.lambda) > 0 ? (num(l.thickMm) / 1000) / num(l.lambda) : 0 };
  });
  const R = s.rsi + s.rse + parts.reduce((a, p) => a + p.R, 0);
  const K = r2(1 / R);
  let level = null, limits = null;
  if (ted !== '' && ted !== undefined && ted !== null) {
    const t = Math.min(0, Math.max(-15, num(ted)));
    const lo = K_MAX_WINTER.find(x => x.ted === Math.floor(t)) || K_MAX_WINTER[K_MAX_WINTER.length - 1];
    const hi = K_MAX_WINTER.find(x => x.ted === Math.ceil(t)) || lo;
    const f = hi.ted === lo.ted ? 0 : (t - lo.ted) / (hi.ted - lo.ted);
    const pick = lvl => r2(lo[kind][lvl] + (hi[kind][lvl] - lo[kind][lvl]) * f);
    limits = { A: pick('A'), B: pick('B'), C: pick('C') };
    level = K <= limits.A ? 'A' : K <= limits.B ? 'B' : K <= limits.C ? 'C' : 'none';
  }
  return { parts: parts.map(p => ({ ...p, R: r3(p.R) })), rsi: s.rsi, rse: s.rse, R: r3(R), K, limits, level };
}
