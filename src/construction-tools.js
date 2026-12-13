// Cambios 155–157 (v0.6.31): más herramientas de cómputo de Construcción (terminaciones, pintura, cubiertas,
// construcción en seco, excavación y aislación térmica). Mismo armado que construction.js.
import { RENDERS, PLAIN_MIXES, MIX_DEFAULTS, SHEET_DEFAULTS, DRYWALL_DEFAULTS, SWELL_DEFAULT, BOARD_FOOT_NOTE, MATERIALS_LAMBDA, LAMBDA_REF, AIR_GAP, K_MAX_REF, NOT_STRUCTURAL } from './construction-norms.js';
import { num, render, subfloor, tiles, paint, roofSheets, boardFeet, drywall, excavation, thermal, mergeMaterials } from './construction-calc.js';
import { LABOR_FOR } from './construction-catalog.js';
import { addItemToWork } from './construction-works.js';
import { esc, fmt, verdict, matTable, practice, toolScreen } from './construction-shared.js';

const v = (s, k, d) => (s && s[k] !== undefined ? s[k] : d);
// Cambio 181: pasos del modo clase para la Calculadora.
const PRACT = 'Regla de práctica (se puede cambiar el valor)';
const pct = w => fmt(1 + num(w) / 100, 2);

/* ─────────── C5 y C6: revoques, carpetas, contrapisos y cerámicos ─────────── */
export function renderFinishTool(root, back, hook = null) {
  const KINDS = [['render', 'Revoques'], ['screed', 'Carpeta'], ['subfloor', 'Contrapiso'], ['tiles', 'Cerámicos y porcelanatos']];
  toolScreen(root, back, { hook, steps: s => { const A = num(s.area);
      if (s.kind === 'subfloor') { const r = subfloor({ area: A, thick: s.thick, mixId: s.mixId, film: s.film }); return [{ title: 'Volumen de contrapiso', formula: 'V = superficie × espesor', values: `${fmt(A)} m² × ${fmt(num(s.thick) / 100, 3)} m = ${fmt(r.volume, 3)} m³`, ref: 'Geometría' }, { title: 'Materiales', formula: 'Dosificación en volumen × factor 1,50 (materiales sueltos)', values: r.mix.label, ref: PRACT }]; }
      if (s.kind === 'tiles') { const r = tiles({ area: A, waste: s.waste, m2PerBox: s.m2PerBox, adhesiveKgM2: s.adhesiveKgM2, bagKg: s.bagKg }); return [{ title: 'Superficie con desperdicio', formula: 'A = superficie × (1 + desperdicio)', values: `${fmt(A)} × ${pct(s.waste)} = ${fmt(r.area)} m²`, ref: PRACT }, ...(num(s.m2PerBox) ? [{ title: 'Cajas', formula: 'Cajas = A ÷ m² por caja, redondeado arriba', values: `${fmt(r.area)} ÷ ${fmt(num(s.m2PerBox))} = ${fmt(Math.ceil(r.area / num(s.m2PerBox) - 1e-9), 0)}`, ref: 'Dato de la caja' }] : []), ...(num(s.adhesiveKgM2) && num(s.bagKg) ? [{ title: 'Adhesivo', formula: 'Bolsas = superficie × kg/m² ÷ kg por bolsa', values: `${fmt(A)} × ${fmt(num(s.adhesiveKgM2))} ÷ ${fmt(num(s.bagKg))} = ${fmt(A * num(s.adhesiveKgM2) / num(s.bagKg))} bolsas`, ref: 'Dato del envase' }] : [])]; }
      const layers = s.kind === 'screed' ? ['screed'] : ['scratch', 'coarse', 'fine'].filter(k => s[k]);
      return render({ area: A, layers, thick: { coarse: s.tCoarse, fine: s.tFine, screed: s.tScreed } }).layers.map(l => ({ title: l.label, formula: 'V de mezcla = superficie × espesor', values: `${fmt(A)} m² × ${fmt(l.thickCm / 100, 3)} m = ${fmt(l.volume, 3)} m³`, ref: PRACT + ' (dosificaciones y espesores tradicionales)' })); },
    id: 'cn-finish', eyebrow: 'TERMINACIONES', title: 'Revoques, contrapisos y cerámicos', sub: 'Mezclas en volumen y espesores de práctica, que podés cambiar. Pisos y revestimientos con el rendimiento del fabricante.',
    fields: s => { const kind = v(s, 'kind', 'render'); return [
      { k: 'kind', label: 'Trabajo', type: 'select', value: kind, options: KINDS },
      { k: 'area', label: 'Superficie', hint: 'm²', value: v(s, 'area', '') },
      ...(kind === 'render' ? [{ k: 'scratch', label: 'Azotado hidrófugo (exterior)', type: 'check', value: v(s, 'scratch', false) }, { k: 'coarse', label: 'Revoque grueso', type: 'check', value: v(s, 'coarse', true) }, { k: 'fine', label: 'Revoque fino', type: 'check', value: v(s, 'fine', true) }, { k: 'exterior', label: 'Es exterior', type: 'check', value: v(s, 'exterior', false) },
        { k: 'tCoarse', label: 'Espesor del grueso', hint: 'cm', value: v(s, 'tCoarse', 1.5) }, { k: 'tFine', label: 'Espesor del fino', hint: 'cm', value: v(s, 'tFine', 0.5) }] : []),
      ...(kind === 'screed' ? [{ k: 'tScreed', label: 'Espesor', hint: 'cm', value: v(s, 'tScreed', 2) }] : []),
      ...(kind === 'subfloor' ? [{ k: 'mixId', label: 'Dosificación', type: 'select', value: v(s, 'mixId', 'rubble'), options: PLAIN_MIXES.map(m => [m.id, m.label]) }, { k: 'thick', label: 'Espesor', hint: 'cm', value: v(s, 'thick', 10) }, { k: 'film', label: 'Con film de polietileno debajo', type: 'check', value: v(s, 'film', true) }] : []),
      ...(kind === 'tiles' ? [{ k: 'where', label: 'Dónde', type: 'select', value: v(s, 'where', 'floor'), options: [['floor', 'Piso'], ['wall', 'Revestimiento de pared']] }, { k: 'name', label: 'Pieza', type: 'text', value: v(s, 'name', 'Cerámico') }, { k: 'm2PerBox', label: 'm² por caja', hint: 'de la caja', value: v(s, 'm2PerBox', '') },
        { k: 'waste', label: 'Desperdicio', hint: '%', value: v(s, 'waste', 10) }, { k: 'adhesiveKgM2', label: 'Adhesivo', hint: 'kg/m², del envase', value: v(s, 'adhesiveKgM2', '') }, { k: 'bagKg', label: 'Bolsa de adhesivo', hint: 'kg', value: v(s, 'bagKg', 30) }] : [])]; },
    calc: s => {
      const A = num(s.area); if (!(A > 0)) return null;
      if (s.kind === 'render' || s.kind === 'screed') {
        const layers = s.kind === 'screed' ? ['screed'] : ['scratch', 'coarse', 'fine'].filter(k => s[k]); if (!layers.length) return null;
        const r = render({ area: A, layers, thick: { coarse: s.tCoarse, fine: s.tFine, screed: s.tScreed } });
        const label = s.kind === 'screed' ? 'Carpeta cementicia' : `Revoque ${layers.map(l => ({ scratch: 'azotado', coarse: 'grueso', fine: 'fino' })[l]).join(', ')}${s.exterior ? ' exterior' : ' interior'}`;
        const laborId = s.kind === 'screed' ? LABOR_FOR['render:screed'] : s.coarse && s.fine && !s.exterior ? LABOR_FOR['render:coarse'] : s.coarse ? LABOR_FOR[s.exterior ? 'render:coarseExt' : 'render:coarse'] : s.fine ? LABOR_FOR['render:fine'] : LABOR_FOR['render:scratch'];
        return { html: `<table class="rf-table"><thead><tr><th>Capa</th><th class="num">Espesor</th><th class="num">Mezcla</th></tr></thead><tbody>${r.layers.map(l => `<tr><td>${esc(l.label)}</td><td class="num">${fmt(l.thickCm, 1)} cm</td><td class="num">${fmt(l.volume, 3)} m³</td></tr>`).join('')}</tbody></table>${matTable(r.materials)}<p class="muted">${practice('Dosificaciones y espesores tradicionales; conversión a bolsas con factor 1,30.')} Hidrófugo: ${fmt(MIX_DEFAULTS.hydrophobicPerBag)} l por bolsa de cemento del azotado (verificá el envase).</p>`,
          item: { rubro: s.kind === 'screed' ? 'screed' : 'render', name: label, unit: 'm²', qty: A, laborId: laborId || '', materials: r.materials, source: s.kind === 'screed' ? `Carpeta de ${s.tScreed} cm` : 'Revoques' } };
      }
      if (s.kind === 'subfloor') {
        const r = subfloor({ area: A, thick: s.thick, mixId: s.mixId, film: s.film });
        return { html: `<p>Volumen: <b>${fmt(r.volume, 3)} m³</b>.</p>${matTable(r.materials)}<p class="muted">${practice(`Dosificación ${esc(r.mix.label)}; conversión con factor 1,50; film con 10 % de solape.`)}</p>`,
          item: { rubro: 'subfloor', name: `Contrapiso de ${s.thick} cm (${r.mix.label.split(' (')[0].toLocaleLowerCase('es')})`, unit: 'm²', qty: A, laborId: LABOR_FOR[`subfloor:${s.mixId}`] || '', materials: r.materials, source: 'Contrapiso' } };
      }
      const r = tiles({ area: A, waste: s.waste, m2PerBox: s.m2PerBox, adhesiveKgM2: s.adhesiveKgM2, bagKg: s.bagKg, name: s.name || 'Cerámico' });
      return { html: `<p>Superficie con desperdicio: <b>${fmt(r.area)} m²</b>.</p>${matTable(r.materials)}<p class="muted">Rendimiento por caja y consumo de adhesivo: datos del fabricante. Desperdicio: ${practice()}.</p>`,
        item: { rubro: s.where === 'wall' ? 'cladding' : 'floors', name: `${s.where === 'wall' ? 'Revestimiento' : 'Piso'} de ${(s.name || 'cerámico').toLocaleLowerCase('es')}`, unit: 'm²', qty: A, laborId: LABOR_FOR[`tiles:${s.where || 'floor'}`] || '', materials: r.materials, source: 'Pisos y revestimientos' } };
    }, note: `Revoques: ${RENDERS.map(r => `${esc(r.label)}, ${fmt(r.thick, 1)} cm`).join('; ')}.` });
}

