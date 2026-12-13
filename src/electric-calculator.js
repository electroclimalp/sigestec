// Cambio 174 (v0.6.36): Calculadora eléctrica en Operaciones técnicas › Electricidad.
// Cálculos sueltos, sin cliente ni trabajo y sin guardar nada: para consultas rápidas y para dar clase.
// «Modo clase» muestra la fórmula y el paso a paso con los números (queda recordado en este equipo).
// El motor y las fuentes normativas están en electric-calc.js.
import {
  SECTIONS, INSTALLATIONS, CIRCUIT_TYPES, SYSTEMS, AMPACITY, GROUPING, SOILS, SOIL_REF, RODS, TARGETS, X_DEFAULT, PVC_MAX_TEMP,
  installationById, installationDefaults, circuitTypeById, temperatureFactor, groupingFactor, chooseCable, verifyCable, calculatePat
} from './electric-calc.js';

const esc = (v = '') => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 2) => new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(Number(v) || 0);
const CLASS_KEY = 'sigestec-calculadora-modo-clase';
const classMode = () => { try { return localStorage.getItem(CLASS_KEY) === '1'; } catch { return false; } };
const setClassMode = on => { try { localStorage.setItem(CLASS_KEY, on ? '1' : '0'); } catch { /* sin almacenamiento */ } };
const opt = (value, label, sel) => `<option value="${esc(value)}"${String(value) === String(sel) ? ' selected' : ''}>${esc(label)}</option>`;
const live = (form, fn) => { form.addEventListener('input', fn); form.addEventListener('change', fn); fn(); };
const values = form => Object.fromEntries(new FormData(form).entries());
const classToggle = () => `<label class="ec-class-toggle"><input type="checkbox" id="ec-class" ${classMode() ? 'checked' : ''}> Modo clase: mostrar fórmulas y paso a paso</label>`;
const stepsHtml = steps => `<section class="ec-steps"><h3>Paso a paso</h3><ol>${steps.map(s => `<li><b>${esc(s.title)}</b><div class="ec-formula">${esc(s.formula)}</div><div>${esc(s.values)}</div>${s.ref ? `<small class="muted">${esc(s.ref)}</small>` : ''}</li>`).join('')}</ol></section>`;

function shell(root, back, { eyebrow, title, intro, body, help = '' }) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1><p class="muted">${esc(intro)}</p></div><button class="secondary" id="back-ec">← Calculadora eléctrica</button></div>
  <section class="panel">${classToggle()}<form id="ec-form" class="rf-tool ec-form" autocomplete="off" onsubmit="return false">${body}</form><div id="ec-result" class="rf-tool-result" aria-live="polite"></div></section>
  ${help ? `<section class="panel"><h2>Cómo usarla</h2>${help}</section>` : ''}`;
  root.querySelector('#back-ec').onclick = back;
  return { form: root.querySelector('#ec-form'), out: root.querySelector('#ec-result'), toggle: root.querySelector('#ec-class') };
}

export function renderElectricCalculator(root, back = () => {}) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">OPERACIONES TÉCNICAS · ELECTRICIDAD</p><h1>Calculadora eléctrica</h1><p class="muted">Cálculos rápidos sin cliente ni trabajo: para una consulta en la obra o para dar clase. No se guarda nada.</p></div><button class="secondary" id="back-electric-calc">← Electricidad</button></div>
  <section class="module-grid">
    <button class="module-card" id="open-ec-cable"><span class="module-icon">⌀</span><strong>Caída de tensión y sección de cable</strong><small>Elegí la forma de instalación y te dice qué cable va, o probá una sección y te da la caída. AEA 90364-7-770.</small></button>
    <button class="module-card" id="open-ec-pat"><span class="module-icon">⏚</span><strong>Puesta a tierra con jabalinas</strong><small>Resistencia según el suelo, el largo, el diámetro, la cantidad y la separación. O al revés: cuántas jabalinas hacen falta.</small></button>
  </section>
  <section class="panel">${classToggle()}<p class="muted">Con el modo clase prendido, cada cálculo muestra la fórmula, los valores y la cláusula de la norma de donde sale cada dato.</p></section>`;
  const self = () => renderElectricCalculator(root, back);
  root.querySelector('#back-electric-calc').onclick = back;
  root.querySelector('#ec-class').onchange = e => setClassMode(e.target.checked);
  root.querySelector('#open-ec-cable').onclick = () => renderCableCalculator(root, self);
  root.querySelector('#open-ec-pat').onclick = () => renderPatCalculator(root, self);
}

