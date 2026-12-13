// Cambio 177 (v0.6.38): pantallas de los cálculos nuevos de la Calculadora de Electricidad.
// Motor y fuentes en electric-calc-extra.js. Misma pantalla común (calculator-core.js): modo clase, historial, Compartir y PDF.
import { esc, nf, opt, live, kpis, calcScreen } from './calculator-core.js';
import {
  SECTIONS, BREAKERS, SYSTEMS, INSTALLATIONS, CURVES, CURVES_REF, INSULATION, CONDUITS, CONDUIT_SECTIONS, CABLE_AREAS, GRADES,
  powerCurrent, ohm, protection, protectiveConductor, rcdEarth, insulation, conduitFill, electrificationGrade, powerFactor, motor, energy
} from './electric-calc-extra.js';
import { installationDefaults } from './electric-calc.js';

const screen = (root, back, ctx, calcId, o) => calcScreen(root, back, { tradeId: 'electricity', tradeLabel: 'ELECTRICIDAD', calcId, ...o, ...(ctx || {}) });
const v = form => Object.fromEntries(new FormData(form).entries());
const n = (name, label, attrs = '') => `<label>${label}<input name="${name}" type="number" step="any" inputmode="decimal" ${attrs}></label>`;
const radios = (name, aria, items, sel) => `<div class="ec-mode" role="radiogroup" aria-label="${esc(aria)}">${items.map(([val, lab]) => `<label><input type="radio" name="${name}" value="${esc(val)}"${val === sel ? ' checked' : ''}> ${esc(lab)}</label>`).join('')}</div>`;
const systemSelect = (sel = 'mono', withDc = true) => `<label>Tipo de corriente<select name="system">${Object.entries(SYSTEMS).filter(([k]) => withDc || k !== 'dc').map(([k, s]) => opt(k, s.label, sel)).join('')}</select></label>`;
const fail = (out, report, r) => { out.innerHTML = `<p class="rf-verdict rf-none">${esc(r.error)}</p>`; report(); };
// Al cambiar el tipo de corriente se pone la tensión típica (como en la caída de tensión).
function voltageFollowsSystem(form) { let last = form.elements.system.value; return () => { const s = form.elements.system.value; if (s !== last) { form.elements.voltage.value = SYSTEMS[s].voltage; last = s; } }; }