/* ─────────── C7: pintura ─────────── */
export function renderPaintTool(root, back, hook = null) {
  toolScreen(root, back, { hook, steps: s => { const r = paint({ area: s.area, coats: s.coats, yieldM2L: s.yieldM2L, cans: String(s.cans || '').split(',').map(num).filter(x => x > 0) }); if (!r.liters) return [];
      return [{ title: 'Litros', formula: 'L = superficie × manos ÷ rendimiento', values: `${fmt(num(s.area))} × ${fmt(Math.max(1, num(s.coats)), 0)} ÷ ${fmt(num(s.yieldM2L))} = ${fmt(r.liters)} l`, ref: 'Rendimiento del fabricante (envase)' },
        { title: 'Envases', formula: 'De mayor a menor, con el menor sobrante', values: r.cans.map(c => `${c.count} × ${fmt(c.size)} l`).join(' + '), ref: 'Envases de tu proveedor' }]; },
    id: 'cn-paint', eyebrow: 'PINTURA', title: 'Pintura', sub: 'El rendimiento está en el envase (m² por litro y por mano). La app arma la combinación de envases.',
    fields: s => [{ k: 'product', label: 'Producto', type: 'select', value: v(s, 'product', 'Pintura látex interior'), options: ['Pintura látex interior', 'Pintura látex exterior', 'Esmalte sintético', 'Impermeabilizante para techos', 'Fijador sellador'].map(x => [x, x]) },
      { k: 'area', label: 'Superficie', hint: 'm²', value: v(s, 'area', '') }, { k: 'coats', label: 'Manos', value: v(s, 'coats', 2) }, { k: 'yieldM2L', label: 'Rendimiento', hint: 'm² por litro, del envase', value: v(s, 'yieldM2L', '') }, { k: 'cans', label: 'Envases que vende tu proveedor', hint: 'litros, separados por coma', type: 'text', value: v(s, 'cans', '20, 10, 4, 1') }],
    calc: s => {
      if (!(num(s.area) > 0)) return null; if (!(num(s.yieldM2L) > 0)) return { html: '<p class="muted">Cargá el rendimiento que dice el envase.</p>' };
      const r = paint({ area: s.area, coats: s.coats, yieldM2L: s.yieldM2L, product: s.product, cans: String(s.cans || '').split(',').map(num).filter(x => x > 0) });
      return { html: `<p>Hacen falta <b>${fmt(r.liters)} litros</b>.</p>${matTable(r.materials)}<p class="muted">Litros = superficie × manos ÷ rendimiento del fabricante.</p>`,
        item: { rubro: 'paint', name: `${s.product}, ${s.coats} manos`, unit: 'm²', qty: num(s.area), laborId: /látex/.test(s.product) ? LABOR_FOR.paint : '', materials: r.materials, source: `Rendimiento ${s.yieldM2L} m²/l` } };
    } });
}

