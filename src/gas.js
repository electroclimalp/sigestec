// Cambios 147–149 (v0.6.30): espacio propio del oficio Gas (con calefacción), armado igual que Refrigeración.
// Herramientas técnicas apoyadas en la NAG-200 (1982) vigente; cada resultado muestra el apartado que lo respalda.
// SIGESTEC ayuda a calcular, revisar y documentar: no hace planos ni trámites para presentar ante la prestadora.
import {
  NORM_NOTE, GAS_TYPES, gasType, APPLIANCE_CONSUMPTION, FITTINGS, LOCALITIES, USE_FACTORS, ROOMS, APPLIANCE_TYPES,
  TIGHTNESS_TEST, SUPPLY_PRESSURE, FLOW_TABLE_REF, VENT_INLET_REF, VENT_OUTLET_REF, KCAL_TO_W, CYLINDER_OUTPUT
} from './gas-norms.js';
import { num, flowM3h, sizeInstallation, cylinders, ventInlet, ventOutlet, locationCheck, maxPowerByVolume, roomHeatLoss, radiatorElements, wToKcal } from './gas-calc.js';
import { renderApplianceList } from './gas-appliances.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(Number(n) || 0);
export const NOT_FOR_FILING = 'Herramienta de apoyo para el técnico. No reemplaza el cálculo, los planos ni la documentación que firma el gasista matriculado y presenta ante la prestadora.';
const heading = (eyebrow, title, sub, backId, backLabel = '← Gas') => `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="muted">${sub}</p></div><button class="secondary" id="${backId}">${backLabel}</button></div>`;
const verdict = (level, html) => `<div class="rf-verdict ${level === 'ok' ? 'rf-ok' : level === 'bad' ? 'gas-bad' : 'rf-low'}">${html}</div>`;
const gasSelect = (name, value) => `<select name="${name}">${GAS_TYPES.map(g => `<option value="${g.id}" ${g.id === value ? 'selected' : ''}>${esc(g.label)}</option>`).join('')}</select>`;
const localityOptions = sel => `<option value="">Elegir localidad…</option>${LOCALITIES.map((l, i) => `<option value="${i}" ${String(sel) === String(i) ? 'selected' : ''}>${esc(l.province)} · ${esc(l.name)} (${fmt(l.tMin, 1)} °C)</option>`).join('')}`;

