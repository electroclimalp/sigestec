// Cambio 122 (v0.6.15): pantalla «Sincronización entre equipos», indicador de la cabecera y aviso de cambios recibidos.
import { app, safe } from './app-context.js';
import { getSyncStatus, enableSync, disableSync, syncNow, listConflicts, resolveConflict, retryErrors, listAvailableWorkspaces, getOrCreateDevice } from './sync.js';
import { entityLabel, stableStringify } from './sync-entities.js';

const fmtDate = iso => { if (!iso) return 'nunca'; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }); };

// ---------- indicador de la cabecera ----------
export async function updateSyncIndicator() {
  const el = document.querySelector('#connection-state'); if (!el) return;
  const s = await getSyncStatus().catch(() => null);
  let text = navigator.onLine ? '● Local · Con conexión' : '● Sin conexión', state = 'local';
  if (s?.enabled) {
    if (!navigator.onLine) { text = s.pending ? `● Sin conexión · ${s.pending} en espera` : '● Sin conexión'; state = 'offline'; }
    else if (s.running) { text = '● Sincronizando…'; state = 'running'; }
    else if (s.conflicts) { text = `● ${s.conflicts} conflicto${s.conflicts > 1 ? 's' : ''}`; state = 'conflict'; }
    else if (s.errors.length || s.lastError) { text = '● Revisar sincronización'; state = 'error'; }
    else if (s.pending) { text = `● ${s.pending} cambio${s.pending > 1 ? 's' : ''} por subir`; state = 'pending'; }
    else { text = '● Sincronizado'; state = 'ok'; }
  }
  el.textContent = text;
  el.dataset.sync = state;
  el.setAttribute('role', 'button'); el.tabIndex = 0;
  el.title = s?.enabled ? `Sincronización · último: ${fmtDate(s.lastSyncAt)}` : 'Sincronización entre equipos (desactivada)';
}

