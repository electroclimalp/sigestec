// Cambios 159 y 160 (v0.6.31): seguimiento de la obra. Partes diarios (libro de obra), controles de calidad y de
// seguridad, certificados de avance y actas (inicio, recepción provisoria y definitiva, constancia de trabajo).
// Todo en `construction_records` unido a la obra por workId. Nada de esto reemplaza la dirección técnica ni el programa
// de seguridad, que firman los profesionales.
import { all, put } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { openDocumentPrintWindow, renderDocumentPrint, captureDocumentSnapshot } from './document-engine.js';
import { esc, fmtDate, today, row } from './refrigeration-shared.js';
import { num } from './construction-calc.js';
import { computeBudget, money } from './construction-budget.js';
import { STORE, workLabel, workHeaderHtml, legendHtml, printShell, budgetContext, deleteWork } from './construction-works.js';

const CHECK_STATES = ['OK', 'No', 'No aplica'];
const filled = v => v !== undefined && v !== null && String(v).trim() !== '';
export const CHECK_TYPES = Object.freeze({
  concrete: { label: 'Hormigonado', items: [
    ['classOk', 'El hormigón del remito es de la clase que pide el proyecto', 'CIRSOC 201-2025, tabla 19.3.5'],
    ['cover', 'Recubrimientos y separadores verificados antes de hormigonar', 'CIRSOC 201-2025, tabla 20.5.1.3.1'],
    ['formwork', 'Encofrados limpios, estancos y apuntalados', ''],
    ['slump', 'Asentamiento medido con el cono de Abrams', 'IRAM 1536'],
    ['specimens', 'Probetas moldeadas y curadas para el ensayo a compresión', 'IRAM 1524 e IRAM 1546'],
    ['curing', 'Curado húmedo y protección contra heladas', 'CIRSOC 200-2024']] },
  masonry: { label: 'Mampostería', items: [
    ['joints', 'Juntas de 10 a 15 mm, llenas', 'CIRSOC 501-E-2023, art. 10.1.2'],
    ['mortar', 'Mortero de la dosificación indicada', 'CIRSOC 501-E-2023, tabla 5.2'],
    ['plumb', 'Muro a plomo y a nivel', ''],
    ['bond', 'Traba entre hiladas y con los muros que se cruzan', ''],
    ['anchors', 'Anclajes a los encadenados verticales (en zona 0: cada 600 mm como máximo)', 'CIRSOC 501-E-2023, art. 7.3.2.4'],
    ['dpc', 'Capa aisladora horizontal ejecutada antes de levantar', '']] },
  waterproof: { label: 'Aislaciones y cubierta', items: [
    ['horizontal', 'Capa aisladora horizontal doble y continua', ''],
    ['vertical', 'Aislación vertical en muros en contacto con el terreno', ''],
    ['slope', 'Pendiente de la cubierta según el fabricante del material', ''],
    ['flashing', 'Babetas, cupertinas y encuentros sellados', ''],
    ['drains', 'Desagües pluviales y canaletas libres', '']] },
  safety: { label: 'Seguridad del día', items: [
    ['ppe', 'Elementos de protección personal en uso (casco, calzado de seguridad, guantes, anteojos)', 'Decreto 911/96'],
    ['edges', 'Protección de bordes, aberturas y huecos (barandas o redes)', 'Decreto 911/96'],
    ['scaffold', 'Andamios armados, nivelados, con plataforma completa y barandas', 'Decreto 911/96'],
    ['harness', 'Arnés y línea de vida en trabajos en altura', 'Decreto 911/96'],
    ['electric', 'Instalación eléctrica de obra con tablero, disyuntor diferencial y puesta a tierra', 'Decreto 911/96'],
    ['excavation', 'Excavaciones con talud o entibado según el suelo, y vallado', 'Decreto 911/96'],
    ['order', 'Orden y limpieza; materiales acopiados sin obstruir circulaciones', 'Decreto 911/96'],
    ['firstAid', 'Botiquín y teléfonos de emergencia a la vista', 'Decreto 911/96']] }
});
export const SAFETY_NOTE = 'Lista de control diaria. No reemplaza el programa de seguridad ni el aviso de obra, que firma el profesional de higiene y seguridad (Ley 19.587, Decreto 911/96 y resoluciones SRT 231/96, 51/97, 35/98 y 319/99).';
export const ACT_TYPES = Object.freeze(['Acta de inicio de obra', 'Acta de recepción provisoria', 'Acta de recepción definitiva', 'Constancia de trabajo']);
const ACT_TEXT = {
  'Acta de inicio de obra': 'Las partes dejan constancia del inicio de los trabajos detallados en el presupuesto aceptado.',
  'Acta de recepción provisoria': 'El comitente recibe la obra en forma provisoria. Quedan asentadas las observaciones a corregir y el plazo de garantía hasta la recepción definitiva (Código Civil y Comercial, arts. 1270 y siguientes).',
  'Acta de recepción definitiva': 'Cumplido el plazo de garantía y corregidas las observaciones, el comitente recibe la obra en forma definitiva. La responsabilidad por ruina sigue los arts. 1273 a 1277 del Código Civil y Comercial.',
  'Constancia de trabajo': 'Se deja constancia de los trabajos realizados, los materiales usados y su estado al terminar.'
};

