// Cambio 167 (v0.6.32): instalaciones sanitarias, planillas (prueba hidráulica, puesta en marcha, mantenimiento y
// reparación), constancia para el cliente e historial. Todo vive en `plumbing_records`: kind 'installation' (la
// instalación del inmueble, unida al cliente) y kind 'service' (cada planilla, unida a la instalación).
// La constancia NO reemplaza los planos ni la habilitación ante la prestadora o el municipio.
import { all, put, get } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { openDocumentPrintWindow, renderDocumentPrint, captureDocumentSnapshot, documentBrandMarkup, documentFooterMarkup, documentSharedStyles } from './document-engine.js';
import { instrumentInTrade } from './instruments.js';
import { esc, num, fmtN, today, fmtDate, loadContext, linkFieldsHtml, bindLinkFields, linkLabel, printStyles, row } from './refrigeration-shared.js';
import { WATER_TEST, DRAIN_TEST, OSN, GUIDE, SALTA, IPV, FREPLATA } from './plumbing-norms.js';

export const STORE = 'plumbing_records';
export const SERVICE_TYPES = ['Prueba hidráulica', 'Puesta en marcha', 'Mantenimiento', 'Reparación'];
export const CONSTANCY_LEGEND = 'Esta constancia deja registro del trabajo y de los controles realizados. No reemplaza los planos ni la habilitación de la instalación ante la prestadora o el municipio, que presenta el instalador o profesional matriculado.';
const CHECK_STATES = ['OK', 'No', 'No aplica'];
const filled = v => v !== undefined && v !== null && String(v).trim() !== '';

export const SUPPLY = Object.freeze([{ id: 'network', label: 'Red de agua' }, { id: 'well', label: 'Perforación propia' }, { id: 'cistern', label: 'Cisterna' }, { id: 'mixed', label: 'Red y perforación' }]);
export const PUMPS = Object.freeze([{ id: 'none', label: 'Sin bomba' }, { id: 'pressure', label: 'Presurizadora' }, { id: 'lift', label: 'Elevadora' }, { id: 'both', label: 'Elevadora y presurizadora' }]);
export const HEATERS = Object.freeze([{ id: 'none', label: 'Sin agua caliente' }, { id: 'electric', label: 'Termotanque eléctrico' }, { id: 'gas', label: 'Calefón o termotanque a gas (ver Gas)' }, { id: 'solar', label: 'Termotanque solar' }]);
export const DRAINAGE = Object.freeze([{ id: 'sewer', label: 'Red cloacal' }, { id: 'septicTrench', label: 'Cámara séptica y zanjas de infiltración' }, { id: 'septicPit', label: 'Cámara séptica y pozo absorbente' }, { id: 'pit', label: 'Pozo absorbente solo' }]);
export const WATER_PIPES = Object.freeze(['Polipropileno por termofusión', 'Polietileno', 'Hierro galvanizado', 'Cobre', 'Otro']);
export const DRAIN_PIPES = Object.freeze(['Polipropileno con junta elástica', 'PVC', 'Hierro fundido', 'Otro']);
const lbl = (list, id) => list.find(x => x.id === id)?.label || '';

