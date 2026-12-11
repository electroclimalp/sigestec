// Cambios 162–166 (v0.6.32): espacio propio del oficio Plomería (instalaciones sanitarias domiciliarias), armado igual
// que Gas y Refrigeración. Herramientas técnicas con su respaldo (plumbing-norms.js); cálculos en plumbing-calc.js.
// SIGESTEC calcula, revisa y documenta: no hace planos ni trámites ante la prestadora o el municipio.
import {
  NORM_NOTE, NOT_FOR_FILING, FIXTURES, fixture, BUILDING_FACTORS, SIMULTANEITY_REF, VELOCITY, MAX_STATIC_M, MAX_STATIC_REF, PIPES, PIPE_NOTE,
  FITTINGS, FITTINGS_REF, FLOW_REF, HOUSE_RESERVE, RESERVE_BY_FIXTURE_REF, PUMP_TANK, TANK_RULES, TANK_HEIGHT_M, DOTATIONS, DOTATION_REF,
  SLOPES, SLOPE_REF, SELF_CLEANING, COVER, CHAMBER, ACCESS_BOX, VENT_RULE, TRAP_SEAL, DRAIN_DIAMETERS, ROOF_TYPES, RAIN_REF, SEPTIC,
  PERC_LIMITS, TRENCH_RULES, DISTANCES, PIT_RULE, WATER_TEST, DRAIN_TEST, HOT_WATER, BAR_TO_M, FREPLATA
} from './plumbing-norms.js';
import { num, designFlow, sizeWaterRun, reserve, autonomyTank, pressurePump, liftPump, electricHeater, drainRun, rainDownpipes, septicTank, percolation, trenchLength, distanceChecks } from './plumbing-calc.js';
import { renderInstallationList } from './plumbing-installations.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(Number(n) || 0);
const heading = (eyebrow, title, sub, backId) => `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="muted">${sub}</p></div><button class="secondary" id="${backId}">← Plomería</button></div>`;
const verdict = (level, html) => `<div class="rf-verdict ${level === 'ok' ? 'rf-ok' : level === 'bad' ? 'gas-bad' : 'rf-low'}">${html}</div>`;
const opts = (list, value, label = x => x.label) => list.map(x => `<option value="${esc(x.id)}" ${String(x.id) === String(value) ? 'selected' : ''}>${esc(label(x))}</option>`).join('');
// Los avisos se atan a los paneles de la herramienta (no a root, que sigue vivo al cambiar de pantalla).
const live = (root, calc) => { root.querySelectorAll('section.panel').forEach(el => { el.addEventListener('input', calc); el.addEventListener('change', calc); }); calc(); };
const WATER_FX = FIXTURES.filter(f => f.id !== 'heater');
/** Grilla de cantidades por artefacto. */
const countsGrid = (prefix, counts = {}, list = WATER_FX) => `<div class="form-grid rf-grid-4 plb-counts">${list.map(f => `<label>${esc(f.label)}<input type="number" min="0" step="1" inputmode="numeric" data-${prefix}="${f.id}" value="${esc(counts[f.id] ?? '')}"></label>`).join('')}</div>`;
const readCounts = (scope, prefix) => Object.fromEntries([...scope.querySelectorAll(`[data-${prefix}]`)].map(el => [el.dataset[prefix], el.value]).filter(([, v]) => num(v) > 0));
const fittingsBlock = (fits = {}, attr = 'data-fit') => `<details class="gas-fittings"><summary>Accesorios (${FITTINGS.reduce((a, f) => a + num(fits[f.id]), 0)})</summary><div class="form-grid rf-grid-4">${FITTINGS.map(f => `<label>${esc(f.label)} <span class="optional">(Ks ${fmt(f.ks, 2)})</span><input ${attr}="${f.id}" type="number" min="0" inputmode="numeric" value="${esc(fits[f.id] || '')}"></label>`).join('')}</div></details>`;

