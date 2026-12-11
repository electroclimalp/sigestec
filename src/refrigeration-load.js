// Cambio 133 (v0.6.26): cálculo completo de carga térmica (frigorías) para comercios, oficinas e industrias.
// Método simplificado por componentes: ventanas (sol y conducción), paredes, techo, personas, iluminación, equipos,
// renovación de aire y margen de seguridad. Coeficientes orientativos en kcal/h; 1 frigoría/h = 1 kcal/h = 1,163 W.
import { all, put, get } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { openDocumentPrintWindow, renderDocumentPrint, captureDocumentSnapshot, documentBrandMarkup, documentFooterMarkup, documentSharedStyles, signatureBlockMarkup } from './document-engine.js';
import { suggestSize } from './refrigeration.js';
import { esc, num, fmtN, today, fmtDate, KCAL_TO_W, STORE, loadContext, linkFieldsHtml, bindLinkFields, linkLabel, printStyles, row } from './refrigeration-shared.js';

// Hemisferio sur: el norte recibe sol al mediodía; el oeste, la tarde más calurosa.
export const ORIENTATIONS = Object.freeze({ N: 'Norte', E: 'Este', O: 'Oeste', S: 'Sur', H: 'Techo / claraboya' });
export const WINDOW_SUN = Object.freeze({ N: 160, E: 220, O: 300, S: 40, H: 400 });            // kcal/h·m² vidrio simple, sin sombra
export const WINDOW_SHADE = Object.freeze({ none: ['Sin protección', 1], inside: ['Cortina o persiana interior', 0.6], outside: ['Persiana, toldo o alero exterior', 0.3] });
export const GLASS_U = 5;                                                                       // kcal/h·m²·°C vidrio simple
export const WALL_TYPES = Object.freeze({ hollow: ['Ladrillo hueco 18 cm', 1.5], solid: ['Ladrillo macizo 30 cm', 1.6], block: ['Bloque de hormigón 20 cm', 2.0], panel: ['Steel frame o panel aislado', 0.5], sheet: ['Chapa sin aislación', 5.0] });
export const WALL_SUN_DT = Object.freeze({ N: 4, E: 6, O: 8, S: 0, H: 0 });                    // °C extra por sol sobre la pared
export const ROOF_TYPES = Object.freeze({ slabIns: ['Losa con aislación', 0.7, 15], slab: ['Losa sin aislación', 2.0, 15], sheetIns: ['Chapa con aislación', 0.6, 20], sheet: ['Chapa sin aislación', 5.5, 20], conditioned: ['Arriba hay otro ambiente climatizado', 0, 0] });
export const ACTIVITY = Object.freeze({ seated: ['Sentados (oficina, consultorio)', 110], standing: ['De pie o caminando (comercio)', 140], heavy: ['Trabajo pesado o gimnasio', 250] });
export const HUMIDITY = Object.freeze({ dry: ['Seco', 2], normal: ['Normal', 5], humid: ['Húmedo', 8] });   // g de agua por kg de aire (exterior − interior)

