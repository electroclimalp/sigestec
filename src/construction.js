// Cambios 154–157 (v0.6.31): espacio propio del oficio Construcción, armado igual que Gas y Refrigeración.
// El centro del oficio es el cómputo y el presupuesto por rubros de cada obra; las herramientas computan materiales
// con respaldo normativo (CIRSOC, IRAM) o con reglas de práctica marcadas. No se calculan estructuras.
import { NOT_STRUCTURAL, REGULATIONS, UNITS, MORTARS, MORTAR_NOTE, JOINT, WALL_LIMITS_REF, EXPOSURE, EXPOSURE_NOTE, AIR_REF, COVERS, COVERS_REF, CONCRETE_CLASSES, PLAIN_MIXES, BAR_DIAMETERS, STEEL_REF, PRACTICE } from './construction-norms.js';
import { num, roomTakeoff, masonry, concreteVolume, concrete, rebar, barMass, mesh, mergeMaterials } from './construction-calc.js';
import { BAR_LENGTH } from './construction-norms.js';
import { LABOR_FOR } from './construction-catalog.js';
import { renderWorkList, addItemToWork } from './construction-works.js';
import { esc, fmt, verdict, matTable, practice, toolScreen } from './construction-shared.js';
import { renderFinishTool, renderPaintTool, renderRoofTool, renderDrywallTool, renderExcavationTool, renderThermalTool } from './construction-tools.js';

const v = (s, k, d) => (s && s[k] !== undefined ? s[k] : d);
// Cambio 181: pasos del modo clase y reporte a la Calculadora.
const PRACT = 'Regla de práctica (se puede cambiar el valor)';
const reportTo = (hook, state, steps, out) => { if (!hook) return; let sp = []; try { sp = steps() || []; } catch (e) { console.error(e); } hook.report(state, sp, out); };

export function renderConstructionRoot(root, back = () => {}) {
  const card = (id, icon, title, text) => `<button class="module-card" id="${id}"><span class="module-icon">${icon}</span><strong>${title}</strong><small>${text}</small></button>`;
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">OPERACIONES TÉCNICAS</p><h1>Construcción</h1><p class="muted">Cómputo de materiales, presupuesto por rubros y seguimiento de obra.</p></div></div>
  <section class="module-grid">
    ${card('open-cn-works', '🏗', 'Obras: cómputo y presupuesto', 'Cada obra con su cómputo por rubros, presupuesto, parte diario, controles, certificados y actas.')}
    ${card('open-cn-rooms', '▦', 'Cómputo por ambientes', 'Superficies de pisos, paredes, cielorrasos y zócalos a partir de las medidas de cada ambiente.')}
    ${card('open-cn-masonry', '🧱', 'Mampostería', 'Ladrillos o bloques y mortero por m², con las juntas y morteros de la CIRSOC 501-E.')}
    ${card('open-cn-concrete', '⬛', 'Hormigón', 'Volumen por elemento y clase mínima según la exposición (CIRSOC 201-2025), con aviso de heladas.')}
    ${card('open-cn-rebar', '⌗', 'Hierro', 'Kilos y barras de 12 m a partir de la planilla de armaduras del profesional, y mallas.')}
    ${card('open-cn-finish', '▤', 'Revoques, contrapisos y cerámicos', 'Mezclas por m², carpetas, contrapisos, piezas, adhesivo y desperdicio.')}
    ${card('open-cn-paint', '🖌', 'Pintura', 'Litros y envases según superficie, manos y rendimiento del producto.')}
    ${card('open-cn-roof', '⌂', 'Cubiertas y madera', 'Chapas por faldón con solape, y madera en pies cuadrados.')}
    ${card('open-cn-drywall', '▯', 'Construcción en seco', 'Placas, montantes y soleras para tabiques y cielorrasos.')}
    ${card('open-cn-excavation', '⛏', 'Excavación', 'Volumen de zanjas y bases, esponjamiento y volquetes.')}
    ${card('open-cn-thermal', '❄', 'Aislación térmica', 'K de muros y techos capa por capa, comparado con los niveles de la IRAM 11605.')}
    ${card('open-cn-norms', '§', 'Reglamentos y datos', 'Qué reglamento rige cada cosa, juntas, morteros, recubrimientos y exposición del hormigón.')}
  </section>
  <p class="local-note">${esc(NOT_STRUCTURAL)} Trabajos, presupuestos y listados de Construcción también están en Gestión documental.</p>`;
  const self = () => renderConstructionRoot(root, back);
  const go = { 'open-cn-works': () => renderWorkList(root, self), 'open-cn-rooms': () => renderRoomsTool(root, self), 'open-cn-masonry': () => renderMasonryTool(root, self), 'open-cn-concrete': () => renderConcreteTool(root, self), 'open-cn-rebar': () => renderRebarTool(root, self), 'open-cn-finish': () => renderFinishTool(root, self), 'open-cn-paint': () => renderPaintTool(root, self), 'open-cn-roof': () => renderRoofTool(root, self), 'open-cn-drywall': () => renderDrywallTool(root, self), 'open-cn-excavation': () => renderExcavationTool(root, self), 'open-cn-thermal': () => renderThermalTool(root, self), 'open-cn-norms': () => renderNormSheet(root, self) };
  Object.entries(go).forEach(([id, fn]) => { root.querySelector(`#${id}`).onclick = fn; });
}

