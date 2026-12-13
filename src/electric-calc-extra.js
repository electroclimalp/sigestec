// Cambio 177 (v0.6.38): más cálculos de la Calculadora de Electricidad. Funciones puras (sin pantalla ni base),
// cada una devuelve el resultado y el paso a paso (steps) del modo clase, con la cláusula de donde sale cada dato.
//
// Fuentes (AEA 90364-7-770:2026, transcriptas del PDF de la norma):
// - Grado de electrificación: 770.8.3.1 y Tabla 770.8.I. Número mínimo de circuitos: 770.8.3.2 y Tabla 770.8.II.
// - Protección contra sobrecargas: 770.19.2.1, IB ≤ In ≤ IZ (interruptores automáticos según IEC 60898-1).
// - Tierra de protección (PE) y cable de puesta a tierra: Tabla 770.18.III; PE ≥ 2,5 mm² (770.18.5.5),
//   cable de puesta a tierra ≥ 4 mm² (770.18.5.4).
// - Diferencial y puesta a tierra: 770.18.4.2 a) y b): con IΔn ≤ 30 mA o ≤ 300 mA y RA ≤ 100 Ω se considera
//   protegido contra los contactos indirectos (tensión límite convencional 24 V CA). RA ≤ 100 Ω: 770.3.2.
// - Resistencia de aislación: 770.23.5.2 y Tabla 770.23.I.
// - Cables por caño: Tablas 770.12.XIII (acero, IRAM-IAS U 500), 770.12.XIV (rígido, IRAM 62386-21) y 770.12.XV
//   (corrugado, IRAM 62386-22). Casos no previstos en las tablas (secciones mezcladas): 35 % de la sección interna
//   del caño. Diámetro mínimo: 15 mm para principales y seccionales, 13 mm para terminales (770.12).
// - Lo demás es física (ley de Ohm, potencia, factor de potencia) o dato de placa: se dice así en el paso a paso.
import { SECTIONS, BREAKERS, SYSTEMS, INSTALLATIONS, installationById, installationDefaults, ampacityFor, temperatureFactor, groupingFactor } from './electric-calc.js';

const nf = (v, d = 2) => new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(Number(v) || 0);
export const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const has = v => Number.isFinite(num(v)) && String(v ?? '').trim() !== '';
const SQ3 = Math.sqrt(3);

/* ─────────────── Potencia y corriente ─────────────── */
// system: mono | tri | dc. given: power (W activa) | current (A) | apparent (VA).
export function powerCurrent({ system = 'mono', voltage, given = 'power', value, cosphi = 1 } = {}) {
  const U = num(voltage), x = num(value), dc = system === 'dc', c = dc ? 1 : num(cosphi);
  if (!(U > 0)) return { error: 'Falta la tensión.' };
  if (!(x > 0)) return { error: given === 'current' ? 'Falta la corriente.' : 'Falta la potencia.' };
  if (!dc && !(c > 0 && c <= 1)) return { error: 'El factor de potencia va de 0,1 a 1.' };
  const k = system === 'tri' ? SQ3 : 1, kTxt = system === 'tri' ? '√3 · ' : '';
  let I, P, S;
  if (given === 'current') { I = x; S = k * U * I; P = S * c; }
  else if (given === 'apparent' && !dc) { S = x; I = S / (k * U); P = S * c; }
  else { P = x; S = P / c; I = S / (k * U); }
  const Q = dc ? 0 : Math.sqrt(Math.max(0, S * S - P * P));
  const steps = [];
  if (given === 'current') steps.push({ title: 'Potencia aparente', formula: `S = ${kTxt}U · I`, values: `S = ${kTxt}${nf(U)} V · ${nf(I)} A = ${nf(S, 0)} VA`, ref: 'Física (definición de potencia aparente)' });
  if (given === 'apparent' && !dc) steps.push({ title: 'Corriente', formula: `I = S / (${kTxt}U)`, values: `I = ${nf(S)} VA / (${kTxt}${nf(U)} V) = ${nf(I)} A`, ref: 'Física' });
  if (given === 'power' || dc) steps.push({ title: 'Corriente', formula: dc ? 'I = P / U' : `I = P / (${kTxt}U · cos φ)`, values: dc ? `I = ${nf(P)} W / ${nf(U)} V = ${nf(I)} A` : `I = ${nf(P)} W / (${kTxt}${nf(U)} V · ${nf(c)}) = ${nf(I)} A`, ref: 'Física' });
  if (!dc) {
    steps.push({ title: 'Potencia activa', formula: 'P = S · cos φ', values: `P = ${nf(S, 0)} VA · ${nf(c)} = ${nf(P, 0)} W`, ref: 'Física' });
    steps.push({ title: 'Potencia reactiva', formula: 'Q = √(S² − P²)', values: `Q = √(${nf(S, 0)}² − ${nf(P, 0)}²) = ${nf(Q, 0)} var`, ref: 'Física (triángulo de potencias)' });
  }
  return { system, U, I, P, S, Q, cosphi: c, steps };
}

