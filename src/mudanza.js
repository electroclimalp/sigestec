// Cambio 186 (v0.6.43): mudanza de SIGESTEC a su dirección propia, sigestec.electroclima.ar.
// Cada dirección web guarda sus datos aparte en el navegador: en la dirección nueva la app arranca vacía.
// - En la dirección vieja aparece un aviso (una vez por día) con el botón «Llevar mis datos a la dirección nueva»:
//   abre la dirección nueva y le pasa una copia de todo directamente entre las dos pestañas (sin archivos).
//   Si el navegador no lo permite, queda «Descargar mi copia» para restaurarla allá a mano.
// - En la dirección nueva, la pantalla de bienvenida explica qué hacer al venir de la vieja (iniciar sesión o restaurar).
// Las dos direcciones conviven hasta la fecha de mudanza; después la vieja sigue abriendo, pero con el aviso cada vez.
import { get, put } from './db.js';
import { buildBackup, restoreBackupObject } from './backup.js';

export const MUDANZA = {
  newUrl: 'https://sigestec.electroclima.ar/',
  newHost: 'sigestec.electroclima.ar',
  oldOrigins: ['https://electroclimalp.github.io'],
  oldUrl: 'https://electroclimalp.github.io/sigestec/',
  moveDate: '2026-12-16'   // desde ese día el aviso aparece en cada apertura de la dirección vieja
};
// Solo para pruebas en la PC (localhost): permite simular las dos direcciones con dos servidores locales.
const isLocal = h => /^(localhost|127\.0\.0\.1)$/.test(h);
if (typeof window !== 'undefined' && isLocal(window.location.hostname) && window.__SIGESTEC_MUDANZA__) Object.assign(MUDANZA, window.__SIGESTEC_MUDANZA__);
// En localhost no aparece nada (para no molestar las pruebas), salvo que se pida: http://localhost:8000/?probar-mudanza=vieja
// muestra lo de la dirección vieja y ?probar-mudanza=nueva lo de la nueva. Queda activo hasta cerrar la pestaña.
const localPreview = () => {
  if (typeof window === 'undefined' || !isLocal(window.location.hostname)) return '';
  if (window.__SIGESTEC_MUDANZA__?.preview) return window.__SIGESTEC_MUDANZA__.preview;
  try {
    const asked = new URLSearchParams(window.location.search).get('probar-mudanza');
    if (asked === 'vieja' || asked === 'nueva') sessionStorage.setItem('probar-mudanza', asked);
    return sessionStorage.getItem('probar-mudanza') || '';
  } catch { return ''; }
};

const DISMISS_KEY = 'mudanza-aviso-cerrado';
const MSG_READY = 'sigestec-mudanza-lista', MSG_DATA = 'sigestec-mudanza-datos', MSG_DONE = 'sigestec-mudanza-hecha';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const newOrigin = () => new URL(MUDANZA.newUrl).origin;
const today = () => new Date().toLocaleDateString('en-CA');   // AAAA-MM-DD en hora local
export const isNewAddress = (loc = window.location) => loc.origin === newOrigin() || localPreview() === 'nueva';
export const isOldAddress = (loc = window.location) => !isNewAddress(loc) && (MUDANZA.oldOrigins.includes(loc.origin) || localPreview() === 'vieja');
export const moved = (day = today()) => day >= MUDANZA.moveDate;
export const moveDateText = () => new Date(`${MUDANZA.moveDate}T12:00:00`).toLocaleDateString('es-AR', { day:'numeric', month:'long', year:'numeric' });

function triggerDownload(backup) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type:'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `SIGESTEC-respaldo-mudanza-${today()}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- Dirección vieja: pasar los datos a la nueva ----------
// Abre la dirección nueva en otra pestaña y, cuando avisa que está lista, le manda la copia completa.
export function transferToNewAddress({ onStatus = () => {}, open = (u) => window.open(u, '_blank') } = {}) {
  return new Promise(resolve => {
    // La pestaña se abre antes de cualquier espera: si no, el navegador la bloquea como ventana emergente.
    const target = open(`${MUDANZA.newUrl}?traer-datos=1`);
    if (!target) { onStatus('El navegador no dejó abrir la dirección nueva. Usá «Descargar mi copia» y restaurala allá.', true); return resolve(false); }
    onStatus('Abriendo la dirección nueva… confirmá allá para recibir tus datos.');
    let backup = null, ready = false, sent = false, done = false;
    const end = (ok, text) => { if (done) return; done = true; clearTimeout(timer); window.removeEventListener('message', onMessage); onStatus(text, !ok); resolve(ok); };
    const send = () => { if (sent || !ready || !backup) return; sent = true; target.postMessage({ type: MSG_DATA, backup }, newOrigin()); onStatus('Datos enviados. Confirmá la restauración en la pestaña nueva.'); };
    const timer = setTimeout(() => { if (!sent) end(false, 'La dirección nueva no respondió. Usá «Descargar mi copia» y restaurala allá con «Restaurar mi copia».'); }, 60000);
    function onMessage(event) {
      if (event.origin !== newOrigin() || event.source !== target) return;
      if (event.data?.type === MSG_READY) { ready = true; send(); }
      if (event.data?.type === MSG_DONE) end(!!event.data.ok, event.data.ok ? 'Listo: tus datos ya están en la dirección nueva. Desde ahora usá esa.' : 'En la dirección nueva no se completó la restauración. Podés volver a intentarlo.');
    }
    window.addEventListener('message', onMessage);
    buildBackup('mudanza').then(b => { backup = b; send(); }).catch(e => end(false, `No se pudo preparar la copia: ${e.message}`));
  });
}