/* ─────────── C1: cómputo por ambientes ─────────── */
export function renderRoomsTool(root, back, hook = null) {
  const rooms = [{ id: crypto.randomUUID(), name: 'Ambiente 1', length: '', width: '', height: '2.60' }], openings = [];
  let deductOver = '0';
  const pf = hook?.prefill;
  if (pf && Array.isArray(pf.rooms) && pf.rooms.length) { rooms.splice(0, rooms.length, ...JSON.parse(JSON.stringify(pf.rooms))); if (Array.isArray(pf.openings)) openings.push(...JSON.parse(JSON.stringify(pf.openings))); if (pf.deductOver !== undefined) deductOver = String(pf.deductOver); }
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">CONSTRUCCIÓN · AMBIENTES</p><h1>Cómputo por ambientes</h1><p class="muted">Medidas interiores en metros. Las aberturas se descuentan de las paredes y las puertas, del zócalo.</p></div><button class="secondary" id="back-cn-rooms">← Construcción</button></div>
  <section class="panel"><div class="section-title"><div><h2>Ambientes</h2></div><button class="primary" id="add-room">＋ Ambiente</button></div><div id="cn-rooms"></div>
    <div class="section-title"><div><h2>Aberturas</h2><p class="muted">Puertas y ventanas de cada ambiente (ancho × alto).</p></div><button class="secondary" id="add-opening">＋ Abertura</button></div><div id="cn-openings"></div>
    <div class="form-grid rf-grid-4"><label>Descontar aberturas<select id="cn-deduct"><option value="0">Todas</option><option value="0.5">Solo las de más de 0,50 m²</option><option value="1">Solo las de más de 1 m²</option><option value="2">Solo las de más de 2 m²</option></select></label></div><p class="muted">El criterio de descuento depende de cómo cotice cada uno: algunas listas descuentan solo las aberturas grandes porque el corte de los vanos lleva trabajo. Queda escrito en el ítem.</p></section>
  <section class="panel"><h2>Resultado</h2><div id="cn-rooms-result"></div></section>`;
  root.querySelector('#back-cn-rooms').onclick = back;
  const out = root.querySelector('#cn-rooms-result');
  root.querySelector('#cn-deduct').value = deductOver;
  const calc = () => { calc0(); reportTo(hook, { rooms, openings, deductOver }, () => roomTakeoff(rooms, openings, { deductOver }).rows.filter(x => x.floor > 0).slice(0, 8).map(x => ({ title: x.name, formula: 'Piso = largo × ancho · Paredes = 2 × (largo + ancho) × alto − aberturas · Zócalo = perímetro − puertas', values: `Piso ${fmt(x.floor)} m² · paredes ${fmt(x.wallsGross)} − ${fmt(x.openings)} = ${fmt(x.walls)} m² · zócalo ${fmt(x.perimeter)} m − puertas = ${fmt(x.skirting)} m`, ref: 'Cómputo métrico (medidas interiores)' })), out); };
  const calc0 = () => {
    const r = roomTakeoff(rooms, openings, { deductOver });
    const t = r.totals, crit = deductOver === '0' ? 'aberturas descontadas' : `descontadas las aberturas de más de ${String(deductOver).replace('.', ',')} m²`;
    out.innerHTML = `<table class="rf-table"><thead><tr><th>Ambiente</th><th class="num">Piso</th><th class="num">Paredes (neto)</th><th class="num">Aberturas</th><th class="num">Zócalo</th></tr></thead><tbody>${r.rows.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${fmt(x.floor)} m²</td><td class="num">${fmt(x.walls)} m²</td><td class="num">${fmt(x.openings)} m²</td><td class="num">${fmt(x.skirting)} m</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>${fmt(t.floor)} m²</b></td><td class="num"><b>${fmt(t.walls)} m²</b></td><td class="num">${fmt(t.openings)} m²</td><td class="num"><b>${fmt(t.skirting)} m</b></td></tr></tbody></table>
    <p class="muted">Cielorraso: ${fmt(t.ceiling)} m² · Volumen: ${fmt(t.volume)} m³ · ${esc(crit)}.</p>
    <div class="modal-actions">${[['floor', 'Pisos', 'floors', 'Piso', 'm²', t.floor, 'tiles:floor'], ['walls', 'Paredes (revoque o pintura)', 'render', 'Revoque de paredes interiores', 'm²', t.walls, 'render:coarse'], ['ceiling', 'Cielorraso', 'ceiling', 'Cielorraso', 'm²', t.ceiling, 'drywall:ceiling'], ['skirting', 'Zócalos', 'skirting', 'Zócalo', 'metro', t.skirting, 'skirting']].map(([k, label]) => `<button class="secondary" data-room-add="${k}" ${t[k] > 0 ? '' : 'disabled'}>Agregar ${esc(label.toLocaleLowerCase('es'))} a una obra</button>`).join('')}</div>`;
    out.querySelectorAll('[data-room-add]').forEach(b => b.onclick = () => {
      const map = { floor: ['floors', 'Piso', 'm²', t.floor, 'tiles:floor'], walls: ['render', 'Revoque de paredes interiores', 'm²', t.walls, 'render:coarse'], ceiling: ['ceiling', 'Cielorraso', 'm²', t.ceiling, 'drywall:ceiling'], skirting: ['skirting', 'Zócalo', 'metro', t.skirting, 'skirting'] }[b.dataset.roomAdd];
      addItemToWork(root, { rubro: map[0], name: `${map[1]} (${r.rows.map(x => x.name).join(', ')})`, unit: map[2], qty: map[3], laborId: LABOR_FOR[map[4]] || '', materials: [], source: `Cómputo por ambientes, ${crit}` });
    });
  };
  const drawRooms = () => {
    root.querySelector('#cn-rooms').innerHTML = rooms.map((r, i) => `<div class="form-grid rf-grid-4 rf-row" data-room="${i}"><label>Nombre<input data-f="name" maxlength="40" value="${esc(r.name)}"></label><label>Largo <span class="optional">(m)</span><input data-f="length" inputmode="decimal" value="${esc(r.length)}"></label><label>Ancho <span class="optional">(m)</span><input data-f="width" inputmode="decimal" value="${esc(r.width)}"></label><label>Alto <span class="optional">(m)</span><input data-f="height" inputmode="decimal" value="${esc(r.height)}"></label>${rooms.length > 1 ? `<button type="button" class="text-button danger" data-del-room="${i}">Quitar</button>` : ''}</div>`).join('');
    root.querySelectorAll('[data-room]').forEach(el => el.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('input', () => { rooms[Number(el.dataset.room)][inp.dataset.f] = inp.value; if (inp.dataset.f === 'name') drawOpenings(); calc(); })));
    root.querySelectorAll('[data-del-room]').forEach(b => b.onclick = () => { const gone = rooms.splice(Number(b.dataset.delRoom), 1)[0]; for (let k = openings.length - 1; k >= 0; k--) if (openings[k].roomId === gone.id) openings.splice(k, 1); drawRooms(); drawOpenings(); calc(); });
  };
  const drawOpenings = () => {
    root.querySelector('#cn-openings').innerHTML = openings.length ? openings.map((o, i) => `<div class="form-grid rf-grid-4 rf-row" data-op="${i}"><label>Ambiente<select data-f="roomId">${rooms.map(r => `<option value="${r.id}" ${r.id === o.roomId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label><label>Tipo<select data-f="type"><option value="door" ${o.type === 'door' ? 'selected' : ''}>Puerta</option><option value="window" ${o.type === 'window' ? 'selected' : ''}>Ventana</option></select></label><label>Ancho × alto <span class="optional">(m)</span><span class="cn-pair"><input data-f="width" inputmode="decimal" value="${esc(o.width)}"><input data-f="height" inputmode="decimal" value="${esc(o.height)}"></span></label><label>Cantidad<input data-f="count" inputmode="numeric" value="${esc(o.count)}"></label><button type="button" class="text-button danger" data-del-op="${i}">Quitar</button></div>`).join('') : '<p class="muted">Sin aberturas cargadas.</p>';
    root.querySelectorAll('[data-op]').forEach(el => el.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => { openings[Number(el.dataset.op)][inp.dataset.f] = inp.value; calc(); })));
    root.querySelectorAll('[data-del-op]').forEach(b => b.onclick = () => { openings.splice(Number(b.dataset.delOp), 1); drawOpenings(); calc(); });
  };
  root.querySelector('#add-room').onclick = () => { rooms.push({ id: crypto.randomUUID(), name: `Ambiente ${rooms.length + 1}`, length: '', width: '', height: rooms[rooms.length - 1]?.height || '2.60' }); drawRooms(); drawOpenings(); calc(); };
  root.querySelector('#add-opening').onclick = () => { openings.push({ roomId: rooms[0].id, type: 'door', width: '0.80', height: '2.05', count: '1' }); drawOpenings(); calc(); };
  root.querySelector('#cn-deduct').onchange = e => { deductOver = e.target.value; calc(); };
  drawRooms(); drawOpenings(); calc();
}

