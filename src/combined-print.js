// Cambio 158 (v0.6.31): «Imprimir conjunto». Pedido de Juan: los oficios siguen separados por dentro (a un corralón no
// se le lleva un presupuesto de aire), pero una constructora tiene que poder juntar presupuestos, materiales e informes
// de varios oficios del mismo cliente o inmueble en un solo documento, cada uno en su sección con el nombre de su oficio.
// Este módulo SOLO LEE: no copia, no mezcla ni modifica registros de ningún oficio.
import { all } from './db.js';
import { openDocumentPrintWindow, renderDocumentPrint, captureDocumentSnapshot, documentBrandMarkup, documentFooterMarkup, documentSharedStyles, signatureBlockMarkup } from './document-engine.js';
import { esc, fmtDate, printStyles, clientName, loadContext, row } from './refrigeration-shared.js';
import { quotePricing } from './labor-pricing.js';
import { tradeLabel } from './workspaces.js';
import { computeBudget, budgetHtml, materialsHtml, workMaterials, money } from './construction-budget.js';
import { mergeMaterials } from './construction-calc.js';

const trade = r => tradeLabel(r?.tradeId || 'electricity');
const qf = n => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(Number(n) || 0);
const matches = (r, f) => (!f.clientId || r.clientId === f.clientId) && (!f.propertyId || r.propertyId === f.propertyId);

/** Lo que se puede juntar para un cliente o inmueble, de todos los oficios. */
export async function combinableRecords(filter = {}) {
  const [quotes, lists, works, archives] = await Promise.all([all('labor_quotes'), all('material_lists'), all('construction_records'), all('document_archives')]);
  const f = r => (filter.clientId || filter.propertyId) && matches(r, filter);
  return {
    quotes: quotes.filter(f).sort((a, b) => trade(a).localeCompare(trade(b), 'es') || String(a.number || '').localeCompare(String(b.number || ''))),
    works: works.filter(r => r.kind === 'work' && f(r)),
    lists: lists.filter(r => f(r) && (r.items || []).length),
    archives: archives.filter(r => f(r) && typeof r.html === 'string' && !['quote', 'material-list', 'construction-budget', 'construction-materials', 'combined'].includes(r.documentType)).sort((a, b) => (b.emittedAt || '').localeCompare(a.emittedAt || ''))
  };
}

