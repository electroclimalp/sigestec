// Cambio 140 (v0.6.26 · SW v145) y Cambio 144 (criterios de campo de Juan): calculadoras de diagnóstico de campo para aire acondicionado.
// Tabla PT, presión estática con el equipo detenido, presiones de trabajo esperadas, recalentamiento y subenfriamiento,
// salto térmico del aire y carga adicional de gas por metro de cañería. No se guardan: son herramientas de cálculo,
// igual que el cálculo básico de frigorías. Las tablas PT y sus fuentes están en refrigeration-pt.js.
//
// TODOS LOS RANGOS SON ORIENTATIVOS (reglas prácticas de campo). Lo que manda es el manual y la etiqueta del equipo.
import { esc, num, fmtN } from './refrigeration-shared.js';
import { fillForm } from './calculator-core.js';   // Cambio 178: la calculadora rellena el formulario desde el historial
import { PT_GASES, PT_MIN_C, PT_MAX_C, satPressurePsi, satTempC, psiToBar, barToPsi, gasInfo, isEstimated, ptRows } from './refrigeration-pt.js';

const filled = v => v !== undefined && v !== null && String(v).trim() !== '';
const r1 = n => Math.round(n * 10) / 10;
const fix = (n, d) => new Intl.NumberFormat('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);

/* ─────────── Reglas orientativas (para que Juan las revise y ajuste) ─────────── */
// Cambio 144: BAJA EN FRÍO según la regla de campo de Juan (medida en la llave de servicio, T = temperatura EXTERIOR):
//   R22 = 32 + T psi · R410A = 82 + T psi · R32 = (82 + T) × 1,10 psi (los R32 son inverter y trabajan algo más alto).
//   AN22 plus: misma temperatura de evaporación que da la regla del R22, pasada a presión con su tabla.
//   Se toma como normal ±10 psi de esa cuenta. No sirve para calor.
// ALTA EN FRÍO: condensación ≈ temperatura exterior más 10 a 16 °C, pasada a presión con la tabla PT.
export const LOW_SIDE_RULES = Object.freeze({ R22: { add: 32, factor: 1 }, R410A: { add: 82, factor: 1 }, R32: { add: 82, factor: 1.1 } });
export const LOW_SIDE_TOLERANCE_PSI = 10;
export const WORKING_RULES = Object.freeze({ condAboveOutdoor: [10, 16] });
// Salto térmico del aire (retorno − salida en frío; salida − retorno en calor), con la turbina interior en velocidad MÍNIMA.
// Cambio 144 (criterio de Juan): en frío, menos de 8 °C es bajo; de 8 a 12 °C aceptable; más de 12 °C bueno, sin límite arriba.
// Si el aire sale a menos de 6 °C solo se avisa que la serpentina está muy fría (no es falla).
export const AIR_DELTA = Object.freeze({ cooling: [8, 12], heating: [14, 25] });
export const COLD_SUPPLY_C = 6;
// Recalentamiento medido en la válvula de servicio de la unidad exterior; subenfriamiento a la salida del condensador.
export const SUPERHEAT_RANGE = [5, 10];
export const SUBCOOLING_RANGE = [4, 8];
// Equipo detenido: diferencia aceptable entre la temperatura de saturación medida y la temperatura ambiente.
export const STATIC_TOLERANCE_C = 2;
// Carga adicional típica de split (g por metro de cañería de LÍQUIDO que exceda lo que trae cargado de fábrica).
// Son valores habituales de manuales de fabricantes; cada equipo trae el suyo en el manual o la etiqueta de la unidad exterior.
export const LIQUID_LINES = Object.freeze([
  { id: '1/4', label: '1/4" (6,35 mm)' }, { id: '3/8', label: '3/8" (9,52 mm)' }, { id: '1/2', label: '1/2" (12,7 mm)' }
]);
export const EXTRA_CHARGE_G_M = Object.freeze({
  R410A: { '1/4': 15, '3/8': 30, '1/2': 65 },
  R32: { '1/4': 12, '3/8': 24, '1/2': 50 },
  R22: { '1/4': 20, '3/8': 40, '1/2': 80 },
  'AN22 plus': { '1/4': 20, '3/8': 40, '1/2': 80 }
});
export const PRECHARGED_LENGTH_M = 5;
export const PRECHARGED_OPTIONS = Object.freeze([5, 3]);   // la mayoría trae 3 o 5 m; mínimo instalable 3 m, muchas marcas recomiendan 5 m

/* ─────────── Cálculos (sin pantalla, para poder probarlos) ─────────── */
const toPsi = (value, unit) => (unit === 'bar' ? barToPsi(num(value)) : num(value));
export const pressText = psi => (psi === null || psi === undefined ? '—' : `${fmtN(psi, 0)} psi (${fmtN(psiToBar(psi), 1)} bar)`);

/** Equipo detenido e igualado: presión esperada según la temperatura, y comparación con lo medido. */
export function staticPressure({ gas, ambientC, measured, unit = 'psi' }) {
  if (!gasInfo(gas) || !filled(ambientC)) return null;
  const t = num(ambientC), expected = satPressurePsi(gas, t, 'bubble');
  if (expected === null) return { outOfRange: true };
  const low = satPressurePsi(gas, t - STATIC_TOLERANCE_C, 'bubble'), high = satPressurePsi(gas, t + STATIC_TOLERANCE_C, 'bubble');
  const out = { expected, low, high, estimated: isEstimated(gas, t, 'bubble') };
  if (filled(measured)) {
    const p = toPsi(measured, unit), satT = satTempC(gas, p, 'bubble');
    out.measuredPsi = p; out.satT = satT;
    out.status = satT === null ? (p < (low ?? 0) ? 'low' : 'high') : satT < t - STATIC_TOLERANCE_C ? 'low' : satT > t + STATIC_TOLERANCE_C ? 'high' : 'ok';
    out.otherGases = PT_GASES.filter(g => g.id !== gas).filter(g => { const st = satTempC(g.id, p, 'bubble'); return st !== null && Math.abs(st - t) <= 1; }).map(g => g.id);
  }
  return out;
}

/** Baja esperada en frío con la regla de campo (psi). Devuelve null si el gas no tiene regla. */
export function lowSideRule(gas, outdoorC) {
  const t = num(outdoorC), r = LOW_SIDE_RULES[gas];
  if (r) return { center: (r.add + t) * r.factor, text: r.factor === 1 ? `${r.add} + ${fmtN(t, 1)} °C` : `(${r.add} + ${fmtN(t, 1)} °C) × ${fmtN(r.factor, 2)}` };
  if (gas === 'AN22 plus') {
    const evap = satTempC('R22', 32 + t, 'bubble'), p = evap === null ? null : satPressurePsi(gas, evap, 'dew');
    return p === null ? null : { center: p, text: `misma evaporación que el R22 (32 + ${fmtN(t, 1)} °C ≈ ${fmtN(evap, 1)} °C)` };
  }
  return null;
}
/** Presiones de trabajo esperadas en frío según la temperatura exterior (donde se mide la presión). */
export function workingPressures({ gas, outdoorC }) {
  if (!gasInfo(gas) || !filled(outdoorC)) return null;
  const to = num(outdoorC), R = WORKING_RULES, rule = lowSideRule(gas, to);
  const cond = [to + R.condAboveOutdoor[0], to + R.condAboveOutdoor[1]];
  const lowP = rule ? [Math.max(0, rule.center - LOW_SIDE_TOLERANCE_PSI), rule.center + LOW_SIDE_TOLERANCE_PSI] : [null, null];
  const evap = lowP.map(p => (p === null ? null : satTempC(gas, p, 'dew')));
  const highP = cond.map(t => satPressurePsi(gas, t, 'bubble'));
  return { rule, evap, cond, lowP, highP, outOfRange: [...lowP, ...highP].some(p => p === null) || evap.some(t => t === null), estimated: isEstimated(gas, cond[0], 'bubble') };
}
const band = (v, [a, b]) => (v === null || v === undefined || a === null || b === null ? null : v < a ? 'low' : v > b ? 'high' : 'ok');
/** Compara presiones medidas con las esperadas y sugiere causas posibles (orientativo). */
export function diagnoseWorking(exp, { low, high, unit = 'psi' }) {
  if (!exp || exp.outOfRange) return null;
  const lo = filled(low) ? band(toPsi(low, unit), exp.lowP) : null, hi = filled(high) ? band(toPsi(high, unit), exp.highP) : null;
  if (!lo && !hi) return null;
  const key = `${lo || '-'}/${hi || '-'}`;
  const causes = {
    'low/low': ['Falta de gas (lo más común): buscá la pérdida antes de cargar.', 'Compresor trabajando a baja velocidad (inverter): medí en modo prueba o turbo.'],
    'low/ok': ['Poco caudal de aire en la unidad interior: filtros sucios, turbina sucia o velocidad baja.', 'Serpentina interior sucia o con hielo.', 'Restricción: capilar, filtro deshidratador o válvula de expansión tapados (el tramo después de la restricción se enfría o escarcha).'],
    'low/high': ['Restricción en la línea de líquido o el capilar.', 'Poco caudal de aire en el interior junto con condensador sucio.'],
    'low/-': ['Falta de gas, poco caudal de aire en el interior, serpentina sucia o con hielo, o una restricción. Si podés, medí también la alta.'],
    'ok/low': ['Temperatura exterior más baja que la cargada, o ventilador exterior a máxima velocidad.', 'Si el salto térmico es bajo: compresor sin rendimiento.'],
    'ok/high': ['Condensador sucio u obstruido, o recirculación del aire caliente.', 'Ventilador exterior que no gira o gira lento (capacitor).', 'Aire u otros gases no condensables en el circuito.'],
    'ok/ok': ['Las presiones están dentro de lo esperable. Confirmá con el recalentamiento, el salto térmico y la corriente.'],
    'ok/-': ['La baja está dentro de lo esperable. Confirmá con el recalentamiento, el salto térmico y la corriente.'],
    'high/high': ['Exceso de gas.', 'Condensador sucio o sin ventilación.', 'Aire u otros gases no condensables en el circuito.'],
    'high/low': ['Compresor sin rendimiento (válvulas internas): consumo bajo, poco salto térmico.', 'Válvula de 4 vías pasando gas de alta a baja (equipos frío/calor).'],
    'high/ok': ['Mucha carga térmica en el ambiente (recién encendido, ambiente muy caluroso).', 'Exceso de gas leve o válvula de expansión muy abierta.', 'Compresor sin rendimiento o 4 vías pasando: revisá la alta y el consumo.'],
    'high/-': ['Mucha carga térmica, exceso de gas, o compresor/4 vías sin rendimiento. Si podés, medí también la alta.'],
    '-/high': ['Condensador sucio, ventilador exterior lento, exceso de gas o no condensables.'],
    '-/low': ['Falta de gas o compresor sin rendimiento.'],
    '-/ok': ['La alta está dentro de lo esperable.']
  };
  return { low: lo, high: hi, causes: causes[key] || [] };
}

/** Recalentamiento (baja + temperatura de succión) y subenfriamiento (alta + temperatura de la línea de líquido). */
export function superheatSubcooling({ gas, lowP, suctionC, highP, liquidC, unit = 'psi' }) {
  if (!gasInfo(gas)) return null;
  const out = {};
  if (filled(lowP)) { out.evapT = satTempC(gas, toPsi(lowP, unit), 'dew'); if (out.evapT !== null && filled(suctionC)) { out.superheat = r1(num(suctionC) - out.evapT); out.superheatStatus = band(out.superheat, SUPERHEAT_RANGE); } }
  if (filled(highP)) { out.condT = satTempC(gas, toPsi(highP, unit), 'bubble'); if (out.condT !== null && filled(liquidC)) { out.subcooling = r1(out.condT - num(liquidC)); out.subcoolingStatus = band(out.subcooling, SUBCOOLING_RANGE); } }
  return out;
}

/** Salto térmico del aire en la unidad interior. */
export function airDelta({ mode = 'cooling', returnC, supplyC }) {
  if (!filled(returnC) || !filled(supplyC)) return null;
  const heating = mode === 'heating', range = heating ? AIR_DELTA.heating : AIR_DELTA.cooling;
  const delta = r1(heating ? num(supplyC) - num(returnC) : num(returnC) - num(supplyC));
  // En frío no hay límite arriba: de 8 a 12 °C es aceptable y más de 12 °C, bueno.
  const status = heating ? band(delta, range) : delta < range[0] ? 'low' : delta <= range[1] ? 'fair' : 'ok';
  return { delta, range, status, coldSupply: !heating && num(supplyC) < COLD_SUPPLY_C };
}

/** Carga adicional: (largo − largo precargado) × gramos por metro. */
export function extraCharge({ lengthM, prechargedM = PRECHARGED_LENGTH_M, gramsPerM }) {
  if (!filled(lengthM) || !filled(gramsPerM)) return null;
  const extraM = Math.max(0, num(lengthM) - num(prechargedM));
  return { extraM: r1(extraM), grams: Math.round(extraM * num(gramsPerM)) };
}


import { ptSteps, staticSteps, workingSteps, superheatSteps, airDeltaSteps, chargeSteps } from './refrigeration-steps.js';   // Cambio 178

/* ─────────── Pantallas ─────────── */
const gasSelect = (name = 'gas', value = 'R410A') => `<label>Gas refrigerante<select name="${name}">${PT_GASES.map(g => `<option value="${esc(g.id)}" ${g.id === value ? 'selected' : ''}>${esc(g.label)}</option>`).join('')}</select></label>`;
const unitSelect = (value = 'psi') => `<label>Unidad del manómetro<select name="unit"><option value="psi" ${value === 'psi' ? 'selected' : ''}>psi</option><option value="bar" ${value === 'bar' ? 'selected' : ''}>bar</option></select></label>`;
const field = (name, label, unitTxt, extra = '') => `<label>${esc(label)} <span class="optional">(${esc(unitTxt)})</span><input name="${name}" inputmode="decimal" ${extra}></label>`;
const verdict = (status, text) => `<p class="rf-verdict rf-${status || 'none'}">${text}</p>`;
const STATUS_WORD = { low: 'Bajo', ok: 'Normal', high: 'Alto', fair: 'Aceptable' };
const sourceNote = gas => { const g = gasInfo(gas); return g ? `<p class="local-note">Tabla: ${esc(g.source)}.${g.blend ? ' El AN22 plus es una mezcla: en la baja se usa la presión de vapor (rocío) y en la alta y con el equipo detenido, la de líquido (burbuja). Cargalo siempre en fase líquida.' : ''}</p>` : ''; };
const ORIENTATIVE = '<p class="local-note"><b>Valores orientativos.</b> Son reglas prácticas de campo para ayudar al diagnóstico. Lo que manda es el manual y la etiqueta del equipo; los inverter cambian de presión según la velocidad del compresor.</p>';

// Cambio 178: con `hook` (desde la Calculadora) el formulario se rellena con lo guardado en el historial y cada cálculo
// avisa sus pasos para el modo clase, el historial, Compartir y PDF. Sin hook, todo queda igual que antes.
function page(root, back, { title, intro, body, help = '' }, hook = null) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · DIAGNÓSTICO</p><h1>${esc(title)}</h1><p class="muted">${esc(intro)}</p></div><button class="secondary" id="back-rf-tool">← Diagnóstico</button></div>
  <section class="panel"><form id="rf-tool-form" class="rf-tool" autocomplete="off" onsubmit="return false">${body}</form><div id="rf-tool-result" class="rf-tool-result" aria-live="polite"></div></section>
  ${help ? `<section class="panel"><h2>Cómo usarlo</h2>${help}</section>` : ''}`;
  root.querySelector('#back-rf-tool').onclick = back;
  const form = root.querySelector('#rf-tool-form'), out = root.querySelector('#rf-tool-result');
  if (hook?.prefill) fillForm(form, hook.prefill);
  const values = () => Object.fromEntries(new FormData(form).entries());
  // bind: dibuja en vivo y, si viene de la Calculadora, le pasa los datos y los pasos.
  const bind = (draw, stepsOf = () => []) => live(form, () => { draw(); if (hook) { const v = values(); let st = []; try { st = stepsOf(v) || []; } catch { st = []; } hook.report(v, st, out); } });
  return { form, out, values, bind };
}
const live = (form, fn) => { form.addEventListener('input', fn); form.addEventListener('change', fn); fn(); };

export function renderDiagnosticTools(root, back = () => {}) {
  const tools = [
    ['pt', '⇅', 'Tabla presión-temperatura', 'R410A, R32, R22 y AN22 plus. De temperatura a presión y de presión a temperatura.', renderPtTool],
    ['static', '⏸', 'Presión estática (equipo detenido)', 'Qué presión tiene que marcar el equipo apagado según la temperatura ambiente.', renderStaticTool],
    ['working', '▶', 'Presiones de trabajo esperadas', 'Baja en frío con la cuenta de campo (R22 32 + T, R410A 82 + T) y alta orientativa, con posibles causas.', renderWorkingTool],
    ['superheat', '🌡', 'Recalentamiento y subenfriamiento', 'Con la presión del manómetro y la temperatura del caño. Incluye cómo medirlo paso a paso.', renderSuperheatTool],
    ['airdelta', 'Δ', 'Salto térmico del aire', 'Diferencia entre el aire que entra y el que sale de la unidad interior.', renderAirDeltaTool],
    ['charge', '⚖', 'Carga adicional por metro de cañería', 'Gramos de gas a agregar cuando la cañería supera lo que trae cargado el equipo.', renderChargeTool]
  ];
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · DIAGNÓSTICO</p><h1>Calculadoras de diagnóstico</h1><p class="muted">Herramientas de campo para revisar un equipo. No se guardan; si querés dejar registro, cargá las mediciones en la planilla del equipo.</p></div><button class="secondary" id="back-rf-tools">← Refrigeración</button></div>
  <section class="module-grid">${tools.map(([id, icon, name, desc]) => `<button class="module-card" data-rf-tool="${id}"><span class="module-icon">${icon}</span><strong>${esc(name)}</strong><small>${esc(desc)}</small></button>`).join('')}</section>
  ${ORIENTATIVE}`;
  const self = () => renderDiagnosticTools(root, back);
  root.querySelector('#back-rf-tools').onclick = back;
  root.querySelectorAll('[data-rf-tool]').forEach(b => b.onclick = () => tools.find(t => t[0] === b.dataset.rfTool)[4](root, self));
}