/* ─── Potencia y corriente ─── */
export function renderPowerCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'power', {
    title: 'Potencia y corriente', intro: 'Pasá de watts a amperes, o al revés, en monofásica, trifásica o continua. Te da también la potencia aparente y la reactiva.',
    body: `<div class="form-grid rf-grid-4">${systemSelect('mono')}${n('voltage', 'Tensión (V)', 'min="1" value="220"')}
      <label>Dato que tenés<select name="given">${opt('power', 'Potencia activa (W)', 'power')}${opt('current', 'Corriente (A)', 'power')}${opt('apparent', 'Potencia aparente (VA)', 'power')}</select></label>
      ${n('value', 'Valor', 'min="0" placeholder="Ej. 2200"')}<label data-ac>Factor de potencia (cos φ)<input name="cosphi" type="number" min="0.1" max="1" step="0.01" value="1" inputmode="decimal"></label></div>`,
    help: '<p>En trifásica la tensión es la de línea (380 V). Una carga resistiva (estufa, termotanque, lámpara incandescente) tiene cos φ = 1; motores y equipos con bobinado, menos.</p>'
  });
  const follow = voltageFollowsSystem(form);
  const draw = () => {
    follow(); const x = v(form); form.querySelectorAll('[data-ac]').forEach(e => { e.hidden = x.system === 'dc'; });
    const r = powerCurrent(x); if (r.error) return fail(out, report, r);
    out.innerHTML = `<p class="rf-verdict rf-ok">${x.given === 'current' ? `${nf(r.I)} A a ${nf(r.U)} V son <b>${nf(r.P, 0)} W</b>` : `${nf(x.given === 'apparent' ? r.S : r.P, 0)} ${x.given === 'apparent' ? 'VA' : 'W'} a ${nf(r.U)} V toman <b>${nf(r.I)} A</b>`}.</p>` + kpis([
      ['Corriente', `${nf(r.I)} A`, SYSTEMS[r.system].label], ['Potencia activa', `${nf(r.P, 0)} W`, ''], ...(r.system === 'dc' ? [] : [['Potencia aparente', `${nf(r.S, 0)} VA`, ''], ['Potencia reactiva', `${nf(r.Q, 0)} var`, `cos φ = ${nf(r.cosphi)}`]])]);
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── Ley de Ohm ─── */
export function renderOhmCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'ohm', {
    title: 'Ley de Ohm', intro: 'Cargá dos datos cualesquiera y te da el tercero y la potencia.',
    body: `<div class="form-grid rf-grid-4">${n('voltage', 'Tensión U (V)', 'placeholder="Ej. 220"')}${n('current', 'Corriente I (A)', 'min="0"')}${n('resistance', 'Resistencia R (Ω)', 'min="0"')}</div>`,
    help: '<p>Para calcular uno, dejalo vacío. Sirve para resistencias (calefactores, resistencias de termotanque, bobinas medidas con el téster) y para explicar la relación entre los tres.</p>'
  });
  const draw = () => {
    const r = ohm(v(form)); if (r.error) return fail(out, report, r);
    out.innerHTML = `<p class="rf-verdict rf-ok">U = <b>${nf(r.U)} V</b> · I = <b>${nf(r.I, 3)} A</b> · R = <b>${nf(r.R, 3)} Ω</b></p>` + kpis([['Tensión', `${nf(r.U)} V`, ''], ['Corriente', `${nf(r.I, 3)} A`, ''], ['Resistencia', `${nf(r.R, 3)} Ω`, ''], ['Potencia', `${nf(r.P, 1)} W`, 'P = U · I']]);
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── Protección del circuito ─── */
export function renderProtectionCalc(root, back, ctx) {
  const inst0 = INSTALLATIONS[0];
  const { form, out, toggle, report } = screen(root, back, ctx, 'protection', {
    title: 'Interruptor termomagnético del circuito', intro: 'Elige el interruptor para la carga y verifica que el cable lo aguante: IB ≤ In ≤ IZ.',
    body: `<div class="form-grid rf-grid-4">${systemSelect('mono')}${n('voltage', 'Tensión (V)', 'min="1" value="220"')}
      <label>Dato de la carga<select name="inputMode">${opt('power', 'Potencia (W)', 'power')}${opt('current', 'Corriente (A)', 'power')}</select></label>
      <label data-show="power">Potencia (W)<input name="power" type="number" min="0" step="any" inputmode="decimal" placeholder="Ej. 3500"></label>
      <label data-show="current" hidden>Corriente de proyecto IB (A)<input name="current" type="number" min="0" step="any" inputmode="decimal"></label>
      <label data-ac>Factor de potencia (cos φ)<input name="cosphi" type="number" min="0.1" max="1" step="0.01" value="0.85" inputmode="decimal"></label></div>
      ${radios('izMode', 'Corriente admisible del cable', [['table', 'IZ por forma de instalación'], ['manual', 'IZ a mano']], 'table')}
      <div class="form-grid rf-grid-4">
        <label data-iz="table" class="ec-span2">Forma de instalación<select name="installation">${INSTALLATIONS.map(i => opt(i.id, i.label, inst0.id)).join('')}</select></label>
        <label data-iz="table">Sección (mm²)<select name="section">${SECTIONS.filter(s => s <= 35).map(s => opt(s, nf(s), 2.5)).join('')}</select></label>
        <label data-iz="table">Circuitos en la misma canalización<input name="circuits" type="number" min="1" max="9" step="1" value="1"></label>
        <label data-iz="manual" hidden>IZ del cable (A)<input name="iz" type="number" min="0" step="any" inputmode="decimal"></label></div>`,
    help: `<p>La protección tiene que ser igual o más grande que la corriente de la carga (IB ≤ In) y el cable tiene que aguantar esa protección (In ≤ IZ). Si no hay ningún interruptor que cumpla las dos, hace falta un cable más grueso.</p><p>Las curvas B, C y D cambian a cuántas veces In salta el disparo magnético: ${esc(CURVES_REF)}</p>`
  });
  const follow = voltageFollowsSystem(form);
  const draw = () => {
    follow(); const x = v(form);
    form.querySelector('[data-show="power"]').hidden = x.inputMode !== 'power'; form.querySelector('[data-show="current"]').hidden = x.inputMode !== 'current';
    form.querySelectorAll('[data-ac]').forEach(e => { e.hidden = x.system === 'dc'; });
    form.querySelectorAll('[data-iz]').forEach(e => { e.hidden = e.dataset.iz !== x.izMode; });
    const r = protection({ ...x, ambient: installationDefaults(x.installation).ambient }); if (r.error) return fail(out, report, r);
    out.innerHTML = (r.ok ? `<p class="rf-verdict rf-ok">Va un interruptor de <b>${r.In} A</b>: ${nf(r.Ib)} A ≤ ${r.In} A ≤ ${nf(r.Iz, 1)} A.</p>` : `<p class="rf-verdict rf-high">${r.In ? `La carga pide ${r.In} A y el cable admite ${nf(r.Iz, 1)} A: no cumple IB ≤ In ≤ IZ. Hace falta un cable de más sección.` : 'No hay un interruptor normalizado tan grande en la lista.'}</p>`) + kpis([
      ['Corriente de proyecto IB', `${nf(r.Ib)} A`, ''], ['Interruptor In', r.In ? `${r.In} A` : '—', 'el normalizado inmediato superior'], ['Corriente admisible IZ', `${nf(r.Iz, 1)} A`, r.izInfo], ['Interruptores que cumplen', r.valid.length ? r.valid.map(b => `${b} A`).join(', ') : 'ninguno', '']]) +
      `<div class="rf-pt-wrap"><table class="rf-table"><thead><tr><th>Curva</th><th>Disparo magnético</th><th>Uso habitual</th></tr></thead><tbody>${CURVES.map(c => `<tr><td>${esc(c.label)}</td><td>${c.from} a ${c.to} × In${r.In ? ` (${nf(c.from * r.In, 0)} a ${nf(c.to * r.In, 0)} A)` : ''}</td><td>${esc(c.use)}</td></tr>`).join('')}</tbody></table></div><p class="muted ec-src">${esc(CURVES_REF)}</p>`;
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── PE y cable de puesta a tierra ─── */
export function renderPeCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'pe', {
    title: 'Tierra de protección (PE) y cable de puesta a tierra', intro: 'Sección mínima del PE y del cable que va a la jabalina, según la sección de los cables de línea.',
    body: `<div class="form-grid rf-grid-4"><label>Sección de los cables de línea (mm²)<select name="section">${SECTIONS.map(s => opt(s, nf(s), 4)).join('')}</select></label></div>`,
    help: '<p>El PE recorre toda la instalación, también las cajas sin tomacorriente, y es bicolor verde-amarillo. El cable de puesta a tierra une la toma de tierra con la barra principal de tierra y va por separado del PE.</p>'
  });
  const draw = () => {
    const r = protectiveConductor(v(form)); if (r.error) return fail(out, report, r);
    out.innerHTML = `<p class="rf-verdict rf-ok">Con cables de línea de ${nf(r.S)} mm²: PE de <b>${nf(r.pe)} mm²</b> y cable de puesta a tierra de <b>${nf(r.pat)} mm²</b>.</p>` + kpis([['Tierra de protección (PE)', `${nf(r.pe)} mm²`, 'mínimo 2,5 mm²'], ['Cable de puesta a tierra', `${nf(r.pat)} mm²`, 'mínimo 4 mm²']]);
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── Diferencial y puesta a tierra ─── */
export function renderRcdCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'rcd', {
    title: 'Diferencial y puesta a tierra', intro: 'Verifica que la resistencia de puesta a tierra medida y el diferencial protejan contra los contactos indirectos (esquema TT).',
    body: `<div class="form-grid rf-grid-4"><label>Corriente diferencial IΔn<select name="idnMa">${opt(30, '30 mA', 30)}${opt(300, '300 mA (selectivo, entre tableros)', 30)}${opt(10, '10 mA', 30)}${opt(100, '100 mA', 30)}${opt(500, '500 mA', 30)}</select></label>
      ${n('ra', 'Resistencia de puesta a tierra medida RA (Ω)', 'min="0" placeholder="Ej. 40"')}</div>`,
    help: '<p>La norma pide que la resistencia de puesta a tierra no pase de 100 Ω en forma permanente: medila en la época más seca, desconectando los elementos unidos a la toma de tierra. La tensión que toma la masa con la corriente de disparo (UC = RA · IΔn) se muestra para explicar el porqué.</p>'
  });
  const draw = () => {
    const r = rcdEarth(v(form)); if (r.error) return fail(out, report, r);
    out.innerHTML = (r.ok ? `<p class="rf-verdict rf-ok">Cumple: RA = ${nf(r.R, 1)} Ω ≤ 100 Ω con un diferencial de ${nf(r.idn)} mA.</p>` : `<p class="rf-verdict rf-high">${!r.covered ? `La Sección 770 no contempla diferenciales de ${nf(r.idn)} mA para esta protección: usá 30 mA (o 300 mA selectivo entre tableros).` : `No cumple: RA = ${nf(r.R, 1)} Ω pasa los 100 Ω. Mejorá la toma de tierra (más jabalinas, más largas o más separadas).`}</p>`) +
      kpis([['Resistencia de puesta a tierra', `${nf(r.R, 1)} Ω`, 'máximo 100 Ω'], ['Diferencial', `${nf(r.idn)} mA`, ''], ['Tensión en la masa al disparar', `${nf(r.Uc, 1)} V`, 'UC = RA · IΔn']]);
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── Resistencia de aislación ─── */
export function renderInsulationCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'insulation', {
    title: 'Resistencia de aislación', intro: 'Tensión de ensayo del megóhmetro y valor mínimo según la tensión del circuito. Si cargás lo medido, te dice si cumple.',
    body: `<div class="form-grid rf-grid-4"><label class="ec-span2">Tensión del circuito<select name="circuit">${INSULATION.map(r => opt(r.id, r.label, 'low')).join('')}</select></label>${n('measured', 'Valor medido (MΩ, opcional)', 'min="0"')}</div>`,
    help: '<p>Se mide sin tensión, con los aparatos de utilización desconectados y los interruptores cerrados: entre los cables activos y entre los activos y la tierra de protección.</p>'
  });
  const draw = () => {
    const r = insulation(v(form));
    out.innerHTML = `<p class="rf-verdict ${r.ok === false ? 'rf-high' : 'rf-ok'}">${r.ok === null ? `Ensayo con <b>${nf(r.row.test)} V</b> de corriente continua; mínimo <b>${nf(r.row.min, 1)} MΩ</b>.` : r.ok ? `Cumple: ${nf(r.measured, 2)} MΩ ≥ ${nf(r.row.min, 1)} MΩ.` : `No cumple: ${nf(r.measured, 2)} MΩ es menos que ${nf(r.row.min, 1)} MΩ.`}</p>` + kpis([['Tensión de ensayo', `${nf(r.row.test)} V CC`, ''], ['Mínimo', `${nf(r.row.min, 1)} MΩ`, 'Tabla 770.23.I']]);
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── Cables por caño ─── */
export function renderConduitCalc(root, back, ctx) {
  const mixed = Array.isArray(ctx?.prefill?.mixed) && ctx.prefill.mixed.length ? ctx.prefill.mixed.map(m => ({ ...m })) : [{ section: '2.5', count: '3' }, { section: '1.5', count: '2' }];
  const { form, out, toggle, report } = screen(root, back, ctx, 'conduit', {
    title: 'Cables por caño', intro: 'Cuántos cables entran en cada caño, con las tablas de la AEA, y qué caño elegir.',
    body: `<div class="form-grid rf-grid-4"><label class="ec-span2">Tipo de caño<select name="type">${Object.entries(CONDUITS).map(([k, t]) => opt(k, t.label, 'rigid')).join('')}</select></label>
      <label>Circuito<select name="circuit">${opt('terminal', 'Terminal (bocas y tomas)', 'terminal')}${opt('feeder', 'Principal o seccional', 'terminal')}</select></label></div>
      ${radios('mode', 'Cables', [['same', 'Todos de la misma sección'], ['mixed', 'Secciones distintas']], 'same')}
      <div class="form-grid rf-grid-4" data-mode="same"><label>Sección (mm²)<select name="section">${CONDUIT_SECTIONS.map(s => opt(s, nf(s), 2.5)).join('')}</select></label>
        <label>Cables activos (sin contar el PE)<input name="count" type="number" min="1" max="120" step="1" value="3"></label></div>
      <div data-mode="mixed" hidden><p class="muted">Contá todos los cables, también el PE.</p><div id="cd-rows"></div><button type="button" class="secondary" id="cd-add">＋ Otra sección</button></div>`,
    help: '<p>Con todos los cables iguales manda la tabla de la norma (la cantidad que dice más el PE). Con secciones distintas, la norma pide que los cables, con su aislación, no ocupen más del 35 % de la sección interna del caño.</p>'
  });
  const rowsHost = root.querySelector('#cd-rows');
  const drawRows = () => { rowsHost.innerHTML = mixed.map((m, i) => `<div class="form-grid rf-grid-4 cd-row"><label>Sección (mm²)<select data-cd="section" data-i="${i}">${CONDUIT_SECTIONS.map(s => opt(s, nf(s), m.section)).join('')}</select></label><label>Cantidad<input data-cd="count" data-i="${i}" type="number" min="0" step="1" value="${esc(m.count)}"></label>${mixed.length > 1 ? `<button type="button" class="secondary cd-del" data-del="${i}" aria-label="Quitar">✕</button>` : ''}</div>`).join('');
    rowsHost.querySelectorAll('[data-cd]').forEach(e => e.oninput = e.onchange = () => { mixed[Number(e.dataset.i)][e.dataset.cd] = e.value; draw(); });
    rowsHost.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { mixed.splice(Number(b.dataset.del), 1); drawRows(); draw(); }); };
  root.querySelector('#cd-add').onclick = () => { mixed.push({ section: '1.5', count: '1' }); drawRows(); draw(); };
  const draw = () => {
    const x = v(form); form.querySelectorAll('[data-mode]').forEach(e => { e.hidden = e.dataset.mode !== x.mode; });
    const r = conduitFill({ ...x, mixed }); if (r.error) return fail(out, report, r);
    const head = r.chosen ? `<p class="rf-verdict rf-ok">Va <b>${esc(r.chosen.name)}</b>${r.mode === 'mixed' ? ` (ocupa el ${nf(r.chosen.fill * 100, 0)} %)` : ` (admite hasta ${r.chosen.max} + PE de ${nf(r.S)} mm²)`}.</p>` : `<p class="rf-verdict rf-high">No entra en ningún caño de esta tabla: partilo en dos canalizaciones o usá bandeja.</p>`;
    const table = r.mode === 'mixed'
      ? `<div class="rf-pt-wrap"><table class="rf-table"><thead><tr><th>Caño</th><th class="num">Sección interna</th><th class="num">Ocupación</th><th>Cumple</th></tr></thead><tbody>${r.rows.map(x2 => `<tr${r.chosen && x2.name === r.chosen.name ? ' class="ec-chosen"' : ''}><td>${esc(x2.name)}</td><td class="num">${nf(x2.area)} mm²</td><td class="num">${nf(x2.fill * 100, 0)} %</td><td>${x2.ok ? '✓' : '—'}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="rf-pt-wrap"><table class="rf-table"><thead><tr><th>Caño</th><th class="num">Cables de ${nf(r.S)} mm²</th></tr></thead><tbody>${r.rows.map(x2 => `<tr${r.chosen && x2.name === r.chosen.name ? ' class="ec-chosen"' : ''}><td>${esc(x2.name)}</td><td class="num">${x2.max == null ? 'no entran' : `${x2.max} + PE`}</td></tr>`).join('')}</tbody></table></div>`;
    out.innerHTML = head + (r.warn ? `<p class="rf-verdict rf-low">${esc(r.warn)}</p>` : '') + kpis(r.mode === 'mixed' ? [['Sección ocupada', `${nf(r.total, 1)} mm²`, 'con aislación'], ['Caño', r.chosen ? esc(r.chosen.name) : '—', 'hasta 35 %']] : [['Cables', `${r.n} + PE`, `${nf(r.S)} mm²`], ['Caño', r.chosen ? esc(r.chosen.name) : '—', '']]) + table + `<p class="muted ec-src">AEA 90364-7-770, ${esc(r.type.ref)}.</p>`;
    report(r.steps, { input: { mixed: mixed.map(m => ({ section: String(m.section), count: String(m.count) })) } });
  };
  drawRows(); toggle.onchange = draw; live(form, draw);
}

/* ─── Grado de electrificación ─── */
export function renderGradeCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'grade', {
    title: 'Grado de electrificación y circuitos mínimos', intro: 'Con la superficie de la vivienda, el grado de electrificación y la cantidad mínima de circuitos.',
    body: `<div class="form-grid rf-grid-4">${n('area', 'Superficie de la vivienda (m²)', 'min="0" placeholder="Ej. 95"')}</div>`,
    help: '<p>Vale para viviendas de hasta 63 A y 10 kA de cortocircuito (Sección 770). La potencia (DPMS) se calcula en Operaciones técnicas › Cálculos eléctricos, con el cliente y el trabajo.</p>'
  });
  const draw = () => {
    const r = electrificationGrade(v(form)); if (r.error) return fail(out, report, r);
    out.innerHTML = `<p class="rf-verdict rf-ok">${nf(r.A)} m²: grado de electrificación <b>${esc(r.grade.id)}</b>, con <b>${r.grade.circuits} circuitos</b> como mínimo.</p>` + kpis([['Grado', esc(r.grade.id), r.range], ['Circuitos mínimos', String(r.grade.circuits), 'Tabla 770.8.II']]) +
      `<div class="rf-pt-wrap"><table class="rf-table"><thead><tr><th>Variante</th><th class="num">IUG</th><th class="num">TUG</th><th class="num">Libre elección</th></tr></thead><tbody>${r.grade.variants.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${x.iug}</td><td class="num">${x.tug}</td><td class="num">${x.free || '—'}</td></tr>`).join('')}</tbody></table></div>`;
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── Factor de potencia ─── */
export function renderPfCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'pf', {
    title: 'Corrección del factor de potencia', intro: 'Potencia reactiva y capacidad de los capacitores para llevar el cos φ al valor que pide la distribuidora.',
    body: `<div class="form-grid rf-grid-4">${n('power', 'Potencia activa (kW)', 'min="0" placeholder="Ej. 15"')}<label>cos φ actual<input name="cos1" type="number" min="0.1" max="0.99" step="0.01" value="0.75" inputmode="decimal"></label><label>cos φ deseado<input name="cos2" type="number" min="0.1" max="1" step="0.01" value="0.95" inputmode="decimal"></label>
      ${systemSelect('tri', false)}${n('voltage', 'Tensión (V)', 'min="1" value="380"')}<label data-tri>Conexión de los capacitores<select name="connection">${opt('delta', 'Triángulo', 'delta')}${opt('star', 'Estrella', 'delta')}</select></label>${n('freq', 'Frecuencia (Hz)', 'value="50"')}</div>`,
    help: '<p>El cos φ que se exige depende de la distribuidora y la tarifa: mirá su reglamento de suministro o la factura. Los capacitores se compran por kvar a la tensión de la red.</p>'
  });
  const follow = voltageFollowsSystem(form);
  const draw = () => {
    follow(); const x = v(form); form.querySelector('[data-tri]').hidden = x.system !== 'tri';
    const r = powerFactor(x); if (r.error) return fail(out, report, r);
    out.innerHTML = `<p class="rf-verdict rf-ok">Hacen falta <b>${nf(r.Q, 2)} kvar</b> de capacitores (${nf(r.Cuf, 1)} µF ${x.system === 'tri' ? `por fase, en ${x.connection === 'delta' ? 'triángulo' : 'estrella'}` : ''}).</p>` + kpis([['Potencia reactiva', `${nf(r.Q, 2)} kvar`, ''], ['Capacidad', `${nf(r.Cuf, 1)} µF`, x.system === 'tri' ? 'por fase' : ''], ['tg φ actual → deseada', `${nf(r.t1, 3)} → ${nf(r.t2, 3)}`, '']]);
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── Motores ─── */
export function renderMotorCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'motor', {
    title: 'Corriente de un motor', intro: 'Corriente nominal y de arranque directo a partir de los datos de placa.',
    body: `<div class="form-grid rf-grid-4">${n('power', 'Potencia de placa', 'min="0" placeholder="Ej. 5,5"')}<label>Unidad<select name="unit">${['kW', 'HP', 'CV'].map(u => opt(u, u, 'kW')).join('')}</select></label>
      ${systemSelect('tri', false)}${n('voltage', 'Tensión (V)', 'min="1" value="380"')}${n('efficiency', 'Rendimiento η (%)', 'min="1" max="100" value="85"')}<label>cos φ<input name="cosphi" type="number" min="0.1" max="1" step="0.01" value="0.85" inputmode="decimal"></label>${n('startRatio', 'Ia/In (arranque directo)', 'min="0" value="6"')}</div>`,
    help: '<p>La potencia de placa es la mecánica, en el eje: la que toma de la red es mayor (se divide por el rendimiento). Si la placa trae la corriente nominal, usá esa. Ia/In también está en la placa o el catálogo.</p>'
  });
  const follow = voltageFollowsSystem(form);
  const draw = () => {
    follow(); const r = motor(v(form)); if (r.error) return fail(out, report, r);
    out.innerHTML = `<p class="rf-verdict rf-ok">Corriente nominal ≈ <b>${nf(r.In)} A</b>${r.Ia ? `; en arranque directo ≈ <b>${nf(r.Ia, 1)} A</b>` : ''}.</p>` + kpis([['Corriente nominal', `${nf(r.In)} A`, ''], ['Arranque directo', r.Ia ? `${nf(r.Ia, 1)} A` : '—', ''], ['Potencia en el eje', `${nf(r.Pw, 0)} W`, ''], ['Potencia que toma', `${nf(r.Pin, 0)} W`, '']]);
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}

/* ─── Consumo y costo ─── */
export function renderEnergyCalc(root, back, ctx) {
  const { form, out, toggle, report } = screen(root, back, ctx, 'energy', {
    title: 'Consumo y costo de energía', intro: 'Cuántos kWh gasta un aparato y cuánto sale, con el precio del kWh de la factura.',
    body: `<div class="form-grid rf-grid-4">${n('power', 'Potencia (W)', 'min="0" placeholder="Ej. 1500"')}${n('quantity', 'Cantidad de aparatos', 'min="1" step="1" value="1"')}${n('hours', 'Horas de uso por día', 'min="0" max="24" placeholder="Ej. 4"')}${n('days', 'Días', 'min="1" value="30"')}${n('price', 'Precio del kWh ($, opcional)', 'min="0"')}</div>`,
    help: '<p>Para equipos con termostato (heladeras, aires, termotanques) las horas son las que el equipo está realmente andando, no las que está enchufado.</p>'
  });
  const draw = () => {
    const r = energy(v(form)); if (r.error) return fail(out, report, r);
    out.innerHTML = `<p class="rf-verdict rf-ok">Consume <b>${nf(r.kWh, 1)} kWh</b>${r.cost != null ? ` y sale <b>$ ${nf(r.cost, 0)}</b>` : ''}.</p>` + kpis([['Energía', `${nf(r.kWh, 1)} kWh`, ''], ['Por día', `${nf(r.perDay, 2)} kWh`, ''], ['Costo', r.cost != null ? `$ ${nf(r.cost, 0)}` : '—', 'sin cargos fijos ni impuestos']]);
    report(r.steps);
  };
  toggle.onchange = draw; live(form, draw);
}