export async function openCombinedPrint(root, { clientId = '', propertyId = '', workId = '' } = {}) {
  const ctx = await loadContext('construction');
  const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
  overlay.innerHTML = `<form class="modal cn-modal" id="combined-form"><div class="modal-head"><div><p class="eyebrow">TODOS LOS OFICIOS</p><h2>Imprimir conjunto</h2></div><button type="button" class="icon-button" data-close>✕</button></div>
    <p class="muted">Elegí qué juntar en un solo documento. Cada oficio sigue teniendo lo suyo por separado: esto solo arma la impresión.</p>
    <div class="form-grid"><label>Cliente<select name="clientId"><option value="">Elegir cliente…</option>${ctx.clients.map(c => `<option value="${esc(c.id)}" ${c.id === clientId ? 'selected' : ''}>${esc(clientName(c))}</option>`).join('')}</select></label><label>Inmueble<select name="propertyId"></select></label></div>
    <div id="combined-items"></div>
    <fieldset class="cn-fieldset"><legend>Materiales</legend><label class="cn-check"><input type="radio" name="matMode" value="split" checked> Cada listado por separado, con su oficio (para pedir en cada proveedor)</label><label class="cn-check"><input type="radio" name="matMode" value="merged"> Una sola lista sumando todos los oficios</label></fieldset>
    <div class="modal-actions"><button type="button" class="secondary" data-close>Cancelar</button><button class="primary" type="submit">Imprimir</button></div></form>`;
  root.append(overlay);
  overlay.querySelectorAll('[data-close]').forEach(b => b.onclick = () => overlay.remove());
  const form = overlay.querySelector('form'), host = overlay.querySelector('#combined-items');
  let data = { quotes: [], works: [], lists: [], archives: [] };
  const fillProps = () => { form.propertyId.innerHTML = `<option value="">Todos sus inmuebles</option>${ctx.properties.filter(p => p.clientId === form.clientId.value).map(p => `<option value="${esc(p.id)}" ${p.id === propertyId ? 'selected' : ''}>${esc(p.name || p.address || 'Inmueble')}</option>`).join('')}`; };
  const group = (title, key, rows, label) => rows.length ? `<h3>${title}</h3>${rows.map(r => `<label class="cn-check"><input type="checkbox" name="${key}" value="${esc(r.id)}" ${key !== 'archives' && (key !== 'works' || !workId || r.id === workId) ? 'checked' : ''}> ${label(r)}</label>`).join('')}` : '';
  const load = async () => {
    data = await combinableRecords({ clientId: form.clientId.value, propertyId: form.propertyId.value });
    host.innerHTML = form.clientId.value ? (group('Presupuestos', 'quotes', data.quotes, q => `<b>${esc(trade(q))}</b> · N.º ${esc(q.number || '')} · ${esc(q.title || '')} · ${money(quotePricing(q).final)}`)
      + group('Obras de construcción (presupuesto por rubros)', 'works', data.works, w => `<b>Construcción</b> · ${esc(w.title || 'Obra')}`)
      + group('Listados de materiales', 'lists', data.lists, l => `<b>${esc(trade(l))}</b> · ${esc(l.title || 'Listado')} · ${(l.items || []).length} artículos`)
      + group('Informes y documentos emitidos', 'archives', data.archives, a => `${esc(a.title || 'Documento')} · ${esc(fmtDate(a.emittedAt))}`)) || '<p class="muted">Este cliente todavía no tiene presupuestos, listados ni documentos emitidos.</p>' : '<p class="muted">Elegí un cliente.</p>';
  };
  form.clientId.onchange = () => { propertyId = ''; fillProps(); load(); };
  form.propertyId.onchange = load;
  fillProps(); await load();
  form.onsubmit = async ev => {
    ev.preventDefault();
    const picked = k => new Set(new FormData(form).getAll(k));
    const sel = { quotes: data.quotes.filter(x => picked('quotes').has(x.id)), works: data.works.filter(x => picked('works').has(x.id)), lists: data.lists.filter(x => picked('lists').has(x.id)), archives: data.archives.filter(x => picked('archives').has(x.id)) };
    if (!Object.values(sel).some(a => a.length)) return alert('Elegí al menos un documento.');
    const w = openDocumentPrintWindow(); if (!w) return alert('Permití las ventanas emergentes para imprimir.');
    const html = await combinedHtml(sel, { ctx, clientId: form.clientId.value, propertyId: form.propertyId.value, merged: new FormData(form).get('matMode') === 'merged' });
    overlay.remove();
    renderDocumentPrint(w, html.html, { documentType: 'combined', title: html.title, identitySnapshot: html.snap, clientId: form.clientId.value || null, propertyId: form.propertyId.value || null });
  };
}

function quoteHtml(q) {
  const p = quotePricing(q);
  return `<table><thead><tr><th>Concepto</th><th class="num">Cantidad</th><th class="num">Precio unitario</th><th class="num">Importe</th></tr></thead><tbody>${(q.items || []).map(i => `<tr><td>${esc(i.name)}<br><small class="muted">${i.type === 'material' ? 'Material' : 'Mano de obra'}</small></td><td class="num">${qf(i.quantity)} ${esc(i.unit || '')}</td><td class="num">${Number(i.unitPrice) > 0 ? money(i.unitPrice) : 'A cotizar'}</td><td class="num">${Number(i.unitPrice) > 0 ? money(Number(i.quantity) * Number(i.unitPrice)) : ''}</td></tr>`).join('')}</tbody></table>
  <div class="grid">${row('Subtotal', money(p.subtotal))}${p.discount ? row('Descuento', money(p.discount)) : ''}${p.tax ? row(`Impuestos (${qf(p.taxRate)} %)`, money(p.tax)) : ''}${row('Total', money(p.final))}</div>${q.notes ? `<p class="muted">${esc(q.notes)}</p>` : ''}`;
}
const bodyOf = html => { const b = String(html).match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || ''; return b.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<div class="sigestec-document-brand">[\s\S]*?<\/div><\/div>/, '').replace(/<footer class="sigestec-document-footer">[\s\S]*?<\/footer>/g, ''); };
const stylesOf = html => [...String(html).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]);

