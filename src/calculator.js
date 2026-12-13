// Cambio 176 (v0.6.38): Calculadora por oficio. Sigue al oficio elegido arriba (como la pantalla principal):
// cada oficio ve solo sus cálculos. Sin cliente ni trabajo. Se abre desde el botón de la barra superior, la primera
// tarjeta del Panel principal o el acceso directo del ícono de la app (manifest «shortcuts»).
// Índice con buscador, favoritos ★ e historial (ambos viajan con la sincronización), modo clase y modo proyector.
// Los cálculos de Electricidad usan la pantalla común (calculator-core.js) con historial, Compartir y PDF.
// Cambios 178–181 (v0.6.39): las herramientas de Refrigeración, Gas, Plomería y Construcción se abren con adoptTool:
// modo clase con sus pasos, historial, Compartir y PDF. Quedan como enlace las que guardan registros propios
// (cálculo completo de frigorías) y las hojas de datos de la norma.
import { adoptTool, esc, nf, opt, normText, classToggle, setClassMode, projectorButton, wireProjector, listHistory, deleteHistory, clearHistory, getFavorites, toggleFavorite, calcScreen, live, kpis } from './calculator-core.js';
import { quantitiesFor, convert, QUANTITIES } from './calculator-units.js';
import { tradeLabel } from './workspaces.js';
import { renderCableCalculator, renderPatCalculator } from './electric-calculator.js';
import { renderPowerCalc, renderOhmCalc, renderProtectionCalc, renderPeCalc, renderRcdCalc, renderInsulationCalc, renderConduitCalc, renderGradeCalc, renderPfCalc, renderMotorCalc, renderEnergyCalc } from './electric-calculator-extra.js';
import { renderBasicCooling } from './refrigeration.js';
import { renderCoolingLoads } from './refrigeration-load.js';
import { renderPtTool, renderStaticTool, renderWorkingTool, renderSuperheatTool, renderAirDeltaTool, renderChargeTool } from './refrigeration-tools.js';
import { renderPipeSizing, renderLocationTool, renderCylinderTool, renderHeatingTool, renderNormSheet as renderGasNorm } from './gas.js';
import { renderReserveTool, renderWaterTool, renderPumpTool, renderHotWaterTool, renderDrainTool, renderRainTool, renderSepticTool, renderNormSheet as renderPlumbingNorm } from './plumbing.js';
import { renderRoomsTool, renderMasonryTool, renderConcreteTool, renderRebarTool, renderNormSheet as renderConstructionNorm } from './construction.js';
import { renderFinishTool, renderPaintTool, renderRoofTool, renderDrywallTool, renderExcavationTool, renderThermalTool } from './construction-tools.js';

const UNITS = { id: 'units', group: 'Conversor y datos', icon: '⇄', title: 'Conversor de unidades', desc: 'Las unidades de tu oficio.', keys: 'unidades convertir pasar', full: true, open: (root, back, ctx, tradeId) => renderUnitConverter(root, back, tradeId) };
const e = (id, group, icon, title, desc, keys, open, full = true) => ({ id, group, icon, title, desc, keys, open, full });
// Cambios 178–181: las herramientas de cada oficio se abren dentro de la calculadora (modo clase, historial, Compartir, PDF).
const adopt = (calcId, title, render) => (root, back, ctx, tradeId) => adoptTool(root, back, { tradeId, tradeLabel: tradeLabel(tradeId).toLocaleUpperCase('es-AR'), calcId, title, render, ctx });
const ea = (id, group, icon, title, desc, keys, render) => e(id, group, icon, title, desc, keys, adopt(id, title, render), true);

