/*
 * SIGESTEC · Cambio 108 cierre (v0.6.1) · Revisión orientativa del unifilar según AEA 90364.
 *
 * Funciones puras, sin acceso a la base de datos. Devuelven AVISOS con la cláusula de la norma que los motiva.
 * Nunca afirman cumplimiento ni selectividad: solo señalan lo que conviene revisar. No bloquean el guardado ni
 * cambian el dibujo del esquema.
 *
 * Fuentes (ediciones que tiene Juan): AEA 90364-7-770 (2026), AEA 90364-5 (2006, caps. 53 y 55), AEA 90364-6 (2021).
 * Solo se citan números de cláusula y valores; no se copia texto de las normas.
 */
import { resolveBoards, boardOfRcd, boardOfCircuit, boardUpstreamItms, underTpRcd, feedsFrom, boardKind, MAIN_TP, MAIN_TS } from './unifilar-boards.js';
const blank = v => v === undefined || v === null || String(v).trim() === '';
const n = v => (blank(v) ? NaN : Number(String(v).replace(',', '.')));
const ok = v => Number.isFinite(v) && v > 0;
const pv = v => parseFloat(String(v ?? '').replace(',', '.'));
const fmt = v => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(v);

/** Tipo de circuito según la AEA 90364-7-770 (770.7.7), deducido del nombre del DPMS (o del circuito de origen si se dividió). */
export function aeaCircuitType(c = {}) {
  const name = String(c.origin || c.name || '').trim();
  if (/^IUG\s+con\s+tomacorrientes/i.test(name)) return 'IUG+TUG';
  if (/^IUG\b/i.test(name)) return 'IUG';
  if (/^TUG\b/i.test(name)) return 'TUG';
  if (/^IUE\b/i.test(name)) return 'IUE';
  if (/^TUE\b/i.test(name)) return 'TUE';
  if (/^Carga espec[ií]fica/i.test(name)) return 'specific';
  return '';
}
/** Tabla 770.7.I: corriente asignada máxima de la protección por tipo de circuito. */
export const AEA_MAX_BREAKER = Object.freeze({ IUG: 16, 'IUG+TUG': 16, TUG: 20, IUE: 32, TUE: 32 });
/** Tabla 770.13.I: sección mínima (mm²) por tipo de circuito. */
export const AEA_MIN_SECTION = Object.freeze({ IUG: 1.5, 'IUG+TUG': 2.5, TUG: 2.5, IUE: 2.5, TUE: 2.5, specific: 2.5 });

const item = (ref, text) => `${text} [${ref}]`;

/**
 * Revisión orientativa de una configuración v2 del unifilar (ya migrada).
 * @param {object} c   configuración (migrateConfig)
 * @param {object} dpms registro DPMS (para saber si es monofásico o trifásico)
 * @returns {string[]} avisos, cada uno con su cláusula entre corchetes
 */
