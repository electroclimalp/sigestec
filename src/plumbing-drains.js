// Cambios 165–166 (v0.6.32) y 180 (v0.6.39): desagües, pluviales y sin cloaca (separado de plumbing.js por tamaño).
import {
  NORM_NOTE, NOT_FOR_FILING, FIXTURES, fixture, BUILDING_FACTORS, SIMULTANEITY_REF, VELOCITY, MAX_STATIC_M, MAX_STATIC_REF, PIPES, PIPE_NOTE,
  FITTINGS, FITTINGS_REF, FLOW_REF, HOUSE_RESERVE, RESERVE_BY_FIXTURE_REF, PUMP_TANK, TANK_RULES, TANK_HEIGHT_M, DOTATIONS, DOTATION_REF,
  SLOPES, SLOPE_REF, SELF_CLEANING, COVER, CHAMBER, ACCESS_BOX, VENT_RULE, TRAP_SEAL, DRAIN_DIAMETERS, ROOF_TYPES, RAIN_REF, SEPTIC,
  PERC_LIMITS, TRENCH_RULES, DISTANCES, PIT_RULE, WATER_TEST, DRAIN_TEST, HOT_WATER, BAR_TO_M, FREPLATA
} from './plumbing-norms.js';
import { num, designFlow, sizeWaterRun, reserve, autonomyTank, pressurePump, liftPump, electricHeater, drainRun, rainDownpipes, septicTank, percolation, trenchLength, distanceChecks } from './plumbing-calc.js';
import { esc, fmt, heading, verdict, opts, live, WATER_FX, inCalcChrome, domKey, domFields, domState, restoreDom, withReport, countsGrid, readCounts, fittingsBlock } from './plumbing-shared.js';