/* ─────────── C2: mampostería ─────────── */
export function renderMasonryTool(root, back, hook = null) {
  toolScreen(root, back, { hook, steps: s => { const r = masonry({ ...s }); const header = s.bond === 'header' && !r.unit.hollow, face = header ? num(s.W) : num(s.L), j = num(s.joint);
      return [{ title: 'Mampuestos por m²', formula: 'n = 1 ÷ ((largo + junta) × (alto + junta))', values: `1.000.000 ÷ ((${fmt(face, 0)} + ${fmt(j, 0)}) × (${fmt(num(s.H), 0)} + ${fmt(j, 0)})) = ${fmt(r.perM2, 1)} u/m²`, ref: 'Geometría del muro; junta según CIRSOC 501-E' },
        { title: 'Cantidad', formula: 'N = superficie × n × (1 + desperdicio)', values: `${fmt(num(s.area))} × ${fmt(r.perM2, 1)} × ${fmt(1 + num(s.waste) / 100, 2)} = ${fmt(r.units, 0)} u`, ref: PRACT + ' para el desperdicio' },
        { title: 'Mortero', formula: 'V = superficie × (espesor − volumen de mampuestos por m²)', values: `${fmt(num(s.area))} m² × ${fmt(r.mortarPerM2, 3)} m³/m² = ${fmt(r.mortarM3, 3)} m³`, ref: `Mortero ${r.mortar.id}: ${r.mortar.ref}` }]; },
    id: 'cn-masonry', eyebrow: 'MAMPOSTERÍA', title: 'Mampostería', sub: 'Superficie neta del muro (ya descontadas las aberturas). Las medidas del mampuesto se pueden cambiar por las del corralón.',
    fields: s => { const u = UNITS.find(x => x.id === v(s, 'unitId', 'common')) || UNITS[0]; return [
      { k: 'unitId', label: 'Mampuesto', type: 'select', value: v(s, 'unitId', 'common'), options: UNITS.map(x => [x.id, x.label]) },
      ...(u.hollow ? [] : [{ k: 'bond', label: 'Aparejo', type: 'select', value: v(s, 'bond', 'stretcher'), options: [['stretcher', 'A soga (muro del ancho del ladrillo)'], ['header', 'A tizón (muro del largo del ladrillo)']] }]),
      { k: 'area', label: 'Superficie del muro', hint: 'm²', value: v(s, 'area', '') },
      { k: 'L', label: 'Largo del mampuesto', hint: 'mm', value: s && s.unitId === s._u ? s.L : u.L }, { k: 'H', label: 'Alto', hint: 'mm', value: s && s.unitId === s._u ? s.H : u.H }, { k: 'W', label: 'Ancho', hint: 'mm', value: s && s.unitId === s._u ? s.W : u.W },
      { k: 'joint', label: 'Junta', hint: '10 a 15 mm', value: v(s, 'joint', JOINT.def) },
      { k: 'mortarId', label: 'Mortero de asiento', type: 'select', value: v(s, 'mortarId', 'N6'), options: MORTARS.map(m => [m.id, m.label]) },
      { k: 'waste', label: 'Desperdicio de mampuestos', hint: '%', value: v(s, 'waste', 5) }]; },
    calc: s => {
      if (s._u !== s.unitId) { const u = UNITS.find(x => x.id === s.unitId) || UNITS[0]; Object.assign(s, { L: u.L, H: u.H, W: u.W, _u: s.unitId }); }
      const r = masonry({ ...s, area: s.area }); if (!(num(s.area) > 0)) return { html: `<p class="muted">Cargá la superficie del muro. Rinde ${fmt(r.perM2, 1)} mampuestos por m² y ${fmt(r.mortarPerM2, 3)} m³ de mortero por m².</p>` };
      const key = r.unit.id === 'common' ? `masonry:common:${s.bond || 'stretcher'}` : `masonry:${r.unit.id}`, laborId = LABOR_FOR[key] || '', laborM3 = ['con-0703', 'con-0705'].includes(laborId);
      return { html: `<div class="cn-kpis"><div><span>Por m²</span><b>${fmt(r.perM2, 1)} u</b></div><div><span>Mampuestos (con ${fmt(s.waste, 0)} % de desperdicio)</span><b>${fmt(r.units, 0)} u</b></div><div><span>Mortero</span><b>${fmt(r.mortarM3, 3)} m³</b></div><div><span>Espesor del muro sin revoque</span><b>${fmt(r.thicknessMm / 10, 1)} cm</b></div></div>
        ${matTable(r.materials)}${r.warnings.map(w => verdict('warn', esc(w))).join('')}
        <p class="muted">Junta: ${esc(JOINT.ref)}. Mortero ${esc(r.mortar.label)}: ${esc(r.mortar.ref)}. ${esc(MORTAR_NOTE)} Conversión del mortero a bolsas y m³: ${practice()}.</p>
        ${r.limits ? `<p class="muted">Si el muro es portante y la obra está en zona sísmica 0, con este espesor la altura de planta máxima es ${fmt(r.limits.height, 1)} m y la distancia entre soportes verticales, ${fmt(r.limits.span, 1)} m${r.limits.note ? ` (${esc(r.limits.note)})` : ''} — ${esc(WALL_LIMITS_REF)}.</p>` : ''}`,
        item: { rubro: 'masonry', name: `Mampostería de ${r.unit.label.toLocaleLowerCase('es')}${r.unit.hollow ? '' : s.bond === 'header' ? ' a tizón' : ' a soga'}`, unit: 'm²', qty: num(s.area), laborQty: laborM3 ? r.volumeM3 : undefined, laborUnit: laborM3 ? 'm³' : undefined, laborId, materials: r.materials, source: `Mampostería, junta ${s.joint} mm, mortero ${r.mortar.id}` } };
    }, note: `Cantidad de mampuestos = superficie ÷ ((largo + junta) × (alto + junta)). Mortero = volumen del muro − volumen de los mampuestos. ${esc(NOT_STRUCTURAL)}` });
}

