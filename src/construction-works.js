// Cambios 154 y 158 (v0.6.31): obras de Construcción. Todo vive en `construction_records`:
// kind 'work' (la obra: datos, cómputo por ítems y presupuesto) y, en construction-site.js, sus partes diarios,
// controles, certificados y actas (unidos a la obra por workId). Cliente e inmueble son los compartidos por todos los oficios.
import { all, put, get } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { openDocumentPrintWindow, renderDocumentPrint, captureDocumentSnapshot, documentBrandMarkup, documentFooterMarkup, documentSharedStyles } from './document-engine.js';
import { esc, fmtDate, today, loadContext, linkFieldsHtml, bindLinkFields, linkLabel, printStyles, row, clientName } from './refrigeration-shared.js';
import { RUBROS, rubroLabel, WORK_TYPES, SYSTEMS, SEISMIC_ZONES, seismicNote, NOT_STRUCTURAL } from './construction-norms.js';
import { num } from './construction-calc.js';
import { CONSTRUCTION_LABOR } from './construction-catalog.js';
import { ensureSeed, itemPrice, nextQuoteNumber, quotePricing } from './labor-pricing.js';
import { ensureTradeMaterialLibrary } from './labor-material-library.js';
import { computeBudget, budgetHtml, materialsHtml, workMaterials, materialPrice, matKey, money, quoteFromWork, materialListFromWork, DEFAULT_BUDGET } from './construction-budget.js';
import { tradeLabel } from './workspaces.js';

export const STORE = 'construction_records';
const qf = n => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(Number(n) || 0);
export const workLabel = w => w?.title || 'Obra sin nombre';
const laborById = id => CONSTRUCTION_LABOR.find(x => x.id === id);

/** Datos que necesita el presupuesto: biblioteca de materiales, regiones y presupuestos de los otros oficios. */
export async function budgetContext(work) {
  await ensureTradeMaterialLibrary('construction');
  const [library, regions, quotes] = await Promise.all([all('materials'), ensureSeed(), all('labor_quotes')]);
  const region = regions.find(r => r.id === (work.budget?.regionId || '')) || regions.find(r => r.id === 'region-caba') || regions[0] || {};
  const laborPrice = i => { const it = laborById(i.laborId); return it ? (itemPrice(it, region)?.value || 0) : 0; };
  return { library, regions, region, quotes, laborPrice };
}