export function renderPtTool(root, back, hook = null) {
  const { form, out, values, bind } = page(root, back, {
    title: 'Tabla presión-temperatura', intro: 'Elegí el gas. Escribí una temperatura para ver la presión, o una presión para ver la temperatura de saturación.',
    body: `<div class="form-grid rf-grid-4">${gasSelect()}${unitSelect()}${field('temp', 'Temperatura', '°C')}${field('pressure', 'Presión del manómetro', 'psi o bar')}
      <label>Tabla cada<select name="step"><option value="1">1 °C</option><option value="5" selected>5 °C</option></select></label></div>`,
    help: '<p>Presiones manométricas (lo que marca el manifold). Para pasar de psi a bar se multiplica por 0,0689.</p><p>En la mezcla AN22 plus la columna «Vapor» se usa para la baja (recalentamiento) y «Líquido» para la alta (subenfriamiento) y el equipo detenido.</p>'
  }, hook);
  const draw = () => {
    const v = values(), g = gasInfo(v.gas);
    const lines = [];
    if (filled(v.temp)) {
      const t = num(v.temp), pb = satPressurePsi(v.gas, t, 'bubble'), pd = satPressurePsi(v.gas, t, 'dew');
      lines.push(pb === null ? `Temperatura fuera de la tabla (de ${fmtN(PT_MIN_C, 0)} a ${fmtN(PT_MAX_C, 0)} °C).` : g.blend ? `A <b>${fmtN(t, 1)} °C</b>: líquido <b>${pressText(pb)}</b> · vapor <b>${pressText(pd)}</b>` : `A <b>${fmtN(t, 1)} °C</b> la presión de saturación es <b>${pressText(pb)}</b>.`);
    }
    if (filled(v.pressure)) {
      const p = toPsi(v.pressure, v.unit), tb = satTempC(v.gas, p, 'bubble'), td = satTempC(v.gas, p, 'dew');
      lines.push(tb === null && td === null ? 'Presión fuera de la tabla.' : g.blend ? `Con <b>${pressText(p)}</b>: temperatura de vapor (baja) <b>${td === null ? '—' : fmtN(td, 1) + ' °C'}</b> · de líquido (alta) <b>${tb === null ? '—' : fmtN(tb, 1) + ' °C'}</b>` : `Con <b>${pressText(p)}</b> la temperatura de saturación es <b>${fmtN(tb, 1)} °C</b>.`);
    }
    const step = Number(v.step) || 5, rows = ptRows(v.gas, { from: step === 1 ? -20 : -25, to: 65, step });
    out.innerHTML = `${lines.map(l => `<p class="rf-verdict rf-none">${l}</p>`).join('')}
      <div class="rf-pt-wrap"><table class="rf-table rf-pt"><thead><tr><th>°C</th>${g.blend ? '<th class="num">Líquido psi</th><th class="num">Líquido bar</th><th class="num">Vapor psi</th><th class="num">Vapor bar</th>' : '<th class="num">psi</th><th class="num">bar</th>'}</tr></thead><tbody>
      ${rows.map(r => { const c = (v, est, d) => `<td class="num${est ? ' rf-est' : ''}">${fix(v, d)}</td>`; return `<tr><td>${fmtN(r.tempC, 0)}</td>${c(r.bubble, r.bubbleEstimated, 1)}${c(psiToBar(r.bubble), r.bubbleEstimated, 2)}${g.blend ? c(r.dew, r.dewEstimated, 1) + c(psiToBar(r.dew), r.dewEstimated, 2) : ''}</tr>`; }).join('')}</tbody></table></div>
      ${g.blend ? '<p class="local-note">Los valores en cursiva son estimados (la guía del fabricante da vapor hasta 10 °C y líquido desde 10 °C).</p>' : ''}${sourceNote(v.gas)}`;
  };
  bind(draw, ptSteps);
}