export function renderPlumbingRoot(root, back = () => {}) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">OPERACIONES TÉCNICAS</p><h1>Plomería</h1><p class="muted">Instalaciones sanitarias domiciliarias: agua fría y caliente, tanques y bombas, desagües cloacales y pluviales, y tratamiento cuando no hay cloaca.</p></div></div>
  <section class="module-grid">
    <button class="module-card" id="open-plb-reserve"><span class="module-icon">▥</span><strong>Reserva y tanque</strong><small>Litros de reserva según la norma, tanque comercial, tanque de bombeo y días de autonomía.</small></button>
    <button class="module-card" id="open-plb-water"><span class="module-icon">⌀</span><strong>Diámetros y presión del agua</strong><small>Caudal con simultaneidad, diámetro de cada tramo y presión que llega al último artefacto.</small></button>
    <button class="module-card" id="open-plb-pump"><span class="module-icon">⟳</span><strong>Bomba</strong><small>Caudal y altura de una presurizadora o de una elevadora para elegirla en la curva del fabricante.</small></button>
    <button class="module-card" id="open-plb-hot"><span class="module-icon">♨</span><strong>Agua caliente eléctrica</strong><small>Litros de termotanque eléctrico, energía y tiempo de recuperación.</small></button>
    <button class="module-card" id="open-plb-drain"><span class="module-icon">↘</span><strong>Desagües y pendientes</strong><small>Diámetro por artefacto, pendiente, profundidad, velocidad y cámaras.</small></button>
    <button class="module-card" id="open-plb-rain"><span class="module-icon">☂</span><strong>Pluviales</strong><small>Caños de lluvia según la superficie y el tipo de techo.</small></button>
    <button class="module-card" id="open-plb-septic"><span class="module-icon">◒</span><strong>Sin cloaca</strong><small>Cámara séptica, ensayo de infiltración, zanjas, pozo absorbente y distancias.</small></button>
    <button class="module-card" id="open-plb-installations"><span class="module-icon">☑</span><strong>Instalaciones y planillas</strong><small>Prueba hidráulica, puesta en marcha, mantenimiento y reparación, con constancia e historial.</small></button>
    <button class="module-card" id="open-plb-norm"><span class="module-icon">§</span><strong>Datos de la norma</strong><small>Reservas, diámetros, pendientes, cámaras, ventilaciones y pruebas, con su respaldo.</small></button>
  </section>
  <p class="local-note">${esc(NORM_NOTE)} ${esc(NOT_FOR_FILING)} Calefones y termotanques a gas están en Gas. Trabajos y presupuestos de Plomería están en Gestión documental. Instrumentos de medición, en el inicio.</p>`;
  const self = () => renderPlumbingRoot(root, back);
  const go = { reserve: renderReserveTool, water: renderWaterTool, pump: renderPumpTool, hot: renderHotWaterTool, drain: renderDrainTool, rain: renderRainTool, septic: renderSepticTool, installations: renderInstallationList, norm: renderNormSheet };
  Object.entries(go).forEach(([k, fn]) => { root.querySelector(`#open-plb-${k}`).onclick = () => fn(root, self); });
}