function noticeHtml(synced) {
  const after = moved();
  const title = after ? 'SIGESTEC se mudó' : 'SIGESTEC se muda';
  const lead = after
    ? `Desde el ${moveDateText()} SIGESTEC está en <strong>${esc(MUDANZA.newHost)}</strong>. Esta dirección vieja va a dejar de actualizarse.`
    : `SIGESTEC tiene dirección propia: <strong>${esc(MUDANZA.newHost)}</strong>. Ya la podés usar. Desde el ${moveDateText()} usá solo esa.`;
  const data = synced
    ? 'Tus datos ya están sincronizados con tu cuenta: en la dirección nueva iniciá sesión con la misma cuenta y aparecen solos.'
    : 'Tus datos están guardados solo en este navegador (aunque tengas cuenta, todavía no están en la nube). Tocá <strong>«Llevar mis datos»</strong> y pasan a la dirección nueva sin perder nada.';
  return `<section class="help-tour-card mudanza-card"><p class="eyebrow">CAMBIO DE DIRECCIÓN</p><h2>${title}</h2><p>${lead}</p><p>${data}</p>
  <p class="muted">Si tenés SIGESTEC instalada en el celular o en la PC, después instalala de nuevo desde la dirección nueva y borrá la vieja.</p>
  <div class="mudanza-actions"><button type="button" class="primary" data-mudanza-transfer>Llevar mis datos a la dirección nueva</button><a class="secondary button-link" data-mudanza-open href="${esc(MUDANZA.newUrl)}" target="_blank" rel="noopener">Abrir la dirección nueva</a><button type="button" class="secondary" data-mudanza-download>Descargar mi copia</button><button type="button" class="secondary" data-mudanza-close>${after ? 'Cerrar' : 'Recordarme mañana'}</button></div>
  <p class="local-note" data-mudanza-status role="status" aria-live="polite"></p></section>`;
}

// Muestra el aviso en la dirección vieja. Antes de la fecha, una vez por día; después, en cada apertura.
export async function showMoveNotice({ force = false, signedIn = false } = {}) {
  if (!isOldAddress() || document.querySelector('.mudanza-overlay')) return false;
  if (!force && !moved() && (await get('settings', DISMISS_KEY).catch(() => null))?.value === today()) return false;
  // Si está el recorrido inicial abierto, el aviso espera a que termine.
  for (let i = 0; i < 600 && document.querySelector('.help-tour-overlay'); i++) await new Promise(r => setTimeout(r, 500));
  const overlay = document.createElement('div');
  overlay.className = 'help-tour-overlay mudanza-overlay'; overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'SIGESTEC cambia de dirección');
  // Solo con la sincronización activa los datos ya están en la cuenta; tener la sesión iniciada no alcanza.
  const synced = signedIn && !!(await get('sync_state', 'sync-config').catch(() => null))?.value?.enabled;
  overlay.innerHTML = noticeHtml(synced);
  const status = overlay.querySelector('[data-mudanza-status]');
  const say = (text, error = false) => { status.textContent = text; status.classList.toggle('error', error); };
  const transfer = overlay.querySelector('[data-mudanza-transfer]');
  transfer.onclick = async () => { transfer.disabled = true; await transferToNewAddress({ onStatus: say }); transfer.disabled = false; };
  overlay.querySelector('[data-mudanza-download]').onclick = async () => { try { triggerDownload(await buildBackup('mudanza')); say('Copia descargada. En la dirección nueva tocá «Restaurar mi copia» y elegí ese archivo.'); } catch (e) { say(`No se pudo generar la copia: ${e.message}`, true); } };
  overlay.querySelector('[data-mudanza-close]').onclick = async () => { await put('settings', { key: DISMISS_KEY, value: today() }); overlay.remove(); };
  document.body.append(overlay);
  return true;
}