export function installSyncIndicator() {
  const el = document.querySelector('#connection-state');
  if (el) {
    const open = () => app.navigate('sync');
    el.addEventListener('click', open);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
  for (const ev of ['online', 'offline', 'sigestec-sync-status', 'sigestec-sync-queued']) window.addEventListener(ev, () => updateSyncIndicator());
  window.addEventListener('sigestec-sync-applied', e => showAppliedNotice(e.detail?.count || 0));
  updateSyncIndicator();
}

// Llegaron cambios de otro equipo: se ofrece actualizar la pantalla (no se redibuja sola para no perder lo que se está escribiendo).
function showAppliedNotice(count) {
  if (!count) return;
  if (app.root.querySelector('.welcome')) { app.renderHome(); return; }
  if (app.root.querySelector('#sync-screen')) { renderSync(); return; }
  let box = document.querySelector('#sync-notice');
  if (!box) { box = document.createElement('div'); box.id = 'sync-notice'; box.className = 'sync-notice'; box.setAttribute('role', 'status'); document.body.append(box); }
  box.innerHTML = `<span>Llegaron ${count} cambio${count > 1 ? 's' : ''} de otro equipo.</span><button type="button" class="primary" data-sync-refresh>Ver al inicio</button><button type="button" class="icon-button" data-sync-close aria-label="Cerrar">×</button>`;
  box.querySelector('[data-sync-refresh]').onclick = () => { box.remove(); app.renderHome(); };
  box.querySelector('[data-sync-close]').onclick = () => box.remove();
}

// ---------- pantalla ----------
export async function renderSync(notice = '') {
  const root = app.root;
  const s = await getSyncStatus();
  const device = await getOrCreateDevice();
  root.innerHTML = `<div class="page-heading" id="sync-screen"><div><p class="eyebrow">CUENTA Y DATOS</p><h1>Sincronización entre equipos</h1><p class="muted">Usá SIGESTEC en la computadora, el celular o la tablet con los mismos datos.</p></div><button class="secondary" id="sync-back">← Inicio</button></div>
    ${notice ? `<p class="local-note" role="status">${safe(notice)}</p>` : ''}
    <section class="panel settings-panel" id="sync-main"></section>
    <section class="panel settings-panel" id="sync-conflicts" hidden></section>
    <section class="panel settings-panel sync-help"><h2>Cómo funciona</h2><ul class="sync-list">
      <li>Todo sigue funcionando sin internet. Los cambios quedan en espera y se suben cuando vuelve la conexión.</li>
      <li>Se sincroniza solo: al abrir SIGESTEC, al volver la conexión, unos segundos después de cada cambio y cada 5 minutos.</li>
      <li>Si el mismo registro se modificó en dos equipos, no se pisa nada: te preguntamos cuál versión querés conservar.</li>
      <li>Por ahora viajan clientes, inmuebles, trabajos, cálculos DPMS, dimensionamientos TP–TS, unifilares, mediciones, protocolos SRT, instrumentos, presupuestos, materiales y precios. Todavía <strong>no</strong> viajan: tus datos de perfil y logotipo, los documentos archivados ni la papelera.</li>
      <li>Este equipo: ${safe(device.label)}.</li></ul></section>`;
  root.querySelector('#sync-back').onclick = () => app.renderHome();
  const main = root.querySelector('#sync-main');

  if (!s.signedIn) {
    main.innerHTML = `<h2>Iniciá sesión para sincronizar</h2><p class="muted">La sincronización usa tu cuenta de SIGESTEC. Tus datos de este equipo no se borran al iniciar sesión.</p><div class="backup-actions"><button class="primary" id="sync-login">Ir a Mi perfil</button></div>`;
    main.querySelector('#sync-login').onclick = () => app.navigate('profile');
    return;
  }

  if (!s.enabled) {
    main.innerHTML = `<h2>Activar en este equipo</h2><p class="muted">La primera vez se comparan los datos de este equipo con los de tu cuenta: lo que falta en un lado se copia al otro, y si un mismo registro es distinto te lo mostramos para que elijas. Al activarla se guarda una copia de tus datos de trabajo en tu cuenta (<a href="privacidad.html" target="_blank" rel="noopener">política de privacidad</a>).</p>
      <div id="sync-ws-choice"></div><div class="backup-actions"><button class="primary" id="sync-enable">Activar sincronización</button></div><p class="local-note" id="sync-status" role="status" aria-live="polite"></p>`;
    const status = main.querySelector('#sync-status');
    let workspaces = [];
    try { workspaces = (await listAvailableWorkspaces()).filter(w => w.role !== 'viewer'); }
    catch (e) { status.textContent = `No se pudo consultar tu cuenta: ${e.message}`; }
    if (workspaces.length > 1) main.querySelector('#sync-ws-choice').innerHTML = `<label>Espacio de trabajo<select id="sync-ws">${workspaces.map(w => `<option value="${safe(w.id)}">${safe(w.name)}</option>`).join('')}</select></label>`;
    main.querySelector('#sync-enable').onclick = async () => {
      const button = main.querySelector('#sync-enable'); button.disabled = true; status.textContent = 'Comparando los datos de este equipo con tu cuenta…';
      try {
        const chosen = workspaces.length > 1 ? workspaces.find(w => w.id === main.querySelector('#sync-ws').value) : (workspaces[0] || null);
        const result = await enableSync(chosen);
        await renderSync(resultText(result, true));
      } catch (e) { status.textContent = `No se pudo activar: ${e.message}`; button.disabled = false; }
    };
    return;
  }

  const errorsHtml = s.errors.length ? `<div class="sync-errors"><p><strong>${s.errors.length} cambio${s.errors.length > 1 ? 's' : ''} no se pudieron subir.</strong></p><ul>${s.errors.slice(0, 5).map(e => `<li>${safe(e.entityType)} · ${safe(e.lastError || 'error')}</li>`).join('')}</ul><button class="secondary" id="sync-retry">Reintentar</button></div>` : '';
  main.innerHTML = `<h2>Sincronización activa</h2>
    <dl class="sync-facts"><div><dt>Espacio</dt><dd>${safe(s.workspaceName)}</dd></div><div><dt>Última sincronización</dt><dd>${fmtDate(s.lastSyncAt)}</dd></div><div><dt>Cambios por subir</dt><dd>${s.pending}</dd></div><div><dt>Conflictos</dt><dd>${s.conflicts}</dd></div></dl>
    ${s.lastError ? `<p class="local-note error">${safe(s.lastError)}</p>` : ''}${errorsHtml}
    <div class="backup-actions"><button class="primary" id="sync-now" ${s.running ? 'disabled' : ''}>${s.running ? 'Sincronizando…' : 'Sincronizar ahora'}</button><button class="secondary" id="sync-disable">Desactivar en este equipo</button></div>
    <p class="local-note" id="sync-status" role="status" aria-live="polite"></p>`;
  const status = main.querySelector('#sync-status');
  main.querySelector('#sync-now').onclick = async () => {
    main.querySelector('#sync-now').disabled = true; status.textContent = 'Sincronizando…';
    const result = await syncNow({ reason: 'manual' });
    await renderSync(resultText(result));
  };
  main.querySelector('#sync-retry')?.addEventListener('click', async () => { status.textContent = 'Reintentando…'; await renderSync(resultText(await retryErrors())); });
  main.querySelector('#sync-disable').onclick = async () => {
    const msg = s.pending ? `Hay ${s.pending} cambio(s) sin subir. Si desactivás ahora, se van a comparar de nuevo cuando la vuelvas a activar. ¿Desactivar?` : '¿Desactivar la sincronización en este equipo? Tus datos quedan en este equipo y en tu cuenta.';
    if (!confirm(msg)) return;
    await disableSync(); await renderSync('Sincronización desactivada en este equipo.');
  };
  await renderConflicts(root.querySelector('#sync-conflicts'));
}

function resultText(result, first = false) {
  if (!result) return '';
  if (result.error) return result.offline ? 'Sin conexión: los cambios quedan en espera y se suben cuando vuelva internet.' : `No se completó la sincronización: ${result.error}`;
  if (result.skipped) return `No se sincronizó (${result.skipped}).`;
  const parts = [];
  if (result.uploaded) parts.push(`${result.uploaded} subido${result.uploaded > 1 ? 's' : ''}`);
  if (result.received) parts.push(`${result.received} recibido${result.received > 1 ? 's' : ''}`);
  if (result.conflicts) parts.push(`${result.conflicts} conflicto${result.conflicts > 1 ? 's' : ''} para revisar`);
  if (result.errors) parts.push(`${result.errors} con error`);
  return `${first ? 'Sincronización activada. ' : 'Sincronización completa. '}${parts.length ? parts.join(' · ') + '.' : 'No había cambios.'}`;
}

// ---------- conflictos ----------
const short = v => { if (v === null || v === undefined || v === '') return '—'; if (typeof v === 'object') return Array.isArray(v) ? `${v.length} elemento(s)` : '(varios datos)'; const t = String(v); return t.length > 60 ? `${t.slice(0, 57)}…` : t; };
function diffFields(a, b) {
  const keys = [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter(k => !['updatedAt', 'createdAt', 'id'].includes(k));
  return keys.filter(k => stableStringify(a?.[k] ?? null) !== stableStringify(b?.[k] ?? null));
}

async function renderConflicts(section) {
  const conflicts = await listConflicts();
  if (!conflicts.length) { section.hidden = true; return; }
  section.hidden = false;
  section.innerHTML = `<h2>Conflictos para revisar (${conflicts.length})</h2><p class="muted">Estos registros se modificaron en este equipo y en otro. Mientras no elijas, en este equipo queda tu versión.</p>
    <div class="sync-conflict-list">${conflicts.map(c => {
      const label = entityLabel(c.entityType, c.localSnapshot || c.remotePayload);
      const fields = c.localDeleted || c.remoteDeleted ? [] : diffFields(c.localSnapshot, c.remotePayload);
      const what = c.remoteDeleted ? 'En el otro equipo se <strong>eliminó</strong>; acá se modificó.' : c.localDeleted ? 'Acá se <strong>eliminó</strong>; en el otro equipo se modificó.' : `Campos distintos: ${fields.length ? fields.slice(0, 8).map(safe).join(', ') : 'detalles internos'}.`;
      const rows = fields.slice(0, 6).map(k => `<tr><th>${safe(k)}</th><td>${safe(short(c.localSnapshot?.[k]))}</td><td>${safe(short(c.remotePayload?.[k]))}</td></tr>`).join('');
      return `<article class="sync-conflict" data-conflict="${safe(c.id)}"><p class="eyebrow">${safe(label.kind)}</p><h3>${safe(label.name || 'Sin nombre')}</h3><p class="muted">${what}</p>
        ${rows ? `<table class="sync-diff"><thead><tr><th></th><th>Este equipo</th><th>Otro equipo</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
        <p class="muted">Modificado acá: ${fmtDate(c.localSnapshot?.updatedAt)} · en el otro equipo: ${fmtDate(c.remotePayload?.updatedAt)}</p>
        <div class="backup-actions"><button class="primary" data-keep="local">${c.localDeleted ? 'Mantener eliminado' : 'Quedarme con la de este equipo'}</button><button class="secondary" data-keep="remote">${c.remoteDeleted ? 'Aceptar la eliminación' : 'Usar la del otro equipo'}</button></div></article>`;
    }).join('')}</div>`;
  section.querySelectorAll('[data-conflict]').forEach(card => card.querySelectorAll('[data-keep]').forEach(button => button.onclick = async () => {
    card.querySelectorAll('button').forEach(b => b.disabled = true);
    try { await resolveConflict(card.dataset.conflict, button.dataset.keep); await renderSync(button.dataset.keep === 'local' ? 'Se conservó la versión de este equipo; se va a subir a tu cuenta.' : 'Se aplicó la versión del otro equipo.'); }
    catch (e) { alert(`No se pudo resolver: ${e.message}`); card.querySelectorAll('button').forEach(b => b.disabled = false); }
  }));
}

// Tarjeta para Mi perfil (solo con sesión iniciada).
export async function syncProfileCardHtml() {
  const s = await getSyncStatus().catch(() => null);
  const state = !s?.enabled ? 'Desactivada en este equipo' : s.conflicts ? `${s.conflicts} conflicto(s) para revisar` : s.pending ? `${s.pending} cambio(s) por subir` : `Al día · ${fmtDate(s.lastSyncAt)}`;
  return `<div class="profile-link-panel"><div class="profile-link-copy"><p class="eyebrow">SINCRONIZACIÓN</p><h2>Sincronización entre equipos</h2><p class="muted">${safe(state)}</p></div><button class="primary" id="open-sync">Abrir</button></div>`;
}