export const CALCULATORS = Object.freeze({
  electricity: [
    e('cable', 'Cables y canalizaciones', '⌀', 'Caída de tensión y sección de cable', 'Qué cable va o cuánto cae uno dado. AEA 770, Tablas 770.16.', 'caida tension seccion cable conductor 770.16', renderCableCalculator),
    e('conduit', 'Cables y canalizaciones', '◎', 'Cables por caño', 'Cuántos cables entran en cada caño y cuál elegir. Tablas 770.12.XIII a XV.', 'caño cañeria canalizacion corrugado rigido ocupacion', renderConduitCalc),
    e('pe', 'Cables y canalizaciones', '⏚', 'Tierra de protección (PE) y cable de puesta a tierra', 'Sección mínima según los cables de línea. Tabla 770.18.III.', 'pe tierra proteccion verde amarillo puesta a tierra seccion', renderPeCalc),
    e('protection', 'Protecciones y puesta a tierra', '⎍', 'Interruptor termomagnético del circuito', 'IB ≤ In ≤ IZ y curvas B, C y D. AEA 770.19.2.1.', 'termica termomagnetica interruptor proteccion pia itm curva', renderProtectionCalc),
    e('rcd', 'Protecciones y puesta a tierra', 'Δ', 'Diferencial y puesta a tierra', 'RA ≤ 100 Ω con 30 o 300 mA. AEA 770.18.4.2.', 'diferencial disyuntor puesta a tierra jabalina contacto indirecto', renderRcdCalc),
    e('pat', 'Protecciones y puesta a tierra', '⏚', 'Puesta a tierra con jabalinas', 'Resistencia según el suelo, o cuántas jabalinas hacen falta.', 'jabalina pat tierra resistividad wenner telurimetro', renderPatCalculator),
    e('insulation', 'Protecciones y puesta a tierra', 'Ω', 'Resistencia de aislación', 'Tensión de ensayo y mínimo. Tabla 770.23.I.', 'aislacion megohmetro megger medicion', renderInsulationCalc),
    e('grade', 'Proyecto y básicos', '⌂', 'Grado de electrificación y circuitos mínimos', 'Por superficie de la vivienda. Tablas 770.8.I y 770.8.II.', 'grado electrificacion circuitos minimos vivienda superficie', renderGradeCalc),
    e('power', 'Proyecto y básicos', 'W', 'Potencia y corriente', 'Watts ↔ amperes en mono, tri o continua, con cos φ.', 'potencia corriente watts amperes va cos fi', renderPowerCalc),
    e('ohm', 'Proyecto y básicos', 'Ω', 'Ley de Ohm', 'Con dos datos, el tercero y la potencia.', 'ohm tension corriente resistencia', renderOhmCalc),
    e('pf', 'Proyecto y básicos', 'φ', 'Corrección del factor de potencia', 'kvar y µF de capacitores para llegar al cos φ pedido.', 'factor potencia capacitores cos fi reactiva kvar', renderPfCalc),
    e('motor', 'Proyecto y básicos', 'M', 'Corriente de un motor', 'Nominal y de arranque con los datos de placa.', 'motor corriente arranque placa hp cv', renderMotorCalc),
    e('energy', 'Proyecto y básicos', '$', 'Consumo y costo de energía', 'kWh y pesos con el precio de la factura.', 'consumo costo energia kwh factura', renderEnergyCalc),
    UNITS
  ],
  refrigeration: [
    ea('basic', 'Frigorías', '❄', 'Cálculo básico de frigorías', 'Volumen × 50 o 60. Dormitorios y casas comunes.', 'frigorias basico volumen dormitorio', renderBasicCooling),
    e('load', 'Frigorías', '∑', 'Cálculo completo de frigorías', 'Comercios, oficinas e industrias: carga térmica por componentes.', 'carga termica frigorias comercio completo', (r, b) => renderCoolingLoads(r, b), false),
    ea('pt', 'Diagnóstico', '⇅', 'Tabla presión-temperatura', 'R410A, R32, R22 y AN22 plus.', 'pt presion temperatura saturacion tabla gas', renderPtTool),
    ea('static', 'Diagnóstico', '◉', 'Presión estática con el equipo detenido', 'Si la presión corresponde a la temperatura ambiente.', 'estatica parado detenido presion', renderStaticTool),
    ea('working', 'Diagnóstico', '↕', 'Presiones de trabajo en frío', 'Baja y alta esperadas según la temperatura exterior.', 'presion trabajo baja alta frio', renderWorkingTool),
    ea('superheat', 'Diagnóstico', '°', 'Recalentamiento y subenfriamiento', 'Con presión y temperatura de cañería.', 'recalentamiento subenfriamiento superheat subcooling', renderSuperheatTool),
    ea('airdelta', 'Diagnóstico', 'Δ', 'Salto térmico del aire', 'Entrada y salida de la unidad interior.', 'salto termico aire delta', renderAirDeltaTool),
    ea('charge', 'Instalación', '⚖', 'Carga adicional por metro de cañería', 'Gramos de gas a agregar.', 'carga adicional gas metro cañeria gramos', renderChargeTool),
    UNITS
  ],
  gas: [
    ea('pipes', 'Instalación', '⌀', 'Diámetro de cañerías', 'Consumo y diámetro por tramo con las tablas de la NAG-200.', 'diametro cañeria tramo consumo nag 200', renderPipeSizing),
    ea('location', 'Instalación', '⌂', 'Ubicación y ventilación', 'Si el artefacto va en ese local y qué rejillas lleva.', 'ubicacion ventilacion rejilla local volumen', renderLocationTool),
    ea('cylinders', 'Instalación', '⛽', 'Gas envasado: cilindros', 'Cuántos cilindros según consumo y temperatura.', 'cilindros garrafa envasado glp', renderCylinderTool),
    ea('heating', 'Calefacción', '♨', 'Calefacción', 'Pérdidas de calor, radiadores, caldera y calefactores.', 'calefaccion perdidas radiadores elementos caldera', renderHeatingTool),
    e('norm', 'Datos', '§', 'Datos de la norma', 'Hermeticidad, presiones de suministro y criterios de la NAG-200.', 'norma hermeticidad prueba presion suministro', (r, b) => renderGasNorm(r, b), false),
    UNITS
  ],
  plumbing: [
    ea('reserve', 'Agua', '▥', 'Reserva y tanque', 'Litros de reserva, tanque comercial y autonomía.', 'reserva tanque litros autonomia', renderReserveTool),
    ea('water', 'Agua', '⌀', 'Diámetros y presión del agua', 'Caudal simultáneo, diámetro y presión al último artefacto.', 'diametro presion caudal agua', renderWaterTool),
    ea('pump', 'Agua', '⟳', 'Bomba', 'Presurizadora o elevadora: caudal y altura.', 'bomba presurizadora elevadora altura', renderPumpTool),
    ea('hot', 'Agua', '♨', 'Agua caliente eléctrica', 'Termotanque: litros, energía y recuperación.', 'termotanque agua caliente electrico', renderHotWaterTool),
    ea('drain', 'Desagües', '↘', 'Desagües y pendientes', 'Diámetro, pendiente, profundidad y velocidad.', 'desague pendiente cloaca camara', renderDrainTool),
    ea('rain', 'Desagües', '☂', 'Pluviales', 'Caños de lluvia según la superficie del techo.', 'pluvial lluvia techo bajada', renderRainTool),
    ea('septic', 'Desagües', '◒', 'Sin cloaca', 'Cámara séptica, infiltración, zanjas y pozo.', 'septica pozo absorbente zanja infiltracion', renderSepticTool),
    e('norm', 'Datos', '§', 'Datos de la norma', 'Reservas, diámetros, pendientes y pruebas.', 'norma osn eras', (r, b) => renderPlumbingNorm(r, b), false),
    UNITS
  ],
  construction: [
    ea('rooms', 'Cómputo', '▦', 'Cómputo por ambientes', 'Pisos, paredes, cielorrasos y zócalos.', 'ambientes superficie pisos paredes zocalo', renderRoomsTool),
    ea('masonry', 'Cómputo', '🧱', 'Mampostería', 'Ladrillos o bloques y mortero por m². CIRSOC 501-E.', 'mamposteria ladrillos bloques mortero', renderMasonryTool),
    ea('concrete', 'Cómputo', '⬛', 'Hormigón', 'Volumen y clase mínima por exposición. CIRSOC 201-2025.', 'hormigon volumen clase', renderConcreteTool),
    ea('rebar', 'Cómputo', '⌗', 'Hierro', 'Kilos y barras de 12 m, y mallas.', 'hierro acero barras kilos malla', renderRebarTool),
    ea('finish', 'Terminaciones', '▤', 'Revoques, contrapisos y cerámicos', 'Mezclas, carpetas, piezas y adhesivo.', 'revoque contrapiso ceramico carpeta adhesivo', renderFinishTool),
    ea('paint', 'Terminaciones', '🖌', 'Pintura', 'Litros y envases.', 'pintura litros latex', renderPaintTool),
    ea('roof', 'Terminaciones', '⌂', 'Cubiertas y madera', 'Chapas por faldón y pies cuadrados.', 'chapa techo cubierta madera pies', renderRoofTool),
    ea('drywall', 'Terminaciones', '▯', 'Construcción en seco', 'Placas, montantes y soleras.', 'seco durlock placa montante', renderDrywallTool),
    ea('excavation', 'Cómputo', '⛏', 'Excavación', 'Volumen, esponjamiento y volquetes.', 'excavacion zanja volquete', renderExcavationTool),
    ea('thermal', 'Terminaciones', '❄', 'Aislación térmica', 'K de muros y techos. IRAM 11605.', 'aislacion termica transmitancia k', renderThermalTool),
    e('norm', 'Datos', '§', 'Reglamentos y datos', 'Qué rige cada cosa y datos de referencia.', 'reglamento cirsoc norma', (r, b) => renderConstructionNorm(r, b), false),
    UNITS
  ]
});
export const calculatorsFor = tradeId => CALCULATORS[tradeId] || [];