/* ─────────── C3: hormigón ─────────── */
export function renderConcreteTool(root, back, hook = null) {
  const ELEMENTS = [['base', 'Bases', 'found', 'prism'], ['footing', 'Cimientos y vigas de fundación', 'found', 'prism'], ['raft', 'Platea', 'found', 'slab'], ['column', 'Columnas', 'struct', 'prism'], ['beam', 'Vigas y encadenados', 'struct', 'prism'], ['slab', 'Losas', 'struct', 'slab'], ['subfloor', 'Contrapiso o vereda (no estructural)', 'subfloor', 'slab'], ['lean', 'Hormigón de limpieza (no estructural)', 'found', 'slab']];
  toolScreen(root, back, { hook, steps: s => { const el = ELEMENTS.find(e => e[0] === s.element) || ELEMENTS[4], slab = el[3] === 'slab', plain = ['subfloor', 'lean'].includes(el[0]), vol = concreteVolume({ shape: el[3], ...s }), r = concrete({ volume: vol, mode: plain ? (s.mode || 'plain') : 'ready', cls: s.cls || 'H-25', waste: s.waste, exposureId: s.exposureId || 'A1' });
      const out = [{ title: 'Volumen', formula: slab ? 'V = superficie × espesor' : 'V = largo × ancho × alto × cantidad', values: slab ? `${fmt(num(s.area))} m² × ${fmt(num(s.thick) / 100, 3)} m = ${fmt(vol, 3)} m³` : `${fmt(num(s.length))} × ${fmt(num(s.width))} × ${fmt(num(s.height))} × ${fmt(Math.max(1, num(s.count) || 1), 0)} = ${fmt(vol, 3)} m³`, ref: 'Medidas del proyecto' },
        { title: 'A pedir', formula: 'V pedido = V × (1 + desperdicio)', values: `${fmt(vol, 3)} × ${fmt(1 + num(s.waste) / 100, 2)} = ${fmt(r.order)} m³`, ref: PRACT }];
      if (!plain) out.push({ title: 'Clase mínima por exposición', formula: 'Según la clase de exposición del elemento', values: `${r.exposure.id} → ${r.exposure.minClass}, a/c ≤ ${fmt(r.exposure.wc)}`, ref: r.exposure.ref });
      return out; },
    id: 'cn-concrete', eyebrow: 'HORMIGÓN', title: 'Hormigón', sub: 'Volumen por elemento con las medidas del proyecto. Para estructura, hormigón elaborado de la clase que fija el proyecto.',
    fields: s => { const el = ELEMENTS.find(e => e[0] === v(s, 'element', 'beam')) || ELEMENTS[4], slab = el[3] === 'slab', plain = ['subfloor', 'lean'].includes(el[0]); return [
      { k: 'element', label: 'Elemento', type: 'select', value: el[0], options: ELEMENTS.map(e => [e[0], e[1]]) },
      ...(slab ? [{ k: 'area', label: 'Superficie', hint: 'm²', value: v(s, 'area', '') }, { k: 'thick', label: 'Espesor', hint: 'cm', value: v(s, 'thick', '') }]
        : [{ k: 'length', label: 'Largo', hint: 'm', value: v(s, 'length', '') }, { k: 'width', label: 'Ancho', hint: 'm', value: v(s, 'width', '') }, { k: 'height', label: 'Alto', hint: 'm', value: v(s, 'height', '') }, { k: 'count', label: 'Cantidad', value: v(s, 'count', 1) }]),
      { k: 'mode', label: 'Hormigón', type: 'select', value: plain ? v(s, 'mode', 'plain') : 'ready', options: plain ? [['plain', 'Hecho en obra (dosificación de práctica)'], ['ready', 'Elaborado']] : [['ready', 'Elaborado (estructural)']] },
      ...(v(s, 'mode', plain ? 'plain' : 'ready') === 'plain' && plain ? [{ k: 'mixId', label: 'Dosificación', type: 'select', value: v(s, 'mixId', el[0] === 'subfloor' ? 'rubble' : 'lean'), options: PLAIN_MIXES.map(m => [m.id, m.label]) }]
        : [{ k: 'cls', label: 'Clase', type: 'select', value: v(s, 'cls', 'H-25'), options: CONCRETE_CLASSES.map(c => [c, c]) }, { k: 'exposureId', label: 'Clase de exposición', type: 'select', value: v(s, 'exposureId', 'A1'), options: EXPOSURE.map(e => [e.id, e.label]) }]),
      { k: 'waste', label: 'Desperdicio', hint: '%', value: v(s, 'waste', 5) }]; },
    calc: s => {
      const el = ELEMENTS.find(e => e[0] === s.element) || ELEMENTS[4], plain = ['subfloor', 'lean'].includes(el[0]);
      const mode = plain ? (s.mode || 'plain') : 'ready';
      const vol = concreteVolume({ shape: el[3], ...s }); if (!(vol > 0)) return null;
      const r = concrete({ volume: vol, mode, cls: s.cls || 'H-25', mixId: s.mixId || (el[0] === 'subfloor' ? 'rubble' : 'lean'), waste: s.waste, exposureId: s.exposureId || 'A1' });
      const exp = r.exposure;
      return { html: `<div class="cn-kpis"><div><span>Volumen geométrico</span><b>${fmt(vol, 3)} m³</b></div><div><span>A pedir (con ${fmt(s.waste, 0)} % de desperdicio)</span><b>${fmt(r.order)} m³</b></div>${mode === 'ready' ? `<div><span>Clase mínima para ${esc(exp.id)}</span><b>${esc(exp.minClass)} · a/c ≤ ${fmt(exp.wc)}</b></div>` : ''}</div>
        ${matTable(r.materials)}${r.warnings.map(w => verdict(/mínimo/.test(w) ? 'bad' : 'warn', esc(w))).join('')}
        ${mode === 'ready' ? `<p class="muted">${esc(exp.ref)}. ${esc(EXPOSURE_NOTE)}</p>` : `<p class="muted">${practice(`Dosificación ${esc(r.mix.label)}. Conversión a materiales sueltos con factor ${fmt(1.5)}.`)}</p>`}`,
        item: { rubro: el[2], name: `${el[1]}${mode === 'ready' ? ` de hormigón ${s.cls || 'H-25'}` : ''}`, unit: el[3] === 'slab' && plain ? 'm²' : 'm³', qty: el[3] === 'slab' && plain ? num(s.area) : vol, laborId: LABOR_FOR[`concrete:${el[0]}`] || (el[0] === 'subfloor' ? LABOR_FOR[`subfloor:${s.mixId || 'rubble'}`] : '') || '', materials: r.materials, notes: r.warnings, source: mode === 'ready' ? `Hormigón elaborado, exposición ${exp.id}` : 'Hormigón no estructural' } };
    }, note: `${esc(AIR_REF)} Si el hormigón estructural se hace en obra, la dosificación la define el profesional o un laboratorio (CIRSOC 200-2024). ${esc(NOT_STRUCTURAL)}` });
}