/* ─────────────── Ley de Ohm ─────────────── */
// Con dos de los tres datos (U, I, R) calcula el tercero y la potencia disipada.
export function ohm({ voltage, current, resistance } = {}) {
  const hv = has(voltage), hi = has(current), hr = has(resistance);
  if ([hv, hi, hr].filter(Boolean).length < 2) return { error: 'Cargá dos de los tres datos: tensión, corriente o resistencia.' };
  let U = num(voltage), I = num(current), R = num(resistance); const steps = [];
  if (hv && hi && !hr) { if (!(I > 0)) return { error: 'La corriente tiene que ser mayor que cero.' }; R = U / I; steps.push({ title: 'Resistencia', formula: 'R = U / I', values: `R = ${nf(U)} V / ${nf(I)} A = ${nf(R, 3)} Ω`, ref: 'Ley de Ohm' }); }
  else if (hv && hr && !hi) { if (!(R > 0)) return { error: 'La resistencia tiene que ser mayor que cero.' }; I = U / R; steps.push({ title: 'Corriente', formula: 'I = U / R', values: `I = ${nf(U)} V / ${nf(R, 3)} Ω = ${nf(I, 3)} A`, ref: 'Ley de Ohm' }); }
  else if (hi && hr && !hv) { U = I * R; steps.push({ title: 'Tensión', formula: 'U = I · R', values: `U = ${nf(I, 3)} A · ${nf(R, 3)} Ω = ${nf(U, 2)} V`, ref: 'Ley de Ohm' }); }
  else { if (!(R > 0)) return { error: 'La resistencia tiene que ser mayor que cero.' }; const exp = U / R; if (Math.abs(exp - I) / Math.max(exp, I, 1e-9) > 0.02) return { error: `Los tres datos no cierran: con ${nf(U)} V y ${nf(R, 3)} Ω circulan ${nf(exp, 3)} A. Borrá el que querés calcular.` }; }
  const P = U * I;
  steps.push({ title: 'Potencia', formula: 'P = U · I = I² · R = U² / R', values: `P = ${nf(U)} V · ${nf(I, 3)} A = ${nf(P, 1)} W`, ref: 'Ley de Joule' });
  return { U, I, R, P, steps };
}