// Franja fija en la pantalla de bienvenida de la dirección vieja (visitantes nuevos: que empiecen directo en la nueva).
export function oldAddressGateHtml() {
  if (!isOldAddress()) return '';
  return `<div class="mudanza-gate" role="note"><strong>SIGESTEC tiene dirección nueva.</strong> Si recién empezás, entrá directamente en <a href="${esc(MUDANZA.newUrl)}">${esc(MUDANZA.newHost)}</a>.</div>`;
}

// ---------- Dirección nueva ----------
// En la bienvenida (equipo vacío) explica qué hacer al venir de la dirección vieja.
export function newAddressGateHtml() {
  if (!isNewAddress()) return '';
  return `<details class="mudanza-gate mudanza-welcome"><summary>¿Ya usabas SIGESTEC en la dirección anterior?</summary>
  <p><strong>Si tenías cuenta:</strong> iniciá sesión con la misma cuenta (Google o correo) y tus datos aparecen solos.</p>
  <p><strong>Si lo usabas como invitado:</strong> abrí la dirección anterior (<a href="${esc(MUDANZA.oldUrl)}" target="_blank" rel="noopener">${esc(MUDANZA.oldUrl.replace(/^https:\/\//, ''))}</a>) y tocá «Llevar mis datos a la dirección nueva». Si ya descargaste tu copia, restaurala acá:</p>
  <div class="backup-actions"><button type="button" class="secondary" id="mudanza-restore">Restaurar mi copia</button><input type="file" id="mudanza-file" accept=".json,application/json" hidden></div>
  <p class="local-note" id="mudanza-restore-status" role="status" aria-live="polite"></p></details>`;
}
async function afterRestore() {
  if (!(await get('settings', 'access-mode'))?.value) await put('settings', { key: 'access-mode', value: 'guest' });
}
export function bindNewAddressGate(container) {
  const button = container.querySelector('#mudanza-restore'); if (!button) return;
  const input = container.querySelector('#mudanza-file'), status = container.querySelector('#mudanza-restore-status');
  button.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0]; if (!file) return;
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error('El archivo supera el límite de 100 MB.');
      if (await restoreBackupObject(JSON.parse(await file.text()), status)) { await afterRestore(); status.textContent = 'Tus datos ya están acá. Abriendo SIGESTEC…'; setTimeout(() => window.location.reload(), 900); }
    } catch (e) { status.textContent = `No se restauró el archivo: ${e.message}`; status.classList.add('error'); }
    finally { input.value = ''; }
  };
}

// Recibe los datos que manda la dirección vieja (pestaña abierta con ?traer-datos=1).
export function startTransferReceiver(loc = window.location) {
  const params = new URLSearchParams(loc.search);
  if (!params.has('traer-datos')) return false;
  history.replaceState(history.state, '', loc.pathname + loc.hash);
  const opener = window.opener;
  if (!opener) return false;
  const allowed = new Set(MUDANZA.oldOrigins);
  const overlay = document.createElement('div');
  overlay.className = 'help-tour-overlay mudanza-overlay'; overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `<section class="help-tour-card mudanza-card"><p class="eyebrow">CAMBIO DE DIRECCIÓN</p><h2>Recibiendo tus datos…</h2><p data-mudanza-status>Esperando los datos de la dirección anterior.</p></section>`;
  document.body.append(overlay);
  const status = overlay.querySelector('[data-mudanza-status]');
  const finish = (ok, from) => { try { opener.postMessage({ type: MSG_DONE, ok }, from); } catch {} };
  window.addEventListener('message', async function onMessage(event) {
    if (!allowed.has(event.origin) || event.source !== opener || event.data?.type !== MSG_DATA) return;
    window.removeEventListener('message', onMessage);
    try {
      const ok = await restoreBackupObject(event.data.backup, status, { origin: 'mudanza' });
      if (ok) { await afterRestore(); status.textContent = 'Listo: tus datos ya están en la dirección nueva. Abriendo SIGESTEC…'; finish(true, event.origin); setTimeout(() => window.location.reload(), 1200); }
      else { status.textContent = 'Cancelaste la restauración. Podés cerrar esta pestaña y volver a intentarlo.'; finish(false, event.origin); }
    } catch (e) { status.textContent = `No se pudieron recibir los datos: ${e.message}`; finish(false, event.origin); }
  });
  for (const origin of allowed) { try { opener.postMessage({ type: MSG_READY }, origin); } catch {} }
  return true;
}
