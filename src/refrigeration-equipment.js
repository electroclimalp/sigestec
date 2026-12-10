// Cambios 134 y 135 (v0.6.26): equipos instalados, planilla de puesta en marcha / mantenimiento / reparación,
// constancia para el cliente e historial de service de cada equipo. Todo vive en `refrigeration_records`:
// kind 'equipment' (el equipo, unido al cliente e inmueble) y kind 'service' (cada planilla, unida al equipo).
import { all, put, get } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { openDocumentPrintWindow, renderDocumentPrint, captureDocumentSnapshot, documentBrandMarkup, documentFooterMarkup, documentSharedStyles } from './document-engine.js';
import { instrumentInTrade } from './instruments.js';
import { renderErrorCodes, findBrand } from './refrigeration-error-codes.js';   // Cambio 145
import { esc, num, fmtN, today, fmtDate, KCAL_TO_W, STORE, loadContext, linkFieldsHtml, bindLinkFields, linkLabel, printStyles, row } from './refrigeration-shared.js';

export const EQUIPMENT_TYPES = ['Split', 'Split inverter', 'Multi split', 'Piso techo', 'Cassette', 'Ventana', 'Portátil', 'Central / roof-top', 'Otro'];
export const REFRIGERANTS = ['R410A', 'R32', 'R22', 'AN22 plus', 'Otro'];
export const SERVICE_TYPES = ['Puesta en marcha', 'Mantenimiento', 'Reparación'];
const CHECK_STATES = ['OK', 'No', 'No aplica'];

// Chequeos. Se guardan por clave para poder cambiar los textos sin perder lo cargado.
export const CHECKS = Object.freeze({
  pre: [
    ['location', 'Ubicación de las unidades: espacio libre, ventilación y distancias del fabricante'],
    ['supports', 'Ménsulas o base firmes, unidad nivelada y con tacos antivibratorios'],
    ['drain', 'Desagote con pendiente y salida a lugar adecuado'],
    ['pipes', 'Cañería de cobre del diámetro indicado, sin aplastamientos y aislada'],
    ['flares', 'Abocardados y uniones ajustados'],
    ['tightness', 'Prueba de hermeticidad con nitrógeno sin pérdida de presión'],
    ['vacuum', 'Vacío realizado y retenido sin subir'],
    ['power', 'Alimentación eléctrica: cable, protección termomagnética y puesta a tierra adecuados'],
    ['charge', 'Carga adicional de gas según el largo de la cañería (si corresponde)']
  ],
  post: [
    ['cooling', 'Funciona en frío'],
    ['heating', 'Funciona en calor (equipos frío/calor)'],
    ['remote', 'Control remoto y modos de funcionamiento'],
    ['noise', 'Sin ruidos ni vibraciones anormales'],
    ['drainOk', 'El desagote evacua el agua'],
    ['leaks', 'Sin fugas en uniones (detector o espuma)'],
    ['current', 'Consumo de corriente dentro de lo indicado en la placa'],
    ['explained', 'Se explicó al cliente el uso, la limpieza de filtros y el mantenimiento'],
    ['clean', 'Lugar de trabajo limpio y ordenado']
  ],
  maintenance: [
    ['filters', 'Limpieza de filtros'],
    ['evaporator', 'Limpieza de la serpentina de la unidad interior'],
    ['blower', 'Limpieza de turbina y bandeja'],
    ['condenser', 'Limpieza de la unidad exterior'],
    ['drainOk', 'Desagote destapado y funcionando'],
    ['electrical', 'Ajuste de conexiones eléctricas'],
    ['capacitors', 'Control de capacitores'],
    ['leaks', 'Control de fugas y de presiones'],
    ['insulation', 'Estado de aislaciones, soportes y cubrecañería'],
    ['remote', 'Control remoto y modos de funcionamiento']
  ]
});
export const checkGroupsFor = type => (type === 'Puesta en marcha' ? [['pre', 'Antes de la puesta en marcha'], ['post', 'Después de la puesta en marcha']] : [['maintenance', type === 'Reparación' ? 'Controles' : 'Tareas de mantenimiento']]);