/* ─────────────── Caída de tensión y sección ─────────────── */

export function renderCableCalculator(root, back = () => {}) {
  const firstInst = INSTALLATIONS[0], def = installationDefaults(firstInst.id);
  const { form, out, toggle } = shell(root, back, {
    eyebrow: 'CALCULADORA ELÉCTRICA', title: 'Caída de tensión y sección de cable',
    intro: 'Elegí cómo va el cable y la calculadora carga sola la temperatura de referencia, el agrupamiento y el tipo de conductor. Solo los tocás si tu caso es distinto.',
    body: `<div class="ec-mode" role="radiogroup" aria-label="Qué querés calcular">
        <label><input type="radio" name="mode" value="choose" checked> Elegir cable</label>
        <label><input type="radio" name="mode" value="verify"> Verificar un cable</label></div>
      <div class="form-grid rf-grid-4">
        <label>Tipo de corriente<select name="system">${Object.entries(SYSTEMS).map(([k, s]) => opt(k, s.label, 'mono')).join('')}</select></label>
        <label>Tensión (V)<input name="voltage" type="number" min="1" step="any" value="220" inputmode="decimal"></label>
        <label>Dato de la carga<select name="inputMode">${opt('power', 'Potencia (W)', 'power')}${opt('current', 'Corriente (A)', 'power')}</select></label>
        <label data-show="power">Potencia (W)<input name="power" type="number" min="0" step="any" inputmode="decimal" placeholder="Ej. 3000"></label>
        <label data-show="current" hidden>Corriente (A)<input name="current" type="number" min="0" step="any" inputmode="decimal" placeholder="Ej. 16"></label>
        <label data-ac>Factor de potencia (cos φ)<input name="cosphi" type="number" min="0.1" max="1" step="0.01" value="0.85" inputmode="decimal"></label>
        <label>Largo del circuito (m, solo ida)<input name="length" type="number" min="0" step="any" inputmode="decimal" placeholder="Ej. 25"></label>
        <label>Tipo de circuito<select name="circuitType">${CIRCUIT_TYPES.map(c => opt(c.id, c.label, 'tug')).join('')}</select></label>
        <label>Caída máxima (%)<input name="limit" type="number" min="0.1" step="0.1" value="3" inputmode="decimal"></label>
        <label data-verify hidden>Sección a verificar (mm²)<select name="section">${SECTIONS.map(s => opt(s, nf(s), 2.5)).join('')}</select></label>
      </div>
      <label class="ec-check" data-two-thirds hidden><input type="checkbox" name="twoThirds" checked> Iluminación: tomar 2/3 de la carga en el extremo más alejado (AEA 770.19.6)</label>
      <label class="ec-wide">Forma de instalación<select name="installation">${INSTALLATIONS.map(i => opt(i.id, i.label, firstInst.id)).join('')}</select></label>
      <details class="ec-auto" open><summary>Datos que carga la forma de instalación</summary>
        <p class="muted ec-auto-note" id="ec-auto-note"></p>
        <div class="form-grid rf-grid-4">
          <label><span id="ec-amb-label">Temperatura del aire (°C)</span><input name="ambient" type="number" step="1" value="${def.ambient}" inputmode="decimal"></label>
          <label>Circuitos en la misma canalización<input name="circuits" type="number" min="1" max="9" step="1" value="1"></label>
          <label>Conductor<select name="conductor">${opt('flexible', 'Flexible (clase 5)', def.conductor)}${opt('rigid', 'Rígido (clase 2)', def.conductor)}</select></label>
          <label>Temperatura del conductor (°C)<input name="conductorTemp" type="number" step="1" value="${PVC_MAX_TEMP}"></label>
          <label>k temperatura<input name="tempFactor" type="number" step="0.01" min="0" placeholder="automático"></label>
          <label>k agrupamiento<input name="groupFactor" type="number" step="0.01" min="0" placeholder="automático"></label>
          <label data-ac>Reactancia X (Ω/km)<input name="reactance" type="number" step="0.01" min="0" value="${X_DEFAULT}"></label>
        </div></details>`,
    help: `<p><b>Elegir cable:</b> te da la sección más chica que cumple las tres condiciones a la vez: que el cable aguante la corriente de la protección (Ib ≤ In ≤ Iz), que la caída no pase el límite y que no baje de la sección mínima del tipo de circuito.</p>
      <p><b>Verificar un cable:</b> elegís la sección y te dice cuánto cae, con qué tensión llega y hasta qué largo te da con ese cable.</p>
      <p>El largo es el del recorrido, solo ida: la fórmula ya cuenta la vuelta. Las corrientes admisibles son las de las Tablas 770.16.I, III y IV (cobre, aislación PVC o termoplástica). Para secciones o formas de instalación que esas tablas no cubren, la AEA manda a la 90364-5-52.</p>`
  });
  toggle.onchange = e => { setClassMode(e.target.checked); draw(); };
  let lastInst = firstInst.id, lastType = 'tug', lastSystem = 'mono';
  function syncFields() {
    const v = values(form), inst = installationById(v.installation), d = installationDefaults(inst.id), ct = circuitTypeById(v.circuitType);
    if (v.installation !== lastInst) { form.elements.ambient.value = d.ambient; form.elements.conductor.value = d.conductor; form.elements.tempFactor.value = ''; form.elements.groupFactor.value = ''; form.elements.circuits.max = d.maxCircuits; lastInst = v.installation; }
    if (v.circuitType !== lastType) { form.elements.limit.value = ct.limit; lastType = v.circuitType; }
    if (v.system !== lastSystem) { form.elements.voltage.value = SYSTEMS[v.system].voltage; lastSystem = v.system; }
    form.querySelector('[data-show="power"]').hidden = v.inputMode !== 'power';
    form.querySelector('[data-show="current"]').hidden = v.inputMode !== 'current';
    form.querySelectorAll('[data-ac]').forEach(el => { el.hidden = v.system === 'dc'; });
    form.querySelector('[data-verify]').hidden = v.mode !== 'verify';
    form.querySelector('[data-two-thirds]').hidden = !ct.twoThirds;
    root.querySelector('#ec-amb-label').textContent = d.medium === 'ground' ? 'Temperatura del suelo (°C)' : 'Temperatura del aire (°C)';
    const amb = Number(form.elements.ambient.value);
    form.elements.tempFactor.placeholder = `automático: ${nf(temperatureFactor(d.medium, Number.isFinite(amb) ? amb : d.ambient), 3)}`;
    form.elements.groupFactor.placeholder = `automático: ${nf(groupingFactor(inst.group, form.elements.circuits.value), 2)}`;
    root.querySelector('#ec-auto-note').textContent = `${inst.cable[0].toLocaleUpperCase('es')}${inst.cable.slice(1)}. ${AMPACITY[inst.table].ref}. Temperatura de referencia: ${d.ambientRef}. Agrupamiento: ${GROUPING[inst.group].ref}. Sección mínima del circuito: ${ct.minSection ? nf(ct.minSection) + ' mm² (Tabla 770.13.I)' : 'sin mínimo'}. Caída máxima: ${nf(ct.limit)} % (${ct.limitRef}).`;
  }
  function draw() {
    syncFields();
    const v = values(form); v.twoThirds = !!form.elements.twoThirds.checked;
    const r = v.mode === 'verify' ? verifyCable(v) : chooseCable(v);
    if (r.error) { out.innerHTML = `<p class="rf-verdict rf-none">${esc(r.error)}</p>`; return; }
    out.innerHTML = (r.mode === 'verify' ? verifyHtml(r) : chooseHtml(r)) + (classMode() ? stepsHtml(r.steps) : '');
  }
  live(form, draw);
}