/* ─────────── Pestaña «Seguimiento de obra» ─────────── */
export async function renderSiteTab(host, work, ctx, refresh) {
  const recs = (await all(STORE)).filter(r => r.workId === work.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const daily = recs.filter(r => r.kind === 'daily'), checks = recs.filter(r => r.kind === 'check'), certs = recs.filter(r => r.kind === 'certificate').sort((a, b) => num(a.number) - num(b.number)), acts = recs.filter(r => r.kind === 'act');
  const others = (await all(STORE)).filter(r => r.kind === 'work' && r.id !== work.id && work.propertyId && r.propertyId === work.propertyId);
  const list = (rows, label, kind) => rows.length ? rows.map(r => `<div class="history-row"><div class="client-info"><strong>${esc(label(r))}</strong><small>${esc(fmtDate(r.date))}${r.observations ? ` · ${esc(String(r.observations).slice(0, 90))}` : ''}</small></div><div class="history-actions"><button class="secondary" data-open="${esc(r.id)}">Abrir</button><button class="secondary" data-print="${esc(r.id)}">Imprimir</button><button class="danger" data-del="${esc(r.id)}">Eliminar</button></div></div>`).join('') : `<p class="muted">Sin ${kind} todavía.</p>`;
  host.innerHTML = `<section class="panel"><div class="section-title"><div><h2>Parte diario</h2><p class="muted">El libro de obra: clima, personal, tareas, materiales recibidos y observaciones.</p></div><div class="heading-actions"><button class="secondary" id="print-log" ${daily.length ? '' : 'disabled'}>Imprimir libro de obra</button><button class="primary" id="new-daily">＋ Parte diario</button></div></div>${list(daily, r => `Parte del ${fmtDate(r.date)}`, 'partes')}</section>
  <section class="panel"><div class="section-title"><div><h2>Controles</h2><p class="muted">Hormigonado, mampostería, aislaciones y seguridad del día, con la referencia de cada punto.</p></div><div class="heading-actions">${Object.entries(CHECK_TYPES).map(([k, t]) => `<button class="secondary" data-new-check="${k}">＋ ${esc(t.label)}</button>`).join('')}</div></div>${list(checks, r => `Control de ${CHECK_TYPES[r.checkType]?.label.toLocaleLowerCase('es') || 'obra'}`, 'controles')}</section>
  <section class="panel"><div class="section-title"><div><h2>Certificados de avance</h2><p class="muted">Porcentaje acumulado por ítem del presupuesto: la app calcula lo certificado en cada uno y el saldo.</p></div><button class="primary" id="new-cert" ${(work.items || []).some(i => i.type !== 'link') ? '' : 'disabled'}>＋ Certificado</button></div>${list(certs, r => `Certificado N.º ${r.number}`, 'certificados')}</section>
  <section class="panel"><div class="section-title"><div><h2>Actas y constancias</h2><p class="muted">Inicio de obra, recepción provisoria y definitiva, y constancia de trabajo para obras chicas.</p></div><button class="primary" id="new-act">＋ Acta o constancia</button></div>${list(acts, r => r.actType, 'actas')}</section>
  ${others.length ? `<section class="panel"><h2>Otras obras en este inmueble</h2>${others.map(o => `<div class="detail-line"><span>${esc(fmtDate(o.startDate))}</span><strong>${esc(workLabel(o))}</strong></div>`).join('')}</section>` : ''}
  <div class="modal-actions"><button class="danger" id="delete-work">Eliminar obra</button></div>`;
  const byId = id => recs.find(r => r.id === id);
  host.querySelector('#new-daily').onclick = () => editDaily(host, null, work, refresh);
  host.querySelector('#print-log').onclick = () => printLog(work, daily, ctx);
  host.querySelectorAll('[data-new-check]').forEach(b => b.onclick = () => editCheck(host, { checkType: b.dataset.newCheck }, work, refresh));
  host.querySelector('#new-cert').onclick = () => editCertificate(host, null, work, certs, refresh);
  host.querySelector('#new-act').onclick = () => editAct(host, null, work, refresh);
  host.querySelector('#delete-work').onclick = async () => { if (await deleteWork(work)) document.querySelector('#back-work-detail')?.click(); };
  host.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const r = byId(b.dataset.open); ({ daily: () => editDaily(host, r, work, refresh), check: () => editCheck(host, r, work, refresh), certificate: () => editCertificate(host, r, work, certs, refresh), act: () => editAct(host, r, work, refresh) })[r.kind]?.(); });
  host.querySelectorAll('[data-print]').forEach(b => b.onclick = () => { const r = byId(b.dataset.print); ({ daily: () => printLog(work, [r], ctx), check: () => printCheck(work, r, ctx), certificate: () => printCertificate(work, r, certs, ctx), act: () => printAct(work, r, ctx) })[r.kind]?.(); });
  host.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { const r = byId(b.dataset.del); if (await moveToTrash('construction', r.id, `este registro de la obra (${fmtDate(r.date)})`)) refresh(); });
}
const base = (work, kind) => ({ id: crypto.randomUUID(), kind, tradeId: 'construction', workId: work.id, clientId: work.clientId || '', propertyId: work.propertyId || '', jobId: work.jobId || '', createdAt: new Date().toISOString() });
function modal(host, title, body, onSubmit) {
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  overlay.innerHTML = `<form class="modal cn-modal"><div class="modal-head"><div><p class="eyebrow">CONSTRUCCIÓN</p><h2>${esc(title)}</h2></div><button type="button" class="icon-button" data-close>✕</button></div>${body}<div class="modal-actions"><button type="button" class="secondary" data-close>Cancelar</button><button class="primary" type="submit">Guardar</button></div></form>`;
  host.append(overlay);
  overlay.querySelectorAll('[data-close]').forEach(b => b.onclick = () => overlay.remove());
  const form = overlay.querySelector('form');
  form.onsubmit = async ev => { ev.preventDefault(); await onSubmit(form); overlay.remove(); };
  return form;
}
function editDaily(host, r, work, refresh) {
  const v = r || { date: today() };
  modal(host, r ? 'Parte diario' : 'Nuevo parte diario', `<div class="form-grid rf-grid-4"><label>Fecha<input type="date" name="date" value="${esc(v.date)}"></label><label>Clima<input name="weather" maxlength="60" value="${esc(v.weather || '')}" placeholder="Ej. soleado, 4 °C"></label><label>Oficiales<input name="officers" inputmode="numeric" value="${esc(v.officers || '')}"></label><label>Ayudantes<input name="helpers" inputmode="numeric" value="${esc(v.helpers || '')}"></label></div>
    <label>Tareas realizadas<textarea name="tasks" rows="3">${esc(v.tasks || '')}</textarea></label><label>Materiales recibidos<textarea name="received" rows="2">${esc(v.received || '')}</textarea></label><label>Observaciones<textarea name="observations" rows="2">${esc(v.observations || '')}</textarea></label>`,
  async f => { await put(STORE, { ...(r || base(work, 'daily')), ...Object.fromEntries(new FormData(f)), updatedAt: new Date().toISOString() }); refresh(); });
}
function editCheck(host, r, work, refresh) {
  const v = r?.id ? r : { ...r, date: today(), checks: {} }, t = CHECK_TYPES[v.checkType] || CHECK_TYPES.concrete;
  const extra = v.checkType === 'concrete' ? `<div class="form-grid rf-grid-4"><label>Clase pedida<input name="classOrdered" maxlength="20" value="${esc(v.classOrdered || '')}" placeholder="H-25"></label><label>Remito N.º<input name="ticket" maxlength="30" value="${esc(v.ticket || '')}"></label><label>Asentamiento <span class="optional">(cm)</span><input name="slumpCm" inputmode="decimal" value="${esc(v.slumpCm || '')}"></label><label>Probetas moldeadas<input name="specimenCount" inputmode="numeric" value="${esc(v.specimenCount || '')}"></label></div><label>Elemento hormigonado<input name="element" maxlength="100" value="${esc(v.element || '')}"></label>` : '';
  modal(host, `Control de ${t.label.toLocaleLowerCase('es')}`, `<label>Fecha<input type="date" name="date" value="${esc(v.date)}"></label>${extra}
    <table class="rf-table rf-checks"><tbody>${t.items.map(([k, label, ref]) => { const c = v.checks?.[k] || {}; return `<tr><td>${esc(label)}${ref ? ` <small class="muted">(${esc(ref)})</small>` : ''}</td><td class="rf-check-states">${CHECK_STATES.map(s => `<label><input type="radio" name="chk-${k}" value="${s}" ${c.state === s ? 'checked' : ''}> ${s}</label>`).join('')}</td><td><input name="note-${k}" placeholder="Nota" value="${esc(c.note || '')}"></td></tr>`; }).join('')}</tbody></table>
    ${v.checkType === 'safety' ? `<p class="local-note">${esc(SAFETY_NOTE)}</p>` : ''}<label>Observaciones<textarea name="observations" rows="2">${esc(v.observations || '')}</textarea></label>`,
  async f => { const d = Object.fromEntries(new FormData(f)); const checks = {}; t.items.forEach(([k]) => { const state = d[`chk-${k}`] || '', note = (d[`note-${k}`] || '').trim(); if (state || note) checks[k] = { state, note }; delete d[`chk-${k}`]; delete d[`note-${k}`]; });
    await put(STORE, { ...(r?.id ? r : base(work, 'check')), checkType: v.checkType, ...d, checks, updatedAt: new Date().toISOString() }); refresh(); });
}
async function editCertificate(host, r, work, certs, refresh) {
  const calc = computeBudget(work, await budgetContext(work));
  const prev = certs.filter(c => c.id !== r?.id && num(c.number) < num(r?.number ?? Infinity));
  const lastPct = id => Math.max(0, ...prev.map(c => num(c.progress?.[id])));
  const v = r || { number: (Math.max(0, ...certs.map(c => num(c.number))) + 1), date: today(), progress: Object.fromEntries(calc.items.map(i => [i.id, lastPct(i.id)])) };
  modal(host, `Certificado de avance N.º ${v.number}`, `<label>Fecha<input type="date" name="date" value="${esc(v.date)}"></label><p class="muted">Cargá el porcentaje <b>acumulado</b> de cada ítem a la fecha. Lo certificado es la diferencia con el certificado anterior.</p>
    <table class="rf-table"><thead><tr><th>Ítem</th><th class="num">Anterior</th><th class="num">Acumulado (%)</th></tr></thead><tbody>${calc.items.map(i => `<tr><td>${esc(i.name)}<br><small class="muted">${money(i.direct * calc.coefficient)}</small></td><td class="num">${lastPct(i.id)} %</td><td class="num"><input name="p-${esc(i.id)}" inputmode="decimal" value="${esc(v.progress?.[i.id] ?? lastPct(i.id))}"></td></tr>`).join('')}</tbody></table>
    <label>Observaciones<textarea name="observations" rows="2">${esc(v.observations || '')}</textarea></label>`,
  async f => { const d = Object.fromEntries(new FormData(f)); const progress = {}; calc.items.forEach(i => { progress[i.id] = Math.min(100, Math.max(lastPct(i.id), num(d[`p-${i.id}`]))); });
    await put(STORE, { ...(r || base(work, 'certificate')), number: v.number, date: d.date, observations: d.observations, progress, updatedAt: new Date().toISOString() }); refresh(); });
}
function editAct(host, r, work, refresh) {
  const v = r || { date: today(), actType: ACT_TYPES[0] };
  const form = modal(host, r ? v.actType : 'Nueva acta o constancia', `<div class="form-grid"><label>Tipo<select name="actType">${ACT_TYPES.map(t => `<option ${t === v.actType ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label><label>Fecha<input type="date" name="date" value="${esc(v.date)}"></label></div>
    <label>Texto<textarea name="text" rows="3">${esc(v.text || ACT_TEXT[v.actType])}</textarea></label><label>Trabajos, materiales u observaciones<textarea name="observations" rows="3">${esc(v.observations || '')}</textarea></label><label>Plazo de garantía <span class="optional">(si corresponde)</span><input name="warranty" maxlength="60" value="${esc(v.warranty || '')}" placeholder="Ej. 90 días"></label>`,
  async f => { await put(STORE, { ...(r || base(work, 'act')), ...Object.fromEntries(new FormData(f)), updatedAt: new Date().toISOString() }); refresh(); });
  form.actType.onchange = () => { if (Object.values(ACT_TEXT).includes(form.text.value) || !form.text.value) form.text.value = ACT_TEXT[form.actType.value]; };
}

/* ─────────── Impresiones ─────────── */
const emit = (work, ctx, type, title, subtitle, body, sourceId) => {
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, type);
  renderDocumentPrint(w, printShell(snap, subtitle, title, body), { documentType: type, title: `${title} · ${workLabel(work)}`, identitySnapshot: snap, sourceRecordId: sourceId, sourceStore: STORE, jobId: work.jobId || null, clientId: work.clientId || null, propertyId: work.propertyId || null });
};
const signs = ctx => `<div class="signs"><div>Firma del técnico o contratista<br><small>${esc(ctx.identity.name || '')}</small></div><div>Firma y aclaración del comitente</div></div>`;
export function printLog(work, rows, ctx) {
  const sorted = rows.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  emit(work, ctx, 'construction-log', rows.length === 1 ? 'Parte diario de obra' : 'Libro de obra', 'Construcción · Seguimiento de obra', `${workHeaderHtml(work, ctx)}${sorted.map(r => `<h2>${esc(fmtDate(r.date))}${r.weather ? ` · ${esc(r.weather)}` : ''}</h2><div class="grid">${row('Oficiales', r.officers)}${row('Ayudantes', r.helpers)}</div>${r.tasks ? `<p><b>Tareas:</b> ${esc(r.tasks)}</p>` : ''}${r.received ? `<p><b>Materiales recibidos:</b> ${esc(r.received)}</p>` : ''}${r.observations ? `<p><b>Observaciones:</b> ${esc(r.observations)}</p>` : ''}`).join('')}${legendHtml()}${signs(ctx)}`, rows.length === 1 ? rows[0].id : work.id);
}
export function printCheck(work, r, ctx) {
  const t = CHECK_TYPES[r.checkType] || CHECK_TYPES.concrete;
  emit(work, ctx, 'construction-check', `Control de ${t.label.toLocaleLowerCase('es')}`, 'Construcción · Controles de obra', `<p class="muted">Fecha: ${esc(fmtDate(r.date))}</p>${workHeaderHtml(work, ctx)}${r.checkType === 'concrete' ? `<div class="grid">${row('Elemento', r.element)}${row('Clase pedida', r.classOrdered)}${row('Remito', r.ticket)}${row('Asentamiento', filled(r.slumpCm) ? `${r.slumpCm} cm` : '')}${row('Probetas moldeadas', r.specimenCount)}</div>` : ''}
    <table><thead><tr><th>Control</th><th>Resultado</th><th>Nota</th></tr></thead><tbody>${t.items.filter(([k]) => r.checks?.[k]).map(([k, l, ref]) => `<tr><td>${esc(l)}${ref ? ` <span class="muted">(${esc(ref)})</span>` : ''}</td><td>${esc(r.checks[k].state)}</td><td>${esc(r.checks[k].note)}</td></tr>`).join('')}</tbody></table>
    ${r.observations ? `<h2>Observaciones</h2><p>${esc(r.observations)}</p>` : ''}${r.checkType === 'safety' ? `<p class="note">${esc(SAFETY_NOTE)}</p>` : legendHtml()}${signs(ctx)}`, r.id);
}
export async function printCertificate(work, r, certs, ctx) {
  const calc = computeBudget(work, await budgetContext(work));
  const prev = certs.filter(c => num(c.number) < num(r.number));
  const before = id => Math.max(0, ...prev.map(c => num(c.progress?.[id])));
  const lines = calc.items.map(i => { const total = i.direct * calc.coefficient, a = before(i.id), n = num(r.progress?.[i.id]); return { i, total, a, n, amount: total * (n - a) / 100, acc: total * n / 100 }; });
  const sum = k => lines.reduce((s, l) => s + l[k], 0), contract = sum('total'), tax = num(calc.budget.tax) / 100;
  emit(work, ctx, 'construction-certificate', `Certificado de avance N.º ${r.number}`, 'Construcción · Certificación de obra', `<p class="muted">Fecha: ${esc(fmtDate(r.date))}</p>${workHeaderHtml(work, ctx)}
    <table><thead><tr><th>Ítem</th><th class="num">Monto del ítem</th><th class="num">Anterior</th><th class="num">Acumulado</th><th class="num">Este certificado</th></tr></thead><tbody>${lines.map(l => `<tr><td>${esc(l.i.name)}</td><td class="num">${money(l.total)}</td><td class="num">${l.a} %</td><td class="num">${l.n} %</td><td class="num">${money(l.amount)}</td></tr>`).join('')}</tbody></table>
    <h2>Resumen</h2><div class="grid">${row('Monto contratado', money(contract))}${row('Avance acumulado', contract ? `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(sum('acc') / contract * 100)} %` : '')}${row('Certificado acumulado', money(sum('acc')))}${row('Este certificado', money(sum('amount')))}${tax ? row(`IVA (${calc.budget.tax} %)`, money(sum('amount') * tax)) : ''}${row('A cobrar', money(sum('amount') * (1 + tax)))}${row('Saldo de obra', money((contract - sum('acc')) * (1 + tax)))}</div>
    ${r.observations ? `<h2>Observaciones</h2><p>${esc(r.observations)}</p>` : ''}<p class="note">Montos con gastos generales y beneficio incluidos. Los presupuestos de otros oficios vinculados se certifican en su propio oficio.</p>${signs(ctx)}`, r.id);
}
export function printAct(work, r, ctx) {
  emit(work, ctx, 'construction-act', r.actType, 'Construcción · Actas de obra', `<p class="muted">Fecha: ${esc(fmtDate(r.date))}</p>${workHeaderHtml(work, ctx)}<p>${esc(r.text || '')}</p>${r.observations ? `<h2>${r.actType === 'Constancia de trabajo' ? 'Trabajos realizados' : 'Observaciones'}</h2><p>${esc(r.observations)}</p>` : ''}${r.warranty ? `<div class="grid">${row('Plazo de garantía', r.warranty)}</div>` : ''}${legendHtml()}${signs(ctx)}`, r.id);
}