/* ─────────── C8: cubiertas y madera ─────────── */
export function renderRoofTool(root, back, hook = null) {
  const wood = [{ widthIn: '2', thickIn: '6', lengthM: '', count: '' }];
  if (Array.isArray(hook?.prefill?._wood) && hook.prefill._wood.length) wood.splice(0, wood.length, ...JSON.parse(JSON.stringify(hook.prefill._wood)));
  toolScreen(root, back, { hook, steps: s => { const r = roofSheets(s), f = Math.max(1, num(s.faldones) || 1), out = [];
      if (r.sheets) out.push({ title: 'Chapas por faldón', formula: 'Columnas = ancho ÷ ancho útil · Filas = (largo − solape) ÷ (largo de chapa − solape), redondeados arriba', values: `${r.columns} columnas × ${r.rows} filas × ${pct(s.waste)} = ${r.sheets} chapas × ${fmt(f, 0)} faldones = ${r.sheets * f}`, ref: 'Datos del fabricante de la chapa' });
      const ws = (s._wood || []).filter(w => num(w.lengthM) > 0 && num(w.count) > 0);
      if (ws.length) out.push({ title: 'Madera', formula: 'pie² = ancho (pulg.) × espesor (pulg.) × largo (pies) ÷ 12 × cantidad', values: ws.map(w => `${fmt(num(w.widthIn))}" × ${fmt(num(w.thickIn))}" × ${fmt(num(w.lengthM) / 0.3048)} pies ÷ 12 × ${fmt(num(w.count), 0)} = ${fmt(boardFeet(w))} pie²`).join(' · '), ref: BOARD_FOOT_NOTE });
      return out; },
    id: 'cn-roof', eyebrow: 'CUBIERTAS', title: 'Cubiertas y madera', sub: 'Chapas por faldón. Las escuadrías de tirantes y correas las define el proyecto: acá se computan en pies cuadrados.',
    fields: s => [{ k: 'name', label: 'Chapa', type: 'select', value: v(s, 'name', 'Chapa sinusoidal galvanizada'), options: ['Chapa sinusoidal galvanizada', 'Chapa trapezoidal prepintada'].map(x => [x, x]) },
      { k: 'slopeLength', label: 'Largo del faldón (en pendiente)', hint: 'm', value: v(s, 'slopeLength', '') }, { k: 'width', label: 'Ancho del faldón', hint: 'm', value: v(s, 'width', '') },
      { k: 'sheetLength', label: 'Largo de chapa', hint: 'm', value: v(s, 'sheetLength', '') }, { k: 'usefulWidth', label: 'Ancho útil', hint: 'm, del fabricante', value: v(s, 'usefulWidth', SHEET_DEFAULTS.usefulWidth) },
      { k: 'overlap', label: 'Solape longitudinal', hint: 'm, del fabricante', value: v(s, 'overlap', SHEET_DEFAULTS.overlap) }, { k: 'waste', label: 'Desperdicio', hint: '%', value: v(s, 'waste', SHEET_DEFAULTS.waste) }, { k: 'faldones', label: 'Cantidad de faldones iguales', value: v(s, 'faldones', 1) }],
    extra: `<h3>Madera</h3><div id="cn-wood"></div><button class="secondary" id="add-wood" type="button">＋ Pieza</button><p class="muted">${esc(BOARD_FOOT_NOTE)} 1 pie = 0,3048 m.</p>`,
    bindExtra: (r, s, run) => {
      s._wood = wood;
      const draw = () => { r.querySelector('#cn-wood').innerHTML = wood.map((w, i) => `<div class="form-grid rf-grid-4 rf-row" data-wood="${i}"><label>Ancho <span class="optional">(pulg.)</span><input data-f="widthIn" inputmode="decimal" value="${esc(w.widthIn)}"></label><label>Espesor <span class="optional">(pulg.)</span><input data-f="thickIn" inputmode="decimal" value="${esc(w.thickIn)}"></label><label>Largo <span class="optional">(m)</span><input data-f="lengthM" inputmode="decimal" value="${esc(w.lengthM)}"></label><label>Cantidad<input data-f="count" inputmode="numeric" value="${esc(w.count)}"></label></div>`).join('');
        r.querySelectorAll('[data-wood]').forEach(el => el.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('input', () => { wood[Number(el.dataset.wood)][inp.dataset.f] = inp.value; run(); }))); };
      r.querySelector('#add-wood').onclick = () => { wood.push({ widthIn: '1', thickIn: '4', lengthM: '', count: '' }); draw(); run(); };
      draw();
    },
    calc: s => {
      const f = Math.max(1, num(s.faldones) || 1), r = roofSheets(s);
      const woodRows = (s._wood || []).filter(w => num(w.lengthM) > 0 && num(w.count) > 0), feet = woodRows.reduce((a, w) => a + boardFeet(w), 0);
      if (!r.sheets && !feet) return null;
      const materials = mergeMaterials([...r.materials.map(m => ({ ...m, qty: m.qty * f })), ...(feet ? [{ name: 'Tirante de pino', unit: 'pie²', qty: feet }] : [])]);
      return { html: `${r.sheets ? `<div class="cn-kpis"><div><span>Por faldón</span><b>${r.columns} columnas × ${r.rows} filas</b></div><div><span>Chapas en total</span><b>${r.sheets * f}</b></div><div><span>Superficie de cubierta</span><b>${fmt(r.area * f)} m²</b></div></div>` : ''}${feet ? `<p>Madera: <b>${fmt(feet)} pie²</b>.</p>` : ''}${matTable(materials)}<p class="muted">${esc(SHEET_DEFAULTS.ref)}. Desperdicio: ${practice()}.</p>`,
        item: { rubro: 'roof', name: r.sheets ? `Cubierta de ${s.name.toLocaleLowerCase('es')}` : 'Madera de cubierta', unit: 'm²', qty: r.area * f || 0, laborId: r.sheets ? LABOR_FOR['roof:sheet'] : '', materials, source: 'Cubiertas' } };
    }, note: esc(NOT_STRUCTURAL) });
}

