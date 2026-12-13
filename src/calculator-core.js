// Cambio 176 (v0.6.38): base común de la Calculadora por oficio.
// Pantalla de cada cálculo (calcScreen), modo clase, modo proyector, historial sincronizado, favoritos y Compartir.
// No importa la pantalla índice (calculator.js) para no armar ciclos: cada cálculo recibe su «volver».
import { all, get, put, remove, transact, reqp } from './db.js';
import { captureDocumentSnapshot, documentBrandMarkup, documentSharedStyles, documentFooterMarkup, openDocumentPrintWindow, renderDocumentPrint } from './document-engine.js';

export const esc = (v = '') => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nf = (v, d = 2) => new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(Number(v) || 0);
export const opt = (value, label, sel) => `<option value="${esc(value)}"${String(value) === String(sel) ? ' selected' : ''}>${esc(label)}</option>`;
export const normText = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es');

/* ─── Modo clase (el mismo interruptor que tenía la Calculadora eléctrica del Cambio 174) ─── */
const CLASS_KEY = 'sigestec-calculadora-modo-clase';
export const classMode = () => { try { return localStorage.getItem(CLASS_KEY) === '1'; } catch { return false; } };
export const setClassMode = on => { try { localStorage.setItem(CLASS_KEY, on ? '1' : '0'); } catch { /* sin almacenamiento */ } };
export const classToggle = () => `<label class="ec-class-toggle"><input type="checkbox" id="ec-class" ${classMode() ? 'checked' : ''}> Modo clase: mostrar fórmulas y paso a paso</label>`;
export const stepsHtml = steps => `<section class="ec-steps"><h3>Paso a paso</h3><ol>${(steps || []).map(s => `<li><b>${esc(s.title)}</b><div class="ec-formula">${esc(s.formula)}</div><div>${esc(s.values)}</div>${s.ref ? `<small class="muted">${esc(s.ref)}</small>` : ''}</li>`).join('')}</ol></section>`;

/* ─── Modo proyector: letra grande y alto contraste para mostrar en clase ─── */
export const projectorOn = () => document.body.classList.contains('calc-projector');
export function setProjector(on) {
  document.body.classList.toggle('calc-projector', !!on);
  try {
    if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  } catch { /* el navegador no deja pantalla completa: igual queda la letra grande */ }
}
export const projectorButton = () => `<button type="button" class="secondary calc-projector-btn" data-projector aria-pressed="${projectorOn()}">${projectorOn() ? '✕ Salir del modo proyector' : '⛶ Modo proyector'}</button>`;
export function wireProjector(scope) {
  scope.querySelectorAll('[data-projector]').forEach(b => b.onclick = () => {
    setProjector(!projectorOn());
    scope.querySelectorAll('[data-projector]').forEach(x => { x.setAttribute('aria-pressed', String(projectorOn())); x.textContent = projectorOn() ? '✕ Salir del modo proyector' : '⛶ Modo proyector'; });
  });
}