// Controles con su respaldo. Se guardan por clave para poder cambiar los textos sin perder lo cargado.
export const CHECKS = Object.freeze({
  test: [
    ['airPurged', 'Cañería de agua llena y purgada de aire antes de la prueba', IPV],
    ['waterTest', 'Prueba hidráulica de agua fría y caliente sin pérdidas ni exudaciones', `${IPV}; ${SALTA}, art. 5.1.13`],
    ['drainTest', 'Prueba de desagües con 2 m de columna de agua, sin descenso del nivel', `${SALTA}, art. 6.1.23`],
    ['passTest', 'Paso de sonda o tapón: sin obstrucciones', IPV],
    ['slopes', 'Pendiente del desagüe primario entre 1:20 y 1:60 (110 mm)', `${GUIDE} cap. 3; ${SALTA}, art. 6.1.4`],
    ['chambers', 'Primera cámara a 10 m o menos de la línea municipal y tramos de 30 m como máximo', `${GUIDE} 3.1`],
    ['cover', 'Cañerías enterradas con 0,40 m de tapada como mínimo', `${GUIDE} 3.4`],
    ['vent', 'Ventilación de 0,100 m terminada 0,30 m sobre el techo y a 2 m de aberturas', OSN],
    ['traps', 'Sifones con cierre hidráulico de 5 cm o más', `${SALTA}, art. 6.1.1`],
    ['materials', 'Materiales con sello IRAM o INTI', `${SALTA}, art. 4.1.2`]
  ],
  startup: [
    ['tankHeight', 'Base del tanque a 2,50 m o más sobre la salida de la ducha', IPV],
    ['tankRules', 'Tanque elevado con tapa, ventilación de 0,025 m o más y accesible', `${GUIDE} 2.11`],
    ['float', 'Flotante o válvula de llenado cierra sin rebalsar', ''],
    ['valves', 'Llaves de paso general, de bajada y de cada ambiente, accesibles', ''],
    ['pump', 'Bomba: arranca y corta bien, sin golpes de ariete ni ruidos', ''],
    ['heaterValve', 'Termotanque eléctrico con válvula de seguridad y descarga conducida', ''],
    ['heaterTemp', 'Termostato del termotanque a 60 °C o más', 'OMS, legionela (2007)'],
    ['electric', 'Bomba y termotanque eléctrico con su circuito, protección y puesta a tierra (ver Electricidad)', ''],
    ['leaks', 'Sin pérdidas en uniones, flexibles, llaves y artefactos', ''],
    ['explained', 'Se explicó al usuario el uso, las llaves de corte y el mantenimiento', '']
  ],
  maintenance: [
    ['tankClean', 'Limpieza y desinfección del tanque de reserva', ''],
    ['tankLid', 'Tapa y ventilación del tanque en buen estado', `${GUIDE} 2.11`],
    ['float', 'Flotante o válvula de llenado cierra sin rebalsar', ''],
    ['pump', 'Bomba: presión de corte, ruidos y pérdidas', ''],
    ['heater', 'Termotanque: ánodo, sarro y válvula de seguridad', ''],
    ['chambersClean', 'Cámaras, bocas de acceso y piletas de patio limpias', ''],
    ['septic', 'Cámara séptica: nivel de barros y espuma; desagote si hace falta', FREPLATA],
    ['leaks', 'Sin pérdidas en uniones, flexibles, llaves y artefactos', '']
  ],
  repair: [
    ['leaksAfter', 'Sin pérdidas después de la reparación', ''],
    ['pressure', 'Presión y caudal normales en los artefactos', ''],
    ['drainFlow', 'Los desagües escurren sin obstrucciones', ''],
    ['traps', 'Sifones con cierre hidráulico', `${SALTA}, art. 6.1.1`]
  ]
});
export const checkGroupsFor = type => ({ 'Prueba hidráulica': [['test', 'Prueba hidráulica e inspección']], 'Puesta en marcha': [['startup', 'Puesta en marcha']], Mantenimiento: [['maintenance', 'Tareas de mantenimiento']], 'Reparación': [['repair', 'Controles después de la reparación']] }[type] || [['repair', 'Controles']]);

