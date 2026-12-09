// Cambio 126 (v0.6.20): copia de seguridad automática en la nube, al estilo de WhatsApp.
// Cada tanto (diaria, semanal o mensual) SIGESTEC arma la misma copia que «Descargar copia de seguridad», la comprime
// y la guarda en la carpeta privada de tu espacio de trabajo en Supabase (<workspace>/copias/). Se conservan las
// últimas 5. Como los datos ya se sincronizan, alcanza con UNA copia por cuenta: si otro equipo ya hizo la copia del
// período, este no hace otra. Restaurar usa el mismo camino que restaurar un archivo (pregunta antes de pisar).
import { get, put } from './db.js';
import { buildBackup, restoreBackupObject } from './backup.js';
import { uploadStorageFile, downloadStorageFile, listStorageFolder, deleteStorageFiles, getAuthSession } from './supabase-auth.js';
import { BLOB_BUCKET } from './sync-blobs.js';

const CONFIG_KEY = 'cloud-backup';
export const CLOUD_BACKUP_KEEP = 5;
export const CLOUD_BACKUP_INTERVALS = Object.freeze([{ days: 1, label: 'Todos los días' }, { days: 7, label: 'Una vez por semana' }, { days: 30, label: 'Una vez por mes' }]);
const DAY = 86400000;
const START_DELAY_MS = 20000;          // al abrir la app, espera un rato para no competir con la carga
const CHECK_EVERY_MS = 60 * 60 * 1000; // con la app abierta, vuelve a fijarse cada hora

export async function getCloudBackupConfig() {
  const value = (await get('sync_state', CONFIG_KEY))?.value || {};
  // Activada por defecto (semanal) cuando hay sincronización: tus datos ya están en tu cuenta, esto solo guarda fotos del pasado.
  return { enabled: value.enabled !== false, intervalDays: [1, 7, 30].includes(Number(value.intervalDays)) ? Number(value.intervalDays) : 7, lastAt: value.lastAt || null, lastSize: value.lastSize || 0, lastError: value.lastError || '' };
}
export async function saveCloudBackupConfig(patch) {
  const current = (await get('sync_state', CONFIG_KEY))?.value || {};
  await put('sync_state', { key: CONFIG_KEY, value: { ...current, ...patch } });
}

async function workspaceId() {
  const cfg = (await get('sync_state', 'sync-config'))?.value;
  return cfg?.enabled && cfg.workspaceId ? cfg.workspaceId : null;
}
// Lista para la pantalla: si la copia en la nube se puede usar y por qué no.
export async function cloudBackupReadiness() {
  const session = await getAuthSession({ refresh: false });
  if (!session?.access_token) return { ready: false, reason: 'Iniciá sesión para guardar copias en la nube.' };
  if (!(await workspaceId())) return { ready: false, reason: 'Activá la sincronización entre equipos (Mi perfil › Sincronización entre equipos): la copia se guarda en tu cuenta.' };
  return { ready: true };
}

const folder = ws => `${ws}/copias`;
const stamp = date => date.toISOString().replace(/[:.]/g, '-');
const supportsGzip = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

async function gzip(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
async function gunzip(buffer) {
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

// Copias guardadas, la más nueva primero: [{ path, name, createdAt, size }].
export async function listCloudBackups() {
  const ws = await workspaceId();
  if (!ws) return [];
  const rows = await listStorageFolder(BLOB_BUCKET, folder(ws));
  return rows.filter(r => /^SIGESTEC-copia-.*\.json(\.gz)?$/.test(r.name))
    .map(r => ({ path: `${folder(ws)}/${r.name}`, name: r.name, createdAt: r.created_at || dateFromName(r.name), size: Number(r.metadata?.size || 0) }))
    .sort((a, b) => b.name.localeCompare(a.name));
}
function dateFromName(name) {
  const m = name.match(/SIGESTEC-copia-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z/);
  return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z` : null;
}

// Hace una copia ahora. Devuelve { ok, size, path } o lanza un error con un mensaje para el usuario.
export async function makeCloudBackup({ kind = 'nube' } = {}) {
  const ws = await workspaceId();
  if (!ws) throw new Error('Activá la sincronización entre equipos para guardar copias en la nube.');
  const backup = await buildBackup(kind);
  const text = JSON.stringify(backup);
  const gz = supportsGzip();
  const body = gz ? await gzip(text) : text;
  const name = `SIGESTEC-copia-${stamp(new Date(backup.createdAt))}.json${gz ? '.gz' : ''}`;
  const path = `${folder(ws)}/${name}`;
  await uploadStorageFile(BLOB_BUCKET, path, body, gz ? 'application/gzip' : 'application/json');
  const size = body.byteLength ?? body.length;
  await saveCloudBackupConfig({ lastAt: backup.createdAt, lastSize: size, lastError: '' });
  // Se conservan las últimas CLOUD_BACKUP_KEEP. Si borrar falla, no es grave: queda una copia de más.
  try {
    const list = await listCloudBackups();
    const old = list.slice(CLOUD_BACKUP_KEEP).map(b => b.path);
    if (old.length) await deleteStorageFiles(BLOB_BUCKET, old);
  } catch { /* se intenta de nuevo en la próxima copia */ }
  window.dispatchEvent?.(new CustomEvent('sigestec-cloud-backup', { detail: { path, size } }));
  return { ok: true, size, path, recordCount: backup.integrity.recordCount };
}

export async function downloadCloudBackup(path) {
  const buffer = await downloadStorageFile(BLOB_BUCKET, path);
  const text = path.endsWith('.gz') ? await gunzip(buffer) : new TextDecoder().decode(buffer);
  return JSON.parse(text);
}
export async function restoreCloudBackup(path, status) {
  const backup = await downloadCloudBackup(path);
  return restoreBackupObject(backup, status, { origin: 'nube' });
}

// ¿Toca hacer una copia? Mira la copia más nueva de la cuenta (de cualquier equipo), no solo la de este.
export async function cloudBackupDue(now = Date.now()) {
  const cfg = await getCloudBackupConfig();
  if (!cfg.enabled || !(await cloudBackupReadiness()).ready) return false;
  const newest = (await listCloudBackups())[0];
  const last = Date.parse(newest?.createdAt || cfg.lastAt || '') || 0;
  return !last || now - last >= cfg.intervalDays * DAY - 60 * 60 * 1000; // una hora de margen
}

let running = null;
export async function runCloudBackupIfDue() {
  if (running) return running;
  running = (async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return { skipped: 'sin conexión' };
      if (!(await cloudBackupDue())) return { skipped: 'no corresponde' };
      return await makeCloudBackup();
    } catch (e) {
      await saveCloudBackupConfig({ lastError: e?.message || String(e) }).catch(() => {});
      return { error: e?.message || String(e) };
    } finally { running = null; }
  })();
  return running;
}

let started = false;
export function startCloudBackupSchedule() {
  if (started || typeof window === 'undefined') return;
  started = true;
  setTimeout(() => runCloudBackupIfDue(), START_DELAY_MS);
  setInterval(() => { if (document.visibilityState === 'visible') runCloudBackupIfDue(); }, CHECK_EVERY_MS);
}