/* ─────────── C4: hierro ─────────── */
export function renderRebarTool(root, back, hook = null) {
  const rows = [{ d: '8', length: '', count: '' }];
  const pf = hook?.prefill; if (pf && Array.isArray(pf.rows) && pf.rows.length) rows.splice(0, rows.length, ...JSON.parse(JSON.stringify(pf.rows)));
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">CONSTRUCCIÓN · HIERRO</p><h1>Hierro</h1><p class="muted">Cargá la planilla de armaduras del proyecto: diámetro, largo de cada barra cortada (con ganchos y empalmes) y cantidad.</p></div><button class="secondary" id="back-cn-rebar">← Construcción</button></div>
  <section class="panel"><div class="section-title"><div><h2>Planilla de armaduras</h2></div><button class="primary" id="add-bar">＋ Posición</button></div><div id="cn-bars"></div>
    <div class="form-grid rf-grid-4"><label>Desperdicio por recortes <span class="optional">(%)</span><input id="cn-bar-waste" inputmode="decimal" value="5"></label><label>Malla: superficie <span class="optional">(m²)</span><input id="cn-mesh-area" inputmode="decimal"></label><label>Malla: solape <span class="optional">(%)</span><input id="cn-mesh-lap" inputmode="decimal" value="15"></label></div></section>
  <section class="panel"><div class="section-title"><div><h2>Resultado</h2></div><button class="primary" id="cn-rebar-add" disabled>Agregar a una obra</button></div><div id="cn-rebar-result"></div>
    <p class="local-note">${esc(STEEL_REF)}. Recubrimientos (${esc(COVERS_REF)}): ${COVERS.map(c => `${esc(c.label.toLocaleLowerCase('es'))} ${c.ctrl}/${c.noCtrl} mm`).join('; ')} (con control / sin control de ejecución). Desperdicio y solape de mallas: ${practice()}. ${esc(NOT_STRUCTURAL)}</p></section>`;
  root.querySelector('#back-cn-rebar').onclick = back;
  const out = root.querySelector('#cn-rebar-result'), addBtn = root.querySelector('#cn-rebar-add');
  let item = null;
  if (pf) { if (pf.waste !== undefined) root.querySelector('#cn-bar-waste').value = pf.waste; if (pf.meshArea !== undefined) root.querySelector('#cn-mesh-area').value = pf.meshArea; if (pf.meshLap !== undefined) root.querySelector('#cn-mesh-lap').value = pf.meshLap; }
  const calc = () => { calc0(); const waste = root.querySelector('#cn-bar-waste').value, meshArea = root.querySelector('#cn-mesh-area').value, meshLap = root.querySelector('#cn-mesh-lap').value;
    reportTo(hook, { rows, waste, meshArea, meshLap }, () => { const r = rebar(rows, { waste }), m = mesh({ area: meshArea, lap: meshLap });
      return [...r.lines.map(l => ({ title: `Ø${l.d} mm`, formula: `kg = metros × (1 + desperdicio) × kg/m · barras = metros × (1 + desperdicio) ÷ ${BAR_LENGTH} m`, values: `${fmt(l.length)} m × ${fmt(1 + num(waste) / 100, 2)} × ${fmt(l.kgPerM, 3)} = ${fmt(l.kg)} kg · ${l.bars} barras`, ref: STEEL_REF })),
        ...(m.panels ? [{ title: 'Malla', formula: 'Paños = superficie × (1 + solape) ÷ (2,4 × 6 m)', values: `${fmt(num(meshArea))} × ${fmt(1 + num(meshLap) / 100, 2)} ÷ 14,4 = ${m.panels} paños`, ref: PRACT }] : [])]; }, out); };
  const calc0 = () => {
    const r = rebar(rows, { waste: root.querySelector('#cn-bar-waste').value }), m = mesh({ area: root.querySelector('#cn-mesh-area').value, lap: root.querySelector('#cn-mesh-lap').value });
    const materials = mergeMaterials([...r.materials, ...m.materials]);
    item = materials.length ? { rubro: 'struct', name: 'Armaduras de acero', unit: 'kg', qty: r.kg, laborId: '', materials, source: 'Planilla de armaduras del proyecto' } : null;
    addBtn.disabled = !item;
    out.innerHTML = r.lines.length || m.panels ? `${r.lines.length ? `<table class="rf-table"><thead><tr><th>Diámetro</th><th class="num">Metros</th><th class="num">kg/m</th><th class="num">kg (con desperdicio)</th><th class="num">Barras de 12 m</th></tr></thead><tbody>${r.lines.map(l => `<tr><td>Ø${l.d}</td><td class="num">${fmt(l.length)}</td><td class="num">${fmt(l.kgPerM, 3)}</td><td class="num">${fmt(l.kg)}</td><td class="num">${l.bars}</td></tr>`).join('')}<tr><td><b>Total</b></td><td></td><td></td><td class="num"><b>${fmt(r.kg)} kg</b></td><td></td></tr></tbody></table>` : ''}${m.panels ? `<p>Malla electrosoldada 2,4 × 6 m: <b>${m.panels} paños</b>.</p>` : ''}` : '<p class="muted">Cargá al menos una posición o la superficie de malla.</p>';
  };
  const draw = () => {
    root.querySelector('#cn-bars').innerHTML = rows.map((r, i) => `<div class="form-grid rf-grid-4 rf-row" data-bar="${i}"><label>Diámetro<select data-f="d">${BAR_DIAMETERS.map(d => `<option value="${d}" ${String(d) === String(r.d) ? 'selected' : ''}>Ø${d} mm · ${fmt(barMass(d), 3)} kg/m</option>`).join('')}</select></label><label>Largo de cada barra <span class="optional">(m)</span><input data-f="length" inputmode="decimal" value="${esc(r.length)}"></label><label>Cantidad<input data-f="count" inputmode="numeric" value="${esc(r.count)}"></label>${rows.length > 1 ? `<button type="button" class="text-button danger" data-del-bar="${i}">Quitar</button>` : ''}</div>`).join('');
    root.querySelectorAll('[data-bar]').forEach(el => el.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => { rows[Number(el.dataset.bar)][inp.dataset.f] = inp.value; calc(); })));
    root.querySelectorAll('[data-del-bar]').forEach(b => b.onclick = () => { rows.splice(Number(b.dataset.delBar), 1); draw(); });
    calc();
  };
  ['#cn-bar-waste', '#cn-mesh-area', '#cn-mesh-lap'].forEach(sel => root.querySelector(sel).addEventListener('input', calc));
  root.querySelector('#add-bar').onclick = () => { rows.push({ d: '6', length: '', count: '' }); draw(); };
  addBtn.onclick = () => item && addItemToWork(root, item);
  draw();
}

/* ─────────── Reglamentos y datos ─────────── */
export function renderNormSheet(root, back) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">CONSTRUCCIÓN · REGLAMENTOS</p><h1>Reglamentos y datos</h1><p class="muted">Lo que rige cada cosa, verificado al 11/12/2026.</p></div><button class="secondary" id="back-cn-norms">← Construcción</button></div>
  <section class="panel"><h2>Reglamentos vigentes</h2><table class="rf-table"><thead><tr><th>Reglamento</th><th>Qué regula</th><th>Estado</th></tr></thead><tbody>${REGULATIONS.map(r => `<tr><td><b>${esc(r.code)}</b></td><td>${esc(r.scope)}</td><td>${esc(r.status)}</td></tr>`).join('')}</tbody></table>
    ${verdict('warn', '<b>Mampostería en la cordillera:</b> el CIRSOC 501-E-2023 solo vale en zona sísmica 0. Fuera de esa zona la mampostería se rige por el INPRES-CIRSOC 103, Parte III, y la define el profesional. Cargá la zona sísmica en los datos de la obra.')}</section>
  <section class="panel"><h2>Hormigón: clase mínima por exposición</h2><table class="rf-table"><thead><tr><th>Exposición</th><th>Hormigón mínimo</th><th class="num">a/c máxima</th></tr></thead><tbody>${EXPOSURE.map(e => `<tr><td>${esc(e.label)}</td><td>${esc(e.minClass)}${e.air ? ' con aire incorporado' : ''}</td><td class="num">${fmt(e.wc)}</td></tr>`).join('')}</tbody></table><p class="muted">${esc(EXPOSURE[0].ref)}. ${esc(EXPOSURE_NOTE)} ${esc(AIR_REF)}</p>
    <h3>Recubrimientos mínimos (mm)</h3><table class="rf-table"><thead><tr><th>Elemento</th><th class="num">Con control</th><th class="num">Sin control</th></tr></thead><tbody>${COVERS.map(c => `<tr><td>${esc(c.label)}</td><td class="num">${c.ctrl}</td><td class="num">${c.noCtrl}</td></tr>`).join('')}</tbody></table><p class="muted">${esc(COVERS_REF)}.</p></section>
  <section class="panel"><h2>Mampostería</h2><p>Juntas de ${JOINT.min} a ${JOINT.max} mm (${esc(JOINT.ref)}). Morteros: ${MORTARS.map(m => esc(m.label)).join('; ')} (${esc(MORTARS[0].ref)}). ${esc(MORTAR_NOTE)}</p></section>
  <section class="panel"><h2>Qué es regla de práctica</h2><p>${esc(PRACTICE)}: dosificaciones de revoques, carpetas, contrapisos y hormigón no estructural; espesores de revoque; factores para pasar de mezcla a materiales sueltos; desperdicios; esponjamiento. Se muestran marcadas y se pueden cambiar. Lo geométrico (cantidades por m², volúmenes, kilos de hierro) es cuenta exacta.</p><p class="local-note">${esc(NOT_STRUCTURAL)}</p></section>`;
  root.querySelector('#back-cn-norms').onclick = back;
}
