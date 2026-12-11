// Cambios 150 y 151 (v0.6.30): artefactos de gas, planilla de revisión (puesta en marcha, mantenimiento,
// reparación), constancia para el cliente e historial de cada artefacto. Todo vive en `gas_records`:
// kind 'appliance' (el artefacto, unido al cliente e inmueble) y kind 'service' (cada planilla, unida al artefacto).
// Los controles salen de la NAG-200 (1982); la constancia NO reemplaza la documentación del gasista matriculado.
import { all, put, get } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { openDocumentPrintWindow, renderDocumentPrint, captureDocumentSnapshot, documentBrandMarkup, documentFooterMarkup, documentSharedStyles } from './document-engine.js';
import { instrumentInTrade } from './instruments.js';
import { esc, num, fmtN, today, fmtDate, loadContext, linkFieldsHtml, bindLinkFields, linkLabel, printStyles, row } from './refrigeration-shared.js';
import { APPLIANCE_TYPES, applianceType, ROOMS, GAS_TYPES, gasType, KCAL_TO_W, NORM, TIGHTNESS_TEST } from './gas-norms.js';
import { locationCheck, supplyPressureCheck } from './gas-calc.js';

export const STORE = 'gas_records';
export const SERVICE_TYPES = ['Puesta en marcha', 'Mantenimiento', 'Reparación'];
export const CONSTANCY_LEGEND = 'Esta constancia deja registro de la revisión del artefacto. No reemplaza la documentación ni la habilitación de la instalación ante la distribuidora, que firma el gasista matriculado.';
const CHECK_STATES = ['OK', 'No', 'No aplica'];
const filled = v => v !== undefined && v !== null && String(v).trim() !== '';

// Controles con su respaldo en la NAG-200 (1982). Se guardan por clave para poder cambiar los textos sin perder lo cargado.
export const CHECKS = Object.freeze({
  installation: [
    ['tightness', 'Prueba de hermeticidad de la cañería: 0,2 kg/cm² durante 15 minutos sin caída de presión', '3.3 y 8.6.5 a'],
    ['tightnessOpen', 'Segunda prueba con las llaves de paso abiertas y los robinetes de los artefactos cerrados', '8.6.5 a'],
    ['obstruction', 'Prueba de obstrucción: sale aire en cada salida de artefacto', '8.6.5 b'],
    ['valve', 'Llave de paso propia del artefacto, del mismo diámetro que la cañería, en el mismo local, a la vista y accesible', '5.2.4.1 a'],
    ['location', 'El artefacto está permitido en ese local (tipo de cámara, volumen y potencia)', '6.7'],
    ['ventilation', 'Rejillas de entrada y salida de aire con la superficie libre que pide la norma, sin obstruir', 'tablas 7.5.1 y 7.5.2'],
    ['flue', 'Conductos sin obstrucciones ni fisuras en todo su recorrido', '8.6.5 c']
  ],
  appliance: [
    ['safety', 'Dispositivo de seguridad por corte de llama funcionando', '6.7.4 b'],
    ['ignition', 'Encendido correcto y llama estable, azul, sin puntas amarillas', ''],
    ['leaks', 'Sin pérdidas en uniones y conexiones (agua jabonosa o detector)', ''],
    ['draft', 'El conducto tira: no hay retroceso de gases en la campana', 'capítulo VII'],
    ['thermostat', 'Termostato, termocupla y válvula de gas funcionando', ''],
    ['explained', 'Se explicó al usuario el uso, la ventilación permanente y el riesgo de monóxido de carbono', '']
  ],
  maintenance: [
    ['burner', 'Limpieza de quemador, piloto e inyector', ''],
    ['heatExchanger', 'Limpieza del intercambiador o la cámara de combustión', ''],
    ['flueClean', 'Conducto y sombrerete limpios y sin obstrucciones', 'capítulo VII'],
    ['ventilation', 'Rejillas de ventilación libres y del tamaño que pide la norma', 'tablas 7.5.1 y 7.5.2'],
    ['safety', 'Dispositivo de seguridad por corte de llama funcionando', '6.7.4 b'],
    ['ignition', 'Encendido correcto y llama estable, azul, sin puntas amarillas', ''],
    ['leaks', 'Sin pérdidas en uniones y conexiones (agua jabonosa o detector)', ''],
    ['draft', 'El conducto tira: no hay retroceso de gases en la campana', 'capítulo VII']
  ]
});
export const checkGroupsFor = type => (type === 'Puesta en marcha'
  ? [['installation', 'Instalación y ubicación'], ['appliance', 'Funcionamiento del artefacto']]
  : [['maintenance', type === 'Reparación' ? 'Controles después de la reparación' : 'Tareas de mantenimiento']]);