/* ─────────── Cambio 165: desagües y pendientes ─────────── */
export function renderDrainTool(root, back, hook = null) {
  root.innerHTML = `${heading('PLOMERÍA · DESAGÜES', 'Desagües y pendientes', 'Diámetro de cada artefacto y control de un tramo: pendiente, desnivel, profundidad, velocidad y cámara.', 'back-plb-drain')}
  <section class="panel"><h2>Diámetro por artefacto</h2><table class="rf-table"><tbody>${DRAIN_DIAMETERS.map(([a, d, ref]) => `<tr><td>${esc(a)}</td><td><b>${esc(d)}</b></td><td><small class="muted">${esc(ref)}</small></td></tr>`).join('')}</tbody></table></section>
  <section class="panel"><h2>Tramo</h2><div class="form-grid rf-grid-4">
    <label>Diámetro<select name="diameter">${[40, 50, 63, 110, 160].map(d => `<option value="${d}" ${d === 110 ? 'selected' : ''}>${d} mm</option>`).join('')}</select></label>
    <label>Longitud <span class="optional">(m)</span><input name="length" inputmode="decimal" value="10"></label>
    <label>Pendiente 1 : <span class="optional">(ej. 40 = 2,5 cm por metro)</span><input name="slopeN" inputmode="decimal" value="40"></label>
    <label>Profundidad al inicio <span class="optional">(m, hasta el intradós del caño)</span><input name="startDepth" inputmode="decimal" value="0.4"></label>
    <label>Material<select name="castIron"><option value="">Plástico (PVC o polipropileno)</option><option value="1">Hierro fundido</option></select></label></div></section>
  <section class="panel"><h2>Resultado</h2><div id="plb-drain-result"></div>
  <p class="local-note">Pendientes: ${esc(SLOPE_REF)}. Velocidad a sección llena: ${esc(SELF_CLEANING.ref)}. Tapada: ${esc(COVER.ref)}. Cámaras: ${esc(CHAMBER.ref)}.</p></section>
  <section class="panel"><h2>Recordatorios</h2><ul class="rf-causes"><li>Primera cámara de inspección a ${CHAMBER.fromLine} m o menos de la línea municipal; tramos rectos de ${CHAMBER.maxRun} m como máximo entre cámaras, y de ${CHAMBER.toFloorDrain} m hasta una pileta de patio (Guía ERAS 3.1).</li><li>${esc(ACCESS_BOX)}</li><li>${esc(VENT_RULE)}</li><li>${esc(TRAP_SEAL)}</li></ul></section>`;
  root.querySelector('#back-plb-drain').onclick = back;
  const out = root.querySelector('#plb-drain-result'), v = n => root.querySelector(`[name=${n}]`).value;
  const calc = () => {
    const r = drainRun({ diameter: v('diameter'), length: v('length'), slopeN: v('slopeN'), startDepth: v('startDepth'), castIron: !!v('castIron') });
    if (!r.slope) { out.innerHTML = '<p class="muted">Cargá la pendiente.</p>'; return; }
    const lim = SLOPES[v('diameter')];
    out.innerHTML = `<p class="rf-total">Pendiente 1:${fmt(r.slopeN, 1)} = ${fmt(r.pct, 2)} % (${fmt(r.pct, 2)} cm por metro) · desnivel del tramo <b>${fmt(r.fall * 100, 1)} cm</b> · profundidad al final <b>${fmt(r.endDepth, 2)} m</b></p>
      ${lim ? (r.slopeOk ? verdict('ok', `Pendiente dentro de 1:${lim.steep} a 1:${lim.flat} para ${v('diameter')} mm.`) : '') : verdict('warn', 'La norma no fija pendiente para los desagües secundarios: se controla que el tramo escurra.')}
      ${r.warnings.map(w => verdict('bad', esc(w))).join('')}
      ${r.selfClean ? verdict('ok', `Velocidad a sección llena: ${fmt(r.v, 2)} m/s (autolimpieza desde 0,60 m/s).`) : ''}
      ${r.chamber ? verdict('ok', `Cámara de inspección al final: ${esc(r.chamber)}${r.endDepth > CHAMBER.shallow.depth ? ' (más de 1,20 m de profundidad)' : ''}.`) : ''}`;
  };
  restoreDom(root, hook?.prefill);
  live(root, withReport(calc, hook, root, out, () => {
    const r = drainRun({ diameter: v('diameter'), length: v('length'), slopeN: v('slopeN'), startDepth: v('startDepth'), castIron: !!v('castIron') }); if (!r.slope) return [];
    const lim = SLOPES[v('diameter')];
    return [{ title: 'Pendiente y desnivel', formula: 'i = 1 ÷ N · desnivel = largo × i · profundidad final = inicial + desnivel', values: `1 ÷ ${fmt(r.slopeN, 1)} = ${fmt(r.pct, 2)} % · ${fmt(num(v('length')), 1)} m × ${fmt(r.pct / 100, 4)} = ${fmt(r.fall * 100, 1)} cm · ${fmt(num(v('startDepth')), 2)} + ${fmt(r.fall, 2)} = ${fmt(r.endDepth, 2)} m`, ref: SLOPE_REF },
      ...(lim ? [{ title: 'Pendientes admitidas', formula: `Para ${v('diameter')} mm`, values: `entre 1:${lim.steep} y 1:${lim.flat}`, ref: SLOPE_REF }] : []),
      ...(r.v ? [{ title: 'Velocidad a sección llena', formula: 'Manning: v = (1/n) × Rh^(2/3) × i^(1/2)', values: `${fmt(r.v, 2)} m/s (autolimpieza desde 0,60 m/s)`, ref: SELF_CLEANING.ref }] : [])]; }));
}