// ctx: { prefill, historyId, historyCreatedAt }
export function openCalc(root, tradeId, calcId, back, ctx = null) {
  const c = calculatorsFor(tradeId).find(x => x.id === calcId); if (!c) return back();
  return c.open(root, back, ctx, tradeId);
}

/* ─────────────── Índice ─────────────── */
export async function renderCalculator(root, back, tradeId) {
  const label = tradeLabel(tradeId), list = calculatorsFor(tradeId);
  const self = () => renderCalculator(root, back, tradeId);
  const [favs, history] = await Promise.all([getFavorites(tradeId), listHistory(tradeId)]);
  const card = c => `<div class="calc-card" data-calc-card="${esc(c.id)}" data-search="${esc(normText(`${c.title} ${c.desc} ${c.keys} ${c.group}`))}"><button class="module-card" data-calc="${esc(c.id)}"><span class="module-icon">${esc(c.icon)}</span><strong>${esc(c.title)}</strong><small>${esc(c.desc)}</small></button><button type="button" class="calc-star${favs.includes(c.id) ? ' on' : ''}" data-star="${esc(c.id)}" aria-pressed="${favs.includes(c.id)}" aria-label="${favs.includes(c.id) ? 'Quitar de favoritos' : 'Marcar como favorito'}: ${esc(c.title)}" title="Favorito">★</button></div>`;
  const groups = [...new Set(list.map(c => c.group))];
  const favList = favs.map(id => list.find(c => c.id === id)).filter(Boolean);
  const partial = list.some(c => !c.full);
  root.innerHTML = `<div class="calc-screen calc-index" data-calc-trade="${esc(tradeId)}">
    <div class="page-heading"><div><p class="eyebrow">CALCULADORA</p><h1>Calculadora · ${esc(label)}</h1><p class="muted">Los cálculos de ${esc(label)}, sin cliente ni trabajo. Si cambiás de oficio arriba, cambian los cálculos.</p></div><button class="secondary" id="back-calc-index">← Inicio</button></div>
    <section class="panel calc-index-tools"><div class="calc-toolbar">${classToggle()}${projectorButton()}</div>
      <label class="calc-search">Buscar un cálculo<input type="search" id="calc-search" placeholder="Ej. ${tradeId === 'electricity' ? 'caída, jabalina, caño' : tradeId === 'refrigeration' ? 'presión, frigorías' : tradeId === 'gas' ? 'cañería, rejilla' : tradeId === 'plumbing' ? 'bomba, pendiente' : 'ladrillos, pintura'}" autocomplete="off"></label></section>
    ${favList.length ? `<section class="calc-group" data-calc-group="fav"><h2>★ Favoritos</h2><div class="module-grid calc-grid">${favList.map(card).join('')}</div></section>` : ''}
    ${groups.map(g => `<section class="calc-group" data-calc-group="${esc(g)}"><h2>${esc(g)}</h2><div class="module-grid calc-grid">${list.filter(c => c.group === g).map(card).join('')}</div></section>`).join('')}
    <p class="empty calc-no-match" id="calc-no-match" hidden>No hay cálculos con esa palabra en ${esc(label)}.</p>
    ${partial ? `<p class="local-note">${esc(list.filter(c => !c.full).map(c => `«${c.title}»`).join(' y '))} se ${list.filter(c => !c.full).length > 1 ? 'abren' : 'abre'} como en el oficio, sin historial.</p>` : ''}
    <section class="panel calc-history"><div class="section-title"><div><h2>Historial</h2><p class="muted">Tus últimos ${history.length ? history.length : ''} cálculos de ${esc(label)}. Viajan con tu cuenta a tus otros equipos.</p></div>${history.length ? '<button type="button" class="danger" id="calc-history-clear">Vaciar historial</button>' : ''}</div>
      ${history.length ? history.map(h => { const c = list.find(x => x.id === h.calcId); return `<div class="history-row calc-history-row"><div class="client-info"><strong>${esc(c?.title || h.title)}</strong><small>${esc(h.summary)}</small><small class="muted">${esc(fmtWhen(h.updatedAt))}</small></div><div class="history-actions"><button class="secondary" data-hist-open="${esc(h.id)}">Abrir</button><button class="danger" data-hist-del="${esc(h.id)}" aria-label="Borrar del historial">✕</button></div></div>`; }).join('') : '<p class="muted">Todavía no hay cálculos. Cada cálculo que hagas queda acá para abrirlo de nuevo.</p>'}</section></div>`;
  root.querySelector('#back-calc-index').onclick = back;
  root.querySelector('#ec-class').onchange = ev => setClassMode(ev.target.checked);
  wireProjector(root);
  root.querySelectorAll('[data-calc]').forEach(b => b.onclick = () => openCalc(root, tradeId, b.dataset.calc, self));
  root.querySelectorAll('[data-star]').forEach(b => b.onclick = async () => { await toggleFavorite(tradeId, b.dataset.star); self(); });
  const search = root.querySelector('#calc-search');
  search.oninput = () => {
    const q = normText(search.value).trim().split(/\s+/).filter(Boolean); let any = false;
    root.querySelectorAll('[data-calc-group]').forEach(g => {
      let vis = 0;
      g.querySelectorAll('[data-calc-card]').forEach(c => { const ok = q.every(w => c.dataset.search.includes(w)); c.hidden = !ok; if (ok) vis++; });
      g.hidden = !vis || (q.length && g.dataset.calcGroup === 'fav'); if (!g.hidden) any = true;
    });
    root.querySelector('#calc-no-match').hidden = any;
  };
  root.querySelectorAll('[data-hist-open]').forEach(b => b.onclick = () => { const h = history.find(x => x.id === b.dataset.histOpen); if (h) openCalc(root, tradeId, h.calcId, self, { prefill: h.input, historyId: h.id, historyCreatedAt: h.createdAt }); });
  root.querySelectorAll('[data-hist-del]').forEach(b => b.onclick = async () => { await deleteHistory(b.dataset.histDel); self(); });
  root.querySelector('#calc-history-clear')?.addEventListener('click', async () => { if (!confirm(`¿Vaciar el historial de la calculadora de ${label}? Se borra también en tus otros equipos.`)) return; await clearHistory(tradeId); self(); });
}
const fmtWhen = iso => { try { return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); } catch { return ''; } };