function kpis(items) { return `<div class="dpms-kpis ec-kpis">${items.map(([l, v, s]) => `<div><span>${esc(l)}</span><strong>${v}</strong>${s ? `<small>${esc(s)}</small>` : ''}</div>`).join('')}</div>`; }
function chooseHtml(r) {
  const b = r.b, c = r.chosen;
  const head = c
    ? `<p class="rf-verdict rf-ok">Va cable de <b>${nf(c.section)} mm²</b> (${esc(b.inst.cable)}). Lo define ${esc(r.reason.join(' y '))}.</p>`
    : `<p class="rf-verdict rf-high">Ninguna sección hasta ${nf(r.lastSection)} mm² de la ${esc(AMPACITY[b.inst.table].ref.split(',')[0])} cumple. ${!r.byCurrent ? 'La corriente supera lo que admiten los cables de la tabla. ' : ''}${!r.byDrop ? 'La caída no baja del límite: acortá el recorrido, subí la tensión o partí la carga. ' : ''}Para secciones más grandes, la AEA remite a la 90364-5-52.</p>`;
  return head + kpis([
    ['Corriente de proyecto', `${nf(b.Ib)} A`, b.twoThirds ? `para la caída: ${nf(b.Icalc)} A (2/3)` : ''],
    ['Protección (ITM)', r.In ? `${r.In} A` : '—', 'Ib ≤ In ≤ Iz'],
    ['Sección', c ? `${nf(c.section)} mm²` : '—', c ? `Iz = ${nf(c.Iz, 1)} A` : ''],
    ['Caída con esa sección', c ? `${nf(c.dU)} V · ${nf(c.pct)} %` : '—', c ? `llegan ${nf(c.endVoltage, 1)} V` : ''],
    ['Largo máximo con esa sección', r.maxLength ? `${nf(r.maxLength, 1)} m` : '—', `para ${nf(b.limit)} % de caída`]
  ]) + `<div class="ec-why">${[['Por corriente', r.byCurrent], ['Por caída', r.byDrop], ['Mínima de la norma', b.ct.minSection ? { section: b.ct.minSection } : null]].map(([l, x]) => `<span><b>${l}:</b> ${x ? nf(x.section) + ' mm²' : (l === 'Mínima de la norma' ? 'sin mínimo' : 'fuera de tabla')}</span>`).join('')}</div>` + sectionTable(r);
}
function verifyHtml(r) {
  const b = r.b, x = r.row, good = r.dropOk && r.currentOk !== false && r.minOk;
  const msgs = [];
  msgs.push(r.dropOk ? `La caída da <b>${nf(x.pct)} %</b>, dentro del ${nf(b.limit)} %.` : `La caída da <b>${nf(x.pct)} %</b> y pasa el ${nf(b.limit)} %.`);
  if (r.currentOk === null) msgs.push(`La ${esc(AMPACITY[b.inst.table].ref.split(',')[0])} no trae corriente admisible para ${nf(x.section)} mm² en esta forma de instalación: verificá con AEA 90364-5-52.`);
  else msgs.push(r.currentOk ? `El cable admite <b>${nf(x.Iz, 1)} A</b> y alcanza para un ITM de ${r.In} A.` : `El cable admite <b>${nf(x.Iz, 1)} A</b>: no alcanza para la protección de ${r.In || '—'} A que pide esta carga.`);
  if (!r.minOk) msgs.push(`Es menor que la sección mínima de ${nf(b.ct.minSection)} mm² para este circuito (Tabla 770.13.I).`);
  return `<p class="rf-verdict ${good ? 'rf-ok' : 'rf-high'}">${msgs.join(' ')}</p>` + kpis([
    ['Caída de tensión', `${nf(x.dU)} V`, `${nf(x.pct)} % de ${nf(b.U)} V`],
    ['Tensión en el extremo', `${nf(x.endVoltage, 1)} V`, ''],
    ['Corriente de proyecto', `${nf(b.Ib)} A`, b.twoThirds ? `para la caída: ${nf(b.Icalc)} A (2/3)` : ''],
    ['Corriente admisible Iz', x.Iz == null ? 'fuera de tabla' : `${nf(x.Iz, 1)} A`, x.It == null ? '' : `tabla ${x.It} A corregida`],
    ['Largo máximo con este cable', r.maxLength ? `${nf(r.maxLength, 1)} m` : '—', `para ${nf(b.limit)} % de caída`]
  ]);
}
function sectionTable(r) {
  const b = r.b, In = r.In || b.Ib;
  return `<details class="ec-compare"${classMode() ? ' open' : ''}><summary>Comparar todas las secciones</summary><div class="rf-pt-wrap"><table class="rf-table rf-pt"><thead><tr><th>Sección</th><th class="num">Iz (A)</th><th class="num">ΔU (V)</th><th class="num">ΔU (%)</th><th>Cumple</th></tr></thead><tbody>${r.table.map(x => {
    const okI = x.Iz >= In - 1e-9, okD = x.pct <= b.limit + 1e-9, okM = x.section >= b.ct.minSection;
    return `<tr${r.chosen && x.section === r.chosen.section ? ' class="ec-chosen"' : ''}><td>${nf(x.section)} mm²</td><td class="num">${nf(x.Iz, 1)}</td><td class="num">${nf(x.dU)}</td><td class="num">${nf(x.pct)}</td><td>${okI && okD && okM ? '✓' : [!okI && 'corriente', !okD && 'caída', !okM && 'mínima'].filter(Boolean).join(', ')}</td></tr>`;
  }).join('')}</tbody></table></div></details>`;
}