export function renderStaticTool(root, back, hook = null) {
  const { form, out, values, bind } = page(root, back, {
    title: 'Presión estática (equipo detenido)', intro: 'Con el equipo apagado un rato, la presión se iguala y depende solo de la temperatura y del gas.',
    body: `<div class="form-grid rf-grid-4">${gasSelect()}${field('ambient', 'Temperatura ambiente', '°C')}${unitSelect()}${field('measured', 'Presión medida', 'opcional')}</div>`,
    help: `<p>Dejá el equipo apagado al menos 15 a 20 minutos para que se igualen las presiones. Medí la temperatura donde está la unidad <b>más fría</b>: en invierno suele ser la exterior, y la presión sigue a esa temperatura.</p>
      <p><b>Ojo:</b> que la presión coincida solo indica que hay gas en estado líquido-vapor. <b>No dice si la carga es la correcta</b>: un equipo con la mitad del gas puede marcar lo mismo. La carga se controla funcionando (presiones, recalentamiento, salto térmico y corriente) o por peso.</p>`
  }, hook);
  const draw = () => {
    const v = values(), r = staticPressure({ gas: v.gas, ambientC: v.ambient, measured: v.measured, unit: v.unit });
    if (!r) { out.innerHTML = '<p class="muted">Cargá la temperatura ambiente.</p>' + sourceNote(v.gas); return; }
    if (r.outOfRange) { out.innerHTML = '<p class="rf-verdict rf-high">Temperatura fuera de la tabla.</p>'; return; }
    let html = `<p class="rf-verdict rf-none">Presión esperada: <b>${pressText(r.expected)}</b><br><small>Rango aceptable (±${STATIC_TOLERANCE_C} °C): ${pressText(r.low)} a ${pressText(r.high)}${r.estimated ? ' · valor estimado para la mezcla' : ''}</small></p>`;
    if (r.status) {
      const st = r.satT === null ? '' : ` (equivale a ${fmtN(r.satT, 1)} °C)`;
      html += r.status === 'ok' ? verdict('ok', `Medido ${pressText(r.measuredPsi)}${st}: <b>coincide</b>. Hay gas en el equipo; para saber si la carga es la correcta hay que medirlo funcionando.`)
        : r.status === 'low' ? verdict('low', `Medido ${pressText(r.measuredPsi)}${st}: <b>más bajo de lo esperado</b>. Puede quedar poco gas (solo vapor, sin líquido), el equipo todavía no se igualó, o la temperatura tomada no es la de la unidad más fría. Si marca cero o casi cero: el equipo está vacío, buscá la pérdida.`)
        : verdict('high', `Medido ${pressText(r.measuredPsi)}${st}: <b>más alto de lo esperado</b>. Puede haber aire u otros gases no condensables, un gas distinto o mezclado, o una unidad al sol más caliente que el ambiente medido.`);
      if (r.otherGases.length && r.status !== 'ok') html += `<p class="rf-verdict rf-high">La presión medida coincide con <b>${esc(r.otherGases.join(' o '))}</b> a esa temperatura. ¿Seguro que el equipo tiene ${esc(v.gas)}? Revisá la etiqueta.</p>`;
    }
    out.innerHTML = html + sourceNote(v.gas);
  };
  bind(draw, staticSteps);
}