/* ─────────── Cambio 165: pluviales ─────────── */
export function renderRainTool(root, back, hook = null) {
  root.innerHTML = `${heading('PLOMERÍA · PLUVIALES', 'Pluviales', 'Cuántos caños de lluvia hacen falta según la superficie de techo que desagua en ellos.', 'back-plb-rain')}
  <section class="panel"><div class="form-grid rf-grid-4"><label>Superficie de techo <span class="optional">(m², en planta)</span><input name="area" inputmode="decimal" value="100"></label><label>Tipo<select name="roof">${opts(ROOF_TYPES, 'pitched')}</select></label></div></section>
  <section class="panel"><h2>Resultado</h2><div id="plb-rain-result"></div><p class="local-note">${esc(RAIN_REF)}.</p></section>`;
  root.querySelector('#back-plb-rain').onclick = back;
  const out = root.querySelector('#plb-rain-result'), v = n => root.querySelector(`[name=${n}]`).value;
  const calc = () => {
    const r = rainDownpipes(v('area'), v('roof'));
    out.innerHTML = r.area ? `${verdict('ok', `<b>${r.n100} ${r.n100 === 1 ? 'caño' : 'caños'} de lluvia de 100 mm</b> (hasta ${fmt(r.roof.a100)} m² cada uno) o <b>${r.n150} de 150 mm</b> (hasta ${fmt(r.roof.a150)} m²).`)}<p class="muted">Caudal de cálculo: ${fmt(r.qLs, 2)} l/s.</p>` : '<p class="muted">Cargá la superficie.</p>';
  };
  restoreDom(root, hook?.prefill);
  live(root, withReport(calc, hook, root, out, () => { const r = rainDownpipes(v('area'), v('roof')); if (!r.area) return [];
    return [{ title: 'Caudal de lluvia', formula: 'Q = superficie × 0,033 l/s por m²', values: `${fmt(r.area)} × 0,033 = ${fmt(r.qLs, 2)} l/s`, ref: RAIN_REF },
      { title: 'Caños de lluvia', formula: 'N = superficie ÷ superficie máxima por caño, redondeado arriba', values: `100 mm: ${fmt(r.area)} ÷ ${fmt(r.roof.a100)} → ${r.n100} · 150 mm: ${fmt(r.area)} ÷ ${fmt(r.roof.a150)} → ${r.n150}`, ref: RAIN_REF }]; }));
}