/* ─────────── Cambio 163: reserva y tanque ─────────── */
export function renderReserveTool(root, back) {
  root.innerHTML = `${heading('PLOMERÍA · RESERVA', 'Reserva y tanque', 'La reserva total diaria que pide la norma y el tanque comercial que alcanza.', 'back-plb-reserve')}
  <section class="panel"><div class="form-grid rf-grid-4">
    <label>Edificio<select name="kind"><option value="house">Vivienda unifamiliar</option><option value="other">Edificio no residencial (por artefactos)</option></select></label>
    <label>Provisión<select name="pumped"><option value="">Directa (tanque alimentado por la red)</option><option value="1">Con bombeo (cisterna o tanque de bombeo)</option></select></label>
    <label>Personas <span class="optional">(para la autonomía)</span><input name="persons" type="number" min="0" inputmode="numeric" value="4"></label>
    <label>Consumo por habitante<select name="dotation">${opts(DOTATIONS, 'town')}</select></label>
    <label>Días sin agua que tiene que cubrir <span class="optional">(opcional)</span><input name="days" inputmode="decimal" placeholder="Ej. 1"></label></div>
    <div id="plb-res-fx" hidden><h2>Artefactos</h2><p class="muted">Cada baño o inodoro cuenta como uno.</p>${countsGrid('rfx', {}, FIXTURES.filter(f => f.resDirect > 0))}</div></section>
  <section class="panel"><h2>Resultado</h2><div id="plb-res-result"></div>
  <p class="local-note">${esc(HOUSE_RESERVE.ref)}. ${esc(RESERVE_BY_FIXTURE_REF)}. ${esc(PUMP_TANK.ref)}. Consumo por habitante: ${esc(DOTATION_REF)}. Medidas de tanque: las comerciales habituales.</p></section>`;
  root.querySelector('#back-plb-reserve').onclick = back;
  const out = root.querySelector('#plb-res-result'), v = n => root.querySelector(`[name=${n}]`).value;
  const calc = () => {
    const kind = v('kind'); root.querySelector('#plb-res-fx').hidden = kind !== 'other';
    const dot = DOTATIONS.find(d => d.id === v('dotation'))?.l || 0;
    const r = reserve({ kind, pumped: !!v('pumped'), counts: readCounts(root, 'rfx'), persons: v('persons'), dotation: dot });
    if (!r.total) { out.innerHTML = '<p class="muted">Cargá los artefactos del edificio.</p>'; return; }
    const auto = num(v('days')) > 0 ? autonomyTank(v('persons'), dot, v('days')) : null;
    out.innerHTML = `${verdict('ok', `<b>Reserva total diaria: ${fmt(r.total)} litros.</b> ${r.tank ? `Alcanza un tanque de <b>${fmt(r.tank)} l</b>.` : 'Hacen falta varios tanques.'}${r.split ? ' Con 4.000 l o más, el tanque va dividido en dos o más secciones (Guía ERAS 2.11).' : ''}`)}
      ${r.pumpTank ? verdict('ok', `Tanque de bombeo o cisterna: entre <b>${fmt(r.pumpTank.min)} y ${fmt(r.pumpTank.max)} litros</b> (1/5 a 1/3 de la reserva).`) : ''}
      ${r.daily ? `<p class="rf-total">Consumo estimado: ${fmt(r.daily)} l por día · el tanque cubre ≈ ${fmt(r.autonomyDays, 1)} ${r.autonomyDays === 1 ? 'día' : 'días'} sin agua de la red.</p>` : ''}
      ${auto ? verdict(auto.tank ? 'ok' : 'warn', `Para cubrir ${fmt(num(v('days')), 1)} ${num(v('days')) === 1 ? 'día' : 'días'} sin agua: <b>${fmt(auto.liters)} litros</b>${auto.tank ? ` · tanque de ${fmt(auto.tank)} l` : ' · más de un tanque'}${auto.split ? ', dividido en secciones' : ''}.`) : ''}
      ${verdict('warn', `Base del tanque a ${fmt(TANK_HEIGHT_M, 2)} m como mínimo sobre la salida de la ducha (IPV Mendoza). Para saber con qué presión llega el agua, usá «Diámetros y presión del agua».`)}`;
  };
  live(root, calc);
}