export function renderGasRoot(root, back = () => {}) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">OPERACIONES TÉCNICAS</p><h1>Gas</h1><p class="muted">Instalaciones domiciliarias de gas natural y envasado, artefactos y calefacción.</p></div></div>
  <section class="module-grid">
    <button class="module-card" id="open-gas-pipes"><span class="module-icon">⌀</span><strong>Diámetro de cañerías</strong><small>Consumo de los artefactos y diámetro de cada tramo con las tablas de la NAG-200.</small></button>
    <button class="module-card" id="open-gas-location"><span class="module-icon">⌂</span><strong>Ubicación y ventilación</strong><small>Si el artefacto se puede poner en ese local y qué rejillas necesita.</small></button>
    <button class="module-card" id="open-gas-cylinders"><span class="module-icon">⛽</span><strong>Gas envasado: cilindros</strong><small>Cuántos cilindros hacen falta según los artefactos y la temperatura de la zona.</small></button>
    <button class="module-card" id="open-gas-heating"><span class="module-icon">♨</span><strong>Calefacción</strong><small>Pérdidas de calor por ambiente, radiadores, caldera y potencia máxima de calefactores.</small></button>
    <button class="module-card" id="open-gas-appliances"><span class="module-icon">☑</span><strong>Artefactos y revisiones</strong><small>Planilla de revisión, puesta en marcha o mantenimiento, constancia para el cliente e historial de cada artefacto.</small></button>
    <button class="module-card" id="open-gas-norm"><span class="module-icon">§</span><strong>Datos de la norma</strong><small>Prueba de hermeticidad, presiones de suministro y criterios de la NAG-200 a mano.</small></button>
  </section>
  <p class="local-note">${esc(NORM_NOTE)} ${esc(NOT_FOR_FILING)} Trabajos y presupuestos de Gas están en Gestión documental. Instrumentos de medición, en el inicio.</p>`;
  const self = () => renderGasRoot(root, back);
  root.querySelector('#open-gas-pipes').onclick = () => renderPipeSizing(root, self);
  root.querySelector('#open-gas-location').onclick = () => renderLocationTool(root, self);
  root.querySelector('#open-gas-cylinders').onclick = () => renderCylinderTool(root, self);
  root.querySelector('#open-gas-heating').onclick = () => renderHeatingTool(root, self);
  root.querySelector('#open-gas-appliances').onclick = () => renderApplianceList(root, self);
  root.querySelector('#open-gas-norm').onclick = () => renderNormSheet(root, self);
}

/* ─────────── Cambio 148: diámetro de cañerías por tramos ─────────── */
const newSegment = (n, parentId = '') => ({ id: crypto.randomUUID(), name: n === 1 ? 'Medidor → primera derivación' : `Tramo ${n}`, parentId, length: '', fittings: {}, appliance: '', kcal: '' });
export function renderPipeSizing(root, back) {
  let gas = 'natural';
  const segs = [newSegment(1)];
  root.innerHTML = `${heading('GAS · CAÑERÍAS', 'Diámetro de cañerías', 'Cargá los tramos desde el medidor (o el regulador) hasta cada artefacto. Cada tramo cuelga de otro, como en el plano.', 'back-gas-pipes')}
  <section class="panel"><div class="form-grid rf-grid-4"><label>Gas${gasSelect('gas', gas)}</label></div>
    <div class="section-title"><div><h2>Tramos</h2><p class="muted">Longitud real en metros. Los accesorios suman su longitud equivalente (tabla 18). En el tramo que llega a un artefacto, elegí el artefacto o cargá su consumo de placa.</p></div><button class="primary" id="add-gas-seg">＋ Agregar tramo</button></div>
    <div id="gas-segs"></div></section>
  <section class="panel"><h2>Resultado</h2><div id="gas-pipe-result"></div>
    <p class="local-note">Método del apartado 5.10 de la NAG-200 (1982): cada tramo se calcula con la distancia desde el medidor hasta el artefacto más alejado que alimenta, más los accesorios de ese recorrido, y con la suma de los consumos que alimenta (todos funcionando, 5.2.8). Se entra en la ${esc(FLOW_TABLE_REF.natural)} o ${esc(FLOW_TABLE_REF.glp.replace('NAG-200 (1982), ', ''))} con la longitud siguiente y se toma el primer diámetro que deja pasar el caudal, para 10 mm de columna de agua de pérdida. ${esc(NOT_FOR_FILING)}</p></section>`;
  root.querySelector('#back-gas-pipes').onclick = back;
  root.querySelector('[name=gas]').onchange = e => { gas = e.target.value; calc(); };
  const host = root.querySelector('#gas-segs'), out = root.querySelector('#gas-pipe-result');
  const segName = s => s.name || 'Tramo';
  const calc = () => {
    const data = segs.map(s => ({ ...s, parentId: s.parentId || null, kcal: s.appliance === 'custom' || !s.appliance ? num(s.kcal) : APPLIANCE_CONSUMPTION.find(a => a.id === s.appliance)?.kcal || 0 }));
    if (!data.some(d => d.kcal > 0) || !data.some(d => num(d.length) > 0)) { out.innerHTML = '<p class="muted">Cargá al menos un tramo con longitud y un artefacto.</p>'; return; }
    const res = sizeInstallation(data, gas), g = gasType(gas);
    out.innerHTML = `<table class="rf-table"><thead><tr><th>Tramo</th><th class="num">Consumo</th><th class="num">Caudal</th><th class="num">Longitud de cálculo</th><th>Diámetro</th></tr></thead><tbody>${res.map(r => `<tr><td><b>${esc(r.name)}</b><br><small class="muted">hasta ${esc(r.farthest)}: ${fmt(r.realLength, 1)} m reales + ${fmt(r.fittingsLength, 2)} m de accesorios</small></td><td class="num">${fmt(r.kcal)} kcal/h</td><td class="num">${fmt(r.flowM3h, 2)} m³/h</td><td class="num">${fmt(r.calcLength, 2)} m<br><small class="muted">tabla: ${r.tableLength ? `${r.tableLength} m` : '—'}</small></td><td>${r.size ? `<b>${fmt(r.size.mm, 1)} mm (${esc(r.size.inch)})</b><br><small class="muted">pasa ${fmt(r.capacityM3h, 2)} m³/h</small>` : `<span class="gas-bad-text">${esc(r.error)}</span>`}</td></tr>`).join('')}</tbody></table>
    <p class="muted">${esc(g.label)}: ${fmt(g.kcalM3)} kcal/m³. Caudal = consumo ÷ poder calorífico (forma de usar la tabla 1).</p>`;
  };
  const draw = () => {
    host.innerHTML = segs.map((s, i) => `<article class="cooling-room" data-seg="${i}">
      <div class="form-grid rf-grid-4">
        <label>Nombre<input data-f="name" maxlength="60" value="${esc(s.name)}"></label>
        <label>Sale de${i === 0 ? '<select data-f="parentId" disabled><option>Medidor o regulador</option></select>' : `<select data-f="parentId">${segs.filter(x => x.id !== s.id).map(x => `<option value="${x.id}" ${x.id === s.parentId ? 'selected' : ''}>${esc(segName(x))}</option>`).join('')}</select>`}</label>
        <label>Longitud real <span class="optional">(m)</span><input data-f="length" inputmode="decimal" value="${esc(s.length)}"></label>
        <label>Artefacto al final <span class="optional">(si llega a uno)</span><select data-f="appliance"><option value="">Ninguno (sigue a otros tramos)</option>${APPLIANCE_CONSUMPTION.map(a => `<option value="${a.id}" ${a.id === s.appliance ? 'selected' : ''}>${esc(a.label)}${a.kcal ? ` · ${fmt(a.kcal)} kcal/h` : ''}</option>`).join('')}</select></label>
        ${s.appliance === 'custom' ? `<label>Consumo de placa <span class="optional">(kcal/h)</span><input data-f="kcal" inputmode="numeric" value="${esc(s.kcal)}"></label>` : ''}
      </div>
      <details class="gas-fittings"><summary>Accesorios del tramo (${FITTINGS.reduce((a, f) => a + num(s.fittings[f.id]), 0)})</summary><div class="form-grid rf-grid-4">${FITTINGS.map(f => `<label>${esc(f.label)} <span class="optional">(${f.d} d)</span><input data-fit="${f.id}" inputmode="numeric" value="${esc(s.fittings[f.id] || '')}"></label>`).join('')}</div></details>
      ${i > 0 ? `<div class="cooling-room-foot"><span></span><button type="button" class="text-button danger" data-remove-seg="${i}">Quitar tramo</button></div>` : ''}
    </article>`).join('');
    host.querySelectorAll('[data-seg]').forEach(card => {
      const s = segs[Number(card.dataset.seg)];
      card.querySelectorAll('[data-f]').forEach(el => el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => { s[el.dataset.f] = el.value; if (el.dataset.f === 'appliance' || el.dataset.f === 'name') { draw(); } else calc(); }));
      card.querySelectorAll('[data-fit]').forEach(el => el.addEventListener('input', () => { s.fittings[el.dataset.fit] = el.value; calc(); }));
    });
    host.querySelectorAll('[data-remove-seg]').forEach(b => b.onclick = () => { const gone = segs.splice(Number(b.dataset.removeSeg), 1)[0]; segs.forEach(x => { if (x.parentId === gone.id) x.parentId = gone.parentId || segs[0].id; }); draw(); });
    calc();
  };
  root.querySelector('#add-gas-seg').onclick = () => { segs.push(newSegment(segs.length + 1, segs[0].id)); draw(); };
  draw();
}

/* ─────────── Cambio 148: ubicación del artefacto y ventilación del local ─────────── */
export function renderLocationTool(root, back) {
  const st = { gas: 'natural', roomId: 'kitchen', volume: '', locality: '', tMin: '', items: [{ typeId: 'cooker', kcal: '9400' }] };
  root.innerHTML = `${heading('GAS · UBICACIÓN Y VENTILACIÓN', 'Ubicación y ventilación', 'Elegí el local y los artefactos que tiene. La app dice si están permitidos y qué aberturas al exterior necesita.', 'back-gas-loc')}
  <section class="panel"><div class="form-grid rf-grid-4"><label>Gas${gasSelect('gas', st.gas)}</label><label>Local<select name="roomId">${ROOMS.map(r => `<option value="${r.id}">${esc(r.label)}</option>`).join('')}</select></label><label>Volumen del local <span class="optional">(m³; en pasos: dormitorios + paso)</span><input name="volume" inputmode="decimal"></label><label>Localidad <span class="optional">(temperatura mínima media)</span><select name="locality">${localityOptions('')}</select></label><label>o temperatura mínima media <span class="optional">(°C)</span><input name="tMin" inputmode="decimal"></label></div>
    <div class="section-title"><div><h2>Artefactos del local</h2></div><button class="primary" id="add-loc-item">＋ Agregar artefacto</button></div><div id="loc-items"></div></section>
  <section class="panel"><h2>Resultado</h2><div id="loc-result"></div><p class="local-note">Capítulo VI (ubicación de artefactos, 6.7) y capítulo VII (${esc(VENT_OUTLET_REF.replace('NAG-200 (1982), ', ''))} y ${esc(VENT_INLET_REF.replace('NAG-200 (1982), ', ''))}) de la NAG-200 (1982). Rejillas fijas, sin cierre, que no puedan quedar tapadas por muebles o puertas.</p></section>`;
  root.querySelector('#back-gas-loc').onclick = back;
  const items = root.querySelector('#loc-items'), out = root.querySelector('#loc-result');
  const tMin = () => (st.tMin !== '' ? num(st.tMin) : st.locality !== '' ? LOCALITIES[Number(st.locality)].tMin : 0);
  const calc = () => {
    const checks = st.items.map(it => ({ it, list: locationCheck({ typeId: it.typeId, roomId: st.roomId, kcal: it.kcal, roomVolume: st.volume, gasId: st.gas, tMin: tMin() }) }));
    const inlet = ventInlet(st.items), outlet = ventOutlet(st.roomId, st.items);
    out.innerHTML = checks.map(({ it, list }) => `<h3>${esc(APPLIANCE_TYPES.find(t => t.id === it.typeId)?.label)}${num(it.kcal) ? ` · ${fmt(it.kcal)} kcal/h` : ''}</h3>${list.map(c => verdict(c.level, `${esc(c.text)} <small>(${esc(c.ref)})</small>`)).join('')}`).join('')
      + `<h3>Aberturas al exterior</h3>${inlet.cm2 ? verdict('ok', `<b>Entrada de aire para la combustión: ${inlet.cm2} cm² libres</b>, a 0,30 m o menos del piso. Manda el artefacto más exigente: ${esc(inlet.detail.find(d => d.cm2 === inlet.cm2)?.why || '')}. <small>(${esc(VENT_INLET_REF)})</small>`) : verdict('ok', 'Los artefactos cargados son de cámara estanca: no hace falta abertura de entrada de aire para ellos.')}
      ${outlet ? verdict('ok', `<b>Salida de aire viciado: ${outlet.cm2} cm² libres</b>, a 1,80 m o más del piso (${esc(outlet.label)}). <small>(${esc(VENT_OUTLET_REF)})</small>`) : ''}
      ${st.items.some(i => APPLIANCE_TYPES.find(t => t.id === i.typeId)?.infrared) ? verdict('warn', 'Infrarrojos: dos aberturas sobre un muro que linde con el exterior, inferior y superior, según la potencia (6.7.4.1): hasta 3.000 kcal/h 50 y 75 cm²; hasta 6.000 kcal/h 75 y 100 cm²; hasta 10.000 kcal/h 100 y 150 cm²; por encima, 10 y 15 cm² más cada 1.000 kcal/h. Junto a cada abertura, la chapa de advertencia que pide la norma.') : ''}`;
  };
  const draw = () => {
    items.innerHTML = st.items.map((it, i) => `<div class="form-grid rf-grid-4 rf-row" data-item="${i}"><label>Artefacto<select data-f="typeId">${APPLIANCE_TYPES.map(t => `<option value="${t.id}" ${t.id === it.typeId ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label><label>Consumo <span class="optional">(kcal/h, de la placa)</span><input data-f="kcal" inputmode="numeric" value="${esc(it.kcal)}"></label>${st.items.length > 1 ? `<button type="button" class="text-button danger" data-remove-item="${i}">Quitar</button>` : ''}</div>`).join('');
    items.querySelectorAll('[data-item]').forEach(rowEl => rowEl.querySelectorAll('[data-f]').forEach(el => el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => { st.items[Number(rowEl.dataset.item)][el.dataset.f] = el.value; calc(); })));
    items.querySelectorAll('[data-remove-item]').forEach(b => b.onclick = () => { st.items.splice(Number(b.dataset.removeItem), 1); draw(); });
    calc();
  };
  ['gas', 'roomId', 'volume', 'locality', 'tMin'].forEach(n => root.querySelector(`[name=${n}]`).addEventListener(n === 'volume' || n === 'tMin' ? 'input' : 'change', e => { st[n] = e.target.value; calc(); }));
  root.querySelector('#add-loc-item').onclick = () => { st.items.push({ typeId: 'heaterSealed', kcal: '' }); draw(); };
  draw();
}