// Mediciones. [clave, rótulo, unidad]
export const READINGS = Object.freeze([
  ['testPressure', 'Presión de la prueba de agua', 'kg/cm²'], ['testMinutes', 'Tiempo de la prueba de agua', 'min'], ['testDrop', 'Caída de presión en la prueba de agua', 'kg/cm²'],
  ['drainColumn', 'Columna de agua en la prueba de desagües', 'm'], ['drainMinutes', 'Tiempo de la prueba de desagües', 'min'], ['drainDrop', 'Descenso del nivel en la prueba de desagües', 'cm'],
  ['networkPressure', 'Presión de la red o de la bomba', 'kg/cm²'], ['flow', 'Caudal en la ducha', 'l/min'], ['hotTemp', 'Temperatura del agua caliente', '°C']
]);
/** Avisos de la planilla a partir de lo medido. */
export function serviceFindings(r = {}) {
  const out = [];
  if (filled(r.testPressure)) out.push(num(r.testPressure) >= WATER_TEST.pressure ? { level: 'ok', text: `Presión de prueba de ${WATER_TEST.pressure} kg/cm² o más.` } : { level: 'warn', text: `La prueba de agua se hizo con menos de ${WATER_TEST.pressure} kg/cm² (IPV Mendoza). Salta acepta 1,5 veces la presión nominal del caño: verificá que llegue.`, ref: WATER_TEST.ref });
  if (filled(r.testMinutes)) out.push(num(r.testMinutes) >= WATER_TEST.minutes ? { level: 'ok', text: `La prueba de agua duró ${WATER_TEST.minutes} minutos o más.` } : { level: 'bad', text: `La prueba de agua tiene que durar ${WATER_TEST.minutes} minutos como mínimo (Salta, art. 5.1.13).` });
  if (filled(r.testDrop)) out.push(num(r.testDrop) === 0 ? { level: 'ok', text: 'Sin caída de presión: la cañería de agua no pierde.' } : { level: 'bad', text: 'Hubo caída de presión: hay una pérdida que buscar y reparar antes de tapar.' });
  if (filled(r.drainColumn)) out.push(num(r.drainColumn) >= DRAIN_TEST.column ? { level: 'ok', text: `Columna de agua de ${DRAIN_TEST.column} m o más en los desagües.` } : { level: 'bad', text: `La prueba de desagües va con ${DRAIN_TEST.column} m de columna de agua (Salta, art. 6.1.23).` });
  if (filled(r.drainMinutes)) out.push(num(r.drainMinutes) >= DRAIN_TEST.minutes ? { level: 'ok', text: 'La prueba de desagües duró 1 hora o más.' } : { level: 'bad', text: 'La prueba de desagües tiene que durar 1 hora como mínimo (Salta, art. 6.1.23).' });
  if (filled(r.drainDrop)) out.push(num(r.drainDrop) === 0 ? { level: 'ok', text: 'El nivel no bajó: los desagües son estancos.' } : { level: 'bad', text: 'El nivel bajó: hay una junta o un caño que pierde.' });
  if (filled(r.hotTemp) && num(r.hotTemp) < 60) out.push({ level: 'warn', text: 'El agua caliente está por debajo de 60 °C: la OMS recomienda guardarla a 60 °C o más para evitar la legionela.' });
  return out;
}
const installLabel = a => [a.name, lbl(SUPPLY, a.supply), lbl(DRAINAGE, a.drainage)].filter(Boolean).join(' · ') || 'Instalación sin datos';
const verdictHtml = list => list.map(c => `<div class="rf-verdict ${c.level === 'ok' ? 'rf-ok' : c.level === 'bad' ? 'gas-bad' : 'rf-low'}">${esc(c.text)}${c.ref ? ` <small>(${esc(c.ref)})</small>` : ''}</div>`).join('');
const detailPairs = a => [['Nombre', a.name], ['Provisión de agua', lbl(SUPPLY, a.supply)], ['Tanque de reserva', num(a.tankLiters) ? `${fmtN(a.tankLiters)} l` : ''], ['Bomba', a.pump && a.pump !== 'none' ? [lbl(PUMPS, a.pump), a.pumpModel].filter(Boolean).join(' · ') : ''], ['Agua caliente', a.heater && a.heater !== 'none' ? [lbl(HEATERS, a.heater), num(a.heaterLiters) ? `${fmtN(a.heaterLiters)} l` : '', num(a.heaterKw) ? `${fmtN(a.heaterKw, 1)} kW` : ''].filter(Boolean).join(' · ') : ''], ['Desagüe', lbl(DRAINAGE, a.drainage)], ['Cañería de agua', a.waterPipe], ['Cañería de desagüe', a.drainPipe], ['Fecha de instalación', a.installDate ? fmtDate(a.installDate) : ''], ['Observaciones', a.notes]].filter(([, v]) => filled(v));