/** Calcula la carga térmica. Devuelve el detalle por componente (kcal/h = frigorías/h) y el total con margen. */
export function coolingLoad(input = {}) {
  const tExt = num(input.tempOut ?? 35), tInt = num(input.tempIn ?? 24), dT = Math.max(0, tExt - tInt);
  const L = num(input.length), W = num(input.width), H = num(input.height || 2.6), floor = L * W, volume = floor * H;
  const parts = [];
  const add = (key, label, value) => parts.push({ key, label, value: Math.max(0, Math.round(value)) });
  let sun = 0, glass = 0;
  for (const w of input.windows || []) {
    const a = num(w.area); if (!a) continue;
    sun += a * (WINDOW_SUN[w.orientation] ?? 160) * (WINDOW_SHADE[w.shade]?.[1] ?? 1);
    glass += a * GLASS_U * dT;
  }
  add('sun', 'Sol por ventanas', sun); add('glass', 'Conducción por vidrios', glass);
  let walls = 0;
  for (const w of input.walls || []) { const a = num(w.area); if (!a) continue; walls += a * (WALL_TYPES[w.type]?.[1] ?? 1.5) * (dT + (WALL_SUN_DT[w.orientation] ?? 0)); }
  walls += num(input.innerWallArea) * 1.6 * dT * 0.5;   // paredes hacia ambientes sin climatizar
  add('walls', 'Paredes', walls);
  const roof = ROOF_TYPES[input.roofType] || ROOF_TYPES.slab, roofArea = input.roofArea === '' || input.roofArea == null ? floor : num(input.roofArea);
  add('roof', 'Techo', roofArea * roof[1] * (dT + roof[2]));
  add('people', 'Personas', num(input.people) * (ACTIVITY[input.activity]?.[1] ?? 110));
  add('lights', 'Iluminación', num(input.lightsW) * 0.86);
  add('equipment', 'Equipos (computadoras, heladeras, máquinas)', num(input.equipmentW) * 0.86 * (input.equipmentUse === '' || input.equipmentUse == null ? 1 : num(input.equipmentUse) / 100));
  const air = num(input.airChanges ?? 1) * volume + num(input.people) * num(input.airPerPerson);
  const dw = HUMIDITY[input.humidity]?.[1] ?? 5;
  add('airSensible', 'Aire exterior (temperatura)', air * 0.29 * dT);
  add('airLatent', 'Aire exterior (humedad)', air * 0.72 * dw);
  const subtotal = parts.reduce((n, p) => n + p.value, 0);
  const margin = Math.round(subtotal * num(input.margin ?? 10) / 100);
  const total = subtotal + margin;
  return { floor, volume, dT, air: Math.round(air), parts, subtotal, margin, total, watts: Math.round(total * KCAL_TO_W), perM2: floor ? Math.round(total / floor) : 0, suggestion: equipmentSuggestion(total) };
}
/** Un equipo si alcanza; si no, cuántos de 15.000 frigorías (o un equipo central). */
export function equipmentSuggestion(total) {
  const one = suggestSize(total);
  if (one) return { count: 1, frig: one.frig, text: `1 equipo de ${fmtN(one.frig)} frigorías (≈ ${fmtN(one.frig * KCAL_TO_W)} W)` };
  const count = Math.ceil(total / 15000);
  return { count, frig: 15000, text: `${count} equipos de 15.000 frigorías, o un equipo central de al menos ${fmtN(total)} frigorías` };
}

const defaults = () => ({ title: '', date: today(), tempOut: 35, tempIn: 24, humidity: 'normal', length: '', width: '', height: '2.6', windows: [{ orientation: 'N', area: '', shade: 'none' }], walls: [{ orientation: 'N', area: '', type: 'hollow' }], innerWallArea: '', roofType: 'slab', roofArea: '', people: '', activity: 'standing', lightsW: '', equipmentW: '', equipmentUse: 100, airChanges: 1, airPerPerson: 0, margin: 10, notes: '' });
const opts = (map, value) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${esc(Array.isArray(v) ? v[0] : v)}</option>`).join('');

export async function renderCoolingLoads(root, back) {
  const ctx = await loadContext();
  const rows = (await all(STORE)).filter(r => r.kind === 'cooling-load').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · CARGA TÉRMICA</p><h1>Cálculo completo de frigorías</h1><p class="muted">Para comercios, oficinas, locales e industrias: tiene en cuenta sol, paredes, techo, personas, iluminación, equipos y aire exterior.</p></div><div class="heading-actions"><button class="secondary" id="back-loads">← Refrigeración</button><button class="primary" id="new-load">＋ Nuevo cálculo</button></div></div>
  <section class="panel"><div class="section-title"><div><h2>Cálculos guardados</h2><p class="muted">${rows.length} ${rows.length === 1 ? 'cálculo' : 'cálculos'}</p></div></div>
  ${rows.length ? rows.map(r => `<div class="history-row"><div class="client-info"><strong>${esc(r.title || 'Cálculo sin título')}</strong><small>${esc(linkLabel(ctx, r))} · ${esc(fmtDate(r.date))} · ${fmtN(r.result?.total)} frigorías/h (≈ ${fmtN(r.result?.watts)} W)</small></div><div class="history-actions"><button class="secondary" data-load-edit="${esc(r.id)}">Abrir</button><button class="secondary" data-load-print="${esc(r.id)}">Imprimir</button><button class="danger" data-load-delete="${esc(r.id)}">Eliminar</button></div></div>`).join('') : '<div class="empty"><div class="empty-icon">❄</div><strong>Todavía no hay cálculos guardados</strong><p>Empezá con «Nuevo cálculo».</p></div>'}</section>`;
  const self = () => renderCoolingLoads(root, back);
  root.querySelector('#back-loads').onclick = back;
  root.querySelector('#new-load').onclick = () => editCoolingLoad(root, null, self);
  root.querySelectorAll('[data-load-edit]').forEach(b => b.onclick = () => editCoolingLoad(root, rows.find(r => r.id === b.dataset.loadEdit), self));
  root.querySelectorAll('[data-load-print]').forEach(b => b.onclick = () => printCoolingLoad(rows.find(r => r.id === b.dataset.loadPrint), ctx));
  root.querySelectorAll('[data-load-delete]').forEach(b => b.onclick = async () => { const r = rows.find(x => x.id === b.dataset.loadDelete); if (r && await moveToTrash('refrigeration', r.id, `«${r.title || 'Cálculo de carga térmica'}»`)) self(); });
}

