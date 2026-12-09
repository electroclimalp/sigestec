// Cambio 126 (v0.6.20): sección «Copia en la nube» dentro de Configuración › Respaldo de datos.
import { app } from './app-context.js';
import { getCloudBackupConfig, saveCloudBackupConfig, cloudBackupReadiness, listCloudBackups, makeCloudBackup, restoreCloudBackup, CLOUD_BACKUP_INTERVALS, CLOUD_BACKUP_KEEP } from './cloud-backup.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? 'fecha desconocida' : d.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }); };
const size = n => (!n ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

export async function renderCloudBackupSection(container, { before = null } = {}) {
  const box = document.createElement('div');
  box.className = 'cloud-backup';
  box.id = 'cloud-backup';
  if (before) before.before(box); else container.append(box);
  await paint(box);
}

async function paint(box, message = '') {
  const [cfg, ready] = await Promise.all([getCloudBackupConfig(), cloudBackupReadiness()]);
  const head = `<h3>Copia en la nube</h3><p class="muted">Como en WhatsApp: SIGESTEC guarda solo una copia completa de tus datos en tu cuenta, comprimida y privada. Se conservan las últimas ${CLOUD_BACKUP_KEEP}, así podés volver a cómo estaba todo hace unos días aunque algo se haya borrado o cambiado en todos tus equipos. Alcanza con una copia por cuenta: si ya la hizo otro de tus equipos, este no hace otra.</p>`;
  if (!ready.ready) {
    box.innerHTML = `${head}<p class="local-note" id="cloud-backup-status">${esc(ready.reason)}</p><div class="backup-actions"><button type="button" class="secondary" id="cloud-backup-open-sync">Ir a la sincronización</button></div>`;
    box.querySelector('#cloud-backup-open-sync').onclick = () => app.navigate('sync');
    return;
  }
  let list = []; let listError = '';
  try { list = await listCloudBackups(); } catch (e) { listError = e?.message || String(e); }
  const newest = list[0];
  const next = newest ? new Date(Date.parse(newest.createdAt) + cfg.intervalDays * 86400000) : null;
  const state = !cfg.enabled ? 'Desactivada en este equipo.'
    : newest ? `Última copia: ${when(newest.createdAt)}${newest.size ? ` (${size(newest.size)})` : ''}. Próxima: ${next && next > new Date() ? when(next.toISOString()) : 'la próxima vez que abras SIGESTEC con Internet'}.`
    : 'Todavía no hay copias. La primera se hace en unos segundos con Internet, o tocá «Hacer una copia ahora».';
  box.innerHTML = `${head}
    <label class="backup-toggle"><input type="checkbox" id="cloud-backup-enabled" ${cfg.enabled ? 'checked' : ''}> Hacer copias automáticas en la nube</label>
    <label>Frecuencia<select id="cloud-backup-frequency">${CLOUD_BACKUP_INTERVALS.map(i => `<option value="${i.days}" ${i.days === cfg.intervalDays ? 'selected' : ''}>${i.label}</option>`).join('')}</select></label>
    <p class="local-note" id="cloud-backup-status" role="status" aria-live="polite">${esc(message || state)}${cfg.enabled && cfg.lastError && !message ? ` <strong>La última vez no se pudo:</strong> ${esc(cfg.lastError)}` : ''}${listError ? ` <strong>No se pudo ver la lista:</strong> ${esc(listError)}` : ''}</p>
    <div class="backup-actions"><button type="button" class="primary" id="cloud-backup-now">Hacer una copia ahora</button></div>
    ${list.length ? `<ul class="cloud-backup-list">${list.map(b => `<li><span>${esc(when(b.createdAt))}${b.size ? ` · ${esc(size(b.size))}` : ''}</span><button type="button" class="secondary" data-cloud-restore="${esc(b.path)}">Restaurar esta</button></li>`).join('')}</ul>` : ''}`;
  const status = box.querySelector('#cloud-backup-status');
  box.querySelector('#cloud-backup-enabled').onchange = async e => { await saveCloudBackupConfig({ enabled: e.target.checked }); await paint(box, e.target.checked ? 'Copias automáticas activadas.' : 'Copias automáticas desactivadas en este equipo. Las copias guardadas siguen ahí.'); };
  box.querySelector('#cloud-backup-frequency').onchange = async e => { await saveCloudBackupConfig({ intervalDays: Number(e.target.value) }); await paint(box, 'Frecuencia guardada.'); };
  box.querySelector('#cloud-backup-now').onclick = async e => {
    e.target.disabled = true; status.textContent = 'Guardando la copia en la nube…';
    try { const r = await makeCloudBackup(); await paint(box, `Listo: copia guardada en la nube (${r.recordCount} registros, ${size(r.size)}).`); }
    catch (err) { e.target.disabled = false; status.textContent = `No se pudo guardar la copia: ${err.message}`; }
  };
  box.querySelectorAll('[data-cloud-restore]').forEach(button => button.onclick = async () => {
    button.disabled = true; status.textContent = 'Bajando la copia…';
    try { const done = await restoreCloudBackup(button.dataset.cloudRestore, status); if (!done) status.textContent = 'No se restauró nada.'; }
    catch (err) { status.textContent = `No se restauró la copia: ${err.message}`; }
    finally { button.disabled = false; }
  });
}