/* ─── Historial (store calc_history, viaja con la sincronización) ─── */
export const HISTORY_STORE = 'calc_history';
export const HISTORY_MAX = 30;   // por oficio
export async function listHistory(tradeId) {
  const rows = await all(HISTORY_STORE).catch(() => []);
  return rows.filter(r => r.tradeId === tradeId).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
export async function saveHistory(entry) {
  return transact([HISTORY_STORE], 'readwrite', async stores => {
    stores[HISTORY_STORE].put(entry);
    const rows = (await reqp(stores[HISTORY_STORE].getAll())).filter(r => r.tradeId === entry.tradeId && r.id !== entry.id)
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    rows.slice(HISTORY_MAX - 1).forEach(r => stores[HISTORY_STORE].delete(r.id));
    return entry;
  });
}
export const deleteHistory = id => remove(HISTORY_STORE, id);
export async function clearHistory(tradeId) {
  const rows = await listHistory(tradeId);
  if (!rows.length) return;
  await transact([HISTORY_STORE], 'readwrite', stores => { rows.forEach(r => stores[HISTORY_STORE].delete(r.id)); });
}

/* ─── Favoritos (settings «calc-favorites», viaja con la sincronización) ─── */
const FAV_KEY = 'calc-favorites';
export async function getFavorites(tradeId) { const rec = await get('settings', FAV_KEY).catch(() => null); return Array.isArray(rec?.value?.[tradeId]) ? rec.value[tradeId] : []; }
export async function toggleFavorite(tradeId, calcId) {
  const rec = await get('settings', FAV_KEY).catch(() => null); const value = { ...(rec?.value || {}) };
  const list = new Set(Array.isArray(value[tradeId]) ? value[tradeId] : []);
  if (list.has(calcId)) list.delete(calcId); else list.add(calcId);
  value[tradeId] = [...list]; await put('settings', { key: FAV_KEY, value });
  return list.has(calcId);
}

/* ─── Lectura y carga de formularios ─── */
export function readForm(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') out[el.name] = el.value;
  }
  return out;
}
export function fillForm(form, values = {}) {
  Object.entries(values || {}).forEach(([name, value]) => {
    const el = form.elements[name]; if (!el || typeof value === 'object') return;
    if (el instanceof RadioNodeList || el.length > 1 && !el.tagName) { [...el].forEach(x => { if (x.type === 'radio') x.checked = x.value === String(value); else x.value = value; }); return; }
    if (el.type === 'checkbox') el.checked = value === true || value === 'on' || value === 'true';
    else el.value = value;
  });
}
// Los datos visibles del formulario, con su rótulo y el texto de la opción elegida (para Compartir y el PDF).
export function visibleData(form) {
  const rows = [];
  form.querySelectorAll('.ec-mode').forEach(g => { if (g.closest('[hidden]')) return; const c = g.querySelector('input:checked'); if (c) rows.push([g.getAttribute('aria-label') || 'Opción', c.closest('label').textContent.trim()]); });
  form.querySelectorAll('label').forEach(l => {
    if (l.closest('[hidden]') || l.closest('.ec-mode') || l.closest('.calc-toolbar, .calc-adopt, .calc-search') || l.hidden) return;
    const c = l.querySelector('input:not([type=radio]),select'); if (!c) return;
    const label = (l.firstChild?.nodeType === 3 ? l.firstChild.textContent : (l.querySelector('span')?.textContent || l.textContent)).trim();
    let value;
    if (c.type === 'checkbox') { if (!c.checked) return; rows.push([l.textContent.trim(), 'sí']); return; }
    if (c.tagName === 'SELECT') value = c.selectedOptions[0]?.textContent || '';
    else value = c.value || '';
    if (value === '') return;
    rows.push([label, value]);
  });
  return rows;
}
// Lo que muestra el resultado, en texto plano: el veredicto y los indicadores.
export function resultText(out) {
  if (!out) return { headline: '', lines: [] };
  const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
  const verdicts = [...out.querySelectorAll('.rf-verdict, .rf-total')].map(v => clean(v.textContent)).filter(Boolean);
  // Herramientas que solo muestran una tabla (Cambio 178): las primeras filas sirven de resumen.
  const cnk = [...out.querySelectorAll('.cn-kpis > div')].map(d => `${clean(d.querySelector('span')?.textContent)}: ${clean(d.querySelector('b, strong')?.textContent)}`);
  if (!verdicts.length && cnk.length) {
    const rows = [...out.querySelectorAll('table tbody tr')].slice(0, 6).map(tr => [...tr.cells].map(c => clean(c.textContent)).filter(Boolean).join(': '));
    return { headline: cnk.slice(0, 2).join(' · '), lines: [...cnk.slice(2), ...rows] };
  }
  if (!verdicts.length) {
    const rows = [...out.querySelectorAll('table:not(.rf-pt) tbody tr')].slice(0, 8).map(tr => [...tr.cells].map(c => clean(c.textContent)).filter(Boolean).join(' · ')).filter(Boolean);
    return { headline: rows[0] || '', lines: rows.slice(1) };
  }
  const kpis = [...out.querySelectorAll('.ec-kpis > div')].map(d => `${d.querySelector('span')?.textContent.trim()}: ${d.querySelector('strong')?.textContent.trim()}${d.querySelector('small')?.textContent ? ` (${d.querySelector('small').textContent.trim()})` : ''}`);
  return { headline: verdicts[0] || '', lines: [...verdicts.slice(1), ...kpis] };
}