export function renderWorkingTool(root, back, hook = null) {
  const R = WORKING_RULES;
  const { form, out, values, bind } = page(root, back, {
    title: 'Presiones de trabajo esperadas', intro: 'Rango orientativo de baja y alta con el equipo funcionando en frío, según la temperatura exterior.',
    body: `<div class="form-grid rf-grid-4">${gasSelect()}${field('outdoorT', 'Temperatura exterior (donde medís la presión)', '°C')}${unitSelect()}${field('low', 'Baja medida', 'opcional')}${field('high', 'Alta medida', 'opcional')}</div>`,
    help: `<p><b>Baja en frío</b>, la cuenta de campo que usan los técnicos, medida en la llave de servicio de la unidad exterior con la temperatura exterior: <b>R22 = 32 + T</b> · <b>R410A = 82 + T</b> · <b>R32 = (82 + T) × 1,10</b> (los R32 son inverter y trabajan algo más alto) · AN22 plus: la misma temperatura de evaporación que da la cuenta del R22. Se toma como normal ±${LOW_SIDE_TOLERANCE_PSI} psi. Por ejemplo, R410A con 30 °C afuera: 82 + 30 = 112 psi.</p>
      <p><b>Alta en frío</b> (si el equipo tiene toma): la condensación queda entre ${R.condAboveOutdoor[0]} y ${R.condAboveOutdoor[1]} °C por encima de la temperatura exterior, pasada a presión con la tabla PT del gas.</p>
      <p>Medí con el equipo funcionando al menos 10 a 15 minutos, filtros limpios, la turbina interior en velocidad mínima y, en inverter, en modo prueba para que el compresor trabaje a velocidad fija. En la mayoría de los split residenciales hay una sola llave de servicio: en frío mide la baja (succión) y en calor, la alta.</p>
      <p>En modo calor esta cuenta no sirve.</p>`
  }, hook);
  const draw = () => {
    const v = values(), e = workingPressures({ gas: v.gas, outdoorC: v.outdoorT });
    if (!e) { out.innerHTML = '<p class="muted">Cargá la temperatura exterior.</p>' + sourceNote(v.gas); return; }
    if (e.outOfRange) { out.innerHTML = '<p class="rf-verdict rf-high">La temperatura queda fuera de la tabla.</p>'; return; }
    let html = `<div class="rf-two"><p class="rf-verdict rf-none">Baja: ${esc(e.rule.text)} = <b>${pressText(e.rule.center)}</b><br><small>Normal (±${LOW_SIDE_TOLERANCE_PSI} psi): ${pressText(e.lowP[0])} a ${pressText(e.lowP[1])} · evaporación ${fmtN(e.evap[0], 0)} a ${fmtN(e.evap[1], 0)} °C</small></p>
      <p class="rf-verdict rf-none">Alta (condensación ${fmtN(e.cond[0], 0)} a ${fmtN(e.cond[1], 0)} °C)<br><b>${pressText(e.highP[0])} a ${pressText(e.highP[1])}</b></p></div>`;
    const d = diagnoseWorking(e, { low: v.low, high: v.high, unit: v.unit });
    if (d) {
      const worst = [d.low, d.high].filter(Boolean).every(x => x === 'ok') ? 'ok' : 'low';
      html += verdict(worst, `${d.low ? `Baja: <b>${STATUS_WORD[d.low]}</b>. ` : ''}${d.high ? `Alta: <b>${STATUS_WORD[d.high]}</b>.` : ''}`) + `<h3>Posibles causas</h3><ul class="rf-causes">${d.causes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`;
    }
    out.innerHTML = html + ORIENTATIVE + sourceNote(v.gas);
  };
  bind(draw, workingSteps);
}