// Mediciones de la planilla. [clave, rótulo, unidad]
export const READINGS = Object.freeze([
  ['tightnessPressure', 'Presión de prueba de hermeticidad', 'psi'], ['tightnessMinutes', 'Tiempo de la prueba', 'min'],
  ['vacuumMicrons', 'Vacío alcanzado', 'micrones'], ['vacuumHoldMinutes', 'Tiempo de espera del vacío', 'min'], ['vacuumRise', 'Subida durante la espera', 'micrones'],
  ['pipeLength', 'Largo de la cañería', 'm'], ['refrigerantAdded', 'Gas agregado', 'kg'],
  ['suctionPressure', 'Presión de baja', 'psi'], ['dischargePressure', 'Presión de alta', 'psi'],
  ['evapSatTemp', 'Temperatura de saturación de baja (manifold)', '°C'], ['suctionLineTemp', 'Temperatura de la línea de succión', '°C'],
  ['condSatTemp', 'Temperatura de saturación de alta (manifold)', '°C'], ['liquidLineTemp', 'Temperatura de la línea de líquido', '°C'],
  ['returnAirTemp', 'Temperatura del aire de retorno', '°C'], ['supplyAirTemp', 'Temperatura del aire de salida', '°C'], ['outdoorTemp', 'Temperatura exterior', '°C'],
  ['supplyVoltage', 'Tensión de alimentación', 'V'], ['compressorCurrent', 'Corriente medida', 'A'], ['nameplateCurrent', 'Corriente de placa', 'A']
]);
const filled = v => v !== undefined && v !== null && String(v).trim() !== '';
/** Recalentamiento, subenfriamiento y salto térmico del aire, a partir de lo medido. */
export function serviceDerived(m = {}) {
  const d = {};
  if (filled(m.suctionLineTemp) && filled(m.evapSatTemp)) d.superheat = Math.round((num(m.suctionLineTemp) - num(m.evapSatTemp)) * 10) / 10;
  if (filled(m.condSatTemp) && filled(m.liquidLineTemp)) d.subcooling = Math.round((num(m.condSatTemp) - num(m.liquidLineTemp)) * 10) / 10;
  if (filled(m.returnAirTemp) && filled(m.supplyAirTemp)) d.airDelta = Math.round((num(m.returnAirTemp) - num(m.supplyAirTemp)) * 10) / 10;
  return d;
}
const derivedHtml = d => [filled(d.superheat) ? `Recalentamiento: <b>${fmtN(d.superheat, 1)} °C</b>` : '', filled(d.subcooling) ? `Subenfriamiento: <b>${fmtN(d.subcooling, 1)} °C</b>` : '', filled(d.airDelta) ? `Salto térmico del aire: <b>${fmtN(d.airDelta, 1)} °C</b>` : ''].filter(Boolean).join(' · ') || 'Cargá las temperaturas para ver recalentamiento, subenfriamiento y salto térmico.';
// Cambio 145: tipo y cantidad de gas como recordatorio (la etiqueta se borra y el manual se pierde). Siempre en g o kg.
export const CHARGE_UNITS = ['g', 'kg'];
/** Carga de fábrica en kg (o null si no está cargada). */
export function factoryChargeKg(e = {}) { const n = num(e.factoryCharge); return n > 0 ? (e.factoryChargeUnit === 'kg' ? n : n / 1000) : null; }
/** Gas agregado en la puesta en marcha (kg), tomado de la planilla de puesta en marcha más reciente. */
export function installAddedKg(services = []) { const s = services.filter(x => x.serviceType === 'Puesta en marcha' && num(x.readings?.refrigerantAdded) > 0).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]; return s ? num(s.readings.refrigerantAdded) : null; }
export const fmtKg = kg => (kg < 1 ? `${fmtN(kg * 1000)} g` : `${fmtN(kg, 2)} kg`);
/** Resumen de gas para mostrar: «R410A · 850 g de fábrica (cañería precargada 5 m) · + 120 g en la instalación ≈ 970 g en total». */
export function gasSummary(e = {}, services = []) {
  const f = factoryChargeKg(e), add = installAddedKg(services), parts = [];
  if (f !== null) parts.push(`${fmtKg(f)} de fábrica${num(e.prechargedLength) > 0 ? ` (cañería precargada ${fmtN(num(e.prechargedLength), 1)} m)` : ''}`);
  if (add !== null) parts.push(`+ ${fmtKg(add)} agregados en la instalación`);
  if (f !== null && add !== null) parts.push(`≈ ${fmtKg(f + add)} en total`);
  return { gas: e.refrigerant || '', factoryKg: f, addedKg: add, totalKg: f !== null && add !== null ? f + add : f, text: parts.join(' · ') };
}
const gasBoxHtml = (e, services) => { const g = gasSummary(e, services); return `<div class="rf-gas-box"><span class="rf-gas-tag">${esc(g.gas || 'Gas sin cargar')}</span><div><strong>${g.text ? esc(g.text) : 'Falta la carga de fábrica'}</strong><small>${g.factoryKg === null ? 'Anotala desde la etiqueta de la unidad exterior: es el dato que más se pierde con los años. Editá el equipo para cargarla.' : 'Recordatorio para el técnico y el cliente. La carga de fábrica figura en la etiqueta de la unidad exterior.'}</small></div></div>`; };
const equipmentLabel = e => [e.location, e.brand, e.model].filter(Boolean).join(' · ') || 'Equipo sin datos';