/** Arma el documento conjunto. Devuelve { html, title, snap }. */
export async function combinedHtml(sel, { ctx, clientId, propertyId, merged }) {
  const snap = captureDocumentSnapshot(ctx.identity, 'combined');
  const client = ctx.clients.find(c => c.id === clientId), prop = ctx.properties.find(p => p.id === propertyId);
  const title = `Documentación conjunta · ${clientName(client)}${prop ? ` · ${prop.name || prop.address || ''}` : ''}`;
  const sections = [];
  // Presupuestos, agrupados por oficio
  const quoteTrades = [...new Set(sel.quotes.map(trade))];
  for (const t of quoteTrades) for (const q of sel.quotes.filter(x => trade(x) === t)) sections.push(`<section class="cp-section"><h2>${esc(t)} · Presupuesto N.º ${esc(q.number || '')}</h2><p class="muted">${esc(q.title || '')}${q.date ? ` · ${esc(fmtDate(q.date))}` : ''}</p>${quoteHtml(q)}</section>`);
  // Obras de construcción
  if (sel.works.length) {
    const { budgetContext } = await import('./construction-works.js');
    for (const wk of sel.works) { const calc = computeBudget(wk, await budgetContext(wk)); sections.push(`<section class="cp-section"><h2>Construcción · Presupuesto de obra «${esc(wk.title || 'Obra')}»</h2>${budgetHtml(wk, calc, { detail: false })}</section>`); }
  }
  // Materiales
  const listRows = [...sel.lists.map(l => ({ t: trade(l), title: l.title || 'Listado', items: (l.items || []).map(i => ({ name: i.name, unit: i.unit, qty: Number(i.quantity) || 0 })) })), ...sel.works.map(wk => ({ t: 'Construcción', title: `Materiales de la obra «${wk.title || 'Obra'}»`, items: workMaterials(wk) }))];
  if (listRows.length) {
    if (merged) {
      const all = mergeMaterials(listRows.flatMap(l => l.items.map(i => ({ ...i, tradeName: l.t }))));
      sections.push(`<section class="cp-section"><h2>Materiales de todos los oficios</h2><p class="muted">Suma de: ${listRows.map(l => `${esc(l.t)} (${esc(l.title)})`).join(', ')}.</p>${materialsHtml(all)}</section>`);
    } else for (const l of listRows) sections.push(`<section class="cp-section"><h2>${esc(l.t)} · ${esc(l.title)}</h2>${materialsHtml(l.items)}</section>`);
  }
  // Informes ya emitidos, tal como se emitieron
  const extraStyles = [...new Set(sel.archives.flatMap(a => stylesOf(a.html)))].join('\n');
  for (const a of sel.archives) sections.push(`<section class="cp-section cp-archive"><h2>${esc(a.title || 'Documento')}</h2><p class="muted">Emitido el ${esc(fmtDate(a.emittedAt))}</p>${bodyOf(a.html)}</section>`);
  const totalQuotes = sel.quotes.reduce((s, q) => s + quotePricing(q).final, 0);
  const summary = sel.quotes.length > 1 || (sel.quotes.length && sel.works.length) ? `<h2>Resumen por oficio</h2><table><tbody>${quoteTrades.map(t => `<tr><td>${esc(t)}</td><td class="num">${money(sel.quotes.filter(q => trade(q) === t).reduce((s, q) => s + quotePricing(q).final, 0))}</td></tr>`).join('')}${sel.works.length ? '<tr><td colspan="2" class="muted">Las obras de construcción muestran su total en su sección.</td></tr>' : ''}<tr><td><b>Total de presupuestos</b></td><td class="num"><b>${money(totalQuotes)}</b></td></tr></tbody></table>` : '';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${extraStyles}\n${documentSharedStyles()}${printStyles()}.num{text-align:right;white-space:nowrap}.cp-section{break-before:page;page-break-before:always}.cp-section:first-of-type{break-before:auto;page-break-before:auto}</style></head><body>${documentBrandMarkup(snap, 'Documentación de varios oficios')}
    <h1>Documentación conjunta</h1><div class="grid">${row('Cliente', clientName(client))}${row('Inmueble', prop ? [prop.name, prop.address].filter(Boolean).join(' · ') : 'Todos')}${row('Fecha', fmtDate(new Date().toISOString()))}</div>${summary}
    ${sections.join('')}${signatureBlockMarkup()}${documentFooterMarkup(snap)}</body></html>`;
  return { html, title, snap };
}