export function renderSuperheatTool(root, back, hook = null) {
  const { form, out, values, bind } = page(root, back, {
    title: 'Recalentamiento y subenfriamiento', intro: 'La app pasa la presión a temperatura de saturación con la tabla del gas y la resta de la temperatura del caño.',
    body: `<div class="form-grid rf-grid-4">${gasSelect()}${unitSelect()}</div>
      <h3>Recalentamiento</h3><div class="form-grid rf-grid-4">${field('lowP', 'Presión de baja', 'psi o bar')}${field('suction', 'Temperatura del caño de succión (grueso)', '°C')}</div>
      <h3>Subenfriamiento <span class="optional">(si el equipo tiene toma de alta)</span></h3><div class="form-grid rf-grid-4">${field('highP', 'Presión de alta', 'psi o bar')}${field('liquid', 'Temperatura del caño de líquido (fino)', '°C')}</div>`,
    help: `<details class="rf-tutorial" open><summary>Qué es y cómo se mide, paso a paso</summary>
      <p><b>Qué es el recalentamiento.</b> En la serpentina interior el gas hierve a una temperatura fija, la de saturación, que depende de la presión (la que ves en la escala de temperatura del manómetro). Cuando termina de evaporarse, el vapor se sigue calentando un poco antes de volver al compresor. Esa diferencia es el recalentamiento: <b>temperatura del caño grueso − temperatura de saturación de la baja</b>. Sirve para saber si el gas alcanza justo para la serpentina: muy alto, falta gas o hay una restricción; muy bajo, sobra gas o falta aire, y puede volver líquido al compresor.</p>
      <p><b>Qué es el subenfriamiento.</b> Es lo mismo del lado de alta: el gas condensa a su temperatura de saturación y después el líquido se enfría un poco más. <b>Temperatura de saturación de la alta − temperatura del caño fino</b>. Solo se puede medir si el equipo tiene toma de alta.</p>
      <p><b>Qué necesitás.</b> El manifold (o manómetro de baja) y un termómetro de contacto. Lo ideal es una <b>sonda de pinza</b> para caño, que abraza el cobre y lee bien. Si usás la sonda de un termómetro común, la lectura puede tener 2 a 3 °C de error: pegala con cinta contra el caño, tapala con un pedazo de aislante (cubrecañería) y esperá a que se estabilice.</p>
      <ol class="rf-steps">
        <li>Poné el equipo en frío, con la turbina interior en velocidad mínima, y dejalo funcionar 10 a 15 minutos.</li>
        <li>Conectá el manómetro a la llave de servicio de baja y anotá la presión.</li>
        <li>Limpiá el caño grueso a unos 10 a 15 cm de la llave de servicio y colocá la sonda. Si el caño está aislado, abrí un poco la aislación, medí y después volvé a cerrarla.</li>
        <li>Esperá a que la temperatura se estabilice y anotala.</li>
        <li>Cargá la presión y la temperatura acá: la app busca la temperatura de saturación en la tabla del gas y hace la resta.</li>
        <li>Para el subenfriamiento, lo mismo con la presión de alta y el caño fino, a la salida de la unidad exterior.</li>
      </ol>
      <p><b>Ejemplo:</b> R410A con 120 psi en la baja: la saturación es unos 4,7 °C. Si el caño grueso marca 12 °C, el recalentamiento es 12 − 4,7 = 7,3 °C.</p></details>
      <p>Rango orientativo de recalentamiento en equipos con capilar: ${SUPERHEAT_RANGE[0]} a ${SUPERHEAT_RANGE[1]} °C. Subenfriamiento en equipos con válvula de expansión: ${SUBCOOLING_RANGE[0]} a ${SUBCOOLING_RANGE[1]} °C. En inverter con válvula electrónica, lo correcto es cargar por peso según la etiqueta.</p>`
  }, hook);
  const draw = () => {
    const v = values(), r = superheatSubcooling({ gas: v.gas, lowP: v.lowP, suctionC: v.suction, highP: v.highP, liquidC: v.liquid, unit: v.unit });
    const parts = [];
    if (r && filled(v.lowP)) {
      if (r.evapT === null) parts.push('<p class="rf-verdict rf-high">La presión de baja queda fuera de la tabla.</p>');
      else {
        parts.push(`<p class="rf-verdict rf-none">Temperatura de evaporación: <b>${fmtN(r.evapT, 1)} °C</b></p>`);
        if (filled(r.superheat)) parts.push(verdict(r.superheatStatus, `Recalentamiento: <b>${fmtN(r.superheat, 1)} °C</b> · ${STATUS_WORD[r.superheatStatus]}. ${r.superheatStatus === 'high' ? 'Puede faltar gas, haber una restricción o mucha carga térmica.' : r.superheatStatus === 'low' ? 'Puede sobrar gas o faltar caudal de aire en el interior: riesgo de que vuelva líquido al compresor.' : 'Dentro de lo esperable para un equipo con capilar.'}`));
      }
    }
    if (r && filled(v.highP)) {
      if (r.condT === null) parts.push('<p class="rf-verdict rf-high">La presión de alta queda fuera de la tabla.</p>');
      else {
        parts.push(`<p class="rf-verdict rf-none">Temperatura de condensación: <b>${fmtN(r.condT, 1)} °C</b></p>`);
        if (filled(r.subcooling)) parts.push(verdict(r.subcoolingStatus, `Subenfriamiento: <b>${fmtN(r.subcooling, 1)} °C</b> · ${STATUS_WORD[r.subcoolingStatus]}. ${r.subcoolingStatus === 'high' ? 'Puede sobrar gas o haber una restricción en la línea de líquido.' : r.subcoolingStatus === 'low' ? 'Puede faltar gas.' : 'Dentro de lo esperable.'}`));
      }
    }
    out.innerHTML = (parts.join('') || '<p class="muted">Cargá la presión y la temperatura del caño.</p>') + ORIENTATIVE + sourceNote(v.gas);
  };
  bind(draw, superheatSteps);
}