/* ─────────── Agregar un resultado de una herramienta a una obra ─────────── */
/** item: {rubro, name, unit, qty, laborQty?, laborId?, materials, source}. Abre un selector de obra (o crea una). */
export async function addItemToWork(root, item, { onDone } = {}) {
  const works = (await all(STORE)).filter(r => r.kind === 'work').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  overlay.innerHTML = `<form class="modal" id="add-to-work-form"><div class="modal-head"><div><p class="eyebrow">CONSTRUCCIÓN</p><h2>Agregar al cómputo de una obra</h2></div><button type="button" class="icon-button" id="close-add-work">✕</button></div>
    <p><b>${esc(item.name)}</b> · ${qf(item.qty)} ${esc(item.unit)}${item.materials?.length ? ` · ${item.materials.length} materiales` : ''}</p>
    <div class="form-grid"><label>Obra<select name="workId">${works.map(w => `<option value="${esc(w.id)}">${esc(workLabel(w))}</option>`).join('')}<option value="__new">＋ Obra nueva…</option></select></label>
    <label>Rubro<select name="rubro">${RUBROS.map(r => `<option value="${r.id}" ${r.id === item.rubro ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select></label></div>
    <label>Descripción del ítem<input name="name" maxlength="140" value="${esc(item.name)}"></label>
    <div class="modal-actions"><button type="button" class="secondary" id="cancel-add-work">Cancelar</button><button class="primary" type="submit">Agregar</button></div></form>`;
  root.append(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('#close-add-work').onclick = close; overlay.querySelector('#cancel-add-work').onclick = close;
  overlay.querySelector('form').onsubmit = async ev => {
    ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target));
    const add = async work => { const it = { ...item, id: crypto.randomUUID(), rubro: f.rubro, name: f.name.trim() || item.name, addedAt: new Date().toISOString() }; const saved = { ...work, items: [...(work.items || []), it], updatedAt: new Date().toISOString() }; await put(STORE, saved); close(); alert(`Agregado a la obra «${workLabel(saved)}».`); onDone?.(saved); };
    if (f.workId === '__new') { close(); const ctx = await loadContext('construction'); return editWork(root, null, add, ctx); }
    add(await get(STORE, f.workId));
  };
}

/* ─────────── Lista de obras ─────────── */
export async function renderWorkList(root, back) {
  const ctx = await loadContext('construction');
  const works = (await all(STORE)).filter(r => r.kind === 'work').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">CONSTRUCCIÓN · OBRAS</p><h1>Obras</h1><p class="muted">Cómputo y presupuesto por rubros, parte diario, controles, certificados y actas de cada obra.</p></div><div class="heading-actions"><button class="secondary" id="back-works">← Construcción</button><button class="primary" id="new-work">＋ Nueva obra</button></div></div>
  <section class="panel"><div class="list-toolbar"><input id="work-search" type="search" placeholder="Buscar por obra, cliente o inmueble…"><span class="count-label">${works.length} ${works.length === 1 ? 'obra' : 'obras'}</span></div><div id="work-rows"></div></section>`;
  const self = () => renderWorkList(root, back);
  root.querySelector('#back-works').onclick = back;
  root.querySelector('#new-work').onclick = () => editWork(root, null, saved => renderWorkDetail(root, saved.id, self), ctx);
  const draw = () => {
    const q = root.querySelector('#work-search').value.trim().toLocaleLowerCase('es');
    const visible = works.filter(w => `${workLabel(w)} ${linkLabel(ctx, w)} ${w.workType || ''}`.toLocaleLowerCase('es').includes(q));
    root.querySelector('#work-rows').innerHTML = visible.length ? visible.map(w => `<div class="history-row"><div class="client-info"><strong>${esc(workLabel(w))}</strong><small>${esc([linkLabel(ctx, w), w.workType, w.system].filter(Boolean).join(' · '))}</small><small>${(w.items || []).length} ítems en el cómputo${w.startDate ? ` · inicio ${esc(fmtDate(w.startDate))}` : ''}</small></div><div class="history-actions"><button class="secondary" data-open-work="${esc(w.id)}">Abrir</button></div></div>`).join('')
      : '<div class="empty"><div class="empty-icon">🧱</div><strong>Todavía no hay obras</strong><p>Creá la obra y después sumale ítems desde las herramientas de cómputo o a mano.</p></div>';
    root.querySelectorAll('[data-open-work]').forEach(b => b.onclick = () => renderWorkDetail(root, b.dataset.openWork, self));
  };
  root.querySelector('#work-search').addEventListener('input', draw);
  draw();
}

/* ─────────── Alta y edición de los datos de la obra ─────────── */
export function editWork(root, record, done, ctx) {
  const v = record || { workType: 'Obra nueva', system: 'Mampostería tradicional', startDate: today(), seismicZone: '' };
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  const sel = (name, list, value) => `<select name="${name}">${list.map(x => `<option ${x === value ? 'selected' : ''} value="${esc(x)}">${esc(x || 'Sin cargar')}</option>`).join('')}</select>`;
  overlay.innerHTML = `<form class="modal" id="work-form"><div class="modal-head"><div><p class="eyebrow">CONSTRUCCIÓN</p><h2>${record ? 'Datos de la obra' : 'Nueva obra'}</h2></div><button type="button" class="icon-button" id="close-work">✕</button></div>
  ${ctx.clients.length ? '' : '<p class="muted">Primero cargá un cliente en Clientes.</p>'}
  <label>Nombre de la obra<input name="title" required maxlength="100" value="${esc(v.title || '')}" placeholder="Ej. Ampliación dormitorio y baño"></label>
  ${linkFieldsHtml(ctx, v)}
  <div class="form-grid"><label>Tipo de obra${sel('workType', WORK_TYPES, v.workType)}</label><label>Sistema constructivo${sel('system', SYSTEMS, v.system)}</label></div>
  <div class="form-grid"><label>Superficie cubierta <span class="optional">(m²)</span><input name="area" inputmode="decimal" value="${esc(v.area || '')}"></label><label>Fecha de inicio<input type="date" name="startDate" value="${esc(v.startDate || '')}"></label></div>
  <div class="form-grid"><label>Municipio<input name="municipality" maxlength="80" value="${esc(v.municipality || '')}"></label><label>Expediente o permiso de obra<input name="permit" maxlength="60" value="${esc(v.permit || '')}"></label></div>
  <div class="form-grid"><label>Profesional responsable<input name="professional" maxlength="80" value="${esc(v.professional || '')}"></label><label>Matrícula<input name="professionalReg" maxlength="40" value="${esc(v.professionalReg || '')}"></label></div>
  <div class="form-grid"><label>Zona sísmica <span class="optional">(INPRES-CIRSOC 103)</span>${sel('seismicZone', SEISMIC_ZONES, v.seismicZone || '')}</label><label>Temperatura exterior de diseño <span class="optional">(°C, IRAM 11603)</span><input name="tedC" inputmode="decimal" value="${esc(v.tedC || '')}"></label></div>
  <label>Observaciones<textarea name="notes" rows="2">${esc(v.notes || '')}</textarea></label>
  <p class="local-note">${esc(NOT_STRUCTURAL)} El permiso de obra lo tramita el profesional según el código de edificación del municipio.</p>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-work">Cancelar</button><button class="primary" type="submit">Guardar obra</button></div></form>`;
  root.append(overlay);
  const form = overlay.querySelector('form'), close = () => overlay.remove();
  bindLinkFields(form, ctx, v);
  overlay.querySelector('#close-work').onclick = close; overlay.querySelector('#cancel-work').onclick = close;
  form.onsubmit = async ev => {
    ev.preventDefault(); const f = Object.fromEntries(new FormData(form)); const now = new Date().toISOString();
    const saved = { items: [], budget: { ...DEFAULT_BUDGET }, ...(record || {}), ...f, id: record?.id || crypto.randomUUID(), kind: 'work', tradeId: 'construction', createdAt: record?.createdAt || now, updatedAt: now };
    await put(STORE, saved); close(); done(saved);
  };
}

/* ─────────── Ficha de la obra: cómputo y presupuesto ─────────── */
export async function renderWorkDetail(root, id, back, { tab = 'budget' } = {}) {
  const ctx = await loadContext('construction');
  let work = await get(STORE, id); if (!work) return back();
  const bctx = await budgetContext(work);
  const self = (t = tab) => renderWorkDetail(root, id, back, { tab: t });
  const save = async changes => { work = { ...work, ...changes, updatedAt: new Date().toISOString() }; await put(STORE, work); };
  const b = { ...DEFAULT_BUDGET, ...(work.budget || {}) };
  const calc = computeBudget(work, bctx);
  const otherQuotes = bctx.quotes.filter(q => (q.tradeId || 'electricity') !== 'construction' && ((work.propertyId && q.propertyId === work.propertyId) || (!work.propertyId && work.clientId && q.clientId === work.clientId)));
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">CONSTRUCCIÓN · OBRA</p><h1>${esc(workLabel(work))}</h1><p class="muted">${esc([linkLabel(ctx, work), work.workType, work.system].filter(Boolean).join(' · '))}</p></div><div class="heading-actions"><button class="secondary" id="back-work-detail">← Obras</button><button class="secondary" id="edit-work">Datos de la obra</button><button class="secondary" id="combined-print">Imprimir conjunto</button></div></div>
  <div class="labor-tabs"><button class="${tab === 'budget' ? 'primary' : 'secondary'}" id="tab-budget">Cómputo y presupuesto</button><button class="${tab === 'site' ? 'primary' : 'secondary'}" id="tab-site">Seguimiento de obra</button></div>
  <div id="work-tab"></div>`;
  root.querySelector('#back-work-detail').onclick = back;
  root.querySelector('#edit-work').onclick = () => editWork(root, work, () => self(), ctx);
  root.querySelector('#combined-print').onclick = async () => (await import('./combined-print.js')).openCombinedPrint(root, { clientId: work.clientId, propertyId: work.propertyId, workId: work.id });
  root.querySelector('#tab-budget').onclick = () => self('budget');
  root.querySelector('#tab-site').onclick = () => self('site');
  const host = root.querySelector('#work-tab');
  if (tab === 'site') return (await import('./construction-site.js')).renderSiteTab(host, work, ctx, () => self('site'));

  const mats = workMaterials(work);
  host.innerHTML = `<section class="panel"><div class="section-title"><div><h2>Presupuesto</h2><p class="muted">Costo directo + gastos generales + beneficio + IVA. Mano de obra del catálogo de Construcción con la región elegida.</p></div></div>
    <form id="budget-form" class="form-grid rf-grid-4">
      <label>Región tarifaria<select name="regionId">${bctx.regions.map(r => `<option value="${esc(r.id)}" ${r.id === bctx.region.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
      <label>Tipo<select name="mode"><option value="full" ${b.mode !== 'labor' ? 'selected' : ''}>Materiales y mano de obra</option><option value="labor" ${b.mode === 'labor' ? 'selected' : ''}>Solo mano de obra</option></select></label>
      <label>Gastos generales <span class="optional">(%)</span><input name="gg" inputmode="decimal" value="${esc(b.gg)}"></label>
      <label>Beneficio <span class="optional">(%)</span><input name="profit" inputmode="decimal" value="${esc(b.profit)}"></label>
      <label>IVA <span class="optional">(%)</span><input name="tax" inputmode="decimal" value="${esc(b.tax)}"></label>
    </form>
    <div class="cn-totals"><div><span>Costo directo</span><b>${money(calc.direct)}</b></div><div><span>Gastos generales y beneficio</span><b>${money(calc.gg + calc.profit)}</b></div>${num(b.tax) ? `<div><span>IVA</span><b>${money(calc.tax)}</b></div>` : ''}${calc.links.length ? `<div><span>Otros oficios vinculados</span><b>${money(calc.linked)}</b></div>` : ''}<div class="cn-total"><span>Total</span><b>${money(calc.total)}</b></div></div>
    <div class="modal-actions"><button class="secondary" id="print-budget" ${calc.items.length || calc.links.length ? '' : 'disabled'}>Imprimir presupuesto</button><button class="secondary" id="to-quote" ${calc.items.length ? '' : 'disabled'}>Pasar a Presupuestos</button><button class="secondary" id="print-materials" ${mats.length ? '' : 'disabled'}>Imprimir materiales</button><button class="secondary" id="to-list" ${mats.length ? '' : 'disabled'}>Crear listado de materiales</button></div></section>
  <section class="panel"><div class="section-title"><div><h2>Cómputo por rubros</h2><p class="muted">Los ítems llegan desde las herramientas de cómputo («Agregar a una obra») o se cargan a mano. En cada ítem podés cambiar el precio de la mano de obra y de los materiales.</p></div><div class="heading-actions"><button class="secondary" id="add-manual">＋ Ítem a mano</button><button class="secondary" id="add-link" ${otherQuotes.length ? '' : 'disabled'} title="${otherQuotes.length ? '' : 'No hay presupuestos de otros oficios para este cliente o inmueble'}">＋ Vincular presupuesto de otro oficio</button></div></div>
    <div id="work-items">${calc.byRubro.length ? calc.byRubro.map(r => `<h3>${esc(r.label)} <small class="muted">· ${money(r.direct)}</small></h3>${r.items.map(i => itemRowHtml(i, calc, bctx)).join('')}${r.links.map(l => `<div class="labor-quote-item cn-item"><div><strong>${esc(l.tradeName ? `Presupuesto de ${l.tradeName}` : 'Presupuesto vinculado')}${l.quote ? ` N.º ${esc(l.quote.number || '')}` : ''}</strong><small>${l.quote ? `${esc(l.quote.title || '')} · se toma su total con sus propios ajustes e impuestos` : 'El presupuesto vinculado ya no existe.'}</small></div><b>${money(l.total)}</b><button class="icon-button" data-remove-item="${esc(l.id)}" title="Quitar vínculo">×</button></div>`).join('')}`).join('') : '<div class="empty"><strong>Sin ítems todavía</strong><p>Abrí una herramienta de cómputo (mampostería, hormigón, revoques…) y usá «Agregar a una obra».</p></div>'}</div></section>
  ${mats.length ? `<section class="panel"><h2>Materiales de toda la obra</h2><p class="muted">Suma de todos los ítems. El precio sale de la biblioteca de materiales o del que cargues en cada ítem.</p>${materialsHtml(mats, { prices: m => materialPrice(m, b, bctx.library) })}</section>` : ''}
  <p class="local-note">${esc(NOT_STRUCTURAL)}</p>`;
  const form = host.querySelector('#budget-form');
  form.addEventListener('change', async () => { const f = Object.fromEntries(new FormData(form)); await save({ budget: { ...b, ...f } }); self(); });
  host.querySelectorAll('[data-labor-price]').forEach(el => el.addEventListener('change', async () => { await save({ items: work.items.map(i => i.id === el.dataset.laborPrice ? { ...i, laborUnitPrice: el.value.trim() } : i) }); self(); }));
  host.querySelectorAll('[data-qty]').forEach(el => el.addEventListener('change', async () => {
    const it = work.items.find(i => i.id === el.dataset.qty), q = num(el.value), ratio = num(it.qty) ? q / num(it.qty) : 1;
    await save({ items: work.items.map(i => i.id === it.id ? { ...i, qty: q, laborQty: i.laborQty !== undefined && i.laborQty !== '' ? Math.round(num(i.laborQty) * ratio * 1000) / 1000 : undefined, materials: (i.materials || []).map(m => ({ ...m, qty: ['bolsa', 'unidad', 'barra', 'caja'].includes(m.unit) ? Math.ceil(num(m.qty) * ratio - 1e-9) : Math.round(num(m.qty) * ratio * 100) / 100 })) } : i) }); self();
  }));
  host.querySelectorAll('[data-mat-price]').forEach(el => el.addEventListener('change', async () => { const prices = { ...(b.materialPrices || {}) }; if (el.value.trim() === '') delete prices[el.dataset.matPrice]; else prices[el.dataset.matPrice] = num(el.value); await save({ budget: { ...b, materialPrices: prices } }); self(); }));
  host.querySelectorAll('[data-remove-item]').forEach(el => el.onclick = async () => { if (!confirm('¿Quitar este ítem del cómputo?')) return; await save({ items: work.items.filter(i => i.id !== el.dataset.removeItem) }); self(); });
  host.querySelector('#add-manual').onclick = () => manualItem(root, async it => { await save({ items: [...(work.items || []), it] }); self(); });
  host.querySelector('#add-link').onclick = () => linkQuote(root, otherQuotes, work, async it => { await save({ items: [...(work.items || []), it] }); self(); });
  host.querySelector('#print-budget').onclick = () => printBudget(work, calc, ctx);
  host.querySelector('#print-materials').onclick = () => printMaterials(work, mats, ctx, m => materialPrice(m, b, bctx.library));
  host.querySelector('#to-quote').onclick = async () => { const q = quoteFromWork(work, calc, await nextQuoteNumber(today())); await put('labor_quotes', q); alert(`Se creó el presupuesto N.º ${q.number} en Presupuestos de Construcción (${money(quotePricing(q).final)}). Ahí lo podés editar, imprimir o compartir.`); };
  host.querySelector('#to-list').onclick = async () => { const l = materialListFromWork(work, clientName(ctx.clients.find(c => c.id === work.clientId))); await put('material_lists', l); alert(`Se creó el listado «${l.title}» en Mis listados de materiales de Construcción.`); };
}
function itemRowHtml(i, calc, bctx) {
  const cat = laborById(i.laborId);
  return `<details class="labor-quote-item cn-item"><summary><div><strong>${esc(i.name)}</strong><small>${qf(i.qty)} ${esc(i.unit)}${i.source ? ` · ${esc(i.source)}` : ''}</small></div><b>${money(i.direct)}</b></summary>
    <div class="cn-item-body"><div class="form-grid rf-grid-4"><label>Cantidad <span class="optional">(${esc(i.unit)})</span><input data-qty="${esc(i.id)}" inputmode="decimal" value="${esc(i.qty)}"></label>
      <label>Mano de obra por ${esc(i.laborUnit || cat?.unit || i.unit)}${cat ? ` <span class="optional">(catálogo: ${money(bctx.laborPrice(i))})</span>` : ''}<input data-labor-price="${esc(i.id)}" inputmode="decimal" value="${esc(i.laborUnitPrice ?? '')}" placeholder="${cat ? 'Precio del catálogo' : 'Tu precio'}"></label>
      <div class="cn-sub"><span>Mano de obra</span><b>${money(i.laborCost)}</b>${i.laborQty !== undefined && i.laborQty !== '' && num(i.laborQty) !== num(i.qty) ? `<small class="muted">${qf(i.laborQtyUsed)} ${esc(i.laborUnit || cat?.unit || '')}</small>` : ''}</div>
      <div class="cn-sub"><span>Materiales</span><b>${calc.laborOnly ? '—' : money(i.materialCost)}</b></div></div>
      ${cat ? `<small class="muted">Tarea del catálogo: ${esc(cat.name)} (${esc(cat.unit)}).</small>` : ''}
      ${i.mats.length ? `<table class="rf-table"><thead><tr><th>Material</th><th class="num">Cantidad</th><th class="num">Precio unitario</th><th class="num">Importe</th></tr></thead><tbody>${i.mats.map(m => `<tr><td>${esc(m.name)}</td><td class="num">${qf(m.qty)} ${esc(m.unit)}</td><td class="num"><input class="cn-price" data-mat-price="${esc(matKey(m))}" inputmode="decimal" value="${m.price ? esc(m.price) : ''}" placeholder="A cotizar"></td><td class="num">${m.price ? money(m.total) : ''}</td></tr>`).join('')}</tbody></table><small class="muted">El precio de un material vale para toda la obra.</small>` : ''}
      ${(i.notes || []).length ? `<p class="muted">${i.notes.map(esc).join(' ')}</p>` : ''}
      <div class="cooling-room-foot"><span></span><button type="button" class="text-button danger" data-remove-item="${esc(i.id)}">Quitar ítem</button></div></div></details>`;
}
function manualItem(root, done) {
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  overlay.innerHTML = `<form class="modal"><div class="modal-head"><div><p class="eyebrow">CONSTRUCCIÓN</p><h2>Ítem a mano</h2></div><button type="button" class="icon-button" data-close>✕</button></div>
    <div class="form-grid"><label>Rubro<select name="rubro">${RUBROS.map(r => `<option value="${r.id}">${esc(r.label)}</option>`).join('')}</select></label><label>Tarea del catálogo <span class="optional">(opcional)</span><select name="laborId"><option value="">Sin tarea del catálogo</option>${CONSTRUCTION_LABOR.map(x => `<option value="${x.id}">${esc(x.category)} · ${esc(x.name)} (${esc(x.unit)})</option>`).join('')}</select></label></div>
    <label>Descripción<input name="name" maxlength="140" required></label>
    <div class="form-grid"><label>Cantidad<input name="qty" inputmode="decimal" required></label><label>Unidad<input name="unit" maxlength="12" value="m²"></label></div>
    <div class="modal-actions"><button type="button" class="secondary" data-close>Cancelar</button><button class="primary" type="submit">Agregar</button></div></form>`;
  root.append(overlay);
  overlay.querySelectorAll('[data-close]').forEach(b => b.onclick = () => overlay.remove());
  const f = overlay.querySelector('form');
  f.laborId.onchange = () => { const it = laborById(f.laborId.value); if (it) { if (!f.name.value) f.name.value = it.name; f.unit.value = it.unit; const r = RUBROS.find(x => x.label === it.category); if (r) f.rubro.value = r.id; } };
  f.onsubmit = ev => { ev.preventDefault(); const v = Object.fromEntries(new FormData(f)); overlay.remove(); done({ id: crypto.randomUUID(), rubro: v.rubro, name: v.name.trim(), unit: v.unit.trim() || 'u', qty: num(v.qty), laborId: v.laborId || '', materials: [], source: 'Cargado a mano' }); };
}
function linkQuote(root, quotes, work, done) {
  const linked = new Set((work.items || []).filter(i => i.type === 'link').map(i => i.quoteId));
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  overlay.innerHTML = `<form class="modal"><div class="modal-head"><div><p class="eyebrow">CONSTRUCCIÓN</p><h2>Vincular presupuesto de otro oficio</h2></div><button type="button" class="icon-button" data-close>✕</button></div>
    <p class="muted">El presupuesto sigue siendo de su oficio. La obra solo toma su total, que se actualiza si lo cambiás allá.</p>
    <label>Presupuesto<select name="quoteId">${quotes.filter(q => !linked.has(q.id)).map(q => `<option value="${esc(q.id)}">${esc(tradeLabel(q.tradeId || 'electricity'))} · N.º ${esc(q.number || '')} · ${esc(q.title || '')} · ${money(quotePricing(q).final)}</option>`).join('')}</select></label>
    <label>Rubro<select name="rubro">${RUBROS.map(r => `<option value="${r.id}" ${r.id === 'install' ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select></label>
    <div class="modal-actions"><button type="button" class="secondary" data-close>Cancelar</button><button class="primary" type="submit">Vincular</button></div></form>`;
  root.append(overlay);
  overlay.querySelectorAll('[data-close]').forEach(b => b.onclick = () => overlay.remove());
  overlay.querySelector('form').onsubmit = ev => { ev.preventDefault(); const v = Object.fromEntries(new FormData(ev.target)); overlay.remove(); if (v.quoteId) done({ id: crypto.randomUUID(), type: 'link', quoteId: v.quoteId, rubro: v.rubro }); };
}

/* ─────────── Documentos de la obra ─────────── */
export const workHeaderHtml = (work, ctx) => `<div class="grid">${row('Obra', workLabel(work))}${row('Cliente', clientName(ctx.clients.find(c => c.id === work.clientId)))}${row('Inmueble', (() => { const p = ctx.properties.find(x => x.id === work.propertyId); return p ? [p.name, p.address].filter(Boolean).join(' · ') : ''; })())}${row('Tipo de obra', work.workType)}${row('Sistema constructivo', work.system)}${row('Superficie cubierta', num(work.area) ? `${qf(work.area)} m²` : '')}${row('Profesional responsable', [work.professional, work.professionalReg ? `mat. ${work.professionalReg}` : ''].filter(Boolean).join(' · '))}${row('Expediente', work.permit)}</div>`;
export const legendHtml = () => `<p class="note">${esc(NOT_STRUCTURAL)}</p>`;
const printShell = (snap, subtitle, title, body) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${documentSharedStyles()}${printStyles()}.num{text-align:right;white-space:nowrap}</style></head><body>${documentBrandMarkup(snap, subtitle)}<h1>${esc(title)}</h1>${body}${documentFooterMarkup(snap)}</body></html>`;
export { printShell };
export async function printBudget(work, calc, ctx) {
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, 'construction-budget');
  const html = printShell(snap, 'Construcción · Presupuesto de obra', `Presupuesto de obra${calc.laborOnly ? ' (mano de obra)' : ''}`, `<p class="muted">Fecha: ${esc(fmtDate(today()))}</p>${workHeaderHtml(work, ctx)}${budgetHtml(work, calc)}${legendHtml()}<div class="signs"><div>Firma del técnico<br><small>${esc(ctx.identity.name || '')}</small></div><div>Conformidad del cliente</div></div>`);
  renderDocumentPrint(w, html, { documentType: 'construction-budget', title: `Presupuesto de obra · ${workLabel(work)}`, identitySnapshot: snap, sourceRecordId: work.id, sourceStore: STORE, jobId: work.jobId || null, clientId: work.clientId || null, propertyId: work.propertyId || null });
}
export async function printMaterials(work, mats, ctx, prices) {
  const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
  const snap = captureDocumentSnapshot(ctx.identity, 'construction-materials');
  const html = printShell(snap, 'Construcción · Lista de materiales', 'Lista de materiales de la obra', `${workHeaderHtml(work, ctx)}<h2>Materiales</h2>${materialsHtml(mats, { prices })}<p class="note">Cantidades del cómputo; bolsas y unidades redondeadas hacia arriba. Las dosificaciones de revoques y contrapisos son reglas de práctica.</p>`);
  renderDocumentPrint(w, html, { documentType: 'construction-materials', title: `Materiales · ${workLabel(work)}`, identitySnapshot: snap, sourceRecordId: work.id, sourceStore: STORE, clientId: work.clientId || null, propertyId: work.propertyId || null });
}
export async function deleteWork(work) { return moveToTrash('construction', work.id, `la obra «${workLabel(work)}»`); }