// Mediciones. [clave, rótulo, unidad]
export const READINGS = Object.freeze([
  ['testPressure', 'Presión de la prueba de hermeticidad', 'kg/cm²'], ['testMinutes', 'Tiempo de la prueba', 'min'], ['testDrop', 'Caída de presión en la prueba', 'kg/cm²'],
  ['supplyPressure', 'Presión de suministro con el artefacto funcionando', 'mm c.a.'],
  ['coAmbient', 'Monóxido de carbono en el ambiente', 'ppm'], ['coFlue', 'Monóxido de carbono en los humos', 'ppm'],
  ['draftPa', 'Tiraje del conducto', 'Pa'], ['roomVolume', 'Volumen del local', 'm³']
]);
/** Avisos de la planilla a partir de lo medido (prueba de hermeticidad y presión de suministro). */
export function serviceFindings(r = {}, gasId = 'natural') {
  const out = [];
  if (filled(r.testPressure)) out.push(num(r.testPressure) >= 0.2 ? { level: 'ok', text: 'Presión de prueba igual o mayor a 0,2 kg/cm².' } : { level: 'bad', text: 'La presión de prueba es menor a 0,2 kg/cm², que es lo que pide la norma.' });
  if (filled(r.testMinutes)) out.push(num(r.testMinutes) >= 15 ? { level: 'ok', text: 'La prueba duró 15 minutos o más.' } : { level: 'bad', text: 'La prueba tiene que durar por lo menos 15 minutos.' });
  if (filled(r.testDrop)) out.push(num(r.testDrop) === 0 ? { level: 'ok', text: 'Sin caída de presión: la cañería es hermética.' } : { level: 'bad', text: 'Hubo caída de presión: hay una pérdida que buscar y reparar antes de habilitar.' });
  if (filled(r.supplyPressure)) { const p = supplyPressureCheck(r.supplyPressure, gasId); if (p) out.push(p); }
  return out;
}
const applianceLabel = a => [a.location || ROOMS.find(r => r.id === a.roomId)?.label, applianceType(a.typeId).label, a.brand, a.model].filter(Boolean).join(' · ') || 'Artefacto sin datos';
const kcalText = a => (num(a.kcal) ? `${fmtN(a.kcal)} kcal/h (≈ ${fmtN(num(a.kcal) * KCAL_TO_W)} W)` : '');
const verdictHtml = list => list.map(c => `<div class="rf-verdict ${c.level === 'ok' ? 'rf-ok' : c.level === 'bad' ? 'gas-bad' : 'rf-low'}">${esc(c.text)}${c.ref ? ` <small>(${esc(c.ref)})</small>` : ''}</div>`).join('');