/* ─── Pantalla de un cálculo ─── */
// opts: { tradeId, calcId, title, intro, body, help, prefill, historyId, backLabel }
// Devuelve { form, out, toggle, report(steps, extra) }. Cada cálculo dibuja su resultado en `out` y llama a report().
export function calcScreen(root, back, opts) {
  const { tradeId, calcId, title, intro, body, help = '', backLabel = 'Calculadora' } = opts;
  root.innerHTML = `<div class="calc-screen" data-calc-trade="${esc(tradeId)}" data-calc-id="${esc(calcId)}">
    <div class="page-heading"><div><p class="eyebrow">CALCULADORA · ${esc(opts.tradeLabel || '')}</p><h1>${esc(title)}</h1><p class="muted">${esc(intro)}</p></div><button class="secondary" id="back-calc">← ${esc(backLabel)}</button></div>
    <section class="panel"><div class="calc-toolbar">${classToggle()}${projectorButton()}</div><form id="ec-form" class="rf-tool ec-form" autocomplete="off" onsubmit="return false">${body}</form><div id="ec-result" class="rf-tool-result" aria-live="polite"></div>
      <div class="calc-actions" id="calc-actions" hidden><button type="button" class="secondary" id="calc-share">Compartir</button><button type="button" class="secondary" id="calc-pdf">PDF con el paso a paso</button><span class="calc-saved muted" id="calc-saved" role="status"></span></div>
      <div class="calc-share-panel" id="calc-share-panel" hidden></div></section>
    ${help ? `<section class="panel"><h2>Cómo usarla</h2>${help}</section>` : ''}</div>`;
  const form = root.querySelector('#ec-form'), out = root.querySelector('#ec-result'), toggle = root.querySelector('#ec-class');
  if (opts.prefill) fillForm(form, opts.prefill);
  wireProjector(root);
  let current = null, timer = null, lastSaved = '', historyId = opts.historyId || null, createdAt = opts.historyCreatedAt || null;
  const flush = async () => {
    clearTimeout(timer); timer = null;
    if (opts.noHistory || !current || !current.headline) return;
    const key = JSON.stringify(current.input);
    if (key === lastSaved) return;
    lastSaved = key;
    const now = new Date().toISOString();
    historyId = historyId || crypto.randomUUID(); createdAt = createdAt || now;
    try {
      await saveHistory({ id: historyId, tradeId, calcId, title, summary: current.headline, lines: current.lines.slice(0, 6), input: current.input, createdAt, updatedAt: now });
      const s = root.querySelector('#calc-saved'); if (s) s.textContent = 'Guardado en el historial';
    } catch (e) { console.error('Historial de la calculadora:', e); }
  };
  if (opts.prefill) lastSaved = JSON.stringify(readForm(form));   // abrir del historial no crea otra entrada si no se cambia nada
  root.querySelector('#back-calc').onclick = async () => { await flush(); back(); };
  toggle.addEventListener('change', e => setClassMode(e.target.checked));
  const report = (steps = [], extra = {}) => {
    const actions = root.querySelector('#calc-actions');
    const text = resultText(out);
    current = { steps, headline: text.headline, lines: text.lines, input: { ...readForm(form), ...(extra.input || {}) }, data: visibleData(form) };
    if (classMode() && steps.length && !out.querySelector('.ec-steps')) out.insertAdjacentHTML('beforeend', stepsHtml(steps));
    actions.hidden = !text.headline;
    const s = root.querySelector('#calc-saved'); if (s) s.textContent = '';
    clearTimeout(timer); if (text.headline) timer = setTimeout(flush, 1500);
  };
  root.querySelector('#calc-share').onclick = () => shareResult(root, title, current);
  root.querySelector('#calc-pdf').onclick = () => printResult(title, opts.tradeLabel, current);
  // Si se sale por otro lado (inicio, cambio de oficio), lo pendiente se guarda igual.
  const obs = new MutationObserver(() => { if (!root.contains(form)) { obs.disconnect(); flush(); } });
  obs.observe(root, { childList: true });
  return { form, out, toggle, report, flush };
}