/* ─────────── C9: construcción en seco ─────────── */
export function renderDrywallTool(root, back, hook = null) {
  toolScreen(root, back, { hook, steps: s => { const ceiling = s.type === 'ceiling', faces = ceiling ? 1 : 2, layers = ceiling ? 1 : Math.max(1, num(s.layers)), r = drywall({ ...s, faces, layers, ceiling }); if (!r.area) return [];
      return [{ title: 'Placas', formula: 'Placas = superficie × caras × capas × (1 + desperdicio) ÷ 2,88 m² (placa de 1,20 × 2,40)', values: `${fmt(r.area)} × ${faces} × ${layers} × ${pct(s.waste)} ÷ 2,88 = ${r.boards}`, ref: DRYWALL_DEFAULTS.ref },
        { title: 'Perfiles', formula: `Montantes = (largo ÷ separación + 1) × alto ÷ largo de perfil · Soleras = ${ceiling ? 'perímetro' : '2 × largo'} ÷ largo de perfil`, values: `${r.studs} montantes · ${r.tracks} soleras`, ref: DRYWALL_DEFAULTS.ref }]; },
    id: 'cn-drywall', eyebrow: 'CONSTRUCCIÓN EN SECO', title: 'Construcción en seco', sub: 'Tabiques y cielorrasos de placa de yeso. Separación de montantes y largo de perfiles según el manual del fabricante.',
    fields: s => [{ k: 'type', label: 'Elemento', type: 'select', value: v(s, 'type', 'wall'), options: [['wall', 'Tabique'], ['ceiling', 'Cielorraso']] },
      { k: 'length', label: v(s, 'type', 'wall') === 'ceiling' ? 'Largo del local' : 'Largo del tabique', hint: 'm', value: v(s, 'length', '') }, { k: 'height', label: v(s, 'type', 'wall') === 'ceiling' ? 'Ancho del local' : 'Alto', hint: 'm', value: v(s, 'height', '') },
      ...(v(s, 'type', 'wall') === 'wall' ? [{ k: 'layers', label: 'Placas por cara', type: 'select', value: v(s, 'layers', 1), options: [[1, 'Simple'], [2, 'Doble']] }] : []),
      { k: 'studSpacing', label: 'Separación de montantes', hint: 'm', value: v(s, 'studSpacing', DRYWALL_DEFAULTS.studSpacing) }, { k: 'profileLength', label: 'Largo de perfiles', hint: 'm', value: v(s, 'profileLength', DRYWALL_DEFAULTS.profileLength) }, { k: 'waste', label: 'Desperdicio de placas', hint: '%', value: v(s, 'waste', DRYWALL_DEFAULTS.waste) }],
    calc: s => {
      const ceiling = s.type === 'ceiling', r = drywall({ ...s, faces: ceiling ? 1 : 2, layers: ceiling ? 1 : s.layers, ceiling }); if (!r.area) return null;
      return { html: `<div class="cn-kpis"><div><span>Superficie</span><b>${fmt(r.area)} m²</b></div><div><span>Placas</span><b>${r.boards}</b></div><div><span>Montantes</span><b>${r.studs}</b></div><div><span>Soleras</span><b>${r.tracks}</b></div></div>${matTable(r.materials)}<p class="muted">${esc(DRYWALL_DEFAULTS.ref)}. Tornillos, cinta y masilla: según el manual del fabricante.</p>`,
        item: { rubro: ceiling ? 'ceiling' : 'drywall', name: ceiling ? 'Cielorraso de placa de yeso' : `Tabique de placa de yeso ${num(s.layers) === 2 ? 'doble' : 'simple'}`, unit: 'm²', qty: r.area, laborId: ceiling ? LABOR_FOR['drywall:ceiling'] : LABOR_FOR[`drywall:${num(s.layers) === 2 ? 2 : 1}`], materials: r.materials, source: 'Construcción en seco' } };
    } });
}

