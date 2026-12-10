// Cambio 145 (v0.6.28): pantalla «Códigos de error por marca» de Refrigeración.
// Muestra la biblioteca verificada (refrigeration-error-codes-data.js) con sus fuentes, y permite que el técnico cargue
// sus propios códigos desde el manual del equipo («Mis códigos»), guardados en `refrigeration_records` con kind 'error-code'
// (se sincronizan, van al respaldo y a la papelera como el resto de Refrigeración).
import { all, put } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { esc, STORE } from './refrigeration-shared.js';
import { ERROR_CODE_BRANDS, BRANDS_PENDING, TRUST_LEVELS, ERROR_CODES_CHECKED, findBrand, findPendingBrand, searchCodes } from './refrigeration-error-codes-data.js';

export { findBrand };
const OWN = 'own';
const norm = v => String(v || '').trim().toLocaleLowerCase('es');

/** Abre la biblioteca. `brand` es lo escrito en la ficha del equipo: si es una marca verificada, abre directo en ella. */
export async function renderErrorCodes(root, back = () => {}, { brand = '' } = {}) {
  const verified = findBrand(brand), pending = verified ? null : findPendingBrand(brand);
  let current = verified ? verified.id : (brand ? OWN : ERROR_CODE_BRANDS[0].id);
  let ownBrand = verified ? '' : (pending?.name || String(brand || '').trim());
  let own = (await all(STORE)).filter(r => r.kind === 'error-code');

  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">REFRIGERACIÓN · CONSULTA</p><h1>Códigos de error por marca</h1><p class="muted">Cada marca muestra de dónde salen los códigos y qué tan confiables son. Revisado en ${esc(ERROR_CODES_CHECKED)}.</p></div><button class="secondary" id="back-error-codes">← Volver</button></div>
  <section class="panel rf-codes-warning"><strong>Importante:</strong> los códigos pueden cambiar según el modelo y el año del equipo. Usalos como guía rápida: <b>siempre manda el manual de service del modelo</b>. Antes de cambiar una placa o un compresor, verificá con el instrumento.</section>
  <section class="panel">
    <div class="rf-brand-chips" role="tablist">${ERROR_CODE_BRANDS.map(b => `<button type="button" class="rf-chip rf-chip-${b.trust}" data-brand="${b.id}" title="${esc(TRUST_LEVELS[b.trust].label)}">${esc(b.name)}</button>`).join('')}<button type="button" class="rf-chip" data-brand="${OWN}">Otra marca · mis códigos</button></div>
    <p class="rf-trust-legend">${Object.entries(TRUST_LEVELS).map(([k, t]) => `<span><i class="rf-dot rf-dot-${k}"></i><b>${esc(t.label)}:</b> ${esc(t.hint)}</span>`).join('')}</p>
    <div class="list-toolbar"><input id="error-code-search" type="search" placeholder="Buscar código (ej. E1, CH05, U4) o palabra (ej. sensor, comunicación)…"><span class="count-label" id="error-code-count"></span></div>
    <div id="error-code-body"></div>
  </section>
  <section class="panel"><h2>Marcas que todavía no están</h2><p class="muted">No encontramos una tabla de códigos que se pueda verificar. Si tenés el manual, cargá los códigos en «Otra marca · mis códigos» y quedan guardados en tu cuenta.</p>
    <ul class="rf-pending">${BRANDS_PENDING.map(b => `<li><b>${esc(b.name)}:</b> ${esc(b.why)}</li>`).join('')}</ul></section>`;
  root.querySelector('#back-error-codes').onclick = back;
  const body = root.querySelector('#error-code-body'), search = root.querySelector('#error-code-search'), count = root.querySelector('#error-code-count');

  const codeTable = (codes, { owned = false } = {}) => codes.length ? `<table class="rf-table rf-codes"><tbody>${codes.map(c => `<tr class="${c.level === 'aviso' ? 'rf-code-info' : ''}"><td class="rf-code">${esc(c.code)}</td><td>${esc(c.meaning)}${c.level === 'aviso' ? ' <span class="rf-code-tag">aviso, no es falla</span>' : ''}${owned && c.source ? `<br><small class="muted">Fuente: ${esc(c.source)}</small>` : ''}</td>${owned ? `<td class="num"><button type="button" class="text-button" data-own-edit="${esc(c.id)}">Editar</button> <button type="button" class="text-button danger" data-own-delete="${esc(c.id)}">Quitar</button></td>` : ''}</tr>`).join('')}</tbody></table>` : '<div class="empty"><strong>No hay códigos que coincidan</strong><p>Probá con otra búsqueda o revisá el manual del equipo.</p></div>';

  const ownFormHtml = (rec = {}) => `<form class="rf-own-form" id="own-code-form"><div class="form-grid rf-grid-4">
      <label>Marca<input name="brand" required maxlength="40" list="rf-own-brands" value="${esc(rec.brand || ownBrand)}" placeholder="Ej. BGH"></label>
      <label>Código<input name="code" required maxlength="30" value="${esc(rec.code || '')}" placeholder="Ej. E1"></label>
      <label>De dónde lo sacaste <span class="optional">(opcional)</span><input name="source" maxlength="120" value="${esc(rec.source || '')}" placeholder="Ej. Manual de service modelo …"></label></div>
      <label>Qué significa<textarea name="meaning" required rows="2" maxlength="400">${esc(rec.meaning || '')}</textarea></label>
      <datalist id="rf-own-brands">${[...new Set([...BRANDS_PENDING.map(b => b.name), ...own.map(r => r.brand)])].filter(Boolean).map(b => `<option value="${esc(b)}">`).join('')}</datalist>
      <div class="modal-actions">${rec.id ? '<button type="button" class="secondary" id="own-cancel">Cancelar</button>' : ''}<button class="primary" type="submit">${rec.id ? 'Guardar cambios' : '＋ Agregar código'}</button></div></form>`;

  const bindOwn = () => {
    const form = body.querySelector('#own-code-form');
    const brandFilter = body.querySelector('#own-brand-filter');
    if (brandFilter) brandFilter.onchange = () => { ownBrand = brandFilter.value; draw(); };
    if (form) form.onsubmit = async ev => {
      ev.preventDefault(); const f = Object.fromEntries(new FormData(form)); const now = new Date().toISOString();
      const prev = own.find(r => r.id === form.dataset.editing);
      const saved = { ...(prev || {}), id: prev?.id || crypto.randomUUID(), kind: 'error-code', tradeId: 'refrigeration', brand: f.brand.trim(), code: f.code.trim(), meaning: f.meaning.trim(), source: (f.source || '').trim(), createdAt: prev?.createdAt || now, updatedAt: now };
      await put(STORE, saved); own = [...own.filter(r => r.id !== saved.id), saved]; ownBrand = saved.brand; draw();
    };
    body.querySelector('#own-cancel')?.addEventListener('click', draw);
    body.querySelectorAll('[data-own-edit]').forEach(b => b.onclick = () => {
      const rec = own.find(r => r.id === b.dataset.ownEdit); if (!rec) return;
      body.querySelector('#own-form-host').innerHTML = ownFormHtml(rec); body.querySelector('#own-code-form').dataset.editing = rec.id; bindOwn();
      body.querySelector('#own-code-form [name=code]').focus();
    });
    body.querySelectorAll('[data-own-delete]').forEach(b => b.onclick = async () => {
      const rec = own.find(r => r.id === b.dataset.ownDelete);
      if (rec && await moveToTrash('refrigeration', rec.id, `el código ${rec.code} de ${rec.brand}`)) { own = own.filter(r => r.id !== rec.id); draw(); }
    });
  };

  const draw = () => {
    root.querySelectorAll('[data-brand]').forEach(b => b.classList.toggle('active', b.dataset.brand === current));
    const q = search.value;
    if (current === OWN) {
      const brands = [...new Set(own.map(r => r.brand))].sort((a, b) => a.localeCompare(b, 'es'));
      const mine = own.filter(r => !ownBrand || norm(r.brand) === norm(ownBrand)).sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true }));
      const list = searchCodes(mine.map(r => ({ ...r, level: 'falla' })), q);
      const why = findPendingBrand(ownBrand);
      count.textContent = `${list.length} ${list.length === 1 ? 'código' : 'códigos'}`;
      body.innerHTML = `${why ? `<p class="rf-verdict">${esc(why.name)}: ${esc(why.why)}</p>` : ''}
        <p class="muted">Códigos que cargás vos desde el manual del equipo. Quedan guardados en tu cuenta y se ven en todos tus dispositivos.</p>
        ${brands.length ? `<label class="rf-own-filter">Marca<select id="own-brand-filter"><option value="">Todas</option>${[...new Set([...brands, ownBrand].filter(Boolean))].map(b => `<option ${norm(b) === norm(ownBrand) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>` : ''}
        ${mine.length ? codeTable(list, { owned: true }) : '<div class="empty"><strong>Todavía no cargaste códigos' + (ownBrand ? ` de ${esc(ownBrand)}` : '') + '</strong><p>Usá el formulario de abajo.</p></div>'}
        <h3>Agregar un código</h3><div id="own-form-host">${ownFormHtml()}</div>`;
      bindOwn(); return;
    }
    const b = ERROR_CODE_BRANDS.find(x => x.id === current);
    const mineHere = own.filter(r => norm(r.brand) === norm(b.name)).map(r => ({ ...r, level: 'falla' }));
    const list = searchCodes(b.codes, q), extra = searchCodes(mineHere, q);
    count.textContent = `${list.length + extra.length} ${list.length + extra.length === 1 ? 'código' : 'códigos'}`;
    const trust = TRUST_LEVELS[b.trust];
    body.innerHTML = `<p class="rf-trust-line"><span class="rf-trust rf-trust-${b.trust}">${esc(trust.label)}</span>${b.models ? ` <span class="muted">Modelos: ${esc(b.models)}</span>` : ''}</p>
      <p class="rf-codes-note">${esc(b.note)}</p>${codeTable(list)}
      ${mineHere.length ? `<h3>Mis códigos de ${esc(b.name)}</h3>${extra.length ? codeTable(extra, { owned: true }) : '<p class="muted">Ninguno coincide con la búsqueda.</p>'}` : ''}
      <details class="rf-sources" ${b.trust === 'oficial' ? '' : 'open'}><summary>Fuentes (${b.sources.length})</summary><ul>${b.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a></li>`).join('')}</ul></details>
      <p class="muted">¿Falta un código de ${esc(b.name)}? Cargalo desde el manual en «Otra marca · mis códigos» con la marca ${esc(b.name)} y aparece acá abajo.</p>`;
    bindOwn();
  };
  root.querySelectorAll('[data-brand]').forEach(btn => btn.onclick = () => { current = btn.dataset.brand; draw(); });
  search.addEventListener('input', draw);
  draw();
}