/* ─────────── Lista de equipos ─────────── */
export async function renderEquipmentList(root, back) {
  const ctx = await loadContext();
  const records = await all(STORE);
  const equipment = records.filter(r => r.kind === 'equipment').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const services = records.filter(r => r.kind === 'service');
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · EQUIPOS</p><h1>Equipos y service</h1><p class="muted">Cada equipo instalado con su planilla de puesta en marcha, sus mantenimientos y reparaciones.</p></div><div class="heading-actions"><button class="secondary" id="back-equipment">← Refrigeración</button><button class="primary" id="new-equipment">＋ Nuevo equipo</button></div></div>
  <section class="panel"><div class="list-toolbar"><input id="equipment-search" type="search" placeholder="Buscar por cliente, marca, modelo o ambiente…"><span class="count-label">${equipment.length} ${equipment.length === 1 ? 'equipo' : 'equipos'}</span></div><div id="equipment-rows"></div></section>`;
  const self = () => renderEquipmentList(root, back);
  root.querySelector('#back-equipment').onclick = back;
  root.querySelector('#new-equipment').onclick = () => editEquipment(root, null, self, ctx);
  const draw = () => {
    const q = root.querySelector('#equipment-search').value.trim().toLocaleLowerCase('es');
    const visible = equipment.filter(e => `${equipmentLabel(e)} ${linkLabel(ctx, e)} ${e.serialIndoor || ''} ${e.serialOutdoor || ''}`.toLocaleLowerCase('es').includes(q));
    root.querySelector('#equipment-rows').innerHTML = visible.length ? visible.map(e => { const last = services.filter(s => s.equipmentId === e.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]; return `<div class="history-row"><div class="client-info"><strong>${esc(equipmentLabel(e))}</strong><small>${esc(linkLabel(ctx, e))} · ${e.capacityFrig ? `${fmtN(e.capacityFrig)} frigorías · ` : ''}${esc([e.refrigerant, factoryChargeKg(e) !== null ? fmtKg(factoryChargeKg(e)) : ''].filter(Boolean).join(' · '))}</small><small>${last ? `Último service: ${esc(last.serviceType)} · ${esc(fmtDate(last.date))}` : 'Sin planillas cargadas'}</small></div><div class="history-actions"><button class="secondary" data-open-equipment="${esc(e.id)}">Abrir</button></div></div>`; }).join('') : '<div class="empty"><div class="empty-icon">❄</div><strong>Todavía no hay equipos cargados</strong><p>Cargá el equipo y después su planilla de puesta en marcha o de mantenimiento.</p></div>';
    root.querySelectorAll('[data-open-equipment]').forEach(b => b.onclick = () => renderEquipmentDetail(root, b.dataset.openEquipment, self));
  };
  root.querySelector('#equipment-search').addEventListener('input', draw);
  draw();
}

/* ─────────── Ficha del equipo con su historial ─────────── */
export async function renderEquipmentDetail(root, id, back) {
  const ctx = await loadContext();
  const e = await get(STORE, id); if (!e) return back();
  const services = (await all(STORE)).filter(r => r.kind === 'service' && r.equipmentId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const self = () => renderEquipmentDetail(root, id, back);
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · EQUIPO</p><h1>${esc(equipmentLabel(e))}</h1><p class="muted">${esc(linkLabel(ctx, e))}</p></div><div class="heading-actions"><button class="secondary" id="back-equipment-detail">← Equipos</button><button class="primary" id="new-service">＋ Nueva planilla</button></div></div>
  <section class="detail-grid"><article class="panel detail-panel"><h2>Datos del equipo</h2>${gasBoxHtml(e, services)}<div class="rf-detail">${[['Tipo', e.type], ['Marca', e.brand], ['Modelo', e.model], ['Capacidad', e.capacityFrig ? `${fmtN(e.capacityFrig)} frigorías (≈ ${fmtN(num(e.capacityFrig) * KCAL_TO_W)} W)` : ''], ['Gas refrigerante', e.refrigerant], ['Carga de fábrica', factoryChargeKg(e) !== null ? fmtKg(factoryChargeKg(e)) : ''], ['Cañería precargada', num(e.prechargedLength) > 0 ? `${fmtN(num(e.prechargedLength), 1)} m` : ''], ['Serie unidad interior', e.serialIndoor], ['Serie unidad exterior', e.serialOutdoor], ['Ambiente', e.location], ['Fecha de instalación', e.installDate ? fmtDate(e.installDate) : ''], ['Garantía hasta', e.warrantyUntil ? fmtDate(e.warrantyUntil) : ''], ['Observaciones', e.notes]].filter(([, v]) => filled(v)).map(([k, v]) => `<div class="detail-line"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div>
  <div class="modal-actions"><button class="secondary" id="edit-equipment">Editar</button><button class="secondary" id="print-history" ${services.length ? '' : 'disabled'}>Imprimir historial</button><button class="secondary" id="equipment-error-codes">Códigos de error${findBrand(e.brand) ? ` ${esc(findBrand(e.brand).name)}` : ''}</button><button class="danger" id="delete-equipment">Eliminar</button></div></article></section>
  <section class="panel" style="margin-top:18px"><div class="section-title"><div><h2>Historial de service</h2><p class="muted">${services.length} ${services.length === 1 ? 'planilla' : 'planillas'}</p></div></div>
  ${services.length ? services.map(s => { const d = serviceDerived(s.readings); return `<div class="history-row"><div class="client-info"><strong>${esc(s.serviceType)} · ${esc(fmtDate(s.date))}</strong><small>${esc([s.result, filled(d.airDelta) ? `salto térmico ${fmtN(d.airDelta, 1)} °C` : '', s.readings?.refrigerantAdded ? `${s.readings.refrigerantAdded} kg de gas` : ''].filter(Boolean).join(' · ') || 'Sin resumen')}</small>${s.nextServiceDate ? `<small>Próximo service: ${esc(fmtDate(s.nextServiceDate))}</small>` : ''}</div><div class="history-actions"><button class="secondary" data-service-edit="${esc(s.id)}">Abrir</button><button class="secondary" data-service-print="${esc(s.id)}">Constancia</button><button class="danger" data-service-delete="${esc(s.id)}">Eliminar</button></div></div>`; }).join('') : '<div class="empty"><strong>Sin planillas todavía</strong><p>Usá «Nueva planilla» para la puesta en marcha, un mantenimiento o una reparación.</p></div>'}</section>`;
  root.querySelector('#back-equipment-detail').onclick = back;
  root.querySelector('#new-service').onclick = () => editService(root, null, e, self);
  root.querySelector('#edit-equipment').onclick = () => editEquipment(root, e, self, ctx);
  root.querySelector('#print-history').onclick = () => printHistory(e, services, ctx);
  root.querySelector('#equipment-error-codes').onclick = () => renderErrorCodes(root, self, { brand: e.brand || '' });
  root.querySelector('#delete-equipment').onclick = async () => { if (await moveToTrash('refrigeration', e.id, `el equipo «${equipmentLabel(e)}»`, { note: services.length ? `Sus ${services.length} planillas se van con él.` : '' })) back(); };
  root.querySelectorAll('[data-service-edit]').forEach(b => b.onclick = () => editService(root, services.find(s => s.id === b.dataset.serviceEdit), e, self));
  root.querySelectorAll('[data-service-print]').forEach(b => b.onclick = () => printService(services.find(s => s.id === b.dataset.servicePrint), e, ctx));
  root.querySelectorAll('[data-service-delete]').forEach(b => b.onclick = async () => { const s = services.find(x => x.id === b.dataset.serviceDelete); if (s && await moveToTrash('refrigeration', s.id, `la planilla de ${s.serviceType.toLocaleLowerCase('es')} del ${fmtDate(s.date)}`)) self(); });
}

/* ─────────── Alta y edición del equipo ─────────── */
export function editEquipment(root, record, done, ctx) {
  const v = record || { type: 'Split', refrigerant: 'R410A', installDate: today() };
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  const sel = (name, list, value) => `<select name="${name}">${list.map(x => `<option ${x === value ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  overlay.innerHTML = `<form class="modal" id="equipment-form"><div class="modal-head"><div><p class="eyebrow">REFRIGERACIÓN</p><h2>${record ? 'Editar equipo' : 'Nuevo equipo'}</h2></div><button type="button" class="icon-button" id="close-equipment">✕</button></div>
  ${ctx.clients.length ? '' : '<p class="muted">Primero cargá un cliente en Clientes.</p>'}
  ${linkFieldsHtml(ctx, v)}
  <label>Ambiente o ubicación<input name="location" maxlength="80" value="${esc(v.location || '')}" placeholder="Ej. Dormitorio principal"></label>
  <div class="form-grid"><label>Tipo${sel('type', EQUIPMENT_TYPES, v.type)}</label><label>Gas refrigerante${sel('refrigerant', REFRIGERANTS, v.refrigerant)}</label></div>
  <div class="form-grid rf-grid-4"><label>Carga de gas de fábrica <span class="optional">(etiqueta de la unidad exterior)</span><input name="factoryCharge" inputmode="decimal" value="${esc(v.factoryCharge || '')}" placeholder="Ej. 850"></label><label>Unidad${sel('factoryChargeUnit', CHARGE_UNITS, v.factoryChargeUnit || 'g')}</label><label>Cañería precargada <span class="optional">(m, opcional)</span><input name="prechargedLength" inputmode="decimal" value="${esc(v.prechargedLength || '')}" placeholder="Ej. 5"></label></div>
  <p class="muted rf-form-hint">El tipo y la cantidad de gas quedan en la ficha, la constancia y el historial como recordatorio. Si en la puesta en marcha agregás gas por el largo de la cañería, la ficha suma el total sola.</p>
  <div class="form-grid"><label>Marca<input name="brand" maxlength="60" list="rf-brand-list" value="${esc(v.brand || '')}"></label><label>Modelo<input name="model" maxlength="80" value="${esc(v.model || '')}"></label></div>
  <div class="form-grid"><label>Capacidad <span class="optional">(frigorías)</span><input name="capacityFrig" inputmode="numeric" value="${esc(v.capacityFrig || '')}"></label><label>Fecha de instalación<input type="date" name="installDate" value="${esc(v.installDate || '')}"></label></div>
  <div class="form-grid"><label>N.º de serie unidad interior<input name="serialIndoor" maxlength="60" value="${esc(v.serialIndoor || '')}"></label><label>N.º de serie unidad exterior<input name="serialOutdoor" maxlength="60" value="${esc(v.serialOutdoor || '')}"></label></div>
  <label>Garantía hasta <span class="optional">(opcional)</span><input type="date" name="warrantyUntil" value="${esc(v.warrantyUntil || '')}"></label>
  <label>Observaciones<textarea name="notes" rows="2">${esc(v.notes || '')}</textarea></label>
  <datalist id="rf-brand-list">${['BGH', 'Carrier', 'Daikin', 'Electra', 'Gree', 'Hisense', 'LG', 'Midea', 'Noblex', 'Philco', 'Samsung', 'Surrey', 'TCL'].map(b => `<option value="${b}">`).join('')}</datalist>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-equipment">Cancelar</button><button class="primary" type="submit">Guardar equipo</button></div></form>`;
  root.append(overlay);
  const form = overlay.querySelector('form'), close = () => overlay.remove();
  bindLinkFields(form, ctx, v);
  overlay.querySelector('#close-equipment').onclick = close; overlay.querySelector('#cancel-equipment').onclick = close;
  form.onsubmit = async ev => {
    ev.preventDefault(); const f = Object.fromEntries(new FormData(form)); const now = new Date().toISOString();
    const saved = { ...(record || {}), ...f, id: record?.id || crypto.randomUUID(), kind: 'equipment', tradeId: 'refrigeration', createdAt: record?.createdAt || now, updatedAt: now };
    await put(STORE, saved); close(); done(saved);
  };
}

/* ─────────── Planilla de puesta en marcha / mantenimiento / reparación ─────────── */
export async function editService(root, record, equipment, back) {
  const ctx = await loadContext();
  const instruments = (await all('instruments')).filter(x => x.active !== false && instrumentInTrade(x, 'refrigeration'));
  const v = record || { serviceType: equipment && !(await all(STORE)).some(r => r.kind === 'service' && r.equipmentId === equipment.id) ? 'Puesta en marcha' : 'Mantenimiento', date: today(), checks: {}, readings: {}, instrumentIds: [], clientId: equipment.clientId, propertyId: equipment.propertyId, jobId: '' };
  let type = v.serviceType, checks = structuredClone(v.checks || {});
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · PLANILLA</p><h1>${record ? 'Planilla de service' : 'Nueva planilla'}</h1><p class="muted">${esc(equipmentLabel(equipment))} · ${esc(linkLabel(ctx, equipment))}</p></div><button class="secondary" id="back-service">← Equipo</button></div>
  <form id="service-form">
  <section class="panel"><div class="form-grid rf-grid-4"><label>Tipo de planilla<select name="serviceType">${SERVICE_TYPES.map(t => `<option ${t === type ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Fecha<input type="date" name="date" value="${esc(v.date)}"></label><label>Próximo service <span class="optional">(opcional)</span><input type="date" name="nextServiceDate" value="${esc(v.nextServiceDate || '')}"></label></div>
    ${linkFieldsHtml(ctx, v)}
    <div id="repair-fields"></div></section>
  <section class="panel"><div id="check-groups"></div></section>
  <section class="panel"><h2>Mediciones</h2><p class="muted">Cargá solo lo que mediste. Recalentamiento, subenfriamiento y salto térmico se calculan solos.</p>
    <div class="form-grid rf-grid-4">${READINGS.map(([k, label, unit]) => `<label>${esc(label)} <span class="optional">(${esc(unit)})</span><input data-reading="${k}" inputmode="decimal" value="${esc(v.readings?.[k] ?? '')}"></label>`).join('')}</div>
    <p class="rf-derived" id="service-derived"></p></section>
  <section class="panel"><h2>Instrumentos usados</h2>${instruments.length ? `<div class="instrument-category-grid">${instruments.map(i => `<label><input type="checkbox" name="instrumentIds" value="${esc(i.id)}" ${(v.instrumentIds || []).includes(i.id) ? 'checked' : ''}> ${esc(i.name)}${i.brand ? ` · ${esc(i.brand)}` : ''}</label>`).join('')}</div>` : '<p class="muted">No tenés instrumentos de Refrigeración cargados. Los podés sumar desde Instrumentos de medición, en el inicio.</p>'}</section>
  <section class="panel"><h2>Resultado</h2><div class="form-grid"><label>Resultado general<select name="result">${['', 'Funciona correctamente', 'Funciona con observaciones', 'No funciona / requiere reparación'].map(x => `<option value="${esc(x)}" ${x === (v.result || '') ? 'selected' : ''}>${esc(x || 'Elegir…')}</option>`).join('')}</select></label></div>
    <label>Observaciones<textarea name="observations" rows="3">${esc(v.observations || '')}</textarea></label><label>Recomendaciones para el cliente<textarea name="recommendations" rows="2">${esc(v.recommendations || '')}</textarea></label></section>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-service">Cancelar</button><button type="button" class="secondary" id="save-print-service">Guardar e imprimir constancia</button><button class="primary" type="submit">Guardar planilla</button></div></form>`;
  const form = root.querySelector('#service-form');
  bindLinkFields(form, ctx, v);
  const readings = () => Object.fromEntries([...form.querySelectorAll('[data-reading]')].map(el => [el.dataset.reading, el.value.trim()]).filter(([, x]) => x !== ''));
  const showDerived = () => { form.querySelector('#service-derived').innerHTML = derivedHtml(serviceDerived(readings())); };
  const drawType = () => {
    form.querySelector('#repair-fields').innerHTML = type === 'Reparación' ? `<label>Falla informada o encontrada<textarea name="fault" rows="2">${esc(v.fault || '')}</textarea></label><label>Trabajo realizado<textarea name="workDone" rows="2">${esc(v.workDone || '')}</textarea></label>` : '';
    form.querySelector('#check-groups').innerHTML = checkGroupsFor(type).map(([group, title]) => `<h2>${esc(title)}</h2><table class="rf-table rf-checks"><tbody>${CHECKS[group].map(([k, label]) => { const c = checks[group]?.[k] || {}; return `<tr><td>${esc(label)}</td><td class="rf-check-states">${CHECK_STATES.map(s => `<label><input type="radio" name="chk-${group}-${k}" value="${s}" ${c.state === s ? 'checked' : ''}> ${s}</label>`).join('')}</td><td><input data-chk-note="${group}:${k}" placeholder="Nota" value="${esc(c.note || '')}"></td></tr>`; }).join('')}</tbody></table>`).join('');
  };
  const collectChecks = () => {
    const out = structuredClone(checks);
    checkGroupsFor(type).forEach(([group]) => { out[group] = out[group] || {}; CHECKS[group].forEach(([k]) => { const state = form.querySelector(`[name="chk-${group}-${k}"]:checked`)?.value || ''; const note = form.querySelector(`[data-chk-note="${group}:${k}"]`)?.value.trim() || ''; if (state || note) out[group][k] = { state, note }; else delete out[group][k]; }); });
    return out;
  };
  form.querySelector('[name=serviceType]').addEventListener('change', e => { checks = collectChecks(); v.fault = form.querySelector('[name=fault]')?.value ?? v.fault; v.workDone = form.querySelector('[name=workDone]')?.value ?? v.workDone; type = e.target.value; drawType(); });
  form.addEventListener('input', e => { if (e.target.dataset.reading) showDerived(); });
  root.querySelector('#back-service').onclick = back; root.querySelector('#cancel-service').onclick = back;
  const save = async () => {
    const f = new FormData(form), now = new Date().toISOString();
    const saved = { ...(record || {}), id: record?.id || crypto.randomUUID(), kind: 'service', tradeId: 'refrigeration', equipmentId: equipment.id, serviceType: type, date: f.get('date'), nextServiceDate: f.get('nextServiceDate') || '', clientId: f.get('clientId') || equipment.clientId, propertyId: f.get('propertyId') || '', jobId: f.get('jobId') || '', fault: f.get('fault') || '', workDone: f.get('workDone') || '', checks: collectChecks(), readings: readings(), instrumentIds: f.getAll('instrumentIds'), instrumentSnapshot: instruments.filter(i => f.getAll('instrumentIds').includes(i.id)).map(i => ({ id: i.id, name: i.name, brand: i.brand || '', model: i.model || '', serial: i.serial || '' })), result: f.get('result') || '', observations: f.get('observations') || '', recommendations: f.get('recommendations') || '', createdAt: record?.createdAt || now, updatedAt: now };
    await put(STORE, saved); return saved;
  };
  form.onsubmit = async e => { e.preventDefault(); await save(); back(); };
  root.querySelector('#save-print-service').onclick = async () => { const s = await save(); await printService(s, equipment, ctx); back(); };
  drawType(); showDerived();
}

/* ─────────── Impresión: constancia e historial ─────────── */
function equipmentRows(e, ctx, services = []) {
  const g = gasSummary(e, services);
  return `<div class="grid">${row('Cliente e inmueble', linkLabel(ctx, e))}${row('Ambiente', e.location)}${row('Tipo', e.type)}${row('Marca y modelo', [e.brand, e.model].filter(Boolean).join(' '))}${row('Capacidad', e.capacityFrig ? `${fmtN(e.capacityFrig)} frigorías (≈ ${fmtN(num(e.capacityFrig) * KCAL_TO_W)} W)` : '')}${row('Gas refrigerante', e.refrigerant)}${row('Carga de gas', g.text)}${row('Serie interior', e.serialIndoor)}${row('Serie exterior', e.serialOutdoor)}${row('Fecha de instalación', e.installDate ? fmtDate(e.installDate) : '')}${row('Garantía hasta', e.warrantyUntil ? fmtDate(e.warrantyUntil) : '')}</div>`;
}
const gasPrintNote = (e, services) => { const g = gasSummary(e, services); return g.gas || g.text ? `<p style="border:1.5px solid #1c5e8a;border-radius:8px;padding:7px 10px;margin:10px 0 0;font-size:13px"><b>Gas del equipo: ${esc(g.gas || 'sin dato')}</b>${g.text ? ` · ${esc(g.text)}` : ' · carga de fábrica sin anotar'}<br><span style="font-size:10px;color:#52677e">Dato para futuros service: conservar esta constancia.</span></p>` : ''; };
export async function printService(s, equipment, ctx) {
  if (!s) return; ctx = ctx || await loadContext();
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const eqServices = (await all(STORE)).filter(r => r.kind === 'service' && r.equipmentId === equipment.id);
  const snap = captureDocumentSnapshot(ctx.identity, 'refrigeration-service'), d = serviceDerived(s.readings), title = `Constancia de ${s.serviceType.toLocaleLowerCase('es')}`;
  const checksHtml = checkGroupsFor(s.serviceType).map(([group, label]) => { const rows = CHECKS[group].filter(([k]) => s.checks?.[group]?.[k]); return rows.length ? `<h2>${esc(label)}</h2><table><thead><tr><th>Control</th><th>Resultado</th><th>Nota</th></tr></thead><tbody>${rows.map(([k, l]) => `<tr><td>${esc(l)}</td><td>${esc(s.checks[group][k].state)}</td><td>${esc(s.checks[group][k].note)}</td></tr>`).join('')}</tbody></table>` : ''; }).join('');
  const readingsHtml = READINGS.filter(([k]) => filled(s.readings?.[k])).map(([k, l, u]) => row(l, `${s.readings[k]} ${u}`)).join('') + row('Recalentamiento', filled(d.superheat) ? `${fmtN(d.superheat, 1)} °C` : '') + row('Subenfriamiento', filled(d.subcooling) ? `${fmtN(d.subcooling, 1)} °C` : '') + row('Salto térmico del aire', filled(d.airDelta) ? `${fmtN(d.airDelta, 1)} °C` : '');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${documentSharedStyles()}${printStyles()}</style></head><body>${documentBrandMarkup(snap, 'Refrigeración · Aire acondicionado')}
  <h1>${esc(title)}</h1><p class="muted">Fecha: ${esc(fmtDate(s.date))}${s.nextServiceDate ? ` · Próximo service recomendado: ${esc(fmtDate(s.nextServiceDate))}` : ''}</p>
  <h2>Equipo</h2>${equipmentRows(equipment, ctx, eqServices)}${gasPrintNote(equipment, eqServices)}
  ${s.fault || s.workDone ? `<h2>Reparación</h2><div class="grid">${row('Falla', s.fault)}${row('Trabajo realizado', s.workDone)}</div>` : ''}
  ${checksHtml}${readingsHtml ? `<h2>Mediciones</h2><div class="grid">${readingsHtml}</div>` : ''}
  ${(s.instrumentSnapshot || []).length ? `<h2>Instrumentos usados</h2><p>${s.instrumentSnapshot.map(i => esc([i.name, i.brand, i.model, i.serial ? `serie ${i.serial}` : ''].filter(Boolean).join(' · '))).join('<br>')}</p>` : ''}
  ${s.result ? `<p class="total">${esc(s.result)}</p>` : ''}${s.observations ? `<h2>Observaciones</h2><p>${esc(s.observations)}</p>` : ''}${s.recommendations ? `<h2>Recomendaciones</h2><p>${esc(s.recommendations)}</p>` : ''}
  <div class="signs"><div>Firma del técnico<br><small>${esc(ctx.identity.name || '')}</small></div><div>Firma y aclaración del cliente</div></div>${documentFooterMarkup(snap)}</body></html>`;
  renderDocumentPrint(w, html, { documentType: 'refrigeration-service', title: `${title} · ${equipmentLabel(equipment)}`, identitySnapshot: snap, sourceRecordId: s.id, sourceStore: STORE, jobId: s.jobId || null, clientId: s.clientId || equipment.clientId || null, propertyId: s.propertyId || equipment.propertyId || null });
}
export async function printHistory(e, services, ctx) {
  ctx = ctx || await loadContext();
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, 'refrigeration-history');
  const sorted = services.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Historial del equipo</title><style>${documentSharedStyles()}${printStyles()}</style></head><body>${documentBrandMarkup(snap, 'Refrigeración · Historial de service')}
  <h1>Historial del equipo</h1><h2>Equipo</h2>${equipmentRows(e, ctx, services)}${gasPrintNote(e, services)}
  <h2>Service realizados</h2><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Resultado</th><th>Gas agregado</th><th>Salto térmico</th><th>Observaciones</th></tr></thead><tbody>${sorted.map(s => { const d = serviceDerived(s.readings); return `<tr><td>${esc(fmtDate(s.date))}</td><td>${esc(s.serviceType)}</td><td>${esc(s.result || '')}</td><td>${s.readings?.refrigerantAdded ? `${esc(s.readings.refrigerantAdded)} kg` : ''}</td><td>${filled(d.airDelta) ? `${fmtN(d.airDelta, 1)} °C` : ''}</td><td>${esc([s.workDone, s.observations].filter(Boolean).join(' · '))}</td></tr>`; }).join('')}</tbody></table>${documentFooterMarkup(snap)}</body></html>`;
  renderDocumentPrint(w, html, { documentType: 'refrigeration-history', title: `Historial del equipo · ${equipmentLabel(e)}`, identitySnapshot: snap, sourceRecordId: e.id, sourceStore: STORE, clientId: e.clientId || null, propertyId: e.propertyId || null });
}