/* ─────────────── Protección del circuito (IB ≤ In ≤ IZ) ─────────────── */
// Iz: a mano (izMode 'manual') o con la forma de instalación y la sección (izMode 'table', Tablas 770.16 con factores).
export const CURVES = Object.freeze([
  { id: 'B', label: 'Curva B', from: 3, to: 5, use: 'Cargas resistivas e iluminación, líneas largas.' },
  { id: 'C', label: 'Curva C', from: 5, to: 10, use: 'Uso general: tomacorrientes, aires acondicionados, motores chicos.' },
  { id: 'D', label: 'Curva D', from: 10, to: 20, use: 'Arranques fuertes: motores grandes, transformadores, soldadoras.' }
]);
export const CURVES_REF = 'IEC 60898-1, disparo instantáneo (magnético) entre esos múltiplos de In. El uso de cada curva es criterio de práctica.';
export function protection({ system = 'mono', voltage, inputMode = 'power', power, current, cosphi = 0.85, izMode = 'table', installation, section, ambient, circuits = 1, iz } = {}) {
  const U = num(voltage), c = system === 'dc' ? 1 : num(cosphi);
  const k = system === 'tri' ? SQ3 : 1;
  const Ib = inputMode === 'current' ? num(current) : num(power) / (k * U * c);
  if (!(Ib > 0) || !Number.isFinite(Ib)) return { error: inputMode === 'current' ? 'Falta la corriente de proyecto.' : 'Faltan la potencia y la tensión.' };
  const steps = [];
  if (inputMode !== 'current') steps.push({ title: 'Corriente de proyecto', formula: system === 'tri' ? 'IB = P / (√3 · U · cos φ)' : system === 'dc' ? 'IB = P / U' : 'IB = P / (U · cos φ)', values: `IB = ${nf(num(power))} W / (${system === 'tri' ? '√3 · ' : ''}${nf(U)} V${system === 'dc' ? '' : ' · ' + nf(c)}) = ${nf(Ib)} A`, ref: 'Física' });
  let Iz, izInfo = '';
  if (izMode === 'manual') { Iz = num(iz); if (!(Iz > 0)) return { error: 'Falta la corriente admisible del cable (IZ).' }; izInfo = 'dato cargado a mano'; }
  else {
    const inst = installationById(installation), d = installationDefaults(inst.id), S = num(section);
    const It = ampacityFor(inst.id, system === 'tri' ? 'tri' : 'mono', S);
    if (It == null) return { error: `La tabla de esa forma de instalación no trae corriente admisible para ${nf(S)} mm².` };
    const theta = has(ambient) ? num(ambient) : d.ambient, kT = temperatureFactor(d.medium, theta), kG = groupingFactor(inst.group, circuits);
    Iz = It * kT * kG; izInfo = `${nf(S)} mm², ${inst.label}`;
    steps.push({ title: 'Corriente admisible del cable', formula: 'IZ = I tabla · kθ · kG', values: `IZ = ${nf(It)} A · ${nf(kT, 3)} · ${nf(kG, 2)} = ${nf(Iz, 1)} A`, ref: 'AEA 770, Tablas 770.16.I, III y IV con sus factores de corrección (770.16.II)' });
  }
  const In = BREAKERS.find(b => b >= Ib - 1e-9) || null;
  const valid = BREAKERS.filter(b => b >= Ib - 1e-9 && b <= Iz + 1e-9);
  const ok = !!In && In <= Iz + 1e-9;
  steps.push({ title: 'Condición de la norma', formula: 'IB ≤ In ≤ IZ', values: In ? `${nf(Ib)} A ≤ ${In} A ${ok ? '≤' : '>'} ${nf(Iz, 1)} A → ${ok ? 'cumple' : 'NO cumple: el cable no aguanta la protección que pide la carga'}` : `No hay interruptor normalizado de ${nf(Ib)} A o más en la lista`, ref: 'AEA 90364-7-770, 770.19.2.1' });
  return { Ib, Iz, In, ok, valid, izInfo, steps };
}

/* ─────────────── Tierra de protección (PE) y cable de puesta a tierra ─────────────── */
const upSection = s => SECTIONS.find(x => x >= s - 1e-9) || s;
export function protectiveConductor({ section } = {}) {
  const S = num(section);
  if (!(S > 0)) return { error: 'Elegí la sección de los cables de línea.' };
  let raw, rule;
  if (S <= 16) { raw = S; rule = 'S ≤ 16 mm² → SPE = S'; } else if (S <= 35) { raw = 16; rule = '16 < S ≤ 35 mm² → SPE = 16 mm²'; } else { raw = S / 2; rule = 'S > 35 mm² → SPE = S / 2'; }
  const table = upSection(raw);
  const pe = Math.max(table, 2.5), pat = Math.max(table, 4);
  const steps = [
    { title: 'Tabla de la norma', formula: rule, values: `S = ${nf(S)} mm² → ${nf(raw)} mm²${table !== raw ? ` → sección comercial ${nf(table)} mm²` : ''}`, ref: 'AEA 90364-7-770, Tabla 770.18.III' },
    { title: 'Mínimo de la tierra de protección (PE)', formula: 'SPE ≥ 2,5 mm²', values: `SPE = máx(${nf(table)}; 2,5) = ${nf(pe)} mm²`, ref: 'AEA 90364-7-770, 770.18.5.5' },
    { title: 'Mínimo del cable de puesta a tierra', formula: 'SPAT ≥ 4 mm²', values: `SPAT = máx(${nf(table)}; 4) = ${nf(pat)} mm²`, ref: 'AEA 90364-7-770, 770.18.5.4' }
  ];
  return { S, pe, pat, steps };
}