/* ─────────────── Puesta a tierra ─────────────── */

export function renderPatCalculator(root, back = () => {}) {
  const { form, out, toggle } = shell(root, back, {
    eyebrow: 'CALCULADORA ELÉCTRICA', title: 'Puesta a tierra con jabalinas',
    intro: 'Calculá cuánto da una toma de tierra con una o varias jabalinas, o cuántas hacen falta para llegar a un valor.',
    body: `<div class="ec-mode" role="radiogroup" aria-label="Qué querés calcular">
        <label><input type="radio" name="mode" value="resistance" checked> ¿Cuánto da?</label>
        <label><input type="radio" name="mode" value="count"> ¿Cuántas jabalinas necesito?</label></div>
      <label class="ec-wide">Tipo de suelo<select name="soil">${SOILS.map(s => opt(s.id, s.rho ? `${s.label} · ${nf(s.rho)} Ω·m` : s.label, 'arido')).join('')}</select></label>
      <div class="form-grid rf-grid-4">
        <label data-soil="manual" hidden>Resistividad (Ω·m)<input name="rho" type="number" min="0" step="any" inputmode="decimal"></label>
        <label data-soil="medida" hidden>Separación entre picas, a (m)<input name="wennerA" type="number" min="0" step="any" inputmode="decimal"></label>
        <label data-soil="medida" hidden>Lectura del telurímetro, R (Ω)<input name="wennerR" type="number" min="0" step="any" inputmode="decimal"></label>
        <label>Diámetro de la jabalina<select name="rodType">${RODS.map(r => opt(r.id, r.label, '14.6')).join('')}${opt('other', 'Otro (mm)', '14.6')}</select></label>
        <label data-rod-other hidden>Diámetro (mm)<input name="rodOther" type="number" min="1" step="any" inputmode="decimal"></label>
        <label>Largo de cada jabalina (m)<input name="length" type="number" min="0.1" step="0.1" value="1.5" list="ec-rod-lengths" inputmode="decimal"><datalist id="ec-rod-lengths"><option value="1.5"><option value="2"><option value="3"><option value="4.5"><option value="6"></datalist></label>
        <label data-count>Cantidad de jabalinas<input name="count" type="number" min="1" max="40" step="1" value="1"></label>
        <label data-spacing>Separación entre jabalinas (m)<input name="spacing" type="number" min="0" step="0.1" value="3" inputmode="decimal"></label>
        <label data-spacing>Disposición<select name="layout">${opt('line', 'En línea', 'line')}${opt('ring', 'En anillo (triángulo, cuadrado…)', 'line')}</select></label>
      </div>
      <div class="form-grid rf-grid-4">
        <label>Resistencia a lograr<select name="target">${TARGETS.map(t => opt(t.id, t.label, '100')).join('')}</select></label>
        <label data-target="ul" hidden>Tensión límite UL (V)<input name="ul" type="number" min="1" step="1" value="24"></label>
        <label data-target="ul" hidden>Diferencial IΔn (A)<input name="idn" type="number" min="0.001" step="0.001" value="0.03"></label>
        <label data-target="manual" hidden>Valor (Ω)<input name="targetValue" type="number" min="0.1" step="any" inputmode="decimal"></label>
      </div>`,
    help: `<p>La resistividad del suelo es lo que más pesa. Las opciones de la lista son valores de referencia; si medís con telurímetro por el método de Wenner, elegí «Resistividad medida» y cargá la separación entre picas y la lectura.</p>
      <p>Varias jabalinas juntas no rinden como resistencias en paralelo: cada una levanta el potencial del suelo alrededor de las otras. Por eso el cálculo tiene en cuenta la separación y muestra el aprovechamiento. Separadas al menos un largo, y mejor dos, rinden mucho más.</p>
      <p>El valor real cambia con la humedad y la época del año: después de clavar, se mide.</p>`
  });
  toggle.onchange = e => { setClassMode(e.target.checked); draw(); };
  function draw() {
    const v = values(form);
    form.querySelectorAll('[data-soil]').forEach(el => { el.hidden = el.dataset.soil !== v.soil; });
    form.querySelector('[data-rod-other]').hidden = v.rodType !== 'other';
    form.querySelector('[data-count]').hidden = v.mode === 'count';
    form.querySelectorAll('[data-spacing]').forEach(el => { el.hidden = v.mode !== 'count' && Number(v.count) <= 1; });
    form.querySelectorAll('[data-target]').forEach(el => { el.hidden = el.dataset.target !== v.target; });
    v.diameter = v.rodType === 'other' ? v.rodOther : v.rodType;
    const r = calculatePat(v);
    if (r.error) { out.innerHTML = `<p class="rf-verdict rf-none">${esc(r.error)}</p>`; return; }
    out.innerHTML = patHtml(r, v.mode) + (classMode() ? stepsHtml(r.steps) : '');
  }
  live(form, draw);
}

