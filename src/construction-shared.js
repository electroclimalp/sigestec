// Cambios 155–157 (v0.6.31): armado común de las herramientas de cómputo de Construcción.
// Cada herramienta declara sus campos y una función que calcula; el formulario, el resultado y el botón
// «Agregar a una obra» salen de acá.
import { addItemToWork } from './construction-works.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n, d = 2) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: d }).format(Number(n) || 0);
export const verdict = (level, html) => `<div class="rf-verdict ${level === 'ok' ? 'rf-ok' : level === 'bad' ? 'gas-bad' : 'rf-low'}">${html}</div>`;
export const matTable = (list = []) => list.length ? `<table class="rf-table"><thead><tr><th>Material</th><th class="num">Cantidad</th></tr></thead><tbody>${list.map(m => `<tr><td>${esc(m.name)}</td><td class="num">${fmt(m.qty)} ${esc(m.unit)}</td></tr>`).join('')}</tbody></table>` : '';
export const practice = text => `<span class="cn-practice" title="Regla de práctica: no sale de una norma. Podés cambiar el valor.">regla de práctica</span>${text ? ` ${text}` : ''}`;

/** Campo: {k, label, hint?, value?, type?: 'num'|'text'|'select'|'check', options?: [[value,label]]}. */
const fieldHtml = f => {
  const lab = `${esc(f.label)}${f.hint ? ` <span class="optional">(${f.hint})</span>` : ''}`;
  if (f.type === 'select') return `<label>${lab}<select data-k="${f.k}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(f.value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  if (f.type === 'check') return `<label class="cn-check"><input type="checkbox" data-k="${f.k}" ${f.value ? 'checked' : ''}> ${lab}</label>`;
  return `<label>${lab}<input data-k="${f.k}" ${f.type === 'text' ? '' : 'inputmode="decimal"'} value="${esc(f.value ?? '')}"></label>`;
};

/** Pantalla de una herramienta. calc(state) → { html, item } (item = lo que se agrega a la obra, o null). */
// Cambio 181: con `hook` (Calculadora) el estado se rellena desde el historial y `steps(st)` arma los pasos del modo clase.
export function toolScreen(root, back, { id, eyebrow, title, sub, fields, calc, note = '', extra = '', bindExtra, hook = null, steps = null }) {
  const st = Object.fromEntries(fields(null).map(f => [f.k, f.value ?? '']));
  if (hook?.prefill && typeof hook.prefill === 'object') Object.entries(hook.prefill).forEach(([k, val]) => { if (val !== null && typeof val !== 'object') st[k] = val; });
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">CONSTRUCCIÓN · ${esc(eyebrow)}</p><h1>${esc(title)}</h1><p class="muted">${sub}</p></div><button class="secondary" id="back-${id}">← Construcción</button></div>
  <section class="panel"><div class="form-grid rf-grid-4" id="${id}-fields"></div>${extra}</section>
  <section class="panel"><div class="section-title"><div><h2>Resultado</h2></div><button class="primary" id="${id}-add" disabled>Agregar a una obra</button></div><div id="${id}-result"></div>${note ? `<p class="local-note">${note}</p>` : ''}</section>`;
  root.querySelector(`#back-${id}`).onclick = back;
  const host = root.querySelector(`#${id}-fields`), out = root.querySelector(`#${id}-result`), addBtn = root.querySelector(`#${id}-add`);
  let current = null;
  const run = () => {
    const r = calc(st) || {}; out.innerHTML = r.html || '<p class="muted">Completá los datos.</p>'; current = r.item || null; addBtn.disabled = !current;
    if (hook) { let sp = []; try { sp = r.html && steps ? steps(st) || [] : []; } catch (e) { console.error(e); } hook.report(st, sp, out); }
  };
  const draw = () => {
    const list = fields(st); list.forEach(f => { if (st[f.k] === undefined) st[f.k] = f.value ?? ''; });
    host.innerHTML = list.map(fieldHtml).join('');
    host.querySelectorAll('[data-k]').forEach(el => el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', () => {
      st[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value;
      if (el.tagName === 'SELECT' || el.type === 'checkbox') draw(); else run();
    }));
    run();
  };
  addBtn.onclick = () => current && addItemToWork(root, current);
  bindExtra?.(root, st, run);
  draw();
  return { st, run };
}