/* ─────────────── Diferencial y puesta a tierra ─────────────── */
export const RA_MAX = 100;
export function rcdEarth({ idnMa, ra } = {}) {
  const idn = num(idnMa), R = num(ra);
  if (!(idn > 0)) return { error: 'Elegí la corriente diferencial del interruptor (IΔn).' };
  if (!(R >= 0) || !has(ra)) return { error: 'Cargá la resistencia de puesta a tierra medida (RA).' };
  const Uc = R * idn / 1000;
  const covered = idn <= 300;
  const ok = covered && R <= RA_MAX;
  const steps = [
    { title: 'Resistencia de puesta a tierra', formula: 'RA ≤ 100 Ω (valor máximo permanente)', values: `RA = ${nf(R, 1)} Ω ${R <= RA_MAX ? '≤' : '>'} 100 Ω`, ref: 'AEA 90364-7-770, 770.3.2 y 770.18.5.1' },
    { title: 'Diferencial', formula: idn <= 30 ? 'IΔn ≤ 30 mA' : 'IΔn ≤ 300 mA', values: covered ? `IΔn = ${nf(idn)} mA: con RA ≤ 100 Ω la norma considera la instalación protegida contra los contactos indirectos (tensión de contacto ≤ 24 V CA)` : `IΔn = ${nf(idn)} mA: la Sección 770 no contempla diferenciales de más de 300 mA para esta protección`, ref: `AEA 90364-7-770, 770.18.4.2 ${idn <= 30 ? 'a)' : 'b)'}` },
    { title: 'Tensión que toma la masa con la corriente de disparo', formula: 'UC = RA · IΔn', values: `UC = ${nf(R, 1)} Ω · ${nf(idn / 1000, 3)} A = ${nf(Uc, 1)} V`, ref: 'Física (ley de Ohm); dato para la explicación' }
  ];
  return { idn, R, Uc, ok, covered, steps };
}

/* ─────────────── Resistencia de aislación ─────────────── */
export const INSULATION = Object.freeze([
  { id: 'mbt', label: 'MBTS o MBTF (muy baja tensión)', test: 250, min: 0.5 },
  { id: 'low', label: 'Hasta 500 V (220 V y 380/220 V)', test: 500, min: 1.0 },
  { id: 'high', label: 'Más de 500 V', test: 1000, min: 1.0 }
]);
export function insulation({ circuit = 'low', measured } = {}) {
  const row = INSULATION.find(r => r.id === circuit) || INSULATION[1];
  const m = num(measured), withValue = has(measured);
  const steps = [{ title: 'Valor mínimo', formula: 'R aislación ≥ mínimo de la tabla', values: `${row.label}: ensayo con ${nf(row.test)} V de corriente continua, mínimo ${nf(row.min, 1)} MΩ${withValue ? `; medido ${nf(m, 2)} MΩ → ${m >= row.min ? 'cumple' : 'NO cumple'}` : ''}`, ref: 'AEA 90364-7-770, 770.23.5.2 y Tabla 770.23.I' },
    { title: 'Cómo se mide', formula: 'Entre activos, y entre activos y tierra de protección', values: 'Sin tensión, con los aparatos de utilización desconectados y los interruptores cerrados.', ref: 'AEA 90364-7-770, 770.23.5.2' }];
  return { row, measured: withValue ? m : null, ok: withValue ? m >= row.min : null, steps };
}