/* ─────────── Cambio 164: diámetros y presión del agua ─────────── */
const newSeg = n => ({ name: n === 1 ? 'Bajada del tanque' : `Tramo ${n}`, length: '', rise: '', fittings: {}, counts: {}, pipe: '' });
export function renderWaterTool(root, back) {
  const st = { source: 'tank', head: '', building: 'house', last: 'shower', segs: [newSeg(1)] };
  root.innerHTML = `${heading('PLOMERÍA · AGUA', 'Diámetros y presión del agua', 'Cargá los tramos desde el tanque, la red o la bomba hasta el artefacto más desfavorable (el más alto o el más lejos).', 'back-plb-water')}
  <section class="panel"><div class="form-grid rf-grid-4">
    <label>Alimentación<select name="source"><option value="tank">Tanque elevado (por gravedad)</option><option value="pressure">Red o bomba (con presión)</option></select></label>
    <label id="plb-head-label">Altura del fondo del tanque sobre el último artefacto <span class="optional">(m)</span><input name="head" inputmode="decimal"></label>
    <label>Tipo de edificio<select name="building">${opts(BUILDING_FACTORS, 'house', b => `${b.label} (a = ${b.a})`)}</select></label>
    <label>Artefacto al final del recorrido<select name="last">${opts(FIXTURES, 'shower', f => `${f.label} (mín. ${fmt(f.pMin, 2)} bar)`)}</select></label></div>
    <div class="section-title"><div><h2>Tramos</h2><p class="muted">En orden, desde la fuente. En cada tramo, los artefactos que alimenta (los de ese tramo y todos los que siguen). Desnivel: metros que sube el tramo (negativo si baja).</p></div><button class="primary" id="add-plb-seg">＋ Agregar tramo</button></div>
    <div id="plb-segs"></div></section>
  <section class="panel"><h2>Resultado</h2><div id="plb-water-result"></div>
  <p class="local-note">${esc(SIMULTANEITY_REF)}. ${esc(FLOW_REF)}. Diámetro: el más chico que deja la velocidad en ${VELOCITY.max} m/s o menos; si la presión no alcanza, se agranda el tramo que más pierde sin bajar de ${VELOCITY.min} m/s (${esc(VELOCITY.ref)}). Pérdidas: Hazen-Williams y ${esc(FITTINGS_REF)}. ${esc(PIPE_NOTE)} ${esc(MAX_STATIC_REF)}.</p></section>`;
  root.querySelector('#back-plb-water').onclick = back;
  const host = root.querySelector('#plb-segs'), out = root.querySelector('#plb-water-result');
  const calc = () => {
    if (!num(st.head) && st.source === 'tank') { out.innerHTML = '<p class="muted">Cargá la altura del tanque sobre el último artefacto.</p>'; return; }
    if (!st.segs.some(s => Object.values(s.counts).some(c => num(c) > 0))) { out.innerHTML = '<p class="muted">Cargá en cada tramo los artefactos que alimenta.</p>'; return; }
    const headM = st.source === 'tank' ? num(st.head) : num(st.head) * BAR_TO_M;
    const r = sizeWaterRun({ headM, segs: st.segs, last: st.last, buildingId: st.building });
    out.innerHTML = `<table class="rf-table"><thead><tr><th>Tramo</th><th class="num">Artefactos</th><th class="num">Caudal de cálculo</th><th>Caño</th><th class="num">Velocidad</th><th class="num">Pérdida</th></tr></thead><tbody>${r.rows.map(x => `<tr><td><b>${esc(x.name || 'Tramo')}</b><br><small class="muted">${fmt(num(x.length), 1)} m${num(x.rise) ? ` · desnivel ${fmt(num(x.rise), 2)} m` : ''}</small></td><td class="num">${x.flow.n}<br><small class="muted">Kc ${fmt(x.flow.kc, 3)}</small></td><td class="num">${fmt(x.flow.qc, 2)} l/s<br><small class="muted">${fmt(x.flow.qc * 60, 1)} l/min</small></td><td><b>${esc(x.pipe.label)}</b></td><td class="num">${fmt(x.loss.v, 2)} m/s</td><td class="num">${fmt(x.loss.total, 2)} m</td></tr>`).join('')}</tbody></table>
      <p class="rf-total">Presión que llega a ${esc(r.last.label.toLocaleLowerCase('es'))}: <b>${fmt(r.residualM, 2)} m c.a. (${fmt(r.residualBar, 2)} bar)</b> · la guía pide ${fmt(r.needBar, 2)} bar (${fmt(r.needM, 1)} m c.a.)</p>
      ${r.ok ? verdict('ok', 'La presión alcanza con estos diámetros.') : !r.positive ? verdict('bad', '<b>El agua no llega:</b> las pérdidas superan la altura disponible. Subí el tanque, achicá el recorrido o poné una presurizadora (herramienta «Bomba»).') : verdict('warn', `${r.staticShort ? `Con ${fmt(r.staticM, 2)} m de altura no se puede llegar a ${fmt(r.needBar, 2)} bar ni sin pérdidas: es lo normal en una vivienda con tanque. El agua llega, con menos presión que la que pide la guía. Si el cliente quiere más, presurizadora (herramienta «Bomba»).` : 'Con estos diámetros no llega a la presión mínima. Agrandá algún tramo, achicá el recorrido o poné una presurizadora.'}`)}
      ${r.overStatic ? verdict('bad', `La presión estática pasa de ${MAX_STATIC_M} m c.a.: hace falta reductora de presión o tanque intermedio (${esc(MAX_STATIC_REF)}).`) : ''}`;
  };
  const draw = () => {
    host.innerHTML = st.segs.map((s, i) => `<article class="cooling-room" data-seg="${i}"><div class="form-grid rf-grid-4">
      <label>Nombre<input data-f="name" maxlength="60" value="${esc(s.name)}"></label><label>Longitud <span class="optional">(m)</span><input data-f="length" inputmode="decimal" value="${esc(s.length)}"></label>
      <label>Desnivel <span class="optional">(m)</span><input data-f="rise" inputmode="decimal" value="${esc(s.rise)}"></label>
      <label>Caño <span class="optional">(si ya está elegido)</span><select data-f="pipe"><option value="">Que lo calcule</option>${PIPES.map(p => `<option value="${p.od}" ${String(p.od) === String(s.pipe) ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label></div>
      <p class="muted plb-sub">Artefactos que alimenta</p>${countsGrid(`c${i}`, s.counts)}${fittingsBlock(s.fittings)}
      ${i > 0 ? `<div class="cooling-room-foot"><span></span><button type="button" class="text-button danger" data-remove-seg="${i}">Quitar tramo</button></div>` : ''}</article>`).join('');
    host.querySelectorAll('[data-seg]').forEach(card => {
      const i = Number(card.dataset.seg), s = st.segs[i];
      card.querySelectorAll('[data-f]').forEach(el => el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => { s[el.dataset.f] = el.value; calc(); }));
      card.querySelectorAll(`[data-c${i}]`).forEach(el => el.addEventListener('input', () => { s.counts[el.getAttribute(`data-c${i}`)] = el.value; calc(); }));
      card.querySelectorAll('[data-fit]').forEach(el => el.addEventListener('input', () => { s.fittings[el.dataset.fit] = el.value; calc(); }));
    });
    host.querySelectorAll('[data-remove-seg]').forEach(b => b.onclick = () => { st.segs.splice(Number(b.dataset.removeSeg), 1); draw(); });
    calc();
  };
  root.querySelector('[name=source]').onchange = e => { st.source = e.target.value; root.querySelector('#plb-head-label').firstChild.textContent = st.source === 'tank' ? 'Altura del fondo del tanque sobre el último artefacto ' : 'Presión disponible al inicio, medida a la altura del último artefacto '; root.querySelector('#plb-head-label .optional').textContent = st.source === 'tank' ? '(m)' : '(bar)'; calc(); };
  root.querySelector('[name=head]').oninput = e => { st.head = e.target.value; calc(); };
  root.querySelector('[name=building]').onchange = e => { st.building = e.target.value; calc(); };
  root.querySelector('[name=last]').onchange = e => { st.last = e.target.value; calc(); };
  root.querySelector('#add-plb-seg').onclick = () => { st.segs.push(newSeg(st.segs.length + 1)); draw(); };
  draw();
}

/* ─────────── Cambio 163: bombas ─────────── */
export function renderPumpTool(root, back) {
  root.innerHTML = `${heading('PLOMERÍA · BOMBA', 'Bomba', 'Lo que tiene que dar la bomba. Con el caudal y la altura se elige el modelo en la curva del fabricante.', 'back-plb-pump')}
  <section class="panel"><div class="form-grid rf-grid-4"><label>Tipo<select name="type"><option value="press">Presurizadora (más presión en los artefactos)</option><option value="lift">Elevadora (de cisterna a tanque)</option></select></label></div>
    <div id="plb-pump-press"><div class="form-grid rf-grid-4">
      <label>Tipo de edificio<select name="building">${opts(BUILDING_FACTORS, 'house', b => `${b.label} (a = ${b.a})`)}</select></label>
      <label>Artefacto más exigente<select name="most">${opts(FIXTURES, 'shower', f => `${f.label} (mín. ${fmt(f.pMin, 2)} bar)`)}</select></label>
      <label>Altura que ya hay <span class="optional">(m: tanque sobre ese artefacto; negativo si está más alto)</span><input name="staticM" inputmode="decimal" value="2.5"></label>
      <label>Longitud del recorrido <span class="optional">(m)</span><input name="length" inputmode="decimal" value="10"></label>
      <label>Caño principal<select name="pipe">${PIPES.map(p => `<option value="${p.od}" ${p.od === 25 ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label></div>
      <p class="muted plb-sub">Artefactos que atiende la bomba</p>${countsGrid('pfx', { shower: 1, basin: 1, wc: 1, kitchen: 1 })}${fittingsBlock({ elbow90: 4, valve: 1 }, 'data-pfit')}</div>
    <div id="plb-pump-lift" hidden><div class="form-grid rf-grid-4">
      <label>Volumen a llenar <span class="optional">(l)</span><input name="volume" inputmode="decimal" value="1000"></label>
      <label>En cuánto tiempo <span class="optional">(horas)</span><input name="hours" inputmode="decimal" value="1"></label>
      <label>Desnivel de la cisterna a la entrada del tanque <span class="optional">(m)</span><input name="lift" inputmode="decimal" value="6"></label>
      <label>Longitud de la impulsión <span class="optional">(m)</span><input name="liftLength" inputmode="decimal" value="10"></label>
      <label>Caño de impulsión<select name="liftPipe">${PIPES.map(p => `<option value="${p.od}" ${p.od === 25 ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label></div>${fittingsBlock({ elbow90: 3, valve: 1 }, 'data-lfit')}</div></section>
  <section class="panel"><h2>Resultado</h2><div id="plb-pump-result"></div><p class="local-note">Caudal con simultaneidad (${esc(SIMULTANEITY_REF)}); presión mínima del artefacto (${esc(FLOW_REF)}); pérdidas con Hazen-Williams y ${esc(FITTINGS_REF)}. ${esc(MAX_STATIC_REF)}. La conexión eléctrica de la bomba va en Electricidad.</p></section>`;
  root.querySelector('#back-plb-pump').onclick = back;
  const out = root.querySelector('#plb-pump-result'), v = n => root.querySelector(`[name=${n}]`).value;
  const fits = attr => Object.fromEntries([...root.querySelectorAll(`[${attr}]`)].map(el => [el.getAttribute(attr), el.value]));
  const calc = () => {
    const lift = v('type') === 'lift';
    root.querySelector('#plb-pump-press').hidden = lift; root.querySelector('#plb-pump-lift').hidden = !lift;
    if (lift) {
      const r = liftPump({ volume: v('volume'), hours: v('hours'), lift: v('lift'), length: v('liftLength'), pipe: v('liftPipe'), fittings: fits('data-lfit') });
      out.innerHTML = r.qLs ? `${verdict('ok', `<b>Caudal: ${fmt(r.lpm, 1)} l/min (${fmt(r.m3h, 2)} m³/h)</b> · <b>altura manométrica: ${fmt(r.headM, 1)} m c.a.</b> (${fmt(num(v('lift')), 1)} m de desnivel + ${fmt(r.loss.total, 2)} m de pérdidas).`)}${r.fast ? verdict('warn', `En la impulsión el agua va a ${fmt(r.v, 2)} m/s, más de ${VELOCITY.max} m/s: agrandá el caño o alargá el tiempo de llenado.`) : ''}` : '<p class="muted">Cargá el volumen y el tiempo.</p>';
      return;
    }
    const r = pressurePump({ counts: readCounts(root, 'pfx'), buildingId: v('building'), most: v('most'), staticM: v('staticM'), length: v('length'), pipe: v('pipe'), fittings: fits('data-pfit') });
    if (!r.flow.n) { out.innerHTML = '<p class="muted">Cargá los artefactos que atiende la bomba.</p>'; return; }
    out.innerHTML = `${verdict(r.needed ? 'ok' : 'warn', r.needed ? `<b>Caudal: ${fmt(r.lpm, 1)} l/min (${fmt(r.m3h, 2)} m³/h)</b> · <b>altura manométrica: ${fmt(r.headM, 1)} m c.a. (${fmt(r.headBar, 2)} bar)</b>. Es la presión mínima de ${esc(fixture(v('most')).label.toLocaleLowerCase('es'))} (${fmt(r.needM, 1)} m) + ${fmt(r.loss.total, 2)} m de pérdidas − ${fmt(num(v('staticM')), 1)} m que ya da el tanque.` : `Con ${fmt(num(v('staticM')), 1)} m de altura ya se cubre la presión mínima y las pérdidas: la presurizadora no hace falta para cumplir la guía.`)}
      ${r.loss.v > VELOCITY.max ? verdict('warn', `En el caño principal el agua va a ${fmt(r.loss.v, 2)} m/s, más de ${VELOCITY.max} m/s: agrandalo.`) : ''}
      <p class="muted">Caudal de cálculo: ${r.flow.n} artefactos, Σ ${fmt(r.flow.sum, 2)} l/s × Kc ${fmt(r.flow.kc, 3)} × a ${r.flow.a} = ${fmt(r.flow.qc, 2)} l/s.</p>`;
  };
  live(root, calc);
}

/* ─────────── Cambio 164: agua caliente eléctrica ─────────── */
export function renderHotWaterTool(root, back) {
  const H = HOT_WATER;
  root.innerHTML = `${heading('PLOMERÍA · AGUA CALIENTE', 'Agua caliente eléctrica', 'Termotanque eléctrico: litros, energía y tiempo de recuperación. Los calefones y termotanques a gas están en Gas.', 'back-plb-hot')}
  <section class="panel"><div class="form-grid rf-grid-4">
    <label>Personas<input name="persons" type="number" min="1" inputmode="numeric" value="4"></label>
    <label>Duchas por persona en la hora pico<input name="showers" inputmode="decimal" value="1"></label>
    <label>Caudal de la ducha <span class="optional">(l/min)</span><input name="lpm" inputmode="decimal" value="${H.showerLpm}"></label>
    <label>Duración de la ducha <span class="optional">(min)</span><input name="minutes" inputmode="decimal" value="${H.showerMin}"></label>
    <label>Temperatura de uso <span class="optional">(°C)</span><input name="useT" inputmode="decimal" value="${H.useTemp}"></label>
    <label>Temperatura del agua fría <span class="optional">(°C)</span><input name="coldT" inputmode="decimal" value="${H.coldTemp}"></label>
    <label>Temperatura del termotanque <span class="optional">(°C)</span><input name="storeT" inputmode="decimal" value="${H.storeTemp}"></label>
    <label>Otros consumos en la hora pico <span class="optional">(l a la temperatura de uso)</span><input name="otherL" inputmode="decimal" value="0"></label>
    <label>Potencia de la resistencia <span class="optional">(kW)</span><input name="kw" inputmode="decimal" value="1.5"></label></div></section>
  <section class="panel"><h2>Resultado</h2><div id="plb-hot-result"></div><p class="local-note">${esc(H.practice)} Agua a la temperatura del termotanque = mezcla × (uso − fría) ÷ (termotanque − fría). Energía: 1 kWh calienta 860 litros 1 °C (sin contar pérdidas del tanque). ${esc(H.legionella)} Medidas de termotanques: las comerciales habituales. La conexión eléctrica va en Electricidad.</p></section>`;
  root.querySelector('#back-plb-hot').onclick = back;
  const out = root.querySelector('#plb-hot-result'), v = n => root.querySelector(`[name=${n}]`).value;
  const calc = () => {
    const r = electricHeater({ persons: v('persons'), showersPerPerson: v('showers'), lpm: v('lpm'), minutes: v('minutes'), useT: v('useT'), coldT: v('coldT'), storeT: v('storeT'), otherL: v('otherL'), kw: v('kw') });
    out.innerHTML = `${verdict('ok', `<b>Hacen falta ${fmt(r.stored)} litros a ${fmt(num(v('storeT')))} °C</b> para ${fmt(r.mix)} l de mezcla a ${fmt(num(v('useT')))} °C (${fmt(r.showers, 1)} duchas). ${r.size ? `Termotanque eléctrico de <b>${r.size} l</b>.` : 'Más de un termotanque o uno de mayor capacidad.'}`)}
      <p class="rf-total">Calentar ${r.size || r.stored} l desde ${fmt(num(v('coldT')))} °C: ${fmt(r.kwh, 1)} kWh · con ${fmt(num(v('kw')), 1)} kW tarda ≈ ${fmt(r.hours, 1)} h</p>
      ${r.lowStore ? verdict('warn', H.legionella) : ''}`;
  };
  live(root, calc);
}

/* ─────────── Cambio 165: desagües y pendientes ─────────── */
export function renderDrainTool(root, back) {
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
  live(root, calc);
}

/* ─────────── Cambio 165: pluviales ─────────── */
export function renderRainTool(root, back) {
  root.innerHTML = `${heading('PLOMERÍA · PLUVIALES', 'Pluviales', 'Cuántos caños de lluvia hacen falta según la superficie de techo que desagua en ellos.', 'back-plb-rain')}
  <section class="panel"><div class="form-grid rf-grid-4"><label>Superficie de techo <span class="optional">(m², en planta)</span><input name="area" inputmode="decimal" value="100"></label><label>Tipo<select name="roof">${opts(ROOF_TYPES, 'pitched')}</select></label></div></section>
  <section class="panel"><h2>Resultado</h2><div id="plb-rain-result"></div><p class="local-note">${esc(RAIN_REF)}.</p></section>`;
  root.querySelector('#back-plb-rain').onclick = back;
  const out = root.querySelector('#plb-rain-result'), v = n => root.querySelector(`[name=${n}]`).value;
  const calc = () => {
    const r = rainDownpipes(v('area'), v('roof'));
    out.innerHTML = r.area ? `${verdict('ok', `<b>${r.n100} ${r.n100 === 1 ? 'caño' : 'caños'} de lluvia de 100 mm</b> (hasta ${fmt(r.roof.a100)} m² cada uno) o <b>${r.n150} de 150 mm</b> (hasta ${fmt(r.roof.a150)} m²).`)}<p class="muted">Caudal de cálculo: ${fmt(r.qLs, 2)} l/s.</p>` : '<p class="muted">Cargá la superficie.</p>';
  };
  live(root, calc);
}

/* ─────────── Cambio 166: sin cloaca ─────────── */
export function renderSepticTool(root, back) {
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
  live(root, calc);
}

/* ─────────── Datos de la norma ─────────── */
export function renderNormSheet(root, back) {
  root.innerHTML = `${heading('PLOMERÍA · NORMA', 'Datos de la norma', esc(NORM_NOTE), 'back-plb-norm')}
  <section class="panel"><h2>Pruebas hidráulicas</h2><p>${esc(WATER_TEST.text)}</p><p class="muted">${esc(WATER_TEST.ref)}</p><p>${esc(DRAIN_TEST.text)}</p><p class="muted">${esc(DRAIN_TEST.ref)}</p></section>
  <section class="panel"><h2>Reserva y tanques</h2><ul class="rf-causes"><li>Vivienda unifamiliar: ${fmt(HOUSE_RESERVE.direct)} l con provisión directa y ${fmt(HOUSE_RESERVE.pumped)} l con bombeo (${esc(HOUSE_RESERVE.ref)}).</li><li>Edificios no residenciales, por artefacto (directa / con bombeo): ${FIXTURES.filter(f => f.resDirect).map(f => `${esc(f.label.toLocaleLowerCase('es'))} ${f.resDirect} / ${f.resPump} l`).join('; ')} (OSN).</li><li>Tanque de bombeo entre 1/5 y 1/3 de la reserva total diaria (${esc(PUMP_TANK.ref)}).</li>${TANK_RULES.map(([t, ref]) => `<li>${esc(t)} <small class="muted">(${esc(ref)})</small></li>`).join('')}</ul></section>
  <section class="panel"><h2>Agua</h2><table class="rf-table"><thead><tr><th>Artefacto</th><th class="num">Caudal</th><th class="num">Presión mínima</th></tr></thead><tbody>${FIXTURES.map(f => `<tr><td>${esc(f.label)}</td><td class="num">${fmt(f.q, 2)} l/s</td><td class="num">${fmt(f.pMin, 2)} bar</td></tr>`).join('')}</tbody></table>
    <ul class="rf-causes"><li>${esc(SIMULTANEITY_REF)}; a = ${BUILDING_FACTORS.map(b => `${b.a} ${b.label.toLocaleLowerCase('es')}`).join('; ')}.</li><li>Velocidad: ${esc(VELOCITY.ref)}.</li><li>${esc(MAX_STATIC_REF)}.</li><li>Conexión domiciliaria de 0,019 m como mínimo (Guía ERAS 2.7).</li><li>Colector del tanque: con dos bajadas, la suma de sus secciones; con tres o más, la mayor más el 50 % de la suma de las otras (OSN).</li></ul></section>
  <section class="panel"><h2>Desagües</h2><ul class="rf-causes">${DRAIN_DIAMETERS.map(([a, d, ref]) => `<li>${esc(a)}: ${esc(d)} <small class="muted">(${esc(ref)})</small></li>`).join('')}<li>Pendiente del desagüe primario: 110 mm entre 1:20 y 1:60; 160 mm entre 1:20 y 1:100 (${esc(SLOPE_REF)}).</li><li>Autolimpieza: 0,60 m/s a sección llena (${esc(SELF_CLEANING.ref)}).</li><li>Tapada mínima ${String(COVER.plastic).replace('.', ',')} m; ${String(COVER.castIron).replace('.', ',')} m en hierro fundido (${esc(COVER.ref)}).</li><li>Cámaras de inspección: la primera a ${CHAMBER.fromLine} m o menos de la línea municipal, tramos de ${CHAMBER.maxRun} m como máximo, ${CHAMBER.shallow.size} hasta 1,20 m de profundidad y ${CHAMBER.deep.size} más hondas (${esc(CHAMBER.ref)}).</li><li>${esc(ACCESS_BOX)}</li><li>${esc(VENT_RULE)}</li><li>${esc(TRAP_SEAL)}</li></ul></section>
  <section class="panel"><h2>Pluviales y sin cloaca</h2><ul class="rf-causes"><li>${ROOF_TYPES.map(r => `${esc(r.label)}: ${r.a100} m² por caño de 100 mm y ${r.a150} m² por caño de 150 mm`).join('; ')} (${esc(RAIN_REF)}).</li><li>Cámara séptica: ${esc(SEPTIC.ref)}.</li><li>${esc(PIT_RULE)}</li><li>${esc(TRENCH_RULES)} (${esc(FREPLATA)})</li></ul></section>
  <section class="panel"><h2>Qué norma rige</h2><p>La base técnica de todo el país son las «Normas y gráficos de instalaciones sanitarias domiciliarias e industriales» de Obras Sanitarias de la Nación (Res. OSN 67.017/1981) y su actualización, la guía del ERAS que publicó la Dirección Nacional de Agua Potable y Saneamiento. Cada prestadora provincial o cooperativa las adopta o las adapta: si la del lugar pide otra cosa, manda lo que pida. Los materiales llevan sello IRAM: termofusión IRAM 13470, 13471 y 13473; desagües de polipropileno IRAM 13476.</p></section>`;
  root.querySelector('#back-plb-norm').onclick = back;
}
export { designFlow };
