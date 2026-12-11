// Cambio 171: barra «Firma y fecha» de la ventana de cada documento.
// Pedido de Juan: la firma es OPCIONAL en cada documento. Si se va a imprimir, se firma a mano y queda el espacio vacío.
// Si se usa la firma (imagen guardada en Mi perfil › Mi firma), también se puede completar la aclaración (nombre,
// apellido y matrícula) y el lugar y la fecha, para que no queden espacios vacíos.
// No es una firma digital con validez legal (Ley 25.506): es la imagen de la firma manuscrita del técnico.
// Solo cambia lo que se ve en la ventana (imprimir y Compartir toman lo que se ve). No modifica registros.
import { get } from './db.js';

const PREFS_KEY = 'sigestec-document-signature';
const DEFAULTS = { sign: false, name: true, placeDate: false, place: '' };

export function loadSignaturePrefs() {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}) }; } catch { return { ...DEFAULTS }; }
}
function savePrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ sign: !!p.sign, name: !!p.name, placeDate: !!p.placeDate, place: p.place || '' })); } catch { /* sin almacenamiento */ } }

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** «Lago Puelo, 11 de diciembre de 2026». Sin lugar: solo la fecha. */
export function placeDateText(place, isoDate) {
  const [y, m, d] = String(isoDate || '').split('-').map(Number);
  const date = y && m && d ? new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d)) : '';
  return [String(place || '').trim(), date].filter(Boolean).join(', ');
}

/** Aclaración: «Juan Pablo Roig · Mat. 1234». */
export function signerText(name, license) {
  const n = String(name || '').trim(), l = String(license || '').trim();
  return [n, l ? (/^(mat|reg|m\.?p\.?|n\.?º)/i.test(l) ? l : `Mat. ${l}`) : ''].filter(Boolean).join(' · ');
}

/**
 * Completa (o vacía) los lugares de firma y de «Lugar y fecha» del documento según `state`.
 * Se puede llamar las veces que haga falta: siempre parte del documento original.
 */
export function applySignature(doc, state, signatureImage = '') {
  for (const slot of doc.querySelectorAll('[data-sg-sign="tech"]')) {
    slot.querySelectorAll(':scope .sg-sign-img').forEach(n => n.remove());
    const space = slot.querySelector('.sg-sign-space');
    if (state.sign && signatureImage) {
      const img = doc.createElement('img'); img.className = 'sg-sign-img'; img.alt = 'Firma'; img.src = signatureImage;
      if (space) space.append(img); else { slot.classList.add('sg-abs'); slot.prepend(img); }
    }
    let name = slot.querySelector('[data-sg-name]');
    if (!name) { name = doc.createElement('small'); name.className = 'sg-sign-name'; name.setAttribute('data-sg-name', ''); name.style.display = 'block'; slot.append(name); }
    name.textContent = state.name ? signerText(state.signerName, state.license) : '';
  }
  const text = state.placeDate ? placeDateText(state.place, state.date) : '';
  for (const el of doc.querySelectorAll('[data-sg-place-date]')) {
    if (el.getAttribute('data-sg-place-date') === 'line') {
      // Renglón con la leyenda «Lugar y fecha» debajo: el dato va arriba de la línea.
      el.classList.add('sg-line');
      el.querySelectorAll(':scope > .sg-line-fill').forEach(n => n.remove());
      if (text) { const f = doc.createElement('b'); f.className = 'sg-line-fill'; f.textContent = text; el.prepend(f); }
    } else {
      const span = el.querySelector('[data-sg-pd]'); if (!span) continue;
      if (!span.hasAttribute('data-sg-blank')) span.setAttribute('data-sg-blank', span.textContent);
      span.textContent = text || span.getAttribute('data-sg-blank');
    }
  }
}

/** Arma la barra en la ventana del documento. Si el documento no tiene lugar de firma ni de fecha, no aparece. */
export async function setupSignatureBar(panel, doc = document) {
  if (!panel) return null;
  const hasSign = doc.querySelector('[data-sg-sign="tech"]'), hasPD = doc.querySelector('[data-sg-place-date]');
  if (!hasSign && !hasPD) return null;
  let identity = {};
  try { identity = (await get('settings', 'identity'))?.value || {}; } catch (e) { console.error('No se pudo leer Mi perfil:', e); }
  const signature = typeof identity.signature === 'string' && identity.signature.startsWith('data:image/') ? identity.signature : '';
  const prefs = loadSignaturePrefs();
  const state = { ...prefs, sign: prefs.sign && !!signature, signerName: identity.name || '', license: identity.license || '', place: prefs.place || identity.locality || '', date: todayISO() };
  panel.innerHTML = `<strong>Firma y fecha</strong>
    ${hasSign ? `<label class="sp-sign-group"><input type="checkbox" id="sp-sign-on" ${state.sign ? 'checked' : ''} ${signature ? '' : 'disabled'}> Agregar mi firma</label>
    <span class="sp-sign-group"><label><input type="checkbox" id="sp-name-on" ${state.name ? 'checked' : ''}> Aclaración</label><input type="text" id="sp-name" placeholder="Nombre y apellido" value="${esc(state.signerName)}" aria-label="Nombre y apellido del firmante"><input type="text" id="sp-license" placeholder="Matrícula (opcional)" value="${esc(state.license)}" aria-label="Matrícula"></span>` : ''}
    ${hasPD ? `<span class="sp-sign-group"><label><input type="checkbox" id="sp-pd-on" ${state.placeDate ? 'checked' : ''}> Lugar y fecha</label><input type="text" id="sp-place" placeholder="Lugar" value="${esc(state.place)}" aria-label="Lugar"><input type="date" id="sp-date" value="${esc(state.date)}" aria-label="Fecha"></span>` : ''}
    <small id="sp-sign-hint">${hasSign && !signature ? 'Para agregar tu firma, cargala primero en Mi perfil › Mi firma. ' : ''}Todo es opcional: si lo dejás sin marcar, queda el espacio para completar a mano.</small>`;
  panel.hidden = false;
  const $ = id => panel.querySelector('#' + id);
  const sync = () => {
    state.sign = !!$('sp-sign-on')?.checked; state.name = !!$('sp-name-on')?.checked; state.placeDate = !!$('sp-pd-on')?.checked;
    if ($('sp-name')) state.signerName = $('sp-name').value; if ($('sp-license')) state.license = $('sp-license').value;
    if ($('sp-place')) state.place = $('sp-place').value; if ($('sp-date')) state.date = $('sp-date').value;
    applySignature(doc, state, signature); savePrefs(state);
  };
  // Al agregar la firma se marca la aclaración, para que no quede el espacio vacío.
  $('sp-sign-on')?.addEventListener('change', e => { if (e.target.checked && $('sp-name-on')) $('sp-name-on').checked = true; sync(); });
  panel.querySelectorAll('input').forEach(i => { if (i.id !== 'sp-sign-on') i.addEventListener(i.type === 'checkbox' || i.type === 'date' ? 'change' : 'input', sync); });
  // Escribir en un campo marca su casilla.
  [['sp-name', 'sp-name-on'], ['sp-license', 'sp-name-on'], ['sp-place', 'sp-pd-on'], ['sp-date', 'sp-pd-on']].forEach(([f, c]) => $(f)?.addEventListener('input', () => { if ($(c) && !$(c).checked) { $(c).checked = true; sync(); } }));
  applySignature(doc, state, signature);
  return state;
}