/* ─────────────── Cables por caño ─────────────── */
// Columnas de las tablas: sección del cable, diámetro exterior máximo y sección total (con aislación).
export const CABLE_AREAS = Object.freeze({ 1: 4.91, 1.5: 9.62, 2.5: 13.85, 4: 18.10, 6: 31.17, 10: 45.36, 16: 60.82, 25: 95.03, 35: 122.72, 50: 165.13, 70: 226.98 });
export const CONDUIT_SECTIONS = Object.freeze([1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70]);
// Cada fila: [caño, sección interna mm², diámetro nominal mm, cantidades por sección (null = no entra)].
const row = (name, area, dn, counts) => Object.freeze({ name, area, dn, counts: Object.freeze(Object.fromEntries(CONDUIT_SECTIONS.map((s, i) => [s, counts[i] ?? null]))) });
export const CONDUITS = Object.freeze({
  steel: { label: 'Caño de acero (RL liviano / RS semipesado)', ref: 'Tabla 770.12.XIII (IRAM-IAS U 500-2224 e IRAM-IAS U 500-2005)', rows: [
    row('RS 16', 125, 16, [2, 3, 2]), row('RL 16', 148, 16, [4, 4, 3]),
    row('RS 19', 196, 19, [7, 6, 4, 3]), row('RL 19', 225, 19, [9, 7, 5, 3]),
    row('RS 22', 282, 22, [13, 9, 6, 4, 2]), row('RL 22', 316, 22, [16, 10, 7, 5, 3]),
    row('RS 25', 385, 25, [21, 13, 9, 6, 3, 2]), row('RL 25', 425, 25, [24, 14, 10, 7, 4, 2]),
    row('RS 32', 619, 32, [37, 21, 15, 11, 6, 4, 3, 2]), row('RL 32', 652, 32, [40, 22, 15, 12, 6, 4, 3, 2]),
    row('RS 38', 931, 38, [60, 32, 23, 17, 9, 6, 4, 3, 2]), row('RL 38', 971, 38, [63, 34, 24, 18, 10, 6, 5, 3, 2]),
    row('RS 51', 1679, 51, [113, 60, 41, 31, 18, 12, 9, 6, 4, 3, 2]), row('RL 51', 1777, 51, [120, 63, 44, 33, 19, 13, 9, 6, 5, 3, 2])
  ] },
  rigid: { label: 'Caño rígido (IRAM 62386-21, metálico o no metálico)', ref: 'Tabla 770.12.XIV (IRAM 62386-21 / IEC 61386-21)', rows: [
    row('Rígido Ø16 mm (5/8")', 119, 16, [2, 3, 2]), row('Rígido Ø20 mm (3/4")', 186, 20, [7, 5, 4, 3]),
    row('Rígido Ø22 mm (7/8")', 263, 22, [12, 8, 6, 4, 2]), row('Rígido Ø25 mm (1")', 346, 25, [null, 11, 8, 6, 3]),
    row('Rígido Ø32 mm (1 1/4")', 572, 32, [null, null, 13, 10, 5, 3, 2]), row('Rígido Ø40 mm (1 1/2")', 855, 40, [null, null, null, null, 9, 6, 4, 2]),
    row('Rígido Ø50 mm (2")', 1590, 50, [null, null, null, null, 17, 11, 8, 5, 4, 3, 2])
  ] },
  corrugated: { label: 'Caño corrugado (IRAM 62386-22)', ref: 'Tabla 770.12.XV (IRAM 62386-22 / IEC 61386-22)', rows: [
    row('Corrugado Ø16 mm (5/8")', 78, 16, []), row('Corrugado Ø20 mm (3/4")', 131, 20, [3, 3, 2, 2]),
    row('Corrugado Ø22 mm (7/8")', 198, 22, [7, 6, 4, 3]), row('Corrugado Ø25 mm (1")', 269, 25, [null, 8, 6, 4, 2, null, 2]),
    row('Corrugado Ø32 mm (1 1/4")', 467, 32, [null, null, 11, 8, 4, 3, 3, 2]), row('Corrugado Ø40 mm (1 1/2")', 706, 40, [null, null, null, null, 7, 4, 7, 4, 3, 2, 2]),
    row('Corrugado Ø50 mm (2")', 1418, 50, [null, null, null, null, 15, 10])
  ], warnFrom: 16, warn: 'En la continuación de la Tabla 770.12.XV (16 a 70 mm²) los valores parecen corridos: el Ø40 admite más cables de 16 mm² que de 10 mm² y el Ø50 no figura. Se muestran tal cual los publica la AEA; conviene comprobar con el 35 % (opción «Secciones distintas»).' }
});
// 770.12: diámetro interno mínimo 15 mm (RL 19, RS 19, RSP 20 o RP 20) en principales y seccionales; 13 mm (RL 16…) en terminales.
export const MIN_DN = { terminal: 16, feeder: 19 };
export const FILL_MAX = 0.35;
export function conduitFill({ type = 'rigid', circuit = 'terminal', mode = 'same', section = 2.5, count = 2, mixed = [] } = {}) {
  const t = CONDUITS[type] || CONDUITS.rigid, minDn = MIN_DN[circuit] || 16;
  const rows = t.rows.filter(r => r.dn >= minDn);
  const minNote = { title: 'Diámetro mínimo', formula: circuit === 'feeder' ? 'Principales y seccionales: interior ≥ 15 mm' : 'Terminales: interior ≥ 13 mm', values: `Se descartan los caños más chicos que ${circuit === 'feeder' ? 'RL/RS 19 (Ø20)' : 'RL/RS 16 (Ø16)'}.`, ref: 'AEA 90364-7-770, 770.12' };
  if (mode === 'mixed') {
    const list = mixed.map(m => ({ section: num(m.section), count: Math.max(0, Math.round(num(m.count) || 0)) })).filter(m => CABLE_AREAS[m.section] && m.count > 0);
    if (!list.length) return { error: 'Cargá al menos una fila con sección y cantidad (contá también el PE).' };
    const total = list.reduce((a, m) => a + CABLE_AREAS[m.section] * m.count, 0);
    const fits = rows.map(r => ({ ...r, fill: total / r.area, ok: total <= r.area * FILL_MAX + 1e-9 }));
    const chosen = fits.find(r => r.ok) || null;
    const steps = [minNote,
      { title: 'Sección ocupada por los cables (con aislación)', formula: 'A = Σ n · A cable', values: `A = ${list.map(m => `${m.count} · ${nf(CABLE_AREAS[m.section])}`).join(' + ')} = ${nf(total, 1)} mm²`, ref: `${t.ref}: fila «Sección total»` },
      { title: 'Condición', formula: 'A ≤ 35 % de la sección interna del caño', values: chosen ? `${nf(total, 1)} mm² ≤ 0,35 · ${nf(chosen.area)} mm² = ${nf(chosen.area * FILL_MAX, 1)} mm² → ${chosen.name}` : `Ni el caño más grande alcanza: ${nf(total, 1)} mm² > ${nf((rows.at(-1)?.area || 0) * FILL_MAX, 1)} mm²`, ref: 'AEA 90364-7-770, 770.12 (casos no previstos en las Tablas 770.12.XIII a XV)' }];
    return { mode, type: t, total, rows: fits, chosen, steps };
  }
  const S = num(section), n = Math.max(1, Math.round(num(count) || 1));
  if (!CABLE_AREAS[S]) return { error: 'Elegí la sección.' };
  const fits = rows.map(r => ({ ...r, max: r.counts[S], ok: r.counts[S] != null && r.counts[S] >= n }));
  const chosen = fits.find(r => r.ok) || null;
  const warn = t.warnFrom && S >= t.warnFrom ? t.warn : '';
  const steps = [minNote, { title: 'Tabla de la norma', formula: 'Cantidad máxima de cables + PE', values: chosen ? `${n} cables de ${nf(S)} mm² + PE → el primer caño que los admite es ${chosen.name} (hasta ${chosen.max} + PE)` : `${n} cables de ${nf(S)} mm² + PE no entran en ninguno de estos caños`, ref: `AEA 90364-7-770, ${t.ref}` }];
  return { mode, type: t, S, n, rows: fits, chosen, warn, steps };
}