export function live(form, fn) { form.addEventListener('input', fn); form.addEventListener('change', fn); fn(); }
export function kpis(items) { return `<div class="dpms-kpis ec-kpis">${items.map(([l, v, s]) => `<div><span>${esc(l)}</span><strong>${v}</strong>${s ? `<small>${esc(s)}</small>` : ''}</div>`).join('')}</div>`; }

/* ─── Compartir y PDF ─── */
export function shareText(title, cur) {
  if (!cur) return '';
  return [`${title}`, ...cur.data.map(([k, v]) => `• ${k}: ${v}`), '', cur.headline, ...cur.lines.map(l => `• ${l}`), '', 'Calculado con SIGESTEC'].join('\n');
}
async function shareResult(root, title, cur) {
  const text = shareText(title, cur); if (!text) return;
  const panel = root.querySelector('#calc-share-panel') || root.querySelector('.calc-share-panel');
  if (navigator.share) { try { await navigator.share({ title, text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  panel.hidden = false;
  panel.innerHTML = `<a class="calc-share-wa" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">WhatsApp</a><a href="mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}">Correo</a><button type="button" class="secondary" id="calc-copy">Copiar texto</button><pre class="calc-share-text">${esc(text)}</pre>`;
  panel.querySelector('#calc-copy').onclick = async () => { try { await navigator.clipboard.writeText(text); panel.querySelector('#calc-copy').textContent = 'Copiado'; } catch { panel.querySelector('#calc-copy').textContent = 'No se pudo copiar'; } };
}
async function printResult(title, tradeLabel, cur) {
  if (!cur) return;
  const w = openDocumentPrintWindow(); if (!w) return;
  const identity = (await get('settings', 'identity').catch(() => null))?.value || {};
  const snap = captureDocumentSnapshot(identity, 'calculator');
  const steps = cur.steps?.length ? `<h2>Paso a paso</h2><ol class="steps">${cur.steps.map(s => `<li><b>${esc(s.title)}</b><div class="f">${esc(s.formula)}</div><div>${esc(s.values)}</div>${s.ref ? `<small>${esc(s.ref)}</small>` : ''}</li>`).join('')}</ol>` : '';
  const css = `*{box-sizing:border-box}body{font:12.5px Arial,sans-serif;color:#172b45;margin:28px}h1{font-size:21px;margin:4px 0}h2{font-size:14px;margin:18px 0 6px;color:#1c5e8a;border-bottom:1px solid #dce3eb;padding-bottom:4px}table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #dce3eb;padding:4px 6px;vertical-align:top}td:first-child{color:#52677e;width:45%}.res{font-size:15px;font-weight:700;margin:6px 0}ul{margin:4px 0 0 18px;padding:0}.steps li{margin-bottom:8px}.f{font-family:"Cambria Math","Times New Roman",serif;font-size:14px}small{color:#64748b}.sigestec-document-footer{margin-top:24px;font-size:10px;color:#64748b}@media print{body{margin:0}}`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${documentSharedStyles()}${css}</style></head><body>${documentBrandMarkup(snap, `Calculadora · ${tradeLabel || ''}`)}
    <h1>${esc(title)}</h1><h2>Datos</h2><table>${cur.data.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
    <h2>Resultado</h2><p class="res">${esc(cur.headline)}</p>${cur.lines.length ? `<ul>${cur.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${steps}${documentFooterMarkup(snap)}</body></html>`;
  renderDocumentPrint(w, html, { documentType: 'calculator', title, identitySnapshot: snap, archive: false });
}

/* ─── Cambio 178: herramientas de los oficios dentro de la calculadora ─── */
// Cada herramienta sigue dibujando su propia pantalla. Recibe un «hook» { prefill, report(state, steps, out) }:
// con prefill arranca con los datos del historial y con report avisa el estado (lo que se guarda), el paso a paso y
// dónde está su resultado. Acá se le suma el modo clase, el modo proyector, el historial, Compartir y el PDF.
export function adoptTool(root, back, { tradeId, tradeLabel, calcId, title, render, ctx = null, noHistory = false }) {
  let current = null, timer = null, lastSaved = ctx?.prefill ? null : '', historyId = ctx?.historyId || null, createdAt = ctx?.historyCreatedAt || null;
  let block = null, wrap = null, steps = [], out = null, state = null;
  const flush = async () => {
    clearTimeout(timer); timer = null;
    if (noHistory || !current || !current.headline) return;
    const key = JSON.stringify(current.input);
    if (key === lastSaved) return;
    lastSaved = key;
    const now = new Date().toISOString();
    historyId = historyId || crypto.randomUUID(); createdAt = createdAt || now;
    try {
      await saveHistory({ id: historyId, tradeId, calcId, title, summary: current.headline, lines: current.lines.slice(0, 6), input: current.input, createdAt, updatedAt: now });
      const s = block?.querySelector('[data-calc-saved]'); if (s) s.textContent = 'Guardado en el historial';
    } catch (e) { console.error('Historial de la calculadora:', e); }
  };
  const paint = () => {
    if (!wrap || !out) return;
    if (!block) {
      block = document.createElement('div'); block.className = 'calc-adopt';
      block.innerHTML = `<div data-calc-steps></div><div class="calc-actions" data-calc-actions hidden><button type="button" class="secondary" data-calc-share>Compartir</button><button type="button" class="secondary" data-calc-pdf>PDF con el paso a paso</button><span class="calc-saved muted" data-calc-saved role="status"></span></div><div class="calc-share-panel" id="calc-share-panel" hidden></div>`;
      out.insertAdjacentElement('afterend', block);
      block.querySelector('[data-calc-share]').onclick = () => shareResult(block, title, current);
      block.querySelector('[data-calc-pdf]').onclick = () => printResult(title, tradeLabel, current);
    }
    const text = resultText(out);
    current = { steps, headline: text.headline, lines: text.lines, input: state, data: visibleData(wrap).slice(0, 30) };
    block.querySelector('[data-calc-steps]').innerHTML = classMode() && steps.length ? stepsHtml(steps) : '';
    block.querySelector('[data-calc-actions]').hidden = !text.headline;
    const s = block.querySelector('[data-calc-saved]'); if (s) s.textContent = '';
    if (lastSaved === null) lastSaved = JSON.stringify(state);   // abierto del historial: sin cambios no crea otra entrada
    clearTimeout(timer); if (text.headline) timer = setTimeout(flush, 1500);
  };
  const hook = { prefill: ctx?.prefill || null, report(st, stp = [], outEl = null) { state = JSON.parse(JSON.stringify(st ?? {})); steps = stp || []; if (outEl) out = outEl; paint(); } };
  render(root, back, hook);
  wrap = document.createElement('div'); wrap.className = 'calc-screen'; wrap.dataset.calcTrade = tradeId; wrap.dataset.calcId = calcId;
  [...root.childNodes].forEach(n => wrap.appendChild(n)); root.appendChild(wrap);
  const eyebrow = wrap.querySelector('.page-heading .eyebrow'); if (eyebrow) eyebrow.textContent = `CALCULADORA · ${tradeLabel}`;
  const backBtn = wrap.querySelector('.page-heading > button.secondary'); if (backBtn) backBtn.textContent = '← Calculadora';
  const panel = wrap.querySelector('.panel');
  if (panel) {
    panel.insertAdjacentHTML('afterbegin', `<div class="calc-toolbar calc-toolbar-adopt">${classToggle()}${projectorButton()}</div>`);
    panel.querySelector('#ec-class').addEventListener('change', e => { setClassMode(e.target.checked); paint(); });
  }
  wireProjector(wrap);
  // La herramienta pudo avisar antes de quedar envuelta: se dibuja ahora.
  paint();
  const obs = new MutationObserver(() => { if (!root.contains(wrap)) { obs.disconnect(); flush(); } });
  obs.observe(root, { childList: true });
  return { flush };
}