export async function editCoolingLoad(root, record, back) {
  const ctx = await loadContext();
  const v = { ...defaults(), ...(record?.input || {}), title: record?.title || '', date: record?.date || today(), clientId: record?.clientId || '', propertyId: record?.propertyId || '', jobId: record?.jobId || '' };
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · CARGA TÉRMICA</p><h1>${record ? 'Cálculo de carga térmica' : 'Nuevo cálculo de carga térmica'}</h1><p class="muted">Completá lo que sepas; lo que dejes vacío no suma. El resultado se actualiza solo.</p></div><button class="secondary" id="back-load-edit">← Cálculos guardados</button></div>
  <form id="load-form" class="rf-load">
  <section class="panel"><h2>Datos generales</h2>
    <div class="form-grid"><label>Título<input name="title" maxlength="120" value="${esc(v.title)}" placeholder="Ej. Local comercial planta baja"></label><label>Fecha<input name="date" type="date" value="${esc(v.date)}"></label></div>
    ${linkFieldsHtml(ctx, v, { requireClient: false })}
    <div class="form-grid rf-grid-4"><label>Temperatura exterior de diseño <span class="optional">(°C)</span><input name="tempOut" inputmode="decimal" value="${esc(v.tempOut)}"></label><label>Temperatura interior deseada <span class="optional">(°C)</span><input name="tempIn" inputmode="decimal" value="${esc(v.tempIn)}"></label><label>Clima del lugar<select name="humidity">${opts(HUMIDITY, v.humidity)}</select></label><label>Margen de seguridad <span class="optional">(%)</span><input name="margin" inputmode="decimal" value="${esc(v.margin)}"></label></div>
  </section>
  <section class="panel"><h2>Ambiente</h2><div class="form-grid rf-grid-4"><label>Largo <span class="optional">(m)</span><input name="length" inputmode="decimal" value="${esc(v.length)}"></label><label>Ancho <span class="optional">(m)</span><input name="width" inputmode="decimal" value="${esc(v.width)}"></label><label>Alto <span class="optional">(m)</span><input name="height" inputmode="decimal" value="${esc(v.height)}"></label></div></section>
  <section class="panel"><div class="section-title"><div><h2>Ventanas y vidrieras</h2><p class="muted">Una fila por orientación. El oeste es el que más calienta.</p></div><button type="button" class="secondary" id="add-window">＋ Ventana</button></div><div id="windows"></div></section>
  <section class="panel"><div class="section-title"><div><h2>Paredes exteriores</h2><p class="muted">Superficie sin contar las ventanas.</p></div><button type="button" class="secondary" id="add-wall">＋ Pared</button></div><div id="walls"></div>
    <label>Paredes hacia ambientes sin climatizar <span class="optional">(m², opcional)</span><input name="innerWallArea" inputmode="decimal" value="${esc(v.innerWallArea)}"></label></section>
  <section class="panel"><h2>Techo</h2><div class="form-grid"><label>Tipo de techo<select name="roofType">${opts(ROOF_TYPES, v.roofType)}</select></label><label>Superficie <span class="optional">(m², vacío = largo × ancho)</span><input name="roofArea" inputmode="decimal" value="${esc(v.roofArea)}"></label></div></section>
  <section class="panel"><h2>Personas, iluminación y equipos</h2><div class="form-grid rf-grid-4"><label>Cantidad de personas<input name="people" inputmode="numeric" value="${esc(v.people)}"></label><label>Actividad<select name="activity">${opts(ACTIVITY, v.activity)}</select></label><label>Iluminación <span class="optional">(W totales)</span><input name="lightsW" inputmode="decimal" value="${esc(v.lightsW)}"></label><label>Equipos <span class="optional">(W totales)</span><input name="equipmentW" inputmode="decimal" value="${esc(v.equipmentW)}"></label><label>Uso de los equipos <span class="optional">(% del tiempo)</span><input name="equipmentUse" inputmode="decimal" value="${esc(v.equipmentUse)}"></label></div></section>
  <section class="panel"><h2>Aire exterior</h2><div class="form-grid"><label>Renovaciones de aire por hora <span class="optional">(puertas, rendijas: 1 en un local cerrado, 2 o más si se abre seguido)</span><input name="airChanges" inputmode="decimal" value="${esc(v.airChanges)}"></label><label>Aire exterior por persona <span class="optional">(m³/h, solo con ventilación mecánica: 25 a 36)</span><input name="airPerPerson" inputmode="decimal" value="${esc(v.airPerPerson)}"></label></div>
    <label>Observaciones<textarea name="notes" rows="2">${esc(v.notes)}</textarea></label></section>
  <section class="panel rf-load-result" id="load-result"></section>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-load">Cancelar</button>${record ? '<button type="button" class="secondary" id="print-load">Imprimir</button>' : ''}<button class="primary" type="submit">Guardar cálculo</button></div>
  </form>`;
  const form = root.querySelector('#load-form');
  bindLinkFields(form, ctx, v);
  let windows = (v.windows || []).map(x => ({ ...x })), walls = (v.walls || []).map(x => ({ ...x }));
  const listHtml = (items, kind) => items.map((x, i) => `<div class="form-grid rf-grid-4 rf-row" data-${kind}="${i}"><label>Orientación<select data-k="orientation">${opts(kind === 'window' ? ORIENTATIONS : Object.fromEntries(Object.entries(ORIENTATIONS).filter(([k]) => k !== 'H')), x.orientation)}</select></label><label>Superficie <span class="optional">(m²)</span><input data-k="area" inputmode="decimal" value="${esc(x.area)}"></label>${kind === 'window' ? `<label>Protección<select data-k="shade">${opts(WINDOW_SHADE, x.shade)}</select></label>` : `<label>Material<select data-k="type">${opts(WALL_TYPES, x.type)}</select></label>`}<button type="button" class="text-button danger" data-remove-${kind}="${i}">Quitar</button></div>`).join('');
  const collect = () => { const f = Object.fromEntries(new FormData(form)); return { ...f, windows, walls }; };
  const showResult = () => {
    const r = coolingLoad(collect());
    root.querySelector('#load-result').innerHTML = `<h2>Resultado</h2><table class="rf-table"><tbody>${r.parts.map(p => `<tr><td>${esc(p.label)}</td><td class="num">${fmtN(p.value)} frig/h</td></tr>`).join('')}<tr><td>Margen de seguridad</td><td class="num">${fmtN(r.margin)} frig/h</td></tr></tbody></table>
      <p class="rf-total" id="load-total"><b>Total: ${fmtN(r.total)} frigorías/h (≈ ${fmtN(r.watts)} W)</b></p><p class="muted">Superficie ${fmtN(r.floor, 1)} m² · volumen ${fmtN(r.volume, 1)} m³ · ${fmtN(r.perM2)} frigorías por m² · salto de temperatura ${fmtN(r.dT, 1)} °C.</p><p><b>Equipo sugerido:</b> <span id="load-suggestion">${esc(r.suggestion.text)}</span>.</p>
      <p class="local-note">Método simplificado por componentes con coeficientes orientativos (vidrio simple, materiales típicos, hemisferio sur). Revisá siempre el resultado con tu criterio y con los datos del fabricante.</p>`;
  };
  const drawLists = () => {
    root.querySelector('#windows').innerHTML = listHtml(windows, 'window') || '<p class="muted">Sin ventanas.</p>';
    root.querySelector('#walls').innerHTML = listHtml(walls, 'wall') || '<p class="muted">Sin paredes exteriores.</p>';
    [['window', windows], ['wall', walls]].forEach(([kind, items]) => {
      root.querySelectorAll(`[data-${kind}]`).forEach(rowEl => { const i = Number(rowEl.dataset[kind]); rowEl.querySelectorAll('[data-k]').forEach(el => el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => { items[i][el.dataset.k] = el.value; showResult(); })); });
      root.querySelectorAll(`[data-remove-${kind}]`).forEach(b => b.onclick = () => { items.splice(Number(b.dataset[kind === 'window' ? 'removeWindow' : 'removeWall']), 1); drawLists(); });
    });
    showResult();
  };
  root.querySelector('#add-window').onclick = () => { windows.push({ orientation: 'N', area: '', shade: 'none' }); drawLists(); };
  root.querySelector('#add-wall').onclick = () => { walls.push({ orientation: 'N', area: '', type: 'hollow' }); drawLists(); };
  form.addEventListener('input', e => { if (!e.target.dataset.k) showResult(); });
  form.addEventListener('change', e => { if (!e.target.dataset.k) showResult(); });
  root.querySelector('#back-load-edit').onclick = back; root.querySelector('#cancel-load').onclick = back;
  const save = async () => {
    const f = collect(), result = coolingLoad(f), now = new Date().toISOString();
    const { title, date, clientId, propertyId, jobId, ...input } = f;
    const saved = { ...(record || {}), id: record?.id || crypto.randomUUID(), kind: 'cooling-load', tradeId: 'refrigeration', title: title.trim(), date, clientId, propertyId, jobId, input, result, createdAt: record?.createdAt || now, updatedAt: now };
    await put(STORE, saved); return saved;
  };
  form.onsubmit = async e => { e.preventDefault(); await save(); back(); };
  root.querySelector('#print-load')?.addEventListener('click', async () => printCoolingLoad(await save(), ctx));
  drawLists();
}

export async function printCoolingLoad(r, ctx) {
  if (!r) return; ctx = ctx || await loadContext();
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, 'cooling-load'), x = r.result || coolingLoad(r.input), i = r.input || {};
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cálculo de carga térmica${r.title ? ' · ' + esc(r.title) : ''}</title><style>${documentSharedStyles()}${printStyles()}</style></head><body>${documentBrandMarkup(snap, 'Refrigeración · Cálculo de carga térmica')}
  <h1>Cálculo de carga térmica</h1><p class="muted">${esc(r.title || '')} · ${esc(fmtDate(r.date))}</p>
  <h2>Datos</h2><div class="grid">${row('Cliente e inmueble', linkLabel(ctx, r))}${row('Superficie', `${fmtN(x.floor, 1)} m²`)}${row('Volumen', `${fmtN(x.volume, 1)} m³`)}${row('Temperatura exterior / interior', `${esc(i.tempOut)} °C / ${esc(i.tempIn)} °C`)}${row('Clima', HUMIDITY[i.humidity]?.[0])}${row('Techo', ROOF_TYPES[i.roofType]?.[0])}${row('Personas', i.people ? `${i.people} · ${ACTIVITY[i.activity]?.[0] || ''}` : '')}${row('Iluminación', i.lightsW ? `${i.lightsW} W` : '')}${row('Equipos', i.equipmentW ? `${i.equipmentW} W (${i.equipmentUse || 100} % de uso)` : '')}${row('Renovaciones de aire', i.airChanges ? `${i.airChanges} por hora` : '')}</div>
  ${(i.windows || []).some(v => num(v.area)) ? `<h2>Ventanas</h2><table><thead><tr><th>Orientación</th><th class="num">m²</th><th>Protección</th></tr></thead><tbody>${i.windows.filter(v => num(v.area)).map(v => `<tr><td>${esc(ORIENTATIONS[v.orientation])}</td><td class="num">${esc(v.area)}</td><td>${esc(WINDOW_SHADE[v.shade]?.[0])}</td></tr>`).join('')}</tbody></table>` : ''}
  ${(i.walls || []).some(v => num(v.area)) ? `<h2>Paredes exteriores</h2><table><thead><tr><th>Orientación</th><th class="num">m²</th><th>Material</th></tr></thead><tbody>${i.walls.filter(v => num(v.area)).map(v => `<tr><td>${esc(ORIENTATIONS[v.orientation])}</td><td class="num">${esc(v.area)}</td><td>${esc(WALL_TYPES[v.type]?.[0])}</td></tr>`).join('')}</tbody></table>` : ''}
  <h2>Resultado</h2><table><tbody>${x.parts.map(p => `<tr><td>${esc(p.label)}</td><td class="num">${fmtN(p.value)} frig/h</td></tr>`).join('')}<tr><td>Margen de seguridad (${esc(i.margin ?? 10)} %)</td><td class="num">${fmtN(x.margin)} frig/h</td></tr></tbody></table>
  <p class="total">Total: ${fmtN(x.total)} frigorías/h (≈ ${fmtN(x.watts)} W)</p><p><b>Equipo sugerido:</b> ${esc(x.suggestion?.text || equipmentSuggestion(x.total).text)}.</p>
  ${i.notes ? `<h2>Observaciones</h2><p>${esc(i.notes)}</p>` : ''}
  <p class="note">Cálculo simplificado por componentes con coeficientes orientativos. 1 frigoría/h = 1 kcal/h = 1,163 W. La selección final del equipo debe verificarse con los datos del fabricante.</p>${signatureBlockMarkup()}${documentFooterMarkup(snap)}</body></html>`;
  renderDocumentPrint(w, html, { documentType: 'cooling-load', title: `Cálculo de carga térmica${r.title ? ' · ' + r.title : ''}`, identitySnapshot: snap, sourceRecordId: r.id, sourceStore: STORE, jobId: r.jobId || null, clientId: r.clientId || null, propertyId: r.propertyId || null });
}