/* ─────────────── Grado de electrificación y circuitos mínimos ─────────────── */
export const GRADES = Object.freeze([
  { id: 'Mínimo', upTo: 60, circuits: 2, variants: [{ name: 'Única', iug: 1, tug: 1, free: 0 }] },
  { id: 'Medio', upTo: 130, circuits: 3, variants: [{ name: 'a)', iug: 2, tug: 1, free: 0 }, { name: 'b)', iug: 1, tug: 2, free: 0 }] },
  { id: 'Elevado', upTo: 200, circuits: 5, variants: [{ name: 'a)', iug: 2, tug: 3, free: 0 }, { name: 'b)', iug: 3, tug: 2, free: 0 }] },
  { id: 'Superior', upTo: Infinity, circuits: 6, variants: [{ name: 'a)', iug: 2, tug: 3, free: 1 }, { name: 'b)', iug: 3, tug: 2, free: 1 }] }
]);
export function electrificationGrade({ area } = {}) {
  const A = num(area);
  if (!(A > 0)) return { error: 'Cargá la superficie de la vivienda.' };
  const g = GRADES.find(x => A <= x.upTo + 1e-9);
  const prev = GRADES[GRADES.indexOf(g) - 1];
  const range = g.upTo === Infinity ? `más de ${prev.upTo} m²` : prev ? `más de ${prev.upTo} m² hasta ${g.upTo} m² inclusive` : `hasta ${g.upTo} m² inclusive`;
  const steps = [
    { title: 'Grado de electrificación', formula: 'Por superficie de la vivienda', values: `${nf(A)} m² → ${range} → grado «${g.id}»`, ref: 'AEA 90364-7-770, 770.8.3.1 y Tabla 770.8.I' },
    { title: 'Número mínimo de circuitos', formula: 'Según el grado', values: `Grado «${g.id}»: ${g.circuits} circuitos como mínimo, ${g.variants.map(v => `${v.name} ${v.iug} IUG + ${v.tug} TUG${v.free ? ` + ${v.free} de libre elección` : ''}`).join('; ')}`, ref: 'AEA 90364-7-770, 770.8.3.2 y Tabla 770.8.II' }
  ];
  return { A, grade: g, range, steps };
}