/* ─────────── Lista de instalaciones ─────────── */
export async function renderInstallationList(root, back) {
  const ctx = await loadContext('plumbing');
  const records = await all(STORE);
  const items = records.filter(r => r.kind === 'installation').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const services = records.filter(r => r.kind === 'service');
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">PLOMERÍA · INSTALACIONES</p><h1>Instalaciones y planillas</h1><p class="muted">La instalación sanitaria de cada inmueble con sus pruebas hidráulicas, puestas en marcha, mantenimientos y reparaciones.</p></div><div class="heading-actions"><button class="secondary" id="back-plb-installations">← Plomería</button><button class="primary" id="new-plb-installation">＋ Nueva instalación</button></div></div>
  <section class="panel"><div class="list-toolbar"><input id="plb-installation-search" type="search" placeholder="Buscar por cliente, inmueble o nombre…"><span class="count-label">${items.length} ${items.length === 1 ? 'instalación' : 'instalaciones'}</span></div><div id="plb-installation-rows"></div></section>`;
  const self = () => renderInstallationList(root, back);
  root.querySelector('#back-plb-installations').onclick = back;
  root.querySelector('#new-plb-installation').onclick = () => editInstallation(root, null, saved => renderInstallationDetail(root, saved.id, self), ctx);
  const draw = () => {
    const q = root.querySelector('#plb-installation-search').value.trim().toLocaleLowerCase('es');
    const visible = items.filter(a => `${installLabel(a)} ${linkLabel(ctx, a)}`.toLocaleLowerCase('es').includes(q));
    root.querySelector('#plb-installation-rows').innerHTML = visible.length ? visible.map(a => { const last = services.filter(s => s.installationId === a.id).sort((x, y) => (y.date || '').localeCompare(x.date || ''))[0]; return `<div class="history-row"><div class="client-info"><strong>${esc(installLabel(a))}</strong><small>${esc(linkLabel(ctx, a))}</small><small>${last ? `Última planilla: ${esc(last.serviceType)} · ${esc(fmtDate(last.date))}` : 'Sin planillas cargadas'}</small></div><div class="history-actions"><button class="secondary" data-open-installation="${esc(a.id)}">Abrir</button></div></div>`; }).join('') : '<div class="empty"><div class="empty-icon">🚰</div><strong>Todavía no hay instalaciones cargadas</strong><p>Cargá la instalación del inmueble y después su prueba hidráulica, puesta en marcha o mantenimiento.</p></div>';
    root.querySelectorAll('[data-open-installation]').forEach(b => b.onclick = () => renderInstallationDetail(root, b.dataset.openInstallation, self));
  };
  root.querySelector('#plb-installation-search').addEventListener('input', draw);
  draw();
}

/* ─────────── Ficha de la instalación con su historial ─────────── */
export async function renderInstallationDetail(root, id, back) {
  const ctx = await loadContext('plumbing');
  const a = await get(STORE, id); if (!a) return back();
  const services = (await all(STORE)).filter(r => r.kind === 'service' && r.installationId === id).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const self = () => renderInstallationDetail(root, id, back);
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">PLOMERÍA · INSTALACIÓN</p><h1>${esc(installLabel(a))}</h1><p class="muted">${esc(linkLabel(ctx, a))}</p></div><div class="heading-actions"><button class="secondary" id="back-plb-installation-detail">← Instalaciones</button><button class="primary" id="new-plb-service">＋ Nueva planilla</button></div></div>
  <section class="detail-grid"><article class="panel detail-panel"><h2>Datos de la instalación</h2><div class="rf-detail">${detailPairs(a).map(([k, v]) => `<div class="detail-line"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div>
  ${a.heater === 'gas' ? '<p class="local-note">El calefón o termotanque a gas se revisa en Gas → Artefactos y revisiones.</p>' : ''}
  <div class="modal-actions"><button class="secondary" id="edit-plb-installation">Editar</button><button class="secondary" id="print-plb-history" ${services.length ? '' : 'disabled'}>Imprimir historial</button><button class="danger" id="delete-plb-installation">Eliminar</button></div></article></section>
  <section class="panel" style="margin-top:18px"><div class="section-title"><div><h2>Historial</h2><p class="muted">${services.length} ${services.length === 1 ? 'planilla' : 'planillas'}</p></div></div>
  ${services.length ? services.map(s => `<div class="history-row"><div class="client-info"><strong>${esc(s.serviceType)} · ${esc(fmtDate(s.date))}</strong><small>${esc(s.result || 'Sin resumen')}</small>${s.nextServiceDate ? `<small>Próxima revisión: ${esc(fmtDate(s.nextServiceDate))}</small>` : ''}</div><div class="history-actions"><button class="secondary" data-plb-service-edit="${esc(s.id)}">Abrir</button><button class="secondary" data-plb-service-print="${esc(s.id)}">Constancia</button><button class="danger" data-plb-service-delete="${esc(s.id)}">Eliminar</button></div></div>`).join('') : '<div class="empty"><strong>Sin planillas todavía</strong><p>Usá «Nueva planilla» para la prueba hidráulica, la puesta en marcha, un mantenimiento o una reparación.</p></div>'}</section>`;
  root.querySelector('#back-plb-installation-detail').onclick = back;
  root.querySelector('#new-plb-service').onclick = () => editPlumbingService(root, null, a, self);
  root.querySelector('#edit-plb-installation').onclick = () => editInstallation(root, a, self, ctx);
  root.querySelector('#print-plb-history').onclick = () => printPlumbingHistory(a, services, ctx);
  root.querySelector('#delete-plb-installation').onclick = async () => { if (await moveToTrash('plumbing', a.id, `la instalación «${installLabel(a)}»`, { note: services.length ? `Sus ${services.length} planillas se van con ella.` : '' })) back(); };
  root.querySelectorAll('[data-plb-service-edit]').forEach(b => b.onclick = () => editPlumbingService(root, services.find(s => s.id === b.dataset.plbServiceEdit), a, self));
  root.querySelectorAll('[data-plb-service-print]').forEach(b => b.onclick = () => printPlumbingService(services.find(s => s.id === b.dataset.plbServicePrint), a, ctx));
  root.querySelectorAll('[data-plb-service-delete]').forEach(b => b.onclick = async () => { const s = services.find(x => x.id === b.dataset.plbServiceDelete); if (s && await moveToTrash('plumbing', s.id, `la planilla de ${s.serviceType.toLocaleLowerCase('es')} del ${fmtDate(s.date)}`)) self(); });
}

/* ─────────── Alta y edición de la instalación ─────────── */
export function editInstallation(root, record, done, ctx) {
  const v = record || { supply: 'network', pump: 'none', heater: 'electric', drainage: 'sewer', waterPipe: WATER_PIPES[0], drainPipe: DRAIN_PIPES[0], installDate: today() };
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  const sel = (name, list, value) => `<select name="${name}">${list.map(x => typeof x === 'string' ? `<option ${x === value ? 'selected' : ''}>${esc(x)}</option>` : `<option value="${x.id}" ${x.id === value ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`;
  overlay.innerHTML = `<form class="modal" id="plb-installation-form"><div class="modal-head"><div><p class="eyebrow">PLOMERÍA</p><h2>${record ? 'Editar instalación' : 'Nueva instalación'}</h2></div><button type="button" class="icon-button" id="close-plb-installation">✕</button></div>
  ${ctx.clients.length ? '' : '<p class="muted">Primero cargá un cliente en Clientes.</p>'}
  ${linkFieldsHtml(ctx, v)}
  <div class="form-grid"><label>Nombre <span class="optional">(opcional)</span><input name="name" maxlength="80" value="${esc(v.name || '')}" placeholder="Ej. Casa principal, cabaña 2"></label><label>Provisión de agua${sel('supply', SUPPLY, v.supply)}</label></div>
  <div class="form-grid"><label>Tanque de reserva <span class="optional">(litros)</span><input name="tankLiters" inputmode="numeric" value="${esc(v.tankLiters || '')}"></label><label>Bomba${sel('pump', PUMPS, v.pump)}</label></div>
  <div class="form-grid"><label>Marca y modelo de la bomba <span class="optional">(opcional)</span><input name="pumpModel" maxlength="80" value="${esc(v.pumpModel || '')}"></label><label>Agua caliente${sel('heater', HEATERS, v.heater)}</label></div>
  <div class="form-grid"><label>Litros del termotanque <span class="optional">(opcional)</span><input name="heaterLiters" inputmode="numeric" value="${esc(v.heaterLiters || '')}"></label><label>Potencia de la resistencia <span class="optional">(kW, opcional)</span><input name="heaterKw" inputmode="decimal" value="${esc(v.heaterKw || '')}"></label></div>
  <div class="form-grid"><label>Desagüe${sel('drainage', DRAINAGE, v.drainage)}</label><label>Fecha de instalación<input type="date" name="installDate" value="${esc(v.installDate || '')}"></label></div>
  <div class="form-grid"><label>Cañería de agua${sel('waterPipe', WATER_PIPES, v.waterPipe)}</label><label>Cañería de desagüe${sel('drainPipe', DRAIN_PIPES, v.drainPipe)}</label></div>
  <label>Observaciones<textarea name="notes" rows="2">${esc(v.notes || '')}</textarea></label>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-plb-installation">Cancelar</button><button class="primary" type="submit">Guardar instalación</button></div></form>`;
  root.append(overlay);
  const form = overlay.querySelector('form'), close = () => overlay.remove();
  bindLinkFields(form, ctx, v);
  overlay.querySelector('#close-plb-installation').onclick = close; overlay.querySelector('#cancel-plb-installation').onclick = close;
  form.onsubmit = async ev => {
    ev.preventDefault(); const f = Object.fromEntries(new FormData(form)); const now = new Date().toISOString();
    const saved = { ...(record || {}), ...f, id: record?.id || crypto.randomUUID(), kind: 'installation', tradeId: 'plumbing', createdAt: record?.createdAt || now, updatedAt: now };
    await put(STORE, saved); close(); done(saved);
  };
}

/* ─────────── Planilla ─────────── */
export async function editPlumbingService(root, record, inst, back) {
  const ctx = await loadContext('plumbing');
  const instruments = (await all('instruments')).filter(x => x.active !== false && instrumentInTrade(x, 'plumbing'));
  const v = record || { serviceType: (await all(STORE)).some(r => r.kind === 'service' && r.installationId === inst.id) ? 'Mantenimiento' : 'Prueba hidráulica', date: today(), checks: {}, readings: {}, instrumentIds: [], clientId: inst.clientId, propertyId: inst.propertyId, jobId: '' };
  let type = v.serviceType, checks = structuredClone(v.checks || {});
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">PLOMERÍA · PLANILLA</p><h1>${record ? 'Planilla' : 'Nueva planilla'}</h1><p class="muted">${esc(installLabel(inst))} · ${esc(linkLabel(ctx, inst))}</p></div><button class="secondary" id="back-plb-service">← Instalación</button></div>
  <form id="plb-service-form">
  <section class="panel"><div class="form-grid rf-grid-4"><label>Tipo de planilla<select name="serviceType">${SERVICE_TYPES.map(t => `<option ${t === type ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Fecha<input type="date" name="date" value="${esc(v.date)}"></label><label>Próxima revisión <span class="optional">(opcional)</span><input type="date" name="nextServiceDate" value="${esc(v.nextServiceDate || '')}"></label></div>
    ${linkFieldsHtml(ctx, v)}
    <div id="plb-repair-fields"></div></section>
  <section class="panel"><div id="plb-check-groups"></div><p class="local-note">Entre paréntesis, el respaldo de cada control.</p></section>
  <section class="panel"><h2>Mediciones</h2><p class="muted">Cargá solo lo que mediste. ${esc(WATER_TEST.text)} ${esc(DRAIN_TEST.text)}</p>
    <div class="form-grid rf-grid-4">${READINGS.map(([k, label, unit]) => `<label>${esc(label)} <span class="optional">(${esc(unit)})</span><input data-reading="${k}" inputmode="decimal" value="${esc(v.readings?.[k] ?? '')}"></label>`).join('')}</div>
    <div id="plb-service-findings"></div></section>
  <section class="panel"><h2>Instrumentos usados</h2>${instruments.length ? `<div class="instrument-category-grid">${instruments.map(i => `<label><input type="checkbox" name="instrumentIds" value="${esc(i.id)}" ${(v.instrumentIds || []).includes(i.id) ? 'checked' : ''}> ${esc(i.name)}${i.brand ? ` · ${esc(i.brand)}` : ''}</label>`).join('')}</div>` : '<p class="muted">No tenés instrumentos de Plomería cargados. Los podés sumar desde Instrumentos de medición, en el inicio.</p>'}</section>
  <section class="panel"><h2>Resultado</h2><div class="form-grid"><label>Resultado general<select name="result">${['', 'Aprobada: sin pérdidas ni obstrucciones', 'Funciona correctamente', 'Funciona con observaciones', 'No apta: hay que reparar'].map(x => `<option value="${esc(x)}" ${x === (v.result || '') ? 'selected' : ''}>${esc(x || 'Elegir…')}</option>`).join('')}</select></label></div>
    <label>Observaciones<textarea name="observations" rows="3">${esc(v.observations || '')}</textarea></label><label>Recomendaciones para el cliente<textarea name="recommendations" rows="2">${esc(v.recommendations || '')}</textarea></label></section>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-plb-service">Cancelar</button><button type="button" class="secondary" id="save-print-plb-service">Guardar e imprimir constancia</button><button class="primary" type="submit">Guardar planilla</button></div></form>`;
  const form = root.querySelector('#plb-service-form');
  bindLinkFields(form, ctx, v);
  const readings = () => Object.fromEntries([...form.querySelectorAll('[data-reading]')].map(el => [el.dataset.reading, el.value.trim()]).filter(([, x]) => x !== ''));
  const showFindings = () => { form.querySelector('#plb-service-findings').innerHTML = verdictHtml(serviceFindings(readings())); };
  const drawType = () => {
    form.querySelector('#plb-repair-fields').innerHTML = type === 'Reparación' ? `<label>Falla informada o encontrada<textarea name="fault" rows="2">${esc(v.fault || '')}</textarea></label><label>Trabajo realizado<textarea name="workDone" rows="2">${esc(v.workDone || '')}</textarea></label>` : '';
    form.querySelector('#plb-check-groups').innerHTML = checkGroupsFor(type).map(([group, title]) => `<h2>${esc(title)}</h2><table class="rf-table rf-checks"><tbody>${CHECKS[group].map(([k, label, ref]) => { const c = checks[group]?.[k] || {}; return `<tr><td>${esc(label)}${ref ? ` <small class="muted">(${esc(ref)})</small>` : ''}</td><td class="rf-check-states">${CHECK_STATES.map(s => `<label><input type="radio" name="chk-${group}-${k}" value="${s}" ${c.state === s ? 'checked' : ''}> ${s}</label>`).join('')}</td><td><input data-chk-note="${group}:${k}" placeholder="Nota" value="${esc(c.note || '')}"></td></tr>`; }).join('')}</tbody></table>`).join('');
  };
  const collectChecks = () => {
    const out = structuredClone(checks);
    checkGroupsFor(type).forEach(([group]) => { out[group] = out[group] || {}; CHECKS[group].forEach(([k]) => { const state = form.querySelector(`[name="chk-${group}-${k}"]:checked`)?.value || ''; const note = form.querySelector(`[data-chk-note="${group}:${k}"]`)?.value.trim() || ''; if (state || note) out[group][k] = { state, note }; else delete out[group][k]; }); });
    return out;
  };
  form.querySelector('[name=serviceType]').addEventListener('change', e => { checks = collectChecks(); v.fault = form.querySelector('[name=fault]')?.value ?? v.fault; v.workDone = form.querySelector('[name=workDone]')?.value ?? v.workDone; type = e.target.value; drawType(); });
  form.addEventListener('input', e => { if (e.target.dataset.reading) showFindings(); });
  root.querySelector('#back-plb-service').onclick = back; root.querySelector('#cancel-plb-service').onclick = back;
  const save = async () => {
    const f = new FormData(form), now = new Date().toISOString();
    const saved = { ...(record || {}), id: record?.id || crypto.randomUUID(), kind: 'service', tradeId: 'plumbing', installationId: inst.id, serviceType: type, date: f.get('date'), nextServiceDate: f.get('nextServiceDate') || '', clientId: f.get('clientId') || inst.clientId, propertyId: f.get('propertyId') || '', jobId: f.get('jobId') || '', fault: f.get('fault') || '', workDone: f.get('workDone') || '', checks: collectChecks(), readings: readings(), instrumentIds: f.getAll('instrumentIds'), instrumentSnapshot: instruments.filter(i => f.getAll('instrumentIds').includes(i.id)).map(i => ({ id: i.id, name: i.name, brand: i.brand || '', model: i.model || '', serial: i.serial || '' })), result: f.get('result') || '', observations: f.get('observations') || '', recommendations: f.get('recommendations') || '', createdAt: record?.createdAt || now, updatedAt: now };
    await put(STORE, saved); return saved;
  };
  form.onsubmit = async e => { e.preventDefault(); await save(); back(); };
  root.querySelector('#save-print-plb-service').onclick = async () => { const s = await save(); await printPlumbingService(s, inst, ctx); back(); };
  drawType(); showFindings();
}

/* ─────────── Impresión: constancia e historial ─────────── */
const installRows = (a, ctx) => `<div class="grid">${row('Cliente e inmueble', linkLabel(ctx, a))}${detailPairs(a).filter(([k]) => k !== 'Observaciones').map(([k, v]) => row(k, v)).join('')}</div>`;
const legendHtml = () => `<p class="note" style="border:1px solid #b45309;border-radius:6px;padding:6px 9px;color:#7c2d12">${esc(CONSTANCY_LEGEND)}</p>`;
export async function printPlumbingService(s, inst, ctx) {
  if (!s) return; ctx = ctx || await loadContext('plumbing');
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, 'plumbing-service'), title = `Constancia de ${s.serviceType.toLocaleLowerCase('es')}`;
  const checksHtml = checkGroupsFor(s.serviceType).map(([group, label]) => { const rows = CHECKS[group].filter(([k]) => s.checks?.[group]?.[k]); return rows.length ? `<h2>${esc(label)}</h2><table><thead><tr><th>Control</th><th>Resultado</th><th>Nota</th></tr></thead><tbody>${rows.map(([k, l, ref]) => `<tr><td>${esc(l)}${ref ? ` <span class="muted">(${esc(ref)})</span>` : ''}</td><td>${esc(s.checks[group][k].state)}</td><td>${esc(s.checks[group][k].note)}</td></tr>`).join('')}</tbody></table>` : ''; }).join('');
  const readingsHtml = READINGS.filter(([k]) => filled(s.readings?.[k])).map(([k, l, u]) => row(l, `${s.readings[k]} ${u}`)).join('');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${documentSharedStyles()}${printStyles()}</style></head><body>${documentBrandMarkup(snap, 'Plomería · Instalaciones sanitarias')}
  <h1>${esc(title)}</h1><p class="muted">Fecha: ${esc(fmtDate(s.date))}${s.nextServiceDate ? ` · Próxima revisión recomendada: ${esc(fmtDate(s.nextServiceDate))}` : ''}</p>
  <h2>Instalación</h2>${installRows(inst, ctx)}
  ${s.fault || s.workDone ? `<h2>Reparación</h2><div class="grid">${row('Falla', s.fault)}${row('Trabajo realizado', s.workDone)}</div>` : ''}
  ${checksHtml}${readingsHtml ? `<h2>Mediciones</h2><div class="grid">${readingsHtml}</div>` : ''}
  ${(s.instrumentSnapshot || []).length ? `<h2>Instrumentos usados</h2><p>${s.instrumentSnapshot.map(i => esc([i.name, i.brand, i.model, i.serial ? `serie ${i.serial}` : ''].filter(Boolean).join(' · '))).join('<br>')}</p>` : ''}
  ${s.result ? `<p class="total">${esc(s.result)}</p>` : ''}${s.observations ? `<h2>Observaciones</h2><p>${esc(s.observations)}</p>` : ''}${s.recommendations ? `<h2>Recomendaciones</h2><p>${esc(s.recommendations)}</p>` : ''}
  <p class="note">Controles según las normas de Obras Sanitarias de la Nación y su actualización (guía del ERAS), con los valores de los reglamentos provinciales que las adoptan.</p>${legendHtml()}
  <div class="signs"><div>Firma del técnico<br><small>${esc(ctx.identity.name || '')}</small></div><div>Firma y aclaración del cliente</div></div>${documentFooterMarkup(snap)}</body></html>`;
  renderDocumentPrint(w, html, { documentType: 'plumbing-service', title: `${title} · ${installLabel(inst)}`, identitySnapshot: snap, sourceRecordId: s.id, sourceStore: STORE, jobId: s.jobId || null, clientId: s.clientId || inst.clientId || null, propertyId: s.propertyId || inst.propertyId || null });
}
export async function printPlumbingHistory(a, services, ctx) {
  ctx = ctx || await loadContext('plumbing');
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, 'plumbing-history');
  const sorted = services.slice().sort((x, y) => (x.date || '').localeCompare(y.date || ''));
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Historial de la instalación</title><style>${documentSharedStyles()}${printStyles()}</style></head><body>${documentBrandMarkup(snap, 'Plomería · Historial')}
  <h1>Historial de la instalación sanitaria</h1><h2>Instalación</h2>${installRows(a, ctx)}
  <h2>Trabajos y revisiones</h2><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Resultado</th><th>Observaciones</th></tr></thead><tbody>${sorted.map(s => `<tr><td>${esc(fmtDate(s.date))}</td><td>${esc(s.serviceType)}</td><td>${esc(s.result || '')}</td><td>${esc([s.workDone, s.observations].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table>${legendHtml()}${documentFooterMarkup(snap)}</body></html>`;
  renderDocumentPrint(w, html, { documentType: 'plumbing-history', title: `Historial de la instalación · ${installLabel(a)}`, identitySnapshot: snap, sourceRecordId: a.id, sourceStore: STORE, clientId: a.clientId || null, propertyId: a.propertyId || null });
}