export function renderAirDeltaTool(root, back, hook = null) {
  const { form, out, values, bind } = page(root, back, {
    title: 'Salto térmico del aire', intro: 'Temperatura del aire que entra (retorno) y del que sale (rejilla) de la unidad interior.',
    body: `<div class="form-grid rf-grid-4"><label>Modo<select name="mode"><option value="cooling">Frío</option><option value="heating">Calor</option></select></label>${field('returnT', 'Aire que entra (retorno)', '°C')}${field('supplyT', 'Aire que sale (rejilla)', '°C')}</div>`,
    help: `<p>Medí con el equipo funcionando al menos 10 a 15 minutos, con la <b>turbina interior en velocidad mínima</b> (así se prueban los equipos: a más velocidad el aire sale menos frío o menos caliente) y el termómetro en el centro de la rejilla de salida y del filtro de entrada.</p>
      <p>Rango orientativo en frío: menos de ${AIR_DELTA.cooling[0]} °C es bajo; de ${AIR_DELTA.cooling[0]} a ${AIR_DELTA.cooling[1]} °C, aceptable; más de ${AIR_DELTA.cooling[1]} °C, bueno. En un on/off funcionando bien es normal que el aire salga a 5 a 7 °C; en un inverter a plena velocidad puede salir todavía más frío. En calor: ${AIR_DELTA.heating[0]} a ${AIR_DELTA.heating[1]} °C. Con mucha humedad en el ambiente el salto en frío baja, porque parte del trabajo se va en sacar agua.</p>`
  }, hook);
  const draw = () => {
    const v = values(), r = airDelta({ mode: v.mode, returnC: v.returnT, supplyC: v.supplyT });
    if (!r) { out.innerHTML = '<p class="muted">Cargá las dos temperaturas.</p>'; return; }
    const cool = v.mode !== 'heating';
    const why = r.status === 'low' ? (cool ? 'Puede faltar gas, el compresor no rinde, el inverter está a baja velocidad, mucho caudal de aire o mucha humedad.' : 'Puede faltar gas, el compresor no rinde o hay hielo en la unidad exterior (desescarche).')
      : r.status === 'high' ? 'Poco caudal de aire: filtros o turbina sucios.'
      : r.status === 'fair' ? 'Está bien; arriba de 12 °C es lo ideal.' : cool ? 'El equipo enfría bien.' : 'Dentro de lo esperable.';
    const range = cool ? `orientativo: bajo con menos de ${r.range[0]} °C, bueno con más de ${r.range[1]} °C` : `orientativo ${r.range[0]} a ${r.range[1]} °C`;
    out.innerHTML = verdict(r.status === 'fair' ? 'ok' : r.status, `Salto térmico: <b>${fmtN(r.delta, 1)} °C</b> · ${STATUS_WORD[r.status]} (${range}). ${why}`)
      + (r.coldSupply ? `<p class="rf-verdict rf-none">El aire sale a menos de ${COLD_SUPPLY_C} °C: la serpentina está muy fría. No es una falla, pero si se sostiene puede escarchar. Revisá que los filtros estén limpios y fijate que no aparezca hielo.</p>` : '') + ORIENTATIVE;
  };
  bind(draw, airDeltaSteps);
}