/* ─────────── C11: excavación ─────────── */
export function renderExcavationTool(root, back, hook = null) {
  toolScreen(root, back, { hook, steps: s => { const r = excavation(s); return [{ title: 'Volumen en banco', formula: 'V = largo × ancho × profundidad × cantidad', values: `${fmt(num(s.length))} × ${fmt(num(s.width))} × ${fmt(num(s.depth))} × ${fmt(Math.max(1, num(s.count) || 1), 0)} = ${fmt(r.volume, 3)} m³`, ref: 'Medidas del proyecto' },
      { title: 'Volumen suelto y volquetes', formula: 'V suelto = V × (1 + esponjamiento) · volquetes = V suelto ÷ capacidad', values: `${fmt(r.volume, 3)} × ${pct(s.swell)} = ${fmt(r.loose)} m³ → ${r.trucks} volquetes de ${fmt(num(s.truck))} m³`, ref: PRACT }]; },
    id: 'cn-excavation', eyebrow: 'EXCAVACIÓN', title: 'Excavación', sub: 'Volumen de zanjas o pozos de bases, con el esponjamiento para el retiro de tierra.',
    fields: s => [{ k: 'type', label: 'Excavación de', type: 'select', value: v(s, 'type', 'footing'), options: [['footing', 'Cimientos (zanjas)'], ['beam', 'Vigas de fundación'], ['base', 'Bases']] },
      { k: 'length', label: 'Largo', hint: 'm', value: v(s, 'length', '') }, { k: 'width', label: 'Ancho', hint: 'm', value: v(s, 'width', '') }, { k: 'depth', label: 'Profundidad', hint: 'm', value: v(s, 'depth', '') }, { k: 'count', label: 'Cantidad', value: v(s, 'count', 1) },
      { k: 'swell', label: 'Esponjamiento', hint: '%', value: v(s, 'swell', SWELL_DEFAULT) }, { k: 'truck', label: 'Capacidad del volquete', hint: 'm³', value: v(s, 'truck', 4) }],
    calc: s => { const r = excavation(s); if (!(r.volume > 0)) return null;
      return { html: `<div class="cn-kpis"><div><span>Volumen en banco</span><b>${fmt(r.volume, 3)} m³</b></div><div><span>Volumen suelto</span><b>${fmt(r.loose)} m³</b></div><div><span>Volquetes</span><b>${r.trucks}</b></div></div><p class="muted">Esponjamiento: ${practice('depende del suelo.')}</p>`,
        item: { rubro: 'earth', name: `Excavación de ${({ footing: 'cimientos', beam: 'vigas de fundación', base: 'bases' })[s.type]}`, unit: 'm³', qty: r.volume, laborId: LABOR_FOR[`excavation:${s.type}`] || '', materials: [], source: `${r.trucks} volquetes de ${s.truck} m³` } }; } });
}