function patHtml(r, mode) {
  const tgt = r.target.value > 0 ? `${nf(r.target.value, 1)} Ω` : null;
  let head;
  if (mode === 'count') head = r.reachable
    ? `<p class="rf-verdict rf-ok">Hacen falta <b>${r.count} jabalina${r.count === 1 ? '' : 's'}</b> de ${nf(r.L)} m separadas ${nf(r.spacing)} m ${r.layout === 'ring' ? 'en anillo' : 'en línea'}: dan <b>${nf(r.R, 1)} Ω</b> (objetivo ${tgt}).</p>`
    : `<p class="rf-verdict rf-high">Con ${r.count} jabalinas de ${nf(r.L)} m llegás a ${nf(r.R, 1)} Ω y no alcanzás ${tgt}. Probá jabalinas más largas, más separación, o mejorar el suelo.</p>`;
  else head = `<p class="rf-verdict ${r.ok === false ? 'rf-high' : 'rf-ok'}">${r.count === 1 ? 'Una jabalina' : `${r.count} jabalinas`} de ${nf(r.L)} m dan aproximadamente <b>${nf(r.R, 1)} Ω</b>${tgt ? (r.ok ? `, dentro de ${tgt}.` : `: no alcanza ${tgt}.`) : '.'}</p>`;
  return head + r.warnings.map(w => `<p class="rf-verdict rf-low">${esc(w)}</p>`).join('') + kpis([
    ['Resistencia del conjunto', `${nf(r.R, 1)} Ω`, r.count > 1 ? `${r.count} jabalinas` : 'una jabalina'],
    ['Una sola jabalina', `${nf(r.R1, 1)} Ω`, `ρ = ${nf(r.rho, 1)} Ω·m`],
    ['Aprovechamiento', `${nf(r.efficiency * 100, 0)} %`, r.count > 1 ? `ideal en paralelo: ${nf(r.R1 / r.count, 1)} Ω` : ''],
    ['Distancia a la PAT de servicio', r.tenR ? `más de ${nf(r.tenR, 1)} m` : '—', r.tenR ? '10 R, Tabla 770.3.1' : 'Tabla 770.3.1 solo para jabalinas IRAM 2309']
  ]) + `<details class="ec-compare"${classMode() ? ' open' : ''}><summary>Cómo baja la resistencia al sumar jabalinas</summary><div class="rf-pt-wrap"><table class="rf-table rf-pt"><thead><tr><th>Jabalinas</th><th class="num">R (Ω)</th><th class="num">Aprovechamiento</th></tr></thead><tbody>${r.series.map(x => `<tr${x.count === r.count ? ' class="ec-chosen"' : ''}><td>${x.count}</td><td class="num">${nf(x.R, 1)}</td><td class="num">${nf(x.efficiency * 100, 0)} %</td></tr>`).join('')}</tbody></table></div><p class="muted">Con la separación cargada (o dos largos si no cargaste ninguna) y la misma disposición.</p></details>
  <p class="muted ec-src">${esc(SOIL_REF)} Resistencia de jabalinas por el método de Dwight (IEEE Std 142). Valor máximo de la AEA 90364-7-770: 100 Ω (770.3.2).</p>`;
}
