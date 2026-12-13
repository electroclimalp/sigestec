// Cambio 130 (v0.6.24) y 133–135 (v0.6.26): espacio propio del oficio Refrigeración (aire acondicionado), armado igual que Electricidad.
// Incluye el cálculo básico de frigorías (volumen × 50 o 60) para dormitorios y casas comunes.
// El cálculo completo por carga térmica está en refrigeration-load.js; equipos y planillas, en refrigeration-equipment.js.
import { renderCoolingLoads } from './refrigeration-load.js';
import { renderEquipmentList } from './refrigeration-equipment.js';
import { renderDiagnosticTools } from './refrigeration-tools.js';   // Cambio 140
import { renderErrorCodes } from './refrigeration-error-codes.js';   // Cambio 145
// Igual que Electricidad: acá solo van las herramientas técnicas. Trabajos y presupuestos están en Gestión documental,
// e Instrumentos de medición en el inicio (Cambio 131).

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
const fmt = (n, d = 0) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(n);

// 1 frigoría/h = 1 kcal/h = 1,163 W. En Argentina se trabaja en frigorías y watts.
// Tamaños comerciales habituales de equipos split, en frigorías.
export const KCAL_TO_W = 1.163;
export const COMMERCIAL_SIZES = Object.freeze([
  { frig: 2250 }, { frig: 3000 }, { frig: 4500 }, { frig: 5500 },
  { frig: 6000 }, { frig: 7500 }, { frig: 9000 }, { frig: 12000 },
  { frig: 15000 }
]);
export const BASIC_FACTORS = Object.freeze([
  { value: 50, label: '50 · fresco', hint: 'Poca entrada de sol, ventanas chicas, pocas personas (dormitorio, ambiente a la sombra).' },
  { value: 60, label: '60 · caluroso', hint: 'Mucho sol, ventanas grandes, último piso, techo de chapa o varias personas (living, cocina-comedor).' }
]);

/** Cálculo básico: frigorías = largo × ancho × alto × factor. Devuelve null si falta alguna medida. */
export function basicCooling({ length, width, height, factor }) {
  const l = num(length), w = num(width), h = num(height), f = num(factor) || 50;
  if (!l || !w || !h) return null;
  const volume = l * w * h, frig = volume * f;
  return { area: l * w, volume, factor: f, frig, watts: frig * KCAL_TO_W, suggested: suggestSize(frig) };
}
/** El equipo comercial más chico que cubre lo calculado (o null si supera el más grande de la lista). */
export function suggestSize(frig) { return COMMERCIAL_SIZES.find(s => s.frig >= frig) || null; }