/* ─────────── C10: aislación térmica ─────────── */
export function renderThermalTool(root, back, hook = null) {
  const layers = [{ type: 'lambda', id: 'renderExt', thickMm: '20' }, { type: 'r', label: 'Bloque cerámico 18 cm (dato del fabricante)', r: '' }, { type: 'lambda', id: 'renderInt', thickMm: '15' }];
  let kind = 'wall', ted = '';
  const pf = hook?.prefill; if (pf) { if (Array.isArray(pf.layers) && pf.layers.length) layers.splice(0, layers.length, ...JSON.parse(JSON.stringify(pf.layers))); if (pf.kind === 'roof' || pf.kind === 'wall') kind = pf.kind; if (pf.ted !== undefined && pf.ted !== null) ted = String(pf.ted); }
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">CONSTRUCCIÓN · AISLACIÓN TÉRMICA</p><h1>Aislación térmica</h1><p class="muted">Transmitancia K del muro o del techo capa por capa (IRAM 11601) y nivel que alcanza (IRAM 11605).</p></div><button class="secondary" id="back-cn-thermal">← Construcción</button></div>
  <section class="panel"><div class="form-grid rf-grid-4"><label>Elemento<select id="th-kind"><option value="wall">Muro</option><option value="roof">Techo</option></select></label><label>Temperatura exterior de diseño <span class="optional">(°C, IRAM 11603)</span><input id="th-ted" inputmode="decimal"></label></div>
    <div class="section-title"><div><h2>Capas, de afuera hacia adentro</h2></div><div class="heading-actions"><button class="secondary" id="th-add">＋ Material</button><button class="secondary" id="th-add-r">＋ Capa con R conocida</button><button class="secondary" id="th-add-air">＋ Cámara de aire</button></div></div><div id="th-layers"></div></section>
  <section class="panel"><h2>Resultado</h2><div id="th-result"></div><p class="local-note">${esc(LAMBDA_REF)} Resistencias superficiales de la tabla 2 y cámaras de aire de la tabla 3 de la IRAM 11601. ${esc(K_MAX_REF)} La tabla de invierno llega de 0 a −15 °C: con temperaturas de diseño mayores a 0 °C la app compara con la fila de 0 °C.</p></section>`;
  root.querySelector('#back-cn-thermal').onclick = back;
  const out = root.querySelector('#th-result');
  root.querySelector('#th-kind').value = kind; root.querySelector('#th-ted').value = ted;
  const thermalIn = () => ({ kind, ted: ted === '' ? null : ted, layers: layers.map(l => l.type === 'lambda' ? { thickMm: l.thickMm, lambda: MATERIALS_LAMBDA.find(m => m.id === l.id)?.lambda } : l.type === 'air' ? { airGapMm: l.mm } : { r: l.r }) });
  const calc = () => { calc0(); if (!hook) return; let sp = []; try { const r = thermal(thermalIn());
      sp = [{ title: 'Resistencia de cada capa', formula: 'R = espesor (m) ÷ λ · cámaras de aire y capas con R conocida: de tabla o del fabricante', values: r.parts.map((p, i) => { const l = layers[i]; return l.type === 'lambda' ? `${fmt(num(l.thickMm) / 1000, 3)} ÷ ${fmt(num(p.lambda), 3)} = ${fmt(p.R, 3)}` : fmt(p.R, 3); }).join(' · ') + ' m²·K/W', ref: LAMBDA_REF },
        { title: 'Transmitancia', formula: 'R total = Rsi + Rse + Σ R · K = 1 ÷ R total', values: `R = ${fmt(r.rsi)} + ${fmt(r.rse)} + ${r.parts.map(p => fmt(p.R, 3)).join(' + ')} = ${fmt(r.R, 3)} → K = ${fmt(r.K)} W/m²·K`, ref: 'IRAM 11601 (tablas 2 y 3)' },
        ...(r.limits ? [{ title: 'Nivel', formula: 'K ≤ K máximo de la tabla de invierno', values: `K máx. A ${fmt(r.limits.A)} · B ${fmt(r.limits.B)} · C ${fmt(r.limits.C)} → ${r.level === 'none' ? 'no llega al C' : `nivel ${r.level}`}`, ref: K_MAX_REF }] : [])]; } catch (e) { console.error(e); }
    hook.report({ kind, ted, layers }, sp, out); };
  const calc0 = () => {
    const r = thermal({ kind, ted: ted === '' ? null : ted, layers: layers.map(l => l.type === 'lambda' ? { thickMm: l.thickMm, lambda: MATERIALS_LAMBDA.find(m => m.id === l.id)?.lambda } : l.type === 'air' ? { airGapMm: l.mm } : { r: l.r }) });
    const lvl = { A: ['ok', 'Nivel A (recomendado)'], B: ['ok', 'Nivel B (medio)'], C: ['warn', 'Nivel C (mínimo)'], none: ['bad', 'No llega ni al nivel C (mínimo)'] }[r.level];
    out.innerHTML = `<div class="cn-kpis"><div><span>Resistencia total</span><b>${fmt(r.R, 3)} m²·K/W</b></div><div><span>Transmitancia K</span><b>${fmt(r.K)} W/m²·K</b></div>${r.limits ? `<div><span>K máximo A / B / C</span><b>${fmt(r.limits.A)} / ${fmt(r.limits.B)} / ${fmt(r.limits.C)}</b></div>` : ''}</div>
      ${lvl ? verdict(lvl[0], `<b>${lvl[1]}</b> según la IRAM 11605 para ${fmt(Math.min(0, num(ted)), 1)} °C.`) : '<p class="muted">Cargá la temperatura exterior de diseño para comparar con la IRAM 11605.</p>'}
      <p class="muted">Rsi ${fmt(r.rsi)} + Rse ${fmt(r.rse)} + capas ${r.parts.map(p => fmt(p.R, 3)).join(' + ')}. El riesgo de condensación (IRAM 11625) necesita además la humedad interior y exterior: si el K está cerca del límite, consultalo con el profesional.</p>`;
  };
  const draw = () => {
    root.querySelector('#th-layers').innerHTML = layers.map((l, i) => `<div class="form-grid rf-grid-4 rf-row" data-layer="${i}">${l.type === 'lambda' ? `<label>Material<select data-f="id">${MATERIALS_LAMBDA.map(m => `<option value="${m.id}" ${m.id === l.id ? 'selected' : ''}>${esc(m.label)} · λ ${fmt(m.lambda, 3)}</option>`).join('')}</select></label><label>Espesor <span class="optional">(mm)</span><input data-f="thickMm" inputmode="decimal" value="${esc(l.thickMm)}"></label>`
      : l.type === 'air' ? `<label>Cámara de aire no ventilada<select data-f="mm">${AIR_GAP.map(g => `<option value="${g.mm}" ${String(g.mm) === String(l.mm) ? 'selected' : ''}>${g.mm === 50 ? '50 a 100' : g.mm} mm</option>`).join('')}</select></label>`
      : `<label>Capa<input data-f="label" maxlength="60" value="${esc(l.label || '')}"></label><label>Resistencia R <span class="optional">(m²·K/W, de la norma o del fabricante)</span><input data-f="r" inputmode="decimal" value="${esc(l.r)}"></label>`}<button type="button" class="text-button danger" data-del-layer="${i}">Quitar</button></div>`).join('');
    root.querySelectorAll('[data-layer]').forEach(el => el.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => { layers[Number(el.dataset.layer)][inp.dataset.f] = inp.value; calc(); })));
    root.querySelectorAll('[data-del-layer]').forEach(b => b.onclick = () => { layers.splice(Number(b.dataset.delLayer), 1); draw(); });
    calc();
  };
  root.querySelector('#th-kind').onchange = e => { kind = e.target.value; calc(); };
  root.querySelector('#th-ted').oninput = e => { ted = e.target.value.trim(); calc(); };
  root.querySelector('#th-add').onclick = () => { layers.push({ type: 'lambda', id: 'eps20', thickMm: '50' }); draw(); };
  root.querySelector('#th-add-r').onclick = () => { layers.push({ type: 'r', label: '', r: '' }); draw(); };
  root.querySelector('#th-add-air').onclick = () => { layers.push({ type: 'air', mm: 20 }); draw(); };
  draw();
}
export { addItemToWork };