/* ─────────── Cambio 148: gas envasado, cantidad de cilindros ─────────── */
export function renderCylinderTool(root, back) {
  const st = { locality: '', tMin: '', items: [{ use: 'cooker', kcal: '7000', qty: 1 }, { use: 'instant', kcal: '20000', qty: 1 }] };
  root.innerHTML = `${heading('GAS · GAS ENVASADO', 'Cantidad de cilindros', 'Para instalaciones con cilindros de gas envasado. El aporte de cada cilindro depende del frío de la zona.', 'back-gas-cyl')}
  <section class="panel"><div class="form-grid rf-grid-4"><label>Localidad<select name="locality">${localityOptions('')}</select></label><label>o temperatura mínima media <span class="optional">(°C)</span><input name="tMin" inputmode="decimal"></label></div>
  <div class="section-title"><div><h2>Artefactos</h2></div><button class="primary" id="add-cyl-item">＋ Agregar artefacto</button></div><div id="cyl-items"></div></section>
  <section class="panel"><h2>Resultado</h2><div id="cyl-result"></div><p class="local-note">NAG-200 (1982), capítulo II: consumo de cálculo = consumo de cada artefacto × su factor de uso (tabla 3); aporte de un cilindro en régimen continuo según la temperatura mínima media (tabla 1, interpolando: ${CYLINDER_OUTPUT.map(c => `${fmt(c.tMin, 1)} °C → ${fmt(c.kcal)} kcal/h`).join('; ')}). Igual cantidad de cilindros en reserva. La ubicación de la batería y sus distancias están en la tabla 4 del mismo capítulo.</p></section>`;
  root.querySelector('#back-gas-cyl').onclick = back;
  const items = root.querySelector('#cyl-items'), out = root.querySelector('#cyl-result');
  const calc = () => {
    const t = st.tMin !== '' ? num(st.tMin) : st.locality !== '' ? LOCALITIES[Number(st.locality)].tMin : null;
    if (t === null) { out.innerHTML = '<p class="muted">Elegí la localidad o cargá la temperatura mínima media.</p>'; return; }
    const r = cylinders(st.items, t);
    out.innerHTML = `<table class="rf-table"><tbody>${r.lines.map(l => `<tr><td>${esc(USE_FACTORS.find(f => f.id === l.use)?.label)}${num(l.qty) > 1 ? ` × ${l.qty}` : ''}</td><td class="num">${fmt(num(l.kcal) * num(l.qty || 1))} kcal/h × ${fmt(l.factor, 3)}</td><td class="num"><b>${fmt(l.calc)} kcal/h</b></td></tr>`).join('')}</tbody></table>
    <p class="rf-total">Consumo de cálculo: <b>${fmt(r.calcKcal)} kcal/h</b> · Cada cilindro aporta ${fmt(r.perCylinder)} kcal/h con ${fmt(t, 1)} °C</p>
    ${verdict('ok', `<b>${r.inUse} ${r.inUse === 1 ? 'cilindro' : 'cilindros'} en uso y ${r.reserve} de reserva (${r.total} en total).</b>`)}`;
  };
  const draw = () => {
    items.innerHTML = st.items.map((it, i) => `<div class="form-grid rf-grid-4 rf-row" data-item="${i}"><label>Artefacto<select data-f="use">${USE_FACTORS.map(f => `<option value="${f.id}" ${f.id === it.use ? 'selected' : ''}>${esc(f.label)} (factor ${fmt(f.factor, 3)})</option>`).join('')}</select></label><label>Consumo máximo <span class="optional">(kcal/h)</span><input data-f="kcal" inputmode="numeric" value="${esc(it.kcal)}"></label><label>Cantidad<input data-f="qty" inputmode="numeric" value="${esc(it.qty)}"></label>${st.items.length > 1 ? `<button type="button" class="text-button danger" data-remove-item="${i}">Quitar</button>` : ''}</div>`).join('');
    items.querySelectorAll('[data-item]').forEach(rowEl => rowEl.querySelectorAll('[data-f]').forEach(el => el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => { st.items[Number(rowEl.dataset.item)][el.dataset.f] = el.value; calc(); })));
    items.querySelectorAll('[data-remove-item]').forEach(b => b.onclick = () => { st.items.splice(Number(b.dataset.removeItem), 1); draw(); });
    calc();
  };
  root.querySelector('[name=locality]').onchange = e => { st.locality = e.target.value; calc(); };
  root.querySelector('[name=tMin]').oninput = e => { st.tMin = e.target.value; calc(); };
  root.querySelector('#add-cyl-item').onclick = () => { st.items.push({ use: 'heater', kcal: '3000', qty: 1 }); draw(); };
  draw();
}