export function renderChargeTool(root, back, hook = null) {
  const { form, out, values, bind } = page(root, back, {
    title: 'Carga adicional por metro de cañería', intro: 'Gas a agregar cuando la cañería es más larga que la que el equipo trae cargada de fábrica.',
    body: `<div class="form-grid rf-grid-4">${gasSelect()}<label>Caño de líquido (el fino)<select name="line">${LIQUID_LINES.map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}</select></label>
      ${field('length', 'Largo real de la cañería', 'm')}<label>Largo que trae cargado<select name="prechargedSel">${PRECHARGED_OPTIONS.map(m => `<option value="${m}">${m} m</option>`).join('')}<option value="other">Otro (escribir)</option></select></label>
      <label data-precharged-other hidden>Largo precargado <span class="optional">(m, según el manual)</span><input name="precharged" inputmode="decimal"></label>${field('gpm', 'Gramos por metro', 'g/m')}</div>
      <p class="rf-verdict rf-none rf-manual-note"><b>Revisá siempre el manual del fabricante.</b> Los gramos por metro que propone la app son los que usa la mayoría de las marcas, pero cada equipo trae los suyos en el manual o en la etiqueta de la unidad exterior.</p>`,
    help: '<p><b>Largo precargado:</b> la mayoría de los equipos vienen cargados para 3 o 5 m de cañería; fijate en el manual cuál es el tuyo. El mínimo que se instala es 3 m: muchas marcas recomiendan 5 m, pero aclaran que 3 m es el mínimo aceptable para no perder rendimiento.</p><p><b>Gramos por metro:</b> la app sugiere los que usa la mayoría de los fabricantes según el gas y el caño de líquido. Son una sugerencia: si el manual dice otra cosa, cambiá el valor.</p><p>R410A y AN22 plus son mezclas: se cargan en fase líquida (garrafa invertida o con tubo buzo), de a poco y por la baja con el equipo funcionando. El R32 también se suele cargar en líquido.</p><p>Si la cañería es más corta que la precargada, en general no se saca gas: consultá el manual.</p>'
  }, hook);
  const gpm = form.querySelector('[name=gpm]');
  let touched = !!(hook?.prefill && filled(hook.prefill.gpm));
  gpm.addEventListener('input', () => { touched = true; });
  const suggest = () => { if (touched) return; const v = values(); gpm.value = EXTRA_CHARGE_G_M[v.gas]?.[v.line] ?? ''; };
  form.querySelector('[name=gas]').addEventListener('change', suggest);
  form.querySelector('[name=line]').addEventListener('change', suggest);
  suggest();
  const sel = form.querySelector('[name=prechargedSel]'), other = form.querySelector('[data-precharged-other]');
  other.hidden = sel.value !== 'other';
  sel.addEventListener('change', () => { other.hidden = sel.value !== 'other'; if (!other.hidden) other.querySelector('input').focus(); });
  const draw = () => {
    const v = values(), pre = v.prechargedSel === 'other' ? (filled(v.precharged) ? v.precharged : '') : v.prechargedSel;
    if (!filled(pre)) { out.innerHTML = '<p class="muted">Escribí el largo precargado que dice el manual.</p>'; return; }
    const r = extraCharge({ lengthM: v.length, prechargedM: pre, gramsPerM: v.gpm });
    if (!r) { out.innerHTML = '<p class="muted">Cargá el largo real de la cañería.</p>'; return; }
    out.innerHTML = r.extraM <= 0 ? verdict('ok', 'La cañería no supera el largo precargado: <b>no hace falta agregar gas</b>.')
      : verdict('none', `Metros de más: <b>${fmtN(r.extraM, 1)} m</b> × ${fmtN(num(v.gpm), 0)} g/m = <b>${fmtN(r.grams, 0)} g</b> de ${esc(v.gas)} a agregar${r.grams >= 1000 ? ` (${fmtN(r.grams / 1000, 2)} kg)` : ''}.`) + (touched ? '' : '<p class="local-note">Gramos por metro sugeridos (los de la mayoría de las marcas): confirmalos con el manual del equipo.</p>');
  };
  bind(draw, chargeSteps);
}
