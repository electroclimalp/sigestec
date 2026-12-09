// Cambio 122 (v0.6.15): pantalla «Sincronización entre equipos», indicador de la cabecera y aviso de cambios recibidos.
import { app, safe } from './app-context.js';
import { getSyncStatus, enableSync, disableSync, syncNow, listConflicts, resolveConflict, retryErrors, listAvailableWorkspaces, getOrCreateDevice, resolveConflictPayload } from './sync.js';
import { describeRecord, plainDifferences } from './sync-describe.js';
import { all } from './db.js';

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
  window.addEventListener('sigestec-sync-applied', async e => { await refreshSharedSettings(); showAppliedNotice(e.detail?.count || 0); });
  updateSyncIndicator();
}

// Cambio 123: si llegaron el perfil o los oficios activos, se actualizan la cabecera y el selector de oficio.
async function refreshSharedSettings() {
  try {
    const { get } = await import('./db.js');
    const [identity, workspaces] = await Promise.all([get('settings', 'identity'), get('settings', 'workspaces')]);
    if (identity?.value) app.updateBrand(identity.value);
    const next = workspaces?.value;
    if (next && JSON.stringify(next.activeTrades || []) !== JSON.stringify(app.workspaceConfig.activeTrades || [])) await app.saveWorkspaceConfig({ ...app.workspaceConfig, activeTrades: next.activeTrades });
  } catch (_) {}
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
      <li>Viajan clientes, inmuebles, trabajos, cálculos DPMS, dimensionamientos TP–TS, unifilares, mediciones, protocolos SRT, instrumentos, presupuestos, materiales, precios, tus datos de perfil con el logotipo, los oficios activos, los documentos emitidos con sus archivos adjuntos y la papelera. Los colores y el oficio que tenés elegido en este momento son de cada equipo.</li>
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
// Cambio 124: el conflicto se describe con palabras del usuario (qué registro es, de qué trabajo y cliente, y qué
// datos cambiaron), sin nombres de campos internos ni identificadores.
async function renderConflicts(section) {
  // Cambio 125: si la versión del otro equipo trae archivos (documento, imagen), se bajan para poder compararla.
  const conflicts = await Promise.all((await listConflicts()).map(async c => ({ ...c, remotePayload: await resolveConflictPayload(c) })));
  if (!conflicts.length) { section.hidden = true; return; }
  const [clients, jobs, properties] = await Promise.all(['clients', 'jobs', 'properties'].map(s => all(s)));
  const refs = { clients: new Map(clients.map(x => [x.id, x])), jobs: new Map(jobs.map(x => [x.id, x])), properties: new Map(properties.map(x => [x.id, x])) };
  section.hidden = false;
  section.innerHTML = `<h2>Para revisar: ${conflicts.length} ${conflicts.length === 1 ? 'registro distinto' : 'registros distintos'} entre equipos</h2>
    <p class="muted">Estos datos se cambiaron en este equipo y también en otro, y no coinciden. Elegí cuál versión querés conservar. Mientras no elijas, acá queda la de este equipo. La primera vez que vinculás un equipo es normal que aparezca «Mi perfil».</p>
    <div class="sync-conflict-list">${conflicts.map(c => {
      const label = describeRecord(c.entityType, c.entityId, c.localSnapshot || c.remotePayload, refs);
      const { rows, hidden } = c.localDeleted || c.remoteDeleted ? { rows: [], hidden: 0 } : plainDifferences(c.entityType, c.localSnapshot, c.remotePayload);
      const what = c.fromRestore ? (rows.length ? 'La copia de respaldo que restauraste trae otra versión. Estos datos son distintos:' : 'La copia de respaldo que restauraste trae otra versión de este registro.') : c.remoteDeleted ? 'En el otro equipo se <strong>eliminó</strong>, y en este se modificó.' : c.localDeleted ? 'En este equipo se <strong>eliminó</strong>, y en el otro se modificó.' : rows.length ? 'Estos datos son distintos:' : 'Son distintos algunos datos internos (por ejemplo, cálculos o configuraciones). Revisá el registro en los dos equipos si tenés dudas.';
      const table = rows.slice(0, 10).map(r => `<tr><th>${safe(r.label)}</th><td>${safe(r.local)}</td><td>${safe(r.remote)}</td></tr>`).join('');
      const more = rows.length && hidden ? `<p class="muted">También hay ${hidden} ${hidden === 1 ? 'dato interno distinto' : 'datos internos distintos'}.</p>` : '';
      return `<article class="sync-conflict" data-conflict="${safe(c.id)}"><p class="eyebrow">${safe(label.kind)}</p><h3>${safe(label.name)}</h3><p class="muted">${what}</p>
        ${table ? `<table class="sync-diff"><thead><tr><th></th><th>${c.fromRestore ? 'En la copia restaurada' : 'En este equipo'}</th><th>${c.fromRestore ? 'En tu cuenta (más nueva)' : 'En el otro equipo'}</th></tr></thead><tbody>${table}</tbody></table>` : ''}${more}
        <p class="muted">Última modificación en este equipo: ${fmtDate(c.localSnapshot?.updatedAt)} · en el otro: ${fmtDate(c.remotePayload?.updatedAt)}</p>
        <div class="backup-actions"><button class="primary" data-keep="local">${c.fromRestore ? 'Usar la de la copia' : c.localDeleted ? 'Dejarlo eliminado' : 'Quedarme con la de este equipo'}</button><button class="secondary" data-keep="remote">${c.fromRestore ? (c.remoteDeleted ? 'Dejarlo eliminado' : 'Mantener la de la cuenta') : c.remoteDeleted ? 'Eliminarlo también acá' : 'Usar la del otro equipo'}</button></div></article>`;
    }).join('')}</div>`;
  section.querySelectorAll('[data-conflict]').forEach(card => card.querySelectorAll('[data-keep]').forEach(button => button.onclick = async () => {
    card.querySelectorAll('button').forEach(b => b.disabled = true);
    try { await resolveConflict(card.dataset.conflict, button.dataset.keep); await renderSync(button.dataset.keep === 'local' ? 'Listo: quedó la versión de este equipo y se va a pasar a los demás.' : 'Listo: quedó la versión del otro equipo.'); }
    catch (e) { alert(`No se pudo resolver: ${e.message}`); card.querySelectorAll('button').forEach(b => b.disabled = false); }
  }));
}

// Tarjeta para Mi perfil (solo con sesión iniciada).
export async function syncProfileCardHtml() {
  const s = await getSyncStatus().catch(() => null);
  const state = !s?.enabled ? 'Desactivada en este equipo' : s.conflicts ? `${s.conflicts} conflicto(s) para revisar` : s.pending ? `${s.pending} cambio(s) por subir` : `Al día · ${fmtDate(s.lastSyncAt)}`;
  return `<div class="profile-link-panel"><div class="profile-link-copy"><p class="eyebrow">SINCRONIZACIÓN</p><h2>Sincronización entre equipos</h2><p class="muted">${safe(state)}</p></div><button class="primary" id="open-sync">Abrir</button></div>`;
}