/* ─────────── Cambio 149: calefacción ─────────── */
const newHeatRoom = n => ({ name: `Ambiente ${n}`, volume: '', airChanges: '1', surfaces: [{ label: 'Muros exteriores', area: '', kW: '' }, { label: 'Ventanas', area: '', kW: '' }, { label: 'Techo', area: '', kW: '' }] });
export function renderHeatingTool(root, back) {
  const st = { tIn: '20', tOut: '', locality: '', tFlow: '70', tReturn: '60', q50: '', n: '1.3', rooms: [newHeatRoom(1)] };
  root.innerHTML = `${heading('GAS · CALEFACCIÓN', 'Calefacción', 'Pérdidas de calor de cada ambiente, radiadores y potencia de la caldera.', 'back-gas-heat')}
  <section class="panel"><h2>Datos generales</h2><div class="form-grid rf-grid-4"><label>Temperatura interior <span class="optional">(°C)</span><input name="tIn" inputmode="decimal" value="20"></label><label>Localidad<select name="locality">${localityOptions('')}</select></label><label>Temperatura exterior de cálculo <span class="optional">(°C)</span><input name="tOut" inputmode="decimal" placeholder="Ej. −5"></label></div>
  <p class="muted">Si elegís una localidad, se propone su temperatura mínima media (tabla 2 del capítulo II de la NAG-200). Para un proyecto, conviene usar la temperatura exterior de diseño de la norma IRAM 11603 para tu localidad.</p></section>
  <section class="panel"><div class="section-title"><div><h2>Ambientes</h2><p class="muted">Superficie en m² y transmitancia K en W/m²·K de cada muro, ventana o techo que da al exterior o a un local sin calefacción. El K sale de la norma IRAM 11601 o del fabricante del material o la abertura.</p></div><button class="primary" id="add-heat-room">＋ Agregar ambiente</button></div><div id="heat-rooms"></div></section>
  <section class="panel"><h2>Radiadores</h2><div class="form-grid rf-grid-4"><label>Emisión por elemento con ΔT 50 °C <span class="optional">(W, del catálogo)</span><input name="q50" inputmode="decimal"></label><label>Exponente n <span class="optional">(del catálogo)</span><input name="n" inputmode="decimal" value="1.3"></label><label>Temperatura de ida <span class="optional">(°C)</span><input name="tFlow" inputmode="decimal" value="70"></label><label>Temperatura de retorno <span class="optional">(°C)</span><input name="tReturn" inputmode="decimal" value="60"></label></div></section>
  <section class="panel"><h2>Resultado</h2><div id="heat-result"></div>
  <p class="local-note">Pérdidas = Σ K × superficie × (temperatura interior − exterior) + renovaciones de aire por hora × volumen × 0,29 kcal/m³·°C × diferencia de temperatura (balance térmico de las normas IRAM 11601 y 11604). Emisión real del radiador = emisión de catálogo con ΔT 50 °C × (ΔT real ÷ 50)^n (ensayo EN 442 que publican los fabricantes). La caldera tiene que cubrir la suma de los ambientes; si también calienta agua sanitaria, sumá lo que indica su fabricante. Ubicación de la caldera: usá «Ubicación y ventilación». 1 kcal/h = 1,163 W.</p></section>`;
  root.querySelector('#back-gas-heat').onclick = back;
  const host = root.querySelector('#heat-rooms'), out = root.querySelector('#heat-result');
  const tOut = () => (st.tOut !== '' ? num(st.tOut) : st.locality !== '' ? LOCALITIES[Number(st.locality)].tMin : null);
  const calc = () => {
    const t = tOut();
    if (t === null) { out.innerHTML = '<p class="muted">Elegí la localidad o cargá la temperatura exterior.</p>'; return; }
    const res = st.rooms.map(r => ({ r, loss: roomHeatLoss({ surfaces: r.surfaces.map(s => ({ area: s.area, k: wToKcal(s.kW) })), tIn: st.tIn, tOut: t, volume: r.volume, airChanges: r.airChanges }) }));
    const total = res.reduce((a, x) => a + x.loss.kcal, 0);
    out.innerHTML = `<table class="rf-table"><thead><tr><th>Ambiente</th><th class="num">Paredes, ventanas y techo</th><th class="num">Aire</th><th class="num">Total</th><th class="num">Radiadores</th></tr></thead><tbody>${res.map(({ r, loss }) => { const el = num(st.q50) ? radiatorElements(loss.kcal, { q50: wToKcal(st.q50), n: st.n, tFlow: st.tFlow, tReturn: st.tReturn, tRoom: st.tIn }) : null; return `<tr><td>${esc(r.name)}</td><td class="num">${fmt(loss.transmission)} kcal/h</td><td class="num">${fmt(loss.infiltration)} kcal/h</td><td class="num"><b>${fmt(loss.kcal)} kcal/h</b><br><small class="muted">≈ ${fmt(loss.watts)} W</small></td><td class="num">${el ? `<b>${el.elements} elementos</b><br><small class="muted">${fmt(el.perElement)} kcal/h c/u</small>` : '—'}</td></tr>`; }).join('')}</tbody></table>
    <p class="rf-total">Total de la vivienda: <b>${fmt(total)} kcal/h</b> (≈ ${fmt(total * KCAL_TO_W / 1000, 1)} kW). La caldera tiene que dar por lo menos eso en calefacción.</p>
    ${verdict('warn', `Calefactores de cámara abierta en pasos a dormitorios e infrarrojos: la NAG-200 limita la potencia a 50 kcal/h por m³${t < 0 ? `, más 2,5 kcal/h por m³ por cada grado bajo cero (con ${fmt(t, 1)} °C: ${fmt(50 - t * 2.5, 1)} kcal/h por m³)` : ''} (6.7 h y 6.7.4.1).`)}`;
  };
  const draw = () => {
    host.innerHTML = st.rooms.map((r, i) => `<article class="cooling-room" data-room="${i}"><div class="form-grid rf-grid-4"><label>Nombre<input data-f="name" maxlength="60" value="${esc(r.name)}"></label><label>Volumen <span class="optional">(m³)</span><input data-f="volume" inputmode="decimal" value="${esc(r.volume)}"></label><label>Renovaciones de aire por hora<input data-f="airChanges" inputmode="decimal" value="${esc(r.airChanges)}"></label></div>
      <table class="rf-table"><tbody>${r.surfaces.map((s, j) => `<tr data-surf="${j}"><td><input data-s="label" value="${esc(s.label)}" aria-label="Superficie"></td><td><input data-s="area" inputmode="decimal" placeholder="m²" value="${esc(s.area)}" aria-label="Superficie en m²"></td><td><input data-s="kW" inputmode="decimal" placeholder="K (W/m²·K)" value="${esc(s.kW)}" aria-label="K"></td><td><button type="button" class="text-button danger" data-remove-surf="${j}">Quitar</button></td></tr>`).join('')}</tbody></table>
      <div class="cooling-room-foot"><button type="button" class="text-button" data-add-surf>＋ Superficie</button>${st.rooms.length > 1 ? `<button type="button" class="text-button danger" data-remove-room="${i}">Quitar ambiente</button>` : ''}</div></article>`).join('');
    host.querySelectorAll('[data-room]').forEach(card => {
      const r = st.rooms[Number(card.dataset.room)];
      card.querySelectorAll('[data-f]').forEach(el => el.addEventListener('input', () => { r[el.dataset.f] = el.value; calc(); }));
      card.querySelectorAll('[data-surf]').forEach(tr => tr.querySelectorAll('[data-s]').forEach(el => el.addEventListener('input', () => { r.surfaces[Number(tr.dataset.surf)][el.dataset.s] = el.value; calc(); })));
      card.querySelectorAll('[data-remove-surf]').forEach(b => b.onclick = () => { r.surfaces.splice(Number(b.dataset.removeSurf), 1); draw(); });
      card.querySelector('[data-add-surf]').onclick = () => { r.surfaces.push({ label: 'Otra superficie', area: '', kW: '' }); draw(); };
      card.querySelector('[data-remove-room]')?.addEventListener('click', () => { st.rooms.splice(Number(card.dataset.room), 1); draw(); });
    });
    calc();
  };
  ['tIn', 'tOut', 'q50', 'n', 'tFlow', 'tReturn'].forEach(n => root.querySelector(`[name=${n}]`).addEventListener('input', e => { st[n] = e.target.value; calc(); }));
  root.querySelector('[name=locality]').onchange = e => { st.locality = e.target.value; const l = LOCALITIES[Number(e.target.value)]; if (l && st.tOut === '') root.querySelector('[name=tOut]').placeholder = `${fmt(l.tMin, 1)} (tabla 2)`; calc(); };
  root.querySelector('#add-heat-room').onclick = () => { st.rooms.push(newHeatRoom(st.rooms.length + 1)); draw(); };
  draw();
}