/* ─────────── Lista de artefactos ─────────── */
export async function renderApplianceList(root, back) {
  const ctx = await loadContext('gas');
  const records = await all(STORE);
  const appliances = records.filter(r => r.kind === 'appliance').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const services = records.filter(r => r.kind === 'service');
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">GAS · ARTEFACTOS</p><h1>Artefactos y revisiones</h1><p class="muted">Cada artefacto con su planilla de puesta en marcha, mantenimientos y reparaciones.</p></div><div class="heading-actions"><button class="secondary" id="back-appliances">← Gas</button><button class="primary" id="new-appliance">＋ Nuevo artefacto</button></div></div>
  <section class="panel"><div class="list-toolbar"><input id="appliance-search" type="search" placeholder="Buscar por cliente, tipo, marca o local…"><span class="count-label">${appliances.length} ${appliances.length === 1 ? 'artefacto' : 'artefactos'}</span></div><div id="appliance-rows"></div></section>`;
  const self = () => renderApplianceList(root, back);
  root.querySelector('#back-appliances').onclick = back;
  root.querySelector('#new-appliance').onclick = () => editAppliance(root, null, saved => renderApplianceDetail(root, saved.id, self), ctx);
  const draw = () => {
    const q = root.querySelector('#appliance-search').value.trim().toLocaleLowerCase('es');
    const visible = appliances.filter(a => `${applianceLabel(a)} ${linkLabel(ctx, a)} ${a.serial || ''}`.toLocaleLowerCase('es').includes(q));
    root.querySelector('#appliance-rows').innerHTML = visible.length ? visible.map(a => { const last = services.filter(s => s.applianceId === a.id).sort((x, y) => (y.date || '').localeCompare(x.date || ''))[0]; return `<div class="history-row"><div class="client-info"><strong>${esc(applianceLabel(a))}</strong><small>${esc([linkLabel(ctx, a), kcalText(a), gasType(a.gasId).label].filter(Boolean).join(' · '))}</small><small>${last ? `Última revisión: ${esc(last.serviceType)} · ${esc(fmtDate(last.date))}` : 'Sin planillas cargadas'}</small></div><div class="history-actions"><button class="secondary" data-open-appliance="${esc(a.id)}">Abrir</button></div></div>`; }).join('') : '<div class="empty"><div class="empty-icon">🔥</div><strong>Todavía no hay artefactos cargados</strong><p>Cargá el artefacto y después su planilla de puesta en marcha o de mantenimiento.</p></div>';
    root.querySelectorAll('[data-open-appliance]').forEach(b => b.onclick = () => renderApplianceDetail(root, b.dataset.openAppliance, self));
  };
  root.querySelector('#appliance-search').addEventListener('input', draw);
  draw();
}

/* ─────────── Ficha del artefacto con su historial ─────────── */
export async function renderApplianceDetail(root, id, back) {
  const ctx = await loadContext('gas');
  const a = await get(STORE, id); if (!a) return back();
  const services = (await all(STORE)).filter(r => r.kind === 'service' && r.applianceId === id).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const self = () => renderApplianceDetail(root, id, back);
  const checks = locationCheck({ typeId: a.typeId, roomId: a.roomId, kcal: a.kcal, roomVolume: a.roomVolume, gasId: a.gasId });
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">GAS · ARTEFACTO</p><h1>${esc(applianceLabel(a))}</h1><p class="muted">${esc(linkLabel(ctx, a))}</p></div><div class="heading-actions"><button class="secondary" id="back-appliance-detail">← Artefactos</button><button class="primary" id="new-gas-service">＋ Nueva planilla</button></div></div>
  <section class="detail-grid"><article class="panel detail-panel"><h2>Datos del artefacto</h2><div class="rf-detail">${[['Tipo', applianceType(a.typeId).label], ['Gas', gasType(a.gasId).label], ['Local', ROOMS.find(r => r.id === a.roomId)?.label], ['Ubicación', a.location], ['Volumen del local', num(a.roomVolume) ? `${fmtN(a.roomVolume, 1)} m³` : ''], ['Consumo', kcalText(a)], ['Marca', a.brand], ['Modelo', a.model], ['N.º de serie', a.serial], ['Fecha de instalación', a.installDate ? fmtDate(a.installDate) : ''], ['Observaciones', a.notes]].filter(([, v]) => filled(v)).map(([k, v]) => `<div class="detail-line"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div>
  <h3>Ubicación según la norma</h3>${verdictHtml(checks)}
  <div class="modal-actions"><button class="secondary" id="edit-appliance">Editar</button><button class="secondary" id="print-gas-history" ${services.length ? '' : 'disabled'}>Imprimir historial</button><button class="danger" id="delete-appliance">Eliminar</button></div></article></section>
  <section class="panel" style="margin-top:18px"><div class="section-title"><div><h2>Historial de revisiones</h2><p class="muted">${services.length} ${services.length === 1 ? 'planilla' : 'planillas'}</p></div></div>
  ${services.length ? services.map(s => `<div class="history-row"><div class="client-info"><strong>${esc(s.serviceType)} · ${esc(fmtDate(s.date))}</strong><small>${esc([s.result, filled(s.readings?.coAmbient) ? `CO ambiente ${s.readings.coAmbient} ppm` : ''].filter(Boolean).join(' · ') || 'Sin resumen')}</small>${s.nextServiceDate ? `<small>Próxima revisión: ${esc(fmtDate(s.nextServiceDate))}</small>` : ''}</div><div class="history-actions"><button class="secondary" data-gas-service-edit="${esc(s.id)}">Abrir</button><button class="secondary" data-gas-service-print="${esc(s.id)}">Constancia</button><button class="danger" data-gas-service-delete="${esc(s.id)}">Eliminar</button></div></div>`).join('') : '<div class="empty"><strong>Sin planillas todavía</strong><p>Usá «Nueva planilla» para la puesta en marcha, un mantenimiento o una reparación.</p></div>'}</section>`;
  root.querySelector('#back-appliance-detail').onclick = back;
  root.querySelector('#new-gas-service').onclick = () => editGasService(root, null, a, self);
  root.querySelector('#edit-appliance').onclick = () => editAppliance(root, a, self, ctx);
  root.querySelector('#print-gas-history').onclick = () => printGasHistory(a, services, ctx);
  root.querySelector('#delete-appliance').onclick = async () => { if (await moveToTrash('gas', a.id, `el artefacto «${applianceLabel(a)}»`, { note: services.length ? `Sus ${services.length} planillas se van con él.` : '' })) back(); };
  root.querySelectorAll('[data-gas-service-edit]').forEach(b => b.onclick = () => editGasService(root, services.find(s => s.id === b.dataset.gasServiceEdit), a, self));
  root.querySelectorAll('[data-gas-service-print]').forEach(b => b.onclick = () => printGasService(services.find(s => s.id === b.dataset.gasServicePrint), a, ctx));
  root.querySelectorAll('[data-gas-service-delete]').forEach(b => b.onclick = async () => { const s = services.find(x => x.id === b.dataset.gasServiceDelete); if (s && await moveToTrash('gas', s.id, `la planilla de ${s.serviceType.toLocaleLowerCase('es')} del ${fmtDate(s.date)}`)) self(); });
}

/* ─────────── Alta y edición del artefacto ─────────── */
export function editAppliance(root, record, done, ctx) {
  const v = record || { typeId: 'heaterSealed', roomId: 'living', gasId: 'natural', installDate: today() };
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  const sel = (name, list, value) => `<select name="${name}">${list.map(x => `<option value="${x.id}" ${x.id === value ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`;
  overlay.innerHTML = `<form class="modal" id="appliance-form"><div class="modal-head"><div><p class="eyebrow">GAS</p><h2>${record ? 'Editar artefacto' : 'Nuevo artefacto'}</h2></div><button type="button" class="icon-button" id="close-appliance">✕</button></div>
  ${ctx.clients.length ? '' : '<p class="muted">Primero cargá un cliente en Clientes.</p>'}
  ${linkFieldsHtml(ctx, v)}
  <div class="form-grid"><label>Tipo de artefacto${sel('typeId', APPLIANCE_TYPES, v.typeId)}</label><label>Gas${sel('gasId', GAS_TYPES, v.gasId)}</label></div>
  <div class="form-grid"><label>Local${sel('roomId', ROOMS, v.roomId)}</label><label>Ubicación <span class="optional">(opcional)</span><input name="location" maxlength="80" value="${esc(v.location || '')}" placeholder="Ej. Living, pared del fondo"></label></div>
  <div class="form-grid"><label>Volumen del local <span class="optional">(m³)</span><input name="roomVolume" inputmode="decimal" value="${esc(v.roomVolume || '')}"></label><label>Consumo <span class="optional">(kcal/h, de la placa)</span><input name="kcal" inputmode="numeric" value="${esc(v.kcal || '')}"></label></div>
  <div class="form-grid"><label>Marca<input name="brand" maxlength="60" value="${esc(v.brand || '')}"></label><label>Modelo<input name="model" maxlength="80" value="${esc(v.model || '')}"></label></div>
  <div class="form-grid"><label>N.º de serie<input name="serial" maxlength="60" value="${esc(v.serial || '')}"></label><label>Fecha de instalación<input type="date" name="installDate" value="${esc(v.installDate || '')}"></label></div>
  <label>Observaciones<textarea name="notes" rows="2">${esc(v.notes || '')}</textarea></label>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-appliance">Cancelar</button><button class="primary" type="submit">Guardar artefacto</button></div></form>`;
  root.append(overlay);
  const form = overlay.querySelector('form'), close = () => overlay.remove();
  bindLinkFields(form, ctx, v);
  overlay.querySelector('#close-appliance').onclick = close; overlay.querySelector('#cancel-appliance').onclick = close;
  form.onsubmit = async ev => {
    ev.preventDefault(); const f = Object.fromEntries(new FormData(form)); const now = new Date().toISOString();
    const saved = { ...(record || {}), ...f, id: record?.id || crypto.randomUUID(), kind: 'appliance', tradeId: 'gas', createdAt: record?.createdAt || now, updatedAt: now };
    await put(STORE, saved); close(); done(saved);
  };
}

/* ─────────── Planilla de puesta en marcha / mantenimiento / reparación ─────────── */
export async function editGasService(root, record, appliance, back) {
  const ctx = await loadContext('gas');
  const instruments = (await all('instruments')).filter(x => x.active !== false && instrumentInTrade(x, 'gas'));
  const v = record || { serviceType: (await all(STORE)).some(r => r.kind === 'service' && r.applianceId === appliance.id) ? 'Mantenimiento' : 'Puesta en marcha', date: today(), checks: {}, readings: { roomVolume: appliance.roomVolume || '' }, instrumentIds: [], clientId: appliance.clientId, propertyId: appliance.propertyId, jobId: '' };
  let type = v.serviceType, checks = structuredClone(v.checks || {});
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">GAS · PLANILLA</p><h1>${record ? 'Planilla de revisión' : 'Nueva planilla'}</h1><p class="muted">${esc(applianceLabel(appliance))} · ${esc(linkLabel(ctx, appliance))}</p></div><button class="secondary" id="back-gas-service">← Artefacto</button></div>
  <form id="gas-service-form">
  <section class="panel"><div class="form-grid rf-grid-4"><label>Tipo de planilla<select name="serviceType">${SERVICE_TYPES.map(t => `<option ${t === type ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Fecha<input type="date" name="date" value="${esc(v.date)}"></label><label>Próxima revisión <span class="optional">(opcional)</span><input type="date" name="nextServiceDate" value="${esc(v.nextServiceDate || '')}"></label></div>
    ${linkFieldsHtml(ctx, v)}
    <div id="gas-repair-fields"></div></section>
  <section class="panel"><div id="gas-check-groups"></div><p class="local-note">Controles tomados de la ${esc(NORM)}. Entre paréntesis, el apartado.</p></section>
  <section class="panel"><h2>Mediciones</h2><p class="muted">Cargá solo lo que mediste. ${esc(TIGHTNESS_TEST.text)}</p>
    <div class="form-grid rf-grid-4">${READINGS.map(([k, label, unit]) => `<label>${esc(label)} <span class="optional">(${esc(unit)})</span><input data-reading="${k}" inputmode="decimal" value="${esc(v.readings?.[k] ?? '')}"></label>`).join('')}</div>
    <div id="gas-service-findings"></div></section>
  <section class="panel"><h2>Instrumentos usados</h2>${instruments.length ? `<div class="instrument-category-grid">${instruments.map(i => `<label><input type="checkbox" name="instrumentIds" value="${esc(i.id)}" ${(v.instrumentIds || []).includes(i.id) ? 'checked' : ''}> ${esc(i.name)}${i.brand ? ` · ${esc(i.brand)}` : ''}</label>`).join('')}</div>` : '<p class="muted">No tenés instrumentos de Gas cargados. Los podés sumar desde Instrumentos de medición, en el inicio.</p>'}</section>
  <section class="panel"><h2>Resultado</h2><div class="form-grid"><label>Resultado general<select name="result">${['', 'Funciona correctamente', 'Funciona con observaciones', 'No apto: se dejó fuera de servicio'].map(x => `<option value="${esc(x)}" ${x === (v.result || '') ? 'selected' : ''}>${esc(x || 'Elegir…')}</option>`).join('')}</select></label></div>
    <label>Observaciones<textarea name="observations" rows="3">${esc(v.observations || '')}</textarea></label><label>Recomendaciones para el cliente<textarea name="recommendations" rows="2">${esc(v.recommendations || '')}</textarea></label></section>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-gas-service">Cancelar</button><button type="button" class="secondary" id="save-print-gas-service">Guardar e imprimir constancia</button><button class="primary" type="submit">Guardar planilla</button></div></form>`;
  const form = root.querySelector('#gas-service-form');
  bindLinkFields(form, ctx, v);
  const readings = () => Object.fromEntries([...form.querySelectorAll('[data-reading]')].map(el => [el.dataset.reading, el.value.trim()]).filter(([, x]) => x !== ''));
  const showFindings = () => { form.querySelector('#gas-service-findings').innerHTML = verdictHtml(serviceFindings(readings(), appliance.gasId)); };
  const drawType = () => {
    form.querySelector('#gas-repair-fields').innerHTML = type === 'Reparación' ? `<label>Falla informada o encontrada<textarea name="fault" rows="2">${esc(v.fault || '')}</textarea></label><label>Trabajo realizado<textarea name="workDone" rows="2">${esc(v.workDone || '')}</textarea></label>` : '';
    form.querySelector('#gas-check-groups').innerHTML = checkGroupsFor(type).map(([group, title]) => `<h2>${esc(title)}</h2><table class="rf-table rf-checks"><tbody>${CHECKS[group].map(([k, label, ref]) => { const c = checks[group]?.[k] || {}; return `<tr><td>${esc(label)}${ref ? ` <small class="muted">(${esc(ref)})</small>` : ''}</td><td class="rf-check-states">${CHECK_STATES.map(s => `<label><input type="radio" name="chk-${group}-${k}" value="${s}" ${c.state === s ? 'checked' : ''}> ${s}</label>`).join('')}</td><td><input data-chk-note="${group}:${k}" placeholder="Nota" value="${esc(c.note || '')}"></td></tr>`; }).join('')}</tbody></table>`).join('');
  };
  const collectChecks = () => {
    const out = structuredClone(checks);
    checkGroupsFor(type).forEach(([group]) => { out[group] = out[group] || {}; CHECKS[group].forEach(([k]) => { const state = form.querySelector(`[name="chk-${group}-${k}"]:checked`)?.value || ''; const note = form.querySelector(`[data-chk-note="${group}:${k}"]`)?.value.trim() || ''; if (state || note) out[group][k] = { state, note }; else delete out[group][k]; }); });
    return out;
  };
  form.querySelector('[name=serviceType]').addEventListener('change', e => { checks = collectChecks(); v.fault = form.querySelector('[name=fault]')?.value ?? v.fault; v.workDone = form.querySelector('[name=workDone]')?.value ?? v.workDone; type = e.target.value; drawType(); });
  form.addEventListener('input', e => { if (e.target.dataset.reading) showFindings(); });
  root.querySelector('#back-gas-service').onclick = back; root.querySelector('#cancel-gas-service').onclick = back;
  const save = async () => {
    const f = new FormData(form), now = new Date().toISOString();
    const saved = { ...(record || {}), id: record?.id || crypto.randomUUID(), kind: 'service', tradeId: 'gas', applianceId: appliance.id, serviceType: type, date: f.get('date'), nextServiceDate: f.get('nextServiceDate') || '', clientId: f.get('clientId') || appliance.clientId, propertyId: f.get('propertyId') || '', jobId: f.get('jobId') || '', fault: f.get('fault') || '', workDone: f.get('workDone') || '', checks: collectChecks(), readings: readings(), instrumentIds: f.getAll('instrumentIds'), instrumentSnapshot: instruments.filter(i => f.getAll('instrumentIds').includes(i.id)).map(i => ({ id: i.id, name: i.name, brand: i.brand || '', model: i.model || '', serial: i.serial || '' })), result: f.get('result') || '', observations: f.get('observations') || '', recommendations: f.get('recommendations') || '', createdAt: record?.createdAt || now, updatedAt: now };
    await put(STORE, saved); return saved;
  };
  form.onsubmit = async e => { e.preventDefault(); await save(); back(); };
  root.querySelector('#save-print-gas-service').onclick = async () => { const s = await save(); await printGasService(s, appliance, ctx); back(); };
  drawType(); showFindings();
}

/* ─────────── Impresión: constancia e historial ─────────── */
function applianceRows(a, ctx) {
  return `<div class="grid">${row('Cliente e inmueble', linkLabel(ctx, a))}${row('Artefacto', applianceType(a.typeId).label)}${row('Gas', gasType(a.gasId).label)}${row('Local', [ROOMS.find(r => r.id === a.roomId)?.label, a.location].filter(Boolean).join(' · '))}${row('Volumen del local', num(a.roomVolume) ? `${fmtN(a.roomVolume, 1)} m³` : '')}${row('Consumo', kcalText(a))}${row('Marca y modelo', [a.brand, a.model].filter(Boolean).join(' '))}${row('N.º de serie', a.serial)}${row('Fecha de instalación', a.installDate ? fmtDate(a.installDate) : '')}</div>`;
}
const legendHtml = () => `<p class="note" style="border:1px solid #b45309;border-radius:6px;padding:6px 9px;color:#7c2d12">${esc(CONSTANCY_LEGEND)}</p>`;
export async function printGasService(s, appliance, ctx) {
  if (!s) return; ctx = ctx || await loadContext('gas');
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, 'gas-service'), title = `Constancia de ${s.serviceType.toLocaleLowerCase('es')}`;
  const checksHtml = checkGroupsFor(s.serviceType).map(([group, label]) => { const rows = CHECKS[group].filter(([k]) => s.checks?.[group]?.[k]); return rows.length ? `<h2>${esc(label)}</h2><table><thead><tr><th>Control</th><th>Resultado</th><th>Nota</th></tr></thead><tbody>${rows.map(([k, l, ref]) => `<tr><td>${esc(l)}${ref ? ` <span class="muted">(${esc(ref)})</span>` : ''}</td><td>${esc(s.checks[group][k].state)}</td><td>${esc(s.checks[group][k].note)}</td></tr>`).join('')}</tbody></table>` : ''; }).join('');
  const readingsHtml = READINGS.filter(([k]) => filled(s.readings?.[k])).map(([k, l, u]) => row(l, `${s.readings[k]} ${u}`)).join('');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${documentSharedStyles()}${printStyles()}</style></head><body>${documentBrandMarkup(snap, 'Gas · Artefactos y calefacción')}
  <h1>${esc(title)}</h1><p class="muted">Fecha: ${esc(fmtDate(s.date))}${s.nextServiceDate ? ` · Próxima revisión recomendada: ${esc(fmtDate(s.nextServiceDate))}` : ''}</p>
  <h2>Artefacto</h2>${applianceRows(appliance, ctx)}
  ${s.fault || s.workDone ? `<h2>Reparación</h2><div class="grid">${row('Falla', s.fault)}${row('Trabajo realizado', s.workDone)}</div>` : ''}
  ${checksHtml}${readingsHtml ? `<h2>Mediciones</h2><div class="grid">${readingsHtml}</div>` : ''}
  ${(s.instrumentSnapshot || []).length ? `<h2>Instrumentos usados</h2><p>${s.instrumentSnapshot.map(i => esc([i.name, i.brand, i.model, i.serial ? `serie ${i.serial}` : ''].filter(Boolean).join(' · '))).join('<br>')}</p>` : ''}
  ${s.result ? `<p class="total">${esc(s.result)}</p>` : ''}${s.observations ? `<h2>Observaciones</h2><p>${esc(s.observations)}</p>` : ''}${s.recommendations ? `<h2>Recomendaciones</h2><p>${esc(s.recommendations)}</p>` : ''}
  <p class="note">Controles según la ${esc(NORM)} (ENARGAS).</p>${legendHtml()}
  <div class="signs"><div>Firma del técnico<br><small>${esc(ctx.identity.name || '')}</small></div><div>Firma y aclaración del cliente</div></div>${documentFooterMarkup(snap)}</body></html>`;
  renderDocumentPrint(w, html, { documentType: 'gas-service', title: `${title} · ${applianceLabel(appliance)}`, identitySnapshot: snap, sourceRecordId: s.id, sourceStore: STORE, jobId: s.jobId || null, clientId: s.clientId || appliance.clientId || null, propertyId: s.propertyId || appliance.propertyId || null });
}
export async function printGasHistory(a, services, ctx) {
  ctx = ctx || await loadContext('gas');
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, 'gas-history');
  const sorted = services.slice().sort((x, y) => (x.date || '').localeCompare(y.date || ''));
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Historial del artefacto</title><style>${documentSharedStyles()}${printStyles()}</style></head><body>${documentBrandMarkup(snap, 'Gas · Historial de revisiones')}
  <h1>Historial del artefacto</h1><h2>Artefacto</h2>${applianceRows(a, ctx)}
  <h2>Revisiones realizadas</h2><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Resultado</th><th>CO ambiente</th><th>Observaciones</th></tr></thead><tbody>${sorted.map(s => `<tr><td>${esc(fmtDate(s.date))}</td><td>${esc(s.serviceType)}</td><td>${esc(s.result || '')}</td><td>${filled(s.readings?.coAmbient) ? `${esc(s.readings.coAmbient)} ppm` : ''}</td><td>${esc([s.workDone, s.observations].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table>${legendHtml()}${documentFooterMarkup(snap)}</body></html>`;
  renderDocumentPrint(w, html, { documentType: 'gas-history', title: `Historial del artefacto · ${applianceLabel(a)}`, identitySnapshot: snap, sourceRecordId: a.id, sourceStore: STORE, clientId: a.clientId || null, propertyId: a.propertyId || null });
}