/* ─────────────── Corrección del factor de potencia ─────────────── */
export function powerFactor({ power, cos1, cos2 = 0.95, voltage = 380, system = 'tri', connection = 'delta', freq = 50 } = {}) {
  const P = num(power), c1 = num(cos1), c2 = num(cos2), U = num(voltage), f = num(freq) || 50;
  if (!(P > 0)) return { error: 'Falta la potencia activa (kW).' };
  if (!(c1 > 0 && c1 < 1)) return { error: 'El cos φ actual tiene que estar entre 0,1 y 0,99.' };
  if (!(c2 > c1 && c2 <= 1)) return { error: 'El cos φ deseado tiene que ser mayor que el actual (y como mucho 1).' };
  if (!(U > 0)) return { error: 'Falta la tensión.' };
  const t1 = Math.tan(Math.acos(c1)), t2 = Math.tan(Math.acos(c2));
  const Q = P * (t1 - t2);   // kvar
  const w = 2 * Math.PI * f;
  // Monofásico: C = Q / (ω U²). Trifásico en triángulo: cada capacitor ve U de línea, C = Q / (3 ω U²). En estrella: C = Q / (ω U²).
  const C = system === 'tri' && connection === 'delta' ? Q * 1000 / (3 * w * U * U) : Q * 1000 / (w * U * U);
  const steps = [
    { title: 'Ángulos', formula: 'tg φ = tg(arccos(cos φ))', values: `tg φ1 = ${nf(t1, 3)} (cos ${nf(c1)}); tg φ2 = ${nf(t2, 3)} (cos ${nf(c2)})`, ref: 'Física (triángulo de potencias)' },
    { title: 'Potencia reactiva a compensar', formula: 'QC = P · (tg φ1 − tg φ2)', values: `QC = ${nf(P)} kW · (${nf(t1, 3)} − ${nf(t2, 3)}) = ${nf(Q, 2)} kvar`, ref: 'Física' },
    { title: system === 'tri' ? (connection === 'delta' ? 'Capacidad por fase, en triángulo' : 'Capacidad por fase, en estrella') : 'Capacidad', formula: system === 'tri' && connection === 'delta' ? 'C = QC / (3 · 2πf · U²)' : 'C = QC / (2πf · U²)', values: `C = ${nf(Q * 1000, 0)} var / (${system === 'tri' && connection === 'delta' ? '3 · ' : ''}2π · ${nf(f)} Hz · ${nf(U)}² V²) = ${nf(C * 1e6, 1)} µF`, ref: 'Física; el cos φ objetivo lo fija la distribuidora en su reglamento de suministro' }
  ];
  return { P, Q, C, Cuf: C * 1e6, t1, t2, steps };
}