/* ─────────── Datos de la norma ─────────── */
export function renderNormSheet(root, back) {
  root.innerHTML = `${heading('GAS · NORMA', 'Datos de la norma', esc(NORM_NOTE), 'back-gas-norm')}
  <section class="panel"><h2>Prueba de hermeticidad</h2><p>${esc(TIGHTNESS_TEST.text)}</p><p class="muted">${esc(TIGHTNESS_TEST.ref)}. Prueba de obstrucción: sacar los tapones y abrir los robinetes de cada artefacto uno por uno, comprobando que sale aire. Conductos: sin obstrucciones ni fisuras en todo su recorrido.</p></section>
  <section class="panel"><h2>Presión de suministro</h2><table class="rf-table"><tbody><tr><td>Gas natural</td><td class="num">normal ${SUPPLY_PRESSURE.natural.normal} mm c.a. (${SUPPLY_PRESSURE.natural.min} a ${SUPPLY_PRESSURE.natural.max})</td></tr><tr><td>Gas envasado</td><td class="num">normal ${SUPPLY_PRESSURE.glp.normal} mm c.a. (${SUPPLY_PRESSURE.glp.min} a ${SUPPLY_PRESSURE.glp.max})</td></tr></tbody></table><p class="muted">${esc(SUPPLY_PRESSURE.ref)}. 10 mm c.a. ≈ 1 mbar ≈ 0,1 kPa.</p></section>
  <section class="panel"><h2>Criterios de ubicación</h2><ul class="rf-causes">
    <li>Dormitorios y baños: solo artefactos de cámara estanca (tiro balanceado) (6.7 g y 6.7.4 b).</li>
    <li>Calefactores de cámara abierta: con dispositivo de seguridad por corte total de llama (6.7.4 b).</li>
    <li>Pasos a dormitorios: calefactor de cámara abierta con conducto, hasta 50 kcal/h por m³ de dormitorios + paso, con rejilla de 390 cm² al ambiente contiguo; nunca infrarrojos (6.7 h).</li>
    <li>Infrarrojos: locales de 15 m³ o más que linden con el exterior, hasta 50 kcal/h por m³ (6.7.4.1).</li>
    <li>Calefón o termotanque en la cocina: al menos 7 m³ y la ventilación del capítulo VII (6.7.3.1).</li>
    <li>Calderas de cámara abierta en cocinas: 15 m³ hasta 15.000 kcal/h, 20 m³ hasta 20.000, 25 m³ hasta 25.000, 30 m³ hasta 30.000 y 40 m³ hasta 40.000 (6.7.3.2).</li>
    <li>Gas envasado: artefactos nunca en subsuelos (6.7 d).</li>
    <li>Pérdida de carga máxima entre el medidor y cada artefacto: 10 mm c.a. con todos funcionando (5.2.8 c).</li></ul></section>
  <section class="panel"><h2>Sobre el proyecto NAG-200 (2025)</h2><p>El ENARGAS puso en consulta pública una versión nueva (Res. 753/2025, prorrogada por la Res. 802/2025) que cambia el método de cálculo de cañerías (fórmula de Renouard), la prueba de hermeticidad (150 mbar) y la ventilación (4 cm² por kW). Hasta que se apruebe, rige la de 1982 y la app calcula con ella.</p></section>`;
  root.querySelector('#back-gas-norm').onclick = back;
}
export { flowM3h, maxPowerByVolume };
