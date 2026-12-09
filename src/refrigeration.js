// Cambio 130 (v0.6.24): espacio propio del oficio Refrigeración (aire acondicionado), armado igual que Electricidad.
// Incluye el cálculo básico de frigorías (volumen × 50 o 60) para dormitorios y casas comunes.
// El cálculo completo por carga térmica para comercios e industrias llega en un Cambio posterior.
import { renderJobs } from './jobs.js';
import { renderLabor } from './labor.js';
import { renderInstruments } from './instruments.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
const fmt = (n, d = 0) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(n);

// 1 frigoría/h = 1 kcal/h = 3,968 BTU/h. Tamaños comerciales habituales de equipos split en Argentina.
export const KCAL_TO_BTU = 3.968;
export const COMMERCIAL_SIZES = Object.freeze([
  { frig: 2250, btu: 9000 }, { frig: 3000, btu: 12000 }, { frig: 4500, btu: 18000 }, { frig: 5500, btu: 22000 },
  { frig: 6000, btu: 24000 }, { frig: 7500, btu: 30000 }, { frig: 9000, btu: 36000 }, { frig: 12000, btu: 48000 },
  { frig: 15000, btu: 60000 }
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
  return { area: l * w, volume, factor: f, frig, btu: frig * KCAL_TO_BTU, suggested: suggestSize(frig) };
}
/** El equipo comercial más chico que cubre lo calculado (o null si supera el más grande de la lista). */
export function suggestSize(frig) { return COMMERCIAL_SIZES.find(s => s.frig >= frig) || null; }

export function renderRefrigerationRoot(root, back = () => {}) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">OPERACIONES TÉCNICAS</p><h1>Refrigeración</h1><p class="muted">Herramientas para aire acondicionado y refrigeración.</p></div></div>
  <section class="module-grid">
    <button class="module-card" id="open-basic-cooling"><span class="module-icon">❄</span><strong>Cálculo básico de frigorías</strong><small>Volumen del ambiente × 50 o 60. Para dormitorios y casas comunes.</small></button>
    <button class="module-card" id="open-refrigeration-jobs"><span class="module-icon">▤</span><strong>Trabajos de refrigeración</strong><small>Instalaciones, service y reparaciones, con su cliente e inmueble.</small></button>
    <button class="module-card" id="open-refrigeration-budgets"><span class="module-icon">$</span><strong>Presupuestos</strong><small>Mano de obra y materiales de refrigeración.</small></button>
    <button class="module-card" id="open-refrigeration-instruments"><span class="module-icon">⌁</span><strong>Instrumentos</strong><small>Manómetros, bomba de vacío, vacuómetro, pinza, termómetro y balanza.</small></button>
  </section>
  <section class="panel trade-context"><strong>Próximamente en Refrigeración</strong>
    <ul class="refrigeration-next">
      <li>Catálogo de mano de obra y lista de materiales de aire acondicionado (caños, aislación, ménsulas, gas).</li>
      <li>Cálculo completo de frigorías para comercios e industrias (sol, personas, equipos, iluminación, ventilación).</li>
      <li>Planilla de chequeo antes y después de la puesta en marcha, y de mantenimiento.</li>
      <li>Constancia para el cliente e historial de cada equipo.</li>
    </ul>
  </section>`;
  const self = () => renderRefrigerationRoot(root, back);
  root.querySelector('#open-basic-cooling').onclick = () => renderBasicCooling(root, self);
  root.querySelector('#open-refrigeration-jobs').onclick = () => renderJobs(root, self, null, 'refrigeration');
  root.querySelector('#open-refrigeration-budgets').onclick = () => renderLabor(root, self, { tradeId: 'refrigeration' });
  root.querySelector('#open-refrigeration-instruments').onclick = () => renderInstruments(root, self);
}

const emptyRoom = n => ({ name: `Ambiente ${n}`, length: '', width: '', height: '2.6', factor: 50 });

export function renderBasicCooling(root, back = () => {}) {
  const rooms = [emptyRoom(1)];
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · CÁLCULO RÁPIDO</p><h1>Cálculo básico de frigorías</h1><p class="muted">Medí cada ambiente y elegí si es fresco o caluroso. La app multiplica el volumen por 50 o 60 y sugiere el equipo.</p></div><button class="secondary" id="back-cooling">← Refrigeración</button></div>
  <section class="panel"><div class="section-title"><div><h2>Ambientes</h2><p class="muted">Las medidas van en metros. Podés usar coma o punto.</p></div><button class="primary" id="add-cooling-room">＋ Agregar ambiente</button></div>
    <div id="cooling-rooms"></div>
    <div id="cooling-total" class="cooling-total"></div>
  </section>
  <section class="panel"><h2>Cómo elegir el factor</h2>
    ${BASIC_FACTORS.map(f => `<p><b>Factor ${esc(f.label)}:</b> ${esc(f.hint)}</p>`).join('')}
    <p class="local-note">Es una estimación rápida, pensada para dormitorios, livings y casas comunes. Para un comercio, una oficina grande o una industria hace falta el cálculo completo, que tiene en cuenta sol, personas, equipos, iluminación y ventilación. 1 frigoría/hora = 1 kcal/hora ≈ 3,97 BTU/hora. Los tamaños de equipo son los habituales del mercado; confirmá siempre con los datos del fabricante.</p>
  </section>`;
  root.querySelector('#back-cooling').onclick = back;
  const host = root.querySelector('#cooling-rooms'), totalBox = root.querySelector('#cooling-total');

  const resultHtml = r => {
    if (!r) return '<p class="muted cooling-result">Completá largo, ancho y alto.</p>';
    const s = r.suggested;
    return `<p class="cooling-result"><span>Volumen: <b>${fmt(r.volume, 1)} m³</b></span> <span>Necesita: <b>${fmt(r.frig)} frigorías/h</b> (≈ ${fmt(r.btu)} BTU/h)</span> <span>Equipo sugerido: <b>${s ? `${fmt(s.frig)} frigorías (${fmt(s.btu)} BTU)` : 'más de 15.000 frigorías: conviene dividir en varios equipos o usar el cálculo completo'}</b></span></p>`;
  };
  const updateTotals = () => {
    const results = rooms.map(basicCooling).filter(Boolean);
    if (!results.length) { totalBox.innerHTML = ''; return; }
    const frig = results.reduce((a, r) => a + r.frig, 0);
    totalBox.innerHTML = rooms.length > 1 ? `<p><b>Total de los ${results.length} ambientes calculados: ${fmt(frig)} frigorías/h (≈ ${fmt(frig * KCAL_TO_BTU)} BTU/h).</b> Normalmente se pone un equipo por ambiente, según lo sugerido en cada uno.</p>` : '';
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