export function renderRefrigerationRoot(root, back = () => {}) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">OPERACIONES TÉCNICAS</p><h1>Refrigeración</h1><p class="muted">Herramientas para aire acondicionado y refrigeración.</p></div></div>
  <section class="module-grid">
    <button class="module-card" id="open-basic-cooling"><span class="module-icon">❄</span><strong>Cálculo básico de frigorías</strong><small>Volumen del ambiente × 50 o 60. Para dormitorios y casas comunes.</small></button>
    <button class="module-card" id="open-cooling-load"><span class="module-icon">∑</span><strong>Cálculo completo de frigorías</strong><small>Comercios, oficinas e industrias: sol, paredes, techo, personas, equipos y aire exterior.</small></button>
    <button class="module-card" id="open-equipment"><span class="module-icon">☑</span><strong>Equipos y service</strong><small>Planilla de puesta en marcha, mantenimiento y reparación, constancia para el cliente e historial de cada equipo.</small></button>
    <button class="module-card" id="open-rf-diagnostic"><span class="module-icon">⇅</span><strong>Calculadoras de diagnóstico</strong><small>Tabla PT, presión estática, presiones de trabajo, recalentamiento, salto térmico y carga adicional de gas.</small></button>
    <button class="module-card" id="open-rf-error-codes"><span class="module-icon">⚠</span><strong>Códigos de error por marca</strong><small>Samsung, LG, Midea, Daikin y Gree, con la fuente oficial de cada una. Podés sumar los de otras marcas desde tu manual.</small></button>
  </section>
  <p class="local-note">Trabajos y presupuestos de Refrigeración están en Gestión documental. Instrumentos de medición, en el inicio.</p>`;
  const self = () => renderRefrigerationRoot(root, back);
  root.querySelector('#open-basic-cooling').onclick = () => renderBasicCooling(root, self);
  root.querySelector('#open-cooling-load').onclick = () => renderCoolingLoads(root, self);
  root.querySelector('#open-equipment').onclick = () => renderEquipmentList(root, self);
  root.querySelector('#open-rf-diagnostic').onclick = () => renderDiagnosticTools(root, self);
  root.querySelector('#open-rf-error-codes').onclick = () => renderErrorCodes(root, self);
}

const emptyRoom = n => ({ name: `Ambiente ${n}`, length: '', width: '', height: '2.6', factor: 50 });

// Cambio 178: con `hook` (Calculadora) se rellena desde el historial y se informan los pasos para el modo clase.
export function renderBasicCooling(root, back = () => {}, hook = null) {
  const saved = Array.isArray(hook?.prefill?.rooms) ? hook.prefill.rooms.filter(r => r && typeof r === 'object') : [];
  const rooms = saved.length ? saved.map((r, i) => ({ ...emptyRoom(i + 1), ...r })) : [emptyRoom(1)];
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · CÁLCULO RÁPIDO</p><h1>Cálculo básico de frigorías</h1><p class="muted">Medí cada ambiente y elegí si es fresco o caluroso. La app multiplica el volumen por 50 o 60 y sugiere el equipo.</p></div><button class="secondary" id="back-cooling">← Refrigeración</button></div>
  <section class="panel"><div class="section-title"><div><h2>Ambientes</h2><p class="muted">Las medidas van en metros. Podés usar coma o punto.</p></div><button class="primary" id="add-cooling-room">＋ Agregar ambiente</button></div>
    <div id="cooling-rooms"></div>
    <div id="cooling-total" class="cooling-total"></div>
  </section>
  <section class="panel"><h2>Cómo elegir el factor</h2>
    ${BASIC_FACTORS.map(f => `<p><b>Factor ${esc(f.label)}:</b> ${esc(f.hint)}</p>`).join('')}
    <p class="local-note">Es una estimación rápida, pensada para dormitorios, livings y casas comunes. Para un comercio, una oficina grande o una industria usá el «Cálculo completo de frigorías», que tiene en cuenta sol, personas, equipos, iluminación y ventilación. 1 frigoría/hora = 1 kcal/hora = 1,163 W. Los tamaños de equipo son los habituales del mercado; confirmá siempre con los datos del fabricante.</p>
  </section>`;
  root.querySelector('#back-cooling').onclick = back;
  const host = root.querySelector('#cooling-rooms'), totalBox = root.querySelector('#cooling-total');

  const resultHtml = r => {
    if (!r) return '<p class="muted cooling-result">Completá largo, ancho y alto.</p>';
    const s = r.suggested;
    return `<p class="cooling-result"><span>Volumen: <b>${fmt(r.volume, 1)} m³</b></span> <span>Necesita: <b>${fmt(r.frig)} frigorías/h</b> (≈ ${fmt(r.watts)} W)</span> <span>Equipo sugerido: <b>${s ? `${fmt(s.frig)} frigorías (≈ ${fmt(s.frig * KCAL_TO_W)} W)` : 'más de 15.000 frigorías: conviene dividir en varios equipos o usar el cálculo completo'}</b></span></p>`;
  };
  const updateTotals = () => {
    const results = rooms.map(basicCooling).filter(Boolean);
    if (!results.length) { totalBox.innerHTML = ''; report(); return; }
    const frig = results.reduce((a, r) => a + r.frig, 0);
    if (hook && rooms.length === 1) {
      const r = results[0], sz = r.suggested;
      totalBox.innerHTML = `<p class="rf-total"><b>${esc(rooms[0].name || 'Ambiente')}: ${fmt(r.frig)} frigorías/h (≈ ${fmt(r.watts)} W) · equipo sugerido ${sz ? `${fmt(sz.frig)} frigorías` : 'más de 15.000 frigorías'}</b></p>`;
      report(); return;
    }
    totalBox.innerHTML = rooms.length > 1 ? `<p><b>Total de los ${results.length} ambientes calculados: ${fmt(frig)} frigorías/h (≈ ${fmt(frig * KCAL_TO_W)} W).</b> Normalmente se pone un equipo por ambiente, según lo sugerido en cada uno.</p>` : '';
    report();
  };
  // Pasos del modo clase: volumen y frigorías por ambiente (regla práctica de campo).
  const report = () => {
    if (!hook) return;
    const steps = [];
    rooms.forEach(r => { const c = basicCooling(r); if (!c) return;
      steps.push({ title: r.name || 'Ambiente', formula: 'Frigorías/h = largo × ancho × alto × factor (50 fresco · 60 caluroso)', values: `${fmt(num(r.length), 2)} × ${fmt(num(r.width), 2)} × ${fmt(num(r.height), 2)} = ${fmt(c.volume, 1)} m³ × ${c.factor} = ${fmt(c.frig)} frigorías/h · × 1,163 = ${fmt(c.watts)} W`, ref: 'Regla práctica de campo para ambientes comunes (para comercios usar el cálculo completo)' }); });
    hook.report({ rooms: rooms.map(r => ({ ...r })) }, steps, totalBox);
  };
  const draw = () => {
    host.innerHTML = rooms.map((r, i) => `<article class="cooling-room" data-room="${i}">
      <div class="form-grid">
        <label>Nombre<input data-f="name" maxlength="60" value="${esc(r.name)}"></label>
        <label>Largo <span class="optional">(m)</span><input data-f="length" inputmode="decimal" value="${esc(r.length)}"></label>
        <label>Ancho <span class="optional">(m)</span><input data-f="width" inputmode="decimal" value="${esc(r.width)}"></label>
        <label>Alto <span class="optional">(m)</span><input data-f="height" inputmode="decimal" value="${esc(r.height)}"></label>
        <label>Factor<select data-f="factor">${BASIC_FACTORS.map(f => `<option value="${f.value}" ${Number(r.factor) === f.value ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</select></label>
      </div>
      <div class="cooling-room-foot"><div data-result>${resultHtml(basicCooling(r))}</div>${rooms.length > 1 ? `<button type="button" class="text-button danger" data-remove-room="${i}">Quitar</button>` : ''}</div>
    </article>`).join('');
    host.querySelectorAll('[data-room]').forEach(card => {
      const i = Number(card.dataset.room);
      card.querySelectorAll('[data-f]').forEach(input => {
        const ev = input.tagName === 'SELECT' ? 'change' : 'input';
        input.addEventListener(ev, () => { rooms[i][input.dataset.f] = input.value; card.querySelector('[data-result]').innerHTML = resultHtml(basicCooling(rooms[i])); updateTotals(); });
      });
    });
    host.querySelectorAll('[data-remove-room]').forEach(b => b.onclick = () => { rooms.splice(Number(b.dataset.removeRoom), 1); draw(); });
    updateTotals();
  };
  root.querySelector('#add-cooling-room').onclick = () => { rooms.push(emptyRoom(rooms.length + 1)); draw(); host.querySelector(`[data-room="${rooms.length - 1}"] [data-f="length"]`)?.focus(); };
  draw();
}