export function aeaReview(c = {}, dpms = {}) {
  const out = [];
  const three = dpms?.input?.supply === 'three';
  const shown = (c.circuits || []).filter(x => !x.hidden);
  const rcds = c.rcds || [];
  const tpOn = c.tpRcdEnabled === 'yes';
  const itms = list => (list || []).filter(k => k.type === 'itm' && ok(n(k.rating))).map(k => n(k.rating));

  // ── Esquema de conexión a tierra y PAT ──
  if (!blank(c.earthSystem) && c.earthSystem !== 'TT')
    out.push(item('AEA 90364-7-770 · 770.3.2 y 770.5', `El esquema exigido para viviendas es TT. Con ${c.earthSystem}, la desviación debe justificarse en la memoria técnica y en una lámina fijada en el tablero principal.`));
  const R = n(c.earthResistance);
  if (Number.isFinite(R) && R > 200)
    out.push(item('AEA 90364-7-770 · 770.3.2', `La resistencia de PAT cargada (${fmt(R)} Ω) supera 100 Ω y también el máximo de 200 Ω que la autoridad local puede admitir en terrenos difíciles.`));
  else if (Number.isFinite(R) && R > 100)
    out.push(item('AEA 90364-7-770 · 770.3.2, nota 2', `La resistencia de PAT cargada (${fmt(R)} Ω) supera 100 Ω. Solo se puede aceptar hasta 200 Ω si la autoridad local lo admite y todos los circuitos tienen ID de 30 mA o menos.`));
  const eLen = n(c.earthElectrodeLength);
  if (Number.isFinite(eLen) && eLen > 0 && eLen < 1.5)
    out.push(item('AEA 90364-7-770 · 770.18.5.1', `El electrodo cargado mide ${fmt(eLen)} m: como mínimo se pide una jabalina de 14,6 mm × 1500 mm (IRAM 2309).`));
  const pe = n(c.earthConductor);
  if (Number.isFinite(pe) && pe > 0 && pe < 2.5)
    out.push(item('AEA 90364-7-770 · Tabla 770.13.I', `El conductor de protección PE de ${fmt(pe)} mm² es menor que el mínimo de 2,5 mm².`));

  // ── Alimentador TP–TS (circuito seccional) ──
  const fs = n(c.feederSection);
  if (Number.isFinite(fs) && fs > 0 && fs < 2.5)
    out.push(item('AEA 90364-7-770 · Tabla 770.13.I', `El alimentador TP–TS de ${fmt(fs)} mm² es menor que el mínimo de 2,5 mm² para circuitos seccionales.`));

  // ── v0.6.3 · Tableros agregados (TSG, 2.º TS, subtableros) ──
  const BR = resolveBoards(c);
  const pname = id => (id === MAIN_TP ? c.mainBoard || 'TP' : id === MAIN_TS ? c.subBoard || 'TS' : BR.ids.get(id)?.tag || 'Tablero');
  const tpFeeds = feedsFrom(BR, MAIN_TP).length + (BR.tsParent === MAIN_TP ? 1 : 0);
  for (const b of BR.list) {
    const tag = b.tag || 'Tablero', parent = BR.parentOf(b);
    const bs = n(b.feederSection);
    if (Number.isFinite(bs) && bs > 0 && bs < 2.5)
      out.push(item('AEA 90364-7-770 · Tabla 770.13.I', `El alimentador ${pname(parent)}–${tag} de ${fmt(bs)} mm² es menor que el mínimo de 2,5 mm² para circuitos seccionales.`));
    if (!ok(n(b.outRating))) {
      if (parent === MAIN_TP && tpFeeds > 1)
        out.push(item('AEA 90364-7-770 · 770.20.7.2.1', `${tag}: del ${pname(MAIN_TP)} sale más de un circuito seccional; el interruptor de cabecera protege el tablero, y cada circuito seccional necesita su propia protección de salida. Cargá el ITM de salida hacia ${tag}.`));
      else if (parent !== MAIN_TP)
        out.push(item('AEA 90364-7-770 · 770.19.2', `${tag}: el alimentador desde ${pname(parent)} no tiene ITM de salida propio; queda protegido solo por lo que está aguas arriba. Revisar que esa protección cubra la sección del alimentador.`));
    }
    if (blank(b.mainEnabled))
      out.push(item('AEA 90364-7-770 · 770.20.7.2 y 770.20.7.2.2', `${tag}: no tiene aparamenta de cabecera. Todo tablero lleva en su entrada un corte general con aptitud al seccionamiento que corte también el neutro (puede ser solo un seccionador si la protección del alimentador está en ${pname(parent)}).`));
    if (b.outRcd === 'yes') {
      const s = n(b.outRcdSensitivity), t = b.outRcdTag || `ID ${tag}`;
      if (ok(s) && s > 300) out.push(item('AEA 90364-7-770 · 770.18.4.2 b)', `${t}: ${fmt(s)} mA; entre tableros el ID puede tener como máximo 300 mA.`));
    }
    if (boardKind(BR, b) === 'TSG' && !feedsFrom(BR, b.id).length)
      out.push(item('AEA 90364-7-770 · 770.20.3', `${tag}: figura como TSG pero no alimenta a ningún tablero seccional.`));
  }
  if (BR.tsParent !== MAIN_TP && !ok(n(c.tsOutRating)))
    out.push(item('AEA 90364-7-770 · 770.19.2', `${c.subBoard || 'TS'}: el alimentador desde ${pname(BR.tsParent)} no tiene ITM de salida propio; queda protegido solo por lo que está aguas arriba.`));

  // ── Circuitos terminales: protección máxima, sección mínima y polos ──
  for (const x of shown) {
    const name = x.label || x.name || 'Circuito';
    const t = aeaCircuitType(x);
    const br = n(x.breaker), sec = n(x.section), poles = String(x.poles || c.circuitPoles || '');
    if (AEA_MAX_BREAKER[t] && ok(br) && br > AEA_MAX_BREAKER[t])
      out.push(item('AEA 90364-7-770 · 770.7.7 y Tabla 770.7.I', `${name}: protección de ${fmt(br)} A; para un circuito ${t === 'IUG+TUG' ? 'IUG' : t} la máxima es ${AEA_MAX_BREAKER[t]} A.`));
    if (AEA_MIN_SECTION[t] && ok(sec) && sec < AEA_MIN_SECTION[t])
      out.push(item('AEA 90364-7-770 · Tabla 770.13.I', `${name}: sección de ${fmt(sec)} mm²; la mínima para ${t === 'IUG+TUG' ? 'un IUG con tomacorrientes derivados' : t === 'specific' ? 'un circuito de uso específico' : 'un circuito ' + t} es ${fmt(AEA_MIN_SECTION[t])} mm².`));
    if (!three && poles === '1' && AEA_MAX_BREAKER[t])
      out.push(item('AEA 90364-7-770 · 770.7.7; AEA 90364-6 · 613.8 a)', `${name}: la protección figura unipolar; los circuitos de uso general y especial llevan protección en ambos polos (bipolar).`));
  }

  // ── Diferenciales de los circuitos terminales (TS) ──
  const tpCovers = tpOn && n(c.tpRcdSensitivity) <= 30 && c.tpRcdDelay !== 'S' && ['A', 'F', 'B'].includes(String(c.tpRcdKind));
  for (const r of rcds) {
    if (!shown.some(x => x.rcdId === r.id)) continue;
    const tag = r.tag || 'ID';
    const s = n(r.sensitivity);
    if (ok(s) && s > 30) out.push(item('AEA 90364-7-770 · 770.18.3.5', `${tag}: protege circuitos terminales con ${fmt(s)} mA; para la protección complementaria se pide 30 mA o menos.`));
    if (r.delay === 'S') out.push(item('AEA 90364-7-770 · 770.18.3.5', `${tag}: figura selectivo (S); el ID de los circuitos terminales debe ser de actuación no retardada.`));
    if (String(r.kind) === 'AC') out.push(item('AEA 90364-7-770 · 770.18.3.5', `${tag}: tipo AC no se admite en viviendas; elegir tipo A, F o B.`));
  }
  if (!tpCovers) {
    const naked = shown.filter(x => x.rcdId === 'none').map(x => x.label || x.name);
    if (naked.length) out.push(item('AEA 90364-7-770 · 770.18.3.5 y 770.3.2, nota 3', `${naked.join(', ')}: sin ID. Todo circuito terminal debe tener un ID de 30 mA o menos, no retardado.`));
  }

  // ── Diferencial del TP ──
  if (tpOn) {
    const s = n(c.tpRcdSensitivity);
    if (ok(s) && s > 300) out.push(item('AEA 90364-7-770 · 770.18.4.2 b) y 770.3.2, nota 4', `${c.tpRcdTag || 'ID del TP'}: ${fmt(s)} mA; entre el TP y el TS el ID puede tener como máximo 300 mA.`));
  }

  // ── Corriente asignada de los ID frente a los ITM (sobrecarga) ──
  const upstreamTS = [n(c.supplyProtection), ...itms(c.tpChain), ...(c.tsMainEnabled === 'yes' ? [n(c.tsMainRating)] : []), ...itms(c.tsChain)].filter(ok);
  const upFor = bid => {
    if (!BR.list.length && BR.tsParent === MAIN_TP) return upstreamTS;
    return [n(c.supplyProtection), ...itms(c.tpChain), ...boardUpstreamItms(c, BR, bid), ...(BR.tsParent !== MAIN_TP && bid === MAIN_TS ? [n(c.tsOutRating)] : [])].filter(ok);
  };
  for (const r of rcds) {
    const ups = upFor(boardOfRcd(BR, r)); const upTS = ups.length ? Math.min(...ups) : NaN;
    const In = n(r.rating); const mine = shown.filter(x => x.rcdId === r.id);
    if (!ok(In) || !mine.length) continue;
    const sum = mine.reduce((a, x) => a + (ok(n(x.breaker)) ? n(x.breaker) : 0), 0);
    if (!(ok(upTS) && In >= upTS) && !(sum > 0 && In >= sum))
      out.push(item('AEA 90364-7-770 · 770.19.2.2.6 a) y b)', `${r.tag || 'ID'} de ${fmt(In)} A: es menor que el ITM aguas arriba${ok(upTS) ? ` (${fmt(upTS)} A)` : ''} y que la suma de los ITM de sus circuitos (${fmt(sum)} A). Elegir un ID de mayor In o consultar al fabricante la protección de respaldo (Anexo 770-D).`));
  }
  if (tpOn && ok(n(c.tpRcdRating))) {
    const In = n(c.tpRcdRating);
    const up = [n(c.supplyProtection), ...itms(c.tpChain)].filter(ok);
    const upMin = up.length ? Math.min(...up) : NaN;
    const sumIn = list => list.reduce((a, x) => a + (ok(n(x.breaker)) ? n(x.breaker) : 0), 0);
    // Carga de un tablero vista desde arriba: su ITM de salida, o su cabecera, o la suma de lo que alimenta.
    const loadOf = bid => {
      if (bid === MAIN_TS) {
        if (BR.tsParent !== MAIN_TP && ok(n(c.tsOutRating))) return n(c.tsOutRating);
        if (c.tsMainEnabled === 'yes' && ok(n(c.tsMainRating))) return n(c.tsMainRating);
      } else {
        const b = BR.ids.get(bid);
        if (ok(n(b.outRating))) return n(b.outRating);
        if (b.mainEnabled === 'yes' && ok(n(b.mainRating))) return n(b.mainRating);
      }
      return sumIn(shown.filter(x => boardOfCircuit(BR, rcds, x) === bid)) + feedsFrom(BR, bid).reduce((a, k) => a + loadOf(k), 0);
    };
    const down = !BR.list.length && BR.tsParent === MAIN_TP
      ? (c.tsMainEnabled === 'yes' && ok(n(c.tsMainRating)) ? n(c.tsMainRating) : sumIn(shown))
      : [...(BR.tsParent === MAIN_TP ? [MAIN_TS] : []), ...BR.childrenOf(MAIN_TP).map(b => b.id)].filter(id => underTpRcd(c, BR, id)).reduce((a, id) => a + loadOf(id), 0);
    if (!(ok(upMin) && In >= upMin) && !(down > 0 && In >= down))
      out.push(item('AEA 90364-7-770 · 770.19.2.2.6 a) y b)', `${c.tpRcdTag || 'ID del TP'} de ${fmt(In)} A: es menor que la protección general${ok(upMin) ? ` (${fmt(upMin)} A)` : ''} y que la suma de lo que alimenta aguas abajo (${fmt(down)} A).`));
  }

  // ── Transferencia red / grupo electrógeno ──
  const transfers = [...(c.tpChain || []), ...(c.tsChain || [])].filter(k => k.type === 'transfer');
  for (const k of transfers) {
    const tag = k.tag || 'Transferencia', p = n(k.poles);
    if (three && Number.isFinite(p) && p < 4) out.push(item('AEA 90364-5-55 · 551.4.2; AEA 90364-5-53 · 536.5.1.5', `${tag}: en trifásico la conmutación red/grupo debe ser tetrapolar (corta las tres fases y el neutro).`));
    else if (!three && Number.isFinite(p) && p < 2) out.push(item('AEA 90364-5-53 · 536.5.1.5', `${tag}: la conmutación entre fuentes debe cortar todos los conductores activos, neutro incluido (bipolar en monofásico).`));
    if (blank(k.interlock)) out.push(item('AEA 90364-5-55 · 551.6.1', `${tag}: falta indicar el enclavamiento (mecánico, eléctrico, llave única o conmutador de 3 posiciones) que impide conectar el grupo en paralelo con la red.`));
  }
  if (transfers.length) {
    out.push(item('AEA 90364-5-55 · 551.4.2', 'Recordatorio: el neutro del grupo electrógeno necesita su propia toma de tierra, separada de la de la red pública; la protección no puede depender de la tierra de la distribuidora.'));
    out.push(item('AEA 90364-5-55 · 551.5.1; AEA 90364-5-53 · 536.5.1.5, nota', 'Recordatorio: con el grupo en marcha la corriente de cortocircuito es menor que con la red y puede no alcanzar para disparar los ITM. Verificarlo con los datos del grupo.'));
  }

  // ── Protección contra sobretensiones transitorias ──
  const hasSpd = [...(c.tpChain || []), ...(c.tsChain || [])].some(k => k.type === 'spd');
  if (!hasSpd) out.push(item('AEA 90364-7-770 · 770.19.4 y Tabla 770.19.III', 'No hay DPS cargado. Es obligatorio si el inmueble tiene pararrayos (SPCR externo) o si se alimenta por red aérea en zona de más de 25 días de tormenta por año (AQ2), salvo análisis de riesgo según AEA 92305-2.'));

  return out;
}