/* ─────────── Cambio 166: sin cloaca ─────────── */
export function renderSepticTool(root, back, hook = null) {
  root.innerHTML = `${heading('PLOMERÍA · SIN CLOACA', 'Sin cloaca', 'Cámara séptica, ensayo de infiltración, zanjas o pozo absorbente, y distancias en el terreno.', 'back-plb-septic')}
  <section class="panel"><h2>Cámara séptica</h2><div class="form-grid rf-grid-4"><label>Personas que la usan<input name="persons" type="number" min="1" inputmode="numeric" value="4"></label></div><div id="plb-septic-result"></div>
    <p class="local-note">${esc(SEPTIC.ref)}. Medidas útiles: tabla 2 del ${esc(FREPLATA)} (una sola cámara, 1,20 m de profundidad); por encima de 3.500 l, largo = 3 × ancho.</p></section>
  <section class="panel"><h2>Ensayo de infiltración</h2><p class="muted">Pozos de unos 30 cm de diámetro y 60 cm de profundidad (al menos 6 en el área de las zanjas), con 5 cm de arena en el fondo. Saturar 12 horas manteniendo el agua 20 cm sobre la arena. Después medir cada 30 minutos cuánto baja el agua; se usa la última lectura, cuando las tres últimas difieren 5 mm o menos (${esc(FREPLATA)}).</p>
    <div class="form-grid rf-grid-4">${[1, 2, 3, 4, 5, 6].map(i => `<label>Pozo ${i}: descenso en 30 min <span class="optional">(cm)</span><input data-drop inputmode="decimal"></label>`).join('')}</div><div id="plb-perc-result"></div></section>
  <section class="panel"><h2>Distancias en el terreno</h2><div class="form-grid rf-grid-4"><label>Sistema<select name="system"><option value="trench">Zanjas de infiltración</option><option value="pit">Pozo absorbente</option><option value="septic">Cámara séptica</option></select></label></div>
    <div class="form-grid rf-grid-4">${DISTANCES.map(d => `<label>${esc(d[1])} <span class="optional">(m)</span><input data-dist="${d[0]}" inputmode="decimal"></label>`).join('')}</div><div id="plb-dist-result"></div>
    <p class="local-note">${esc(PIT_RULE)} ${esc(TRENCH_RULES)} Las distancias de zanjas y cámara son las del ${esc(FREPLATA)}, tabla 1. Si el municipio o la autoridad del agua de la provincia fija otras, mandan esas.</p></section>`;
  root.querySelector('#back-plb-septic').onclick = back;
  const v = n => root.querySelector(`[name=${n}]`).value;
  const calc = () => {
    const s = septicTank(v('persons'));
    root.querySelector('#plb-septic-result').innerHTML = s.volume ? verdict('ok', `<b>Cámara séptica de ${fmt(s.volume)} litros</b> (250 l por persona, 1.500 l como mínimo). Medidas útiles: ${fmt(s.dims.length, 1)} m de largo × ${fmt(s.dims.width, 1)} m de ancho × ${fmt(s.dims.depth, 2)} m de profundidad de líquido.`) : '';
    const p = percolation([...root.querySelectorAll('[data-drop]')].map(el => el.value));
    const percOut = root.querySelector('#plb-perc-result');
    if (!p) percOut.innerHTML = '<p class="muted">Cargá el descenso de cada pozo.</p>';
    else {
      const t = trenchLength(p.rate, v('persons'));
      percOut.innerHTML = `<p class="rf-total">Velocidad de infiltración: <b>${fmt(p.rate, 1)} min/cm</b> (pozos: ${p.rates.map(r => fmt(r, 1)).join(' · ')})</p>
        ${p.fast ? verdict('bad', `Infiltra demasiado rápido (menos de ${PERC_LIMITS.min} min/cm): el efluente llega a la napa sin depurarse. ${esc(PERC_LIMITS.ref)}.`) : p.slow ? verdict('bad', `Infiltra demasiado lento (más de ${PERC_LIMITS.max} min/cm): el terreno no sirve para zanjas. ${esc(PERC_LIMITS.ref)}.`) : verdict('ok', `Suelo apto. ${t ? `<b>${fmt(t.total)} m de zanja</b> para ${fmt(num(v('persons')))} personas (${fmt(t.perPerson, 2)} m por persona), en ${t.trenches} ${t.trenches === 1 ? 'zanja' : 'zanjas'} de ${CHAMBER.maxRun} m como máximo.` : ''}`)}`;
    }
    const checks = distanceChecks(Object.fromEntries([...root.querySelectorAll('[data-dist]')].map(el => [el.dataset.dist, el.value])), v('system'));
    root.querySelector('#plb-dist-result').innerHTML = checks.length ? checks.map(c => verdict(c.ok ? 'ok' : 'bad', `${esc(c.label)}: ${fmt(c.value, 1)} m ${c.ok ? '≥' : '<'} ${fmt(c.min, 1)} m. <small>(${esc(c.ref)})</small>`)).join('') : '<p class="muted">Cargá las distancias medidas.</p>';
  };
  restoreDom(root, hook?.prefill);
  live(root, withReport(calc, hook, root, root.querySelector('#plb-septic-result'), () => {
    const st = septicTank(v('persons')), steps = [];
    if (st.volume) steps.push({ title: 'Cámara séptica', formula: 'V = personas × 250 l, con 1.500 l como mínimo', values: `${st.persons} × 250 = ${fmt(st.persons * 250)} l → ${fmt(st.volume)} l`, ref: SEPTIC.ref });
    const p = percolation([...root.querySelectorAll('[data-drop]')].map(el => el.value));
    if (p) { steps.push({ title: 'Velocidad de infiltración', formula: 'min/cm = 30 min ÷ descenso (cm), promedio de los pozos', values: `${p.rates.map(r => fmt(r, 1)).join(' · ')} → ${fmt(p.rate, 1)} min/cm`, ref: FREPLATA });
      const t = trenchLength(p.rate, v('persons')); if (t) steps.push({ title: 'Largo de zanjas', formula: 'L = metros por persona (tabla 3) × personas', values: `${fmt(t.perPerson, 2)} × ${fmt(num(v('persons')))} = ${fmt(t.total)} m`, ref: FREPLATA }); }
    return steps; }));
}