/* ─────────────── Motores ─────────────── */
export const HP_W = 745.7, CV_W = 735.5;
export function motor({ power, unit = 'kW', system = 'tri', voltage = 380, efficiency = 85, cosphi = 0.85, startRatio = 6 } = {}) {
  const raw = num(power), U = num(voltage), eta = num(efficiency) / 100, c = num(cosphi), ratio = num(startRatio);
  if (!(raw > 0)) return { error: 'Falta la potencia de placa.' };
  if (!(U > 0)) return { error: 'Falta la tensión.' };
  if (!(eta > 0 && eta <= 1)) return { error: 'El rendimiento va de 1 a 100 %.' };
  if (!(c > 0 && c <= 1)) return { error: 'El cos φ va de 0,1 a 1.' };
  const Pw = unit === 'HP' ? raw * HP_W : unit === 'CV' ? raw * CV_W : raw * 1000;
  const k = system === 'tri' ? SQ3 : 1;
  const Pin = Pw / eta, In = Pin / (k * U * c), Ia = ratio > 0 ? In * ratio : null;
  const steps = [];
  if (unit !== 'kW') steps.push({ title: 'Potencia en watts', formula: unit === 'HP' ? '1 HP = 745,7 W' : '1 CV = 735,5 W', values: `${nf(raw)} ${unit} = ${nf(Pw, 0)} W`, ref: 'Equivalencias de unidades' });
  steps.push({ title: 'Potencia que toma de la red', formula: 'P absorbida = P placa / η', values: `${nf(Pw, 0)} W / ${nf(eta, 2)} = ${nf(Pin, 0)} W`, ref: 'La potencia de placa es la mecánica en el eje (IEC 60034-1)' });
  steps.push({ title: 'Corriente nominal', formula: system === 'tri' ? 'In = P absorbida / (√3 · U · cos φ)' : 'In = P absorbida / (U · cos φ)', values: `In = ${nf(Pin, 0)} W / (${system === 'tri' ? '√3 · ' : ''}${nf(U)} V · ${nf(c)}) = ${nf(In)} A`, ref: 'Física; si la placa trae In, manda la placa' });
  if (Ia) steps.push({ title: 'Corriente de arranque directo', formula: 'Ia = In · (Ia/In)', values: `Ia = ${nf(In)} A · ${nf(ratio, 1)} = ${nf(Ia, 1)} A`, ref: 'Ia/In: dato de placa o catálogo del fabricante' });
  return { Pw, Pin, In, Ia, steps };
}

/* ─────────────── Consumo y costo de energía ─────────────── */
export function energy({ power, quantity = 1, hours, days = 30, price } = {}) {
  const P = num(power), n = Math.max(1, num(quantity) || 1), h = num(hours), d = num(days), pr = num(price);
  if (!(P > 0)) return { error: 'Falta la potencia del aparato (W).' };
  if (!(h > 0 && h <= 24)) return { error: 'Las horas por día van de 0 a 24.' };
  if (!(d > 0)) return { error: 'Faltan los días.' };
  const kWh = P * n * h * d / 1000, cost = pr > 0 ? kWh * pr : null;
  const steps = [{ title: 'Energía', formula: 'E = P · n · horas · días / 1000', values: `E = ${nf(P)} W · ${nf(n)} · ${nf(h)} h · ${nf(d)} días / 1000 = ${nf(kWh, 1)} kWh`, ref: 'Física (energía = potencia × tiempo)' }];
  if (cost != null) steps.push({ title: 'Costo', formula: 'Costo = E · precio del kWh', values: `${nf(kWh, 1)} kWh · $ ${nf(pr)} = $ ${nf(cost, 0)}`, ref: 'Precio del kWh de la factura (sin cargos fijos ni impuestos)' });
  return { kWh, cost, perDay: P * n * h / 1000, steps };
}

export { SECTIONS, BREAKERS, SYSTEMS, INSTALLATIONS };