/** Tabla 770.23.II (AEA 90364-7-770): tiempos de disparo de referencia por tipo de ID, para la matriz de ensayos. */
export const RCD_DELAY_CLASSES = Object.freeze(['General, sin retardo', 'G · general con retardo hasta 10 ms', 'S · selectivo, retardo hasta 40 ms']);
export function rcdTripLimits(delayClass = '') {
  const d = String(delayClass);
  if (d.startsWith('S')) return { half: 'No debe disparar (> 300 ms)', x1: '130 – 500 ms', x2: '60 – 200 ms (IEC 61008-1; no figura en la Tabla 770.23.II)', x5: '50 – 150 ms' };
  if (d === 'G' || d.startsWith('G ·')) return { half: 'No debe disparar (> 300 ms)', x1: '10 – 150 ms', x2: 'Según fabricante (no figura en la Tabla 770.23.II)', x5: '10 – 40 ms' };
  return { half: 'No debe disparar (> 300 ms)', x1: '≤ 300 ms', x2: '≤ 150 ms (IEC 61008-1; no figura en la Tabla 770.23.II)', x5: '≤ 40 ms' };
}

/** Tabla 613.I (AEA 90364-6): tensión de ensayo y resistencia de aislación mínima según la tensión nominal del circuito. */
export function insulationReference(nominalVoltage) {
  const v = n(nominalVoltage);
  if (!ok(v)) return null;
  if (v <= 50) return { testVoltage: '250 V', minimum: 0.5, label: 'MBTS (hasta 50 V)' };
  if (v <= 500) return { testVoltage: '500 V', minimum: 1, label: 'hasta 500 V' };
  return { testVoltage: '1000 V', minimum: 1, label: 'más de 500 V' };
}