/* ─────────────── Conversor de unidades ─────────────── */
export function renderUnitConverter(root, back, tradeId) {
  const qs = quantitiesFor(tradeId);
  const { form, out, toggle, report } = calcScreen(root, back, { tradeId, tradeLabel: tradeLabel(tradeId).toLocaleUpperCase('es'), calcId: 'units', noHistory: true,
    title: 'Conversor de unidades', intro: `Las unidades que se usan en ${tradeLabel(tradeId)}. Escribí un valor y elegí en qué unidad está.`,
    body: `<div class="form-grid rf-grid-4"><label>Magnitud<select name="quantity">${qs.map(q => opt(q.id, q.label, qs[0].id)).join('')}</select></label>
      <label>Valor<input name="value" type="text" inputmode="decimal" placeholder="Ej. 3000" autocomplete="off"></label><label>Unidad<select name="from"></select></label></div>`,
    help: tradeId === 'refrigeration' ? '<p>En Argentina se trabaja en frigorías y watts: 1 frigoría/h = 1 kcal/h = 1,163 W.</p>' : '' });
  let lastQ = '';
  const draw = () => {
    const qid = form.elements.quantity.value, q = QUANTITIES[qid];
    if (qid !== lastQ) { form.elements.from.innerHTML = q.units.map(u => opt(u.id, u.label, q.units[0].id)).join(''); lastQ = qid; }
    const res = convert(qid, form.elements.value.value, form.elements.from.value);
    if (!res) { out.innerHTML = `<p class="muted">${esc(q.ref)}</p>`; report(); return; }
    const from = q.units.find(u => u.id === form.elements.from.value);
    out.innerHTML = `<p class="rf-verdict rf-ok">${esc(form.elements.value.value)} ${esc(from.label)} equivalen a:</p>` + kpis(res.filter(r => r.id !== from.id).map(r => [r.label, nf(r.value, Math.abs(r.value) < 10 ? 4 : 2), ''])) + `<p class="muted ec-src">${esc(q.ref)}</p>`;
    report([{ title: q.label, formula: q.ref, values: res.map(r => `${nf(r.value, 4)} ${r.label}`).join(' = '), ref: 'Equivalencias de unidades' }]);
  };
  toggle.onchange = draw; live(form, draw);
}