/**
 * Coherencia entre el valor medido, el criterio cargado y la evaluación elegida en una medición.
 * Devuelve avisos (no bloquea). Nunca evalúa por su cuenta: solo marca contradicciones.
 */
export function measurementConsistency(type, t = {}) {
  const w = [];
  const conforme = t.evaluation === 'Conforme';
  if (type === 'pat') {
    const r = n(t.earthResistance), max = n(t.expectedResistance);
    if (conforme && Number.isFinite(r) && ok(max) && r > max) w.push(`La resistencia medida (${fmt(r)} Ω) supera el máximo del criterio (${fmt(max)} Ω), pero la evaluación dice «Conforme».`);
  }
  if (type === 'insulation') {
    const ref = insulationReference(t.nominalVoltage), val = n(t.insulationValue), min = n(t.expectedMinimum);
    if (ref && ok(min) && min < ref.minimum) w.push(`El mínimo cargado (${fmt(min)} MΩ) es menor que el de la Tabla 613.I de la AEA 90364-6 para circuitos de ${ref.label}: ${fmt(ref.minimum)} MΩ.`);
    if (ref && !blank(t.testVoltage) && pv(t.testVoltage) < pv(ref.testVoltage) && !(pv(t.testVoltage) === 250 && ref.testVoltage === '500 V'))
      w.push(`La tensión de ensayo (${t.testVoltage}) es menor que la de la Tabla 613.I para circuitos de ${ref.label} (${ref.testVoltage} CC).`);
    if (ref && pv(t.testVoltage) === 250 && ref.testVoltage === '500 V') w.push('Ensayo a 250 V en un circuito de hasta 500 V: la AEA 90364-6 (613.3) lo admite solo si hay DPS u otros equipos que no se pueden desconectar, y el mínimo sigue siendo 1 MΩ.');
    if (conforme && Number.isFinite(val) && ok(min) && val < min) w.push(`La aislación medida (${fmt(val)} MΩ) es menor que el mínimo cargado (${fmt(min)} MΩ), pero la evaluación dice «Conforme».`);
  }
  if (type === 'continuity') {
    const r = n(t.resistance), max = n(t.expectedMaximum);
    if (conforme && Number.isFinite(r) && ok(max) && r > max) w.push(`La resistencia medida (${fmt(r)} Ω) supera el máximo cargado (${fmt(max)} Ω), pero la evaluación dice «Conforme».`);
  }
  if (type === 'rcd') {
    const s = n(t.ratedCurrent);
    if (t.rcdType === 'AC') w.push('Tipo AC: la AEA 90364-7-770 (770.18.3.5) no lo admite para los circuitos de una vivienda.');
    if (ok(s) && s > 30 && !String(t.rcdDelay || '').startsWith('S')) w.push(`IΔn ${fmt(s)} mA: si protege circuitos terminales debe ser de 30 mA o menos (770.18.3.5).`);
  }
  return w;
}
