// Cambio 122 (v0.6.15): sincronización entre dispositivos con Supabase.
//
// Cómo funciona:
// - Cada alta, modificación o baja de un registro sincronizable queda anotada en sync_outbox dentro de la misma
//   transacción que la escritura (db.js). Sin conexión todo sigue funcionando; la cola espera.
// - «Sincronizar» = subir la cola (RPC apply_sync_operation, con revisión e idempotencia) y después bajar lo que
//   cambió en otros equipos (RPC pull_sync_changes).
// - La primera vez que se vincula un equipo se comparan todos los registros locales con los del servidor.
// - Si el mismo registro cambió en dos equipos, nada se pisa: queda un conflicto y el usuario elige qué versión
//   conservar (decisión de Juan, 2026-12-07).
// - La revisión del servidor conocida para cada registro se guarda en sync_state con la clave m|workspace|tipo|id.
import { get, put, all, transact, reqp } from './db.js';
import { SYNC_STORES, SYNC_CONFIG_KEY, entityFor, isPristineSeed, contentHash, entityKey, metaKey, metaRange, outgoingPayload, mergeIncoming, unionWorkspaces, isWorkspaces, accountIdentity, isIdentity } from './sync-entities.js';
import { getAuthSession, callRpc, listMyWorkspaces, createWorkspace, setActiveWorkspace, uploadSyncBlob, downloadSyncBlob } from './supabase-auth.js';
import { BLOB_BUCKET, externalizePayload, internalizePayload, hasBlobRefs } from './sync-blobs.js';
import { normSearch } from './labor-shared.js';

const DEVICE_KEY = 'primary-device';
const PULL_PAGE = 1000;
const PULL_OVERLAP_MS = 2 * 60 * 1000;  // el cursor se solapa 2 min: las transacciones del servidor pueden confirmar fuera de orden
const AUTO_INTERVAL_MS = 5 * 60 * 1000;
const STORES_FOR_APPLY = [...SYNC_STORES, 'settings', 'sync_state', 'sync_outbox', 'sync_conflicts'];
export { SYNC_STORES as SYNCABLE_STORES };

function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  throw new Error('Este navegador no permite generar identificadores seguros. Abrí SIGESTEC desde HTTPS o localhost.');
}

export async function getOrCreateDevice() {
  let device = await get('sync_devices', DEVICE_KEY);
  if (device) return device;
  device = { id: DEVICE_KEY, deviceId: uuid(), label: `${navigator.userAgentData?.platform || navigator.platform || 'Dispositivo'} · ${new Date().toLocaleDateString('es-AR')}`, createdAt: new Date().toISOString(), protocolVersion: 1 };
  await put('sync_devices', device);
  return device;
}

// ---------- configuración y estado ----------
export async function getSyncConfig() { return (await get('sync_state', SYNC_CONFIG_KEY))?.value || null; }
async function saveSyncConfig(patch) {
  const current = await getSyncConfig() || {};
  const value = { ...current, ...patch };
  await put('sync_state', { key: SYNC_CONFIG_KEY, value });
  return value;
}

let running = null;
let lastRunError = '';
const emit = (type, detail = {}) => { try { globalThis.dispatchEvent?.(new CustomEvent(type, { detail })); } catch (_) {} };

export async function getSyncStatus() {
  const [cfg, session, outbox, conflicts] = await Promise.all([getSyncConfig(), getAuthSession({ refresh: false }).catch(() => null), all('sync_outbox'), all('sync_conflicts')]);
  const mine = cfg?.workspaceId ? outbox.filter(x => x.workspaceId === cfg.workspaceId) : [];
  return {
    signedIn: Boolean(session?.access_token),
    enabled: Boolean(cfg?.enabled && cfg?.workspaceId),
    workspaceName: cfg?.workspaceName || '',
    workspaceId: cfg?.workspaceId || '',
    initialDone: Boolean(cfg?.initialDone),
    pending: mine.filter(x => x.status !== 'error').length,
    errors: mine.filter(x => x.status === 'error'),
    conflicts: conflicts.filter(x => x.workspaceId === cfg?.workspaceId && x.status === 'open').length,
    lastSyncAt: cfg?.lastSyncAt || null,
    lastError: lastRunError || '',
    running: Boolean(running),
    online: typeof navigator === 'undefined' ? true : navigator.onLine !== false
  };
}

// Kept for compatibility with earlier screens.
export async function getSyncReadiness() {
  const device = await getOrCreateDevice();
  const status = await getSyncStatus();
  return { device, pending: status.pending, conflicts: status.conflicts, configured: true, connected: status.signedIn, syncEnabled: status.enabled, lastConnectionCheck: status.lastSyncAt };
}

// ---------- activar / desactivar ----------
export async function listAvailableWorkspaces() {
  const rows = await listMyWorkspaces();
  return (Array.isArray(rows) ? rows : []).map(r => ({ id: r.workspaces?.id || r.workspace_id, name: r.workspaces?.name || 'Espacio de trabajo', role: r.role, ownerId: r.workspaces?.owner_id, createdAt: r.workspaces?.created_at }))
    .filter(w => w.id);
}

// Vincula este equipo a un espacio remoto. Sin espacio elegido: usa el único que haya o crea uno nuevo.
export async function enableSync(workspace = null) {
  const session = await getAuthSession();
  if (!session?.access_token) throw new Error('Iniciá sesión para activar la sincronización.');
  let ws = workspace;
  if (!ws) {
    const list = await listAvailableWorkspaces();
    if (list.length > 1) throw new Error('Tu cuenta tiene más de un espacio de trabajo: elegí cuál usar.');
    ws = list[0] || await createWorkspace('Mi espacio de trabajo');
  }
  if (['viewer'].includes(ws.role)) throw new Error('En ese espacio solo tenés permiso de lectura.');
  await setActiveWorkspace(ws);
  const previous = await getSyncConfig();
  // La cola anterior se descarta: la comparación completa de la primera sincronización detecta cualquier diferencia.
  await transact(['sync_outbox'], 'readwrite', stores => { stores.sync_outbox.clear(); });
  await saveSyncConfig({ enabled: true, userDisabled: false, workspaceId: ws.id, workspaceName: ws.name || 'Espacio de trabajo', userId: session.user?.id || null,
    linkedAt: new Date().toISOString(), initialDone: false, cursor: previous?.workspaceId === ws.id ? previous.cursor || null : null });
  emit('sigestec-sync-status');
  return syncNow({ reason: 'enable' });
}

// Cambio 143: con la sesión iniciada, la sincronización se activa sola (antes había que tocar «Activar
// sincronización»). Solo si la cuenta ya tiene un único espacio de trabajo (no crea ni elige espacios) y si el
// usuario no la desactivó a mano en este equipo (al iniciar sesión de nuevo sí se vuelve a activar).
// La primera unión no pregunta: en cada registro distinto queda el más nuevo (ver initialReconcile).
export async function autoLinkOnLogin({ fromLogin = false, timeoutMs = 20000 } = {}) {
  const cfg = await getSyncConfig(); if (cfg?.enabled) return null;
  if (!fromLogin && cfg?.userDisabled) return null;
  const session = await getAuthSession(); if (!session?.access_token) return null;
  const list = (await listAvailableWorkspaces()).filter(w => w.role !== 'viewer');
  if (list.length !== 1) return null;
  const run = enableSync(list[0]);
  const result = await Promise.race([run, new Promise(resolve => setTimeout(() => resolve({ slow: true }), timeoutMs))]);
  return { linked: true, workspace: list[0].name, ...(result || {}) };
}
export const autoLinkFreshDevice = options => autoLinkOnLogin({ fromLogin: true, ...options });  // Cambio 142 (compatibilidad)

export async function disableSync() {
  await saveSyncConfig({ enabled: false, userDisabled: true, disabledAt: new Date().toISOString() });
  await transact(['sync_outbox'], 'readwrite', stores => { stores.sync_outbox.clear(); });
  emit('sigestec-sync-status');
}

// Después de restaurar un respaldo (que escribe sin pasar por la cola) se vuelve a comparar todo.
// mode 'restore': lo que la copia cambió respecto de la cuenta se pregunta, no se sube solo (Cambio 124).
export async function requestFullReconcile({ mode = 'restore' } = {}) {
  const cfg = await getSyncConfig();
  if (cfg?.enabled) await saveSyncConfig({ initialDone: false, reconcileMode: mode });
}

// ---------- sincronizar ----------
class OfflineError extends Error {}
const isNetworkError = e => e instanceof TypeError || e?.name === 'AbortError';

async function rpc(name, args) {
  try { return await callRpc(name, args); }
  catch (e) { if (isNetworkError(e)) throw new OfflineError('Sin conexión con el servidor.'); throw e; }
}

// Cambio 125: archivos grandes (documentos emitidos, imágenes, adjuntos) en Supabase Storage.
const uploadedBlobs = new Set();
const offlineSafe = async fn => { try { return await fn(); } catch (e) { if (isNetworkError(e)) throw new OfflineError('Sin conexión con el servidor.'); throw e; } };
const blobIO = cfg => ({
  workspaceId: cfg.workspaceId,
  upload: async (path, text) => { if (uploadedBlobs.has(path)) return; await offlineSafe(() => uploadSyncBlob(BLOB_BUCKET, path, text)); uploadedBlobs.add(path); },
  download: path => offlineSafe(() => downloadSyncBlob(BLOB_BUCKET, path))
});
// Completa con sus archivos las filas que se van a aplicar. Las que no se pudieron completar se devuelven aparte.
async function resolveRows(cfg, rows, needed) {
  const failed = [];
  for (const r of rows) {
    if (r.deleted_at || !hasBlobRefs(r.payload) || !needed(r)) continue;
    try { r.payload = await internalizePayload(r.payload, blobIO(cfg)); }
    catch (e) { if (e instanceof OfflineError) throw e; failed.push({ row: r, error: e }); }
  }
  return failed;
}
// Para mostrar un conflicto con su contenido completo (pantalla de conflictos).
export async function resolveConflictPayload(conflict) {
  const cfg = await getSyncConfig();
  if (!conflict?.remotePayload || conflict.remoteDeleted || !hasBlobRefs(conflict.remotePayload) || !cfg?.workspaceId) return conflict?.remotePayload ?? null;
  try { return await internalizePayload(conflict.remotePayload, blobIO(cfg)); } catch { return conflict.remotePayload; }
}

let followUp = null;
export function syncNow(options = {}) {
  // Si ya hay una sincronización en curso, se encadena otra al terminar (pudo haber cambios nuevos mientras tanto).
  if (running) { if (!followUp) followUp = running.then(() => { followUp = null; return syncNow(options); }); return followUp; }
  running = (async () => {
    emit('sigestec-sync-status');
    const exec = () => runSync(options);
    try {
      const result = globalThis.navigator?.locks?.request
        ? await navigator.locks.request('sigestec-sync', { ifAvailable: true }, lock => lock ? exec() : { skipped: 'otra pestaña está sincronizando' })
        : await exec();
      lastRunError = '';
      return result;
    } catch (e) {
      lastRunError = e instanceof OfflineError ? 'Sin conexión: los cambios quedan en espera.' : (e?.message || String(e));
      return { error: lastRunError, offline: e instanceof OfflineError };
    } finally {
      running = null;
      emit('sigestec-sync-status');
    }
  })();
  return running;
}

async function runSync() {
  const cfg = await getSyncConfig();
  if (!cfg?.enabled || !cfg.workspaceId) return { skipped: 'desactivada' };
  const session = await getAuthSession();
  if (!session?.access_token) throw new Error('La sesión venció: volvé a iniciar sesión para sincronizar.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new OfflineError('Sin conexión.');
  const stats = { uploaded: 0, received: 0, conflicts: 0, errors: 0 };
  if (!cfg.initialDone) await initialReconcile(cfg, stats);
  await pushOutbox(cfg, stats);
  await pullChanges(cfg, stats);
  await saveSyncConfig({ lastSyncAt: new Date().toISOString(), initialDone: true, reconcileMode: null });
  if (stats.received) emit('sigestec-sync-applied', { count: stats.received });
  return stats;
}

// ---------- utilidades locales ----------
const metaOf = (stores, ws, type, id) => reqp(stores.sync_state.get(metaKey(ws, type, id))).then(r => r?.value || null);
const setMeta = (stores, ws, type, id, value) => stores.sync_state.put({ key: metaKey(ws, type, id), value });

async function readAllMeta(ws) {
  const [lo, hi] = metaRange(ws);
  const rows = await transact(['sync_state'], 'readonly', stores => reqp(stores.sync_state.getAll(IDBKeyRange.bound(lo, hi))));
  const map = new Map();
  for (const row of rows) { const [, , type, ...rest] = row.key.split('|'); map.set(entityKey(type, rest.join('|')), row.value); }
  return map;
}

// Todos los registros locales sincronizables, indexados por entidad.
async function readLocalEntities() {
  const map = new Map();
  for (const storeName of [...SYNC_STORES, 'settings']) {
    const rows = await all(storeName);
    for (const value of rows) {
      const key = storeName === 'settings' ? value.key : value.id;
      const ent = entityFor(storeName, key, value);
      if (!ent || isPristineSeed(storeName, value)) continue;
      map.set(entityKey(ent.entityType, ent.entityId), { ...ent, storeName, localKey: key, value });
    }
  }
  return map;
}

const storeForType = type => (type === 'settings' ? 'settings' : SYNC_STORES.includes(type) ? type : null);

// Busca el registro local que corresponde a una entidad remota (dentro de una transacción).
async function findLocal(stores, type, id) {
  const storeName = storeForType(type);
  if (!storeName) return null;
  if (type === 'materials' && id.startsWith('lib:')) {
    const name = id.slice(4);
    const rows = await reqp(stores.materials.getAll());
    const value = rows.find(r => r.isLibrary && normSearch(r.name) === name);
    return value ? { storeName, localKey: value.id, value } : { storeName, localKey: null, value: null };
  }
  let value = await reqp(stores[storeName].get(id));
  let localKey = id;
  if (value === undefined && /^\d+$/.test(id)) { value = await reqp(stores[storeName].get(Number(id))); if (value !== undefined) localKey = Number(id); }
  return { storeName, localKey, value: value ?? null };
}

// Escribe en local lo que vino del servidor (sin anotarlo en la cola).
async function applyRemoteLocally(stores, type, id, payload, deleted, local) {
  const storeName = storeForType(type);
  if (!storeName) return false;
  if (deleted) { if (local?.value) stores[storeName].delete(local.localKey); return Boolean(local?.value); }
  let value = mergeIncoming(type, id, payload, local?.value || null);
  if (type === 'materials' && id.startsWith('lib:')) {
    let targetId = local?.value?.id || payload.id;
    if (!local?.value && targetId) { const taken = await reqp(stores.materials.get(targetId)); if (taken && !(taken.isLibrary && normSearch(taken.name) === id.slice(4))) targetId = `library-sync-${uuid()}`; }
    value = { ...payload, id: targetId || `library-sync-${uuid()}` };
  }
  stores[storeName].put(value);
  return true;
}

function newOutboxEntry(cfg, ent, operation) {
  return { operationId: entityKey(ent.entityType, ent.entityId), entityType: ent.entityType, entityId: ent.entityId, storeName: ent.storeName, localKey: ent.localKey,
    operation, opUuid: uuid(), workspaceId: cfg.workspaceId, status: 'pending', attemptCount: 0, createdAt: new Date().toISOString(), seq: Date.now() * 1000 };
}

function conflictRecord(cfg, ent, local, remote) {
  return { id: `${cfg.workspaceId}|${entityKey(ent.entityType, ent.entityId)}`, workspaceId: cfg.workspaceId, entityType: ent.entityType, entityId: ent.entityId,
    storeName: ent.storeName || storeForType(ent.entityType), localKey: ent.localKey ?? null, status: 'open', detectedAt: new Date().toISOString(),
    localSnapshot: local ?? null, localDeleted: !local,
    remotePayload: remote.deleted ? (remote.payload || null) : remote.payload, remoteDeleted: Boolean(remote.deleted), remoteRevision: Number(remote.revision) };
}

// Oficios activos distintos: se guardan los de los dos equipos y, si hace falta, se sube la unión.
async function mergeWorkspacesLocally(stores, cfg, ent, localValue, remotePayload, rev, remoteHash) {
  const merged = unionWorkspaces(localValue, remotePayload);
  stores.settings.put(merged);
  setMeta(stores, cfg.workspaceId, 'settings', 'workspaces', { rev, hash: remoteHash });
  if (contentHash('settings', 'workspaces', merged) !== remoteHash) stores.sync_outbox.put(newOutboxEntry(cfg, { ...ent, storeName: 'settings', localKey: 'workspaces' }, 'upsert'));
}

// ---------- bajar del servidor ----------
async function fetchRemote(cfg, since) {
  const rows = [];
  let cursor = since;
  for (let guard = 0; guard < 200; guard++) {
    const page = await rpc('pull_sync_changes', { p_workspace_id: cfg.workspaceId, p_since: cursor, p_limit: PULL_PAGE });
    const list = Array.isArray(page) ? page : [];
    rows.push(...list);
    if (list.length < PULL_PAGE) break;
    const last = list[list.length - 1].updated_at;
    if (last === cursor) break;  // página llena con la misma hora: no puede avanzar más
    cursor = last;
  }
  // Una sola fila por entidad: la de revisión más alta.
  const latest = new Map();
  for (const r of rows) { const k = entityKey(r.entity_type, r.entity_id); const prev = latest.get(k); if (!prev || Number(r.revision) > Number(prev.revision)) latest.set(k, r); }
  const maxUpdated = rows.reduce((m, r) => (!m || r.updated_at > m ? r.updated_at : m), null);
  return { rows: [...latest.values()], maxUpdated };
}

const cursorWithOverlap = cursor => (cursor ? new Date(Date.parse(cursor) - PULL_OVERLAP_MS).toISOString() : '1970-01-01T00:00:00Z');
const laterCursor = (a, b) => (!a ? b : !b ? a : (Date.parse(b) > Date.parse(a) ? b : a));

async function pullChanges(cfg, stats) {
  const fetched = await fetchRemote(cfg, cursorWithOverlap(cfg.cursor));
  const { maxUpdated } = fetched;
  const metas = await readAllMeta(cfg.workspaceId);
  const failed = await resolveRows(cfg, fetched.rows, r => { const m = metas.get(entityKey(r.entity_type, r.entity_id)); return !m || m.rev < Number(r.revision); });
  const skip = new Set(failed.map(f => f.row));
  const rows = fetched.rows.filter(r => !skip.has(r));
  if (rows.length) await transact(STORES_FOR_APPLY, 'readwrite', async stores => {
    for (const r of rows) {
      const type = r.entity_type, id = r.entity_id, rev = Number(r.revision), deleted = Boolean(r.deleted_at);
      if (!storeForType(type)) continue;
      const ek = entityKey(type, id);
      const conflict = await reqp(stores.sync_conflicts.get(`${cfg.workspaceId}|${ek}`));
      if (conflict?.status === 'open') {
        if (rev > conflict.remoteRevision) stores.sync_conflicts.put({ ...conflict, remotePayload: r.payload, remoteDeleted: deleted, remoteRevision: rev });
        continue;
      }
      const meta = await metaOf(stores, cfg.workspaceId, type, id);
      if (meta && meta.rev >= rev) continue;
      const local = await findLocal(stores, type, id);
      const pending = await reqp(stores.sync_outbox.get(ek));
      const remoteHash = deleted ? null : contentHash(type, id, r.payload);
      if (pending) {
        // Hay un cambio local sin subir: si es idéntico se adopta la revisión; si no, la próxima subida avisará el conflicto.
        if (!deleted && local?.value && contentHash(type, id, local.value) === remoteHash) { setMeta(stores, cfg.workspaceId, type, id, { rev, hash: remoteHash }); stores.sync_outbox.delete(ek); }
        continue;
      }
      if (await applyRemoteLocally(stores, type, id, r.payload, deleted, local)) stats.received++;
      else if (!deleted) stats.received++;
      setMeta(stores, cfg.workspaceId, type, id, { rev, hash: remoteHash, deleted });
    }
  }, { silent: true });
  // Si algún archivo no se pudo bajar, el cursor no avanza: se vuelve a intentar en la próxima sincronización.
  if (failed.length) { stats.errors += failed.length; throw new Error(failed[0].error?.message || 'No se pudo bajar un archivo de la nube.'); }
  const next = laterCursor(cfg.cursor, maxUpdated);
  if (next !== cfg.cursor) { cfg.cursor = next; await saveSyncConfig({ cursor: next }); }
}

// ---------- primera vinculación: comparación completa ----------
// Cambio 143: fecha de la última modificación que guarda el propio registro (0 si no tiene).
function changedAt(value) {
  const t = Date.parse(value?.updatedAt || value?.updated_at || value?.value?.updatedAt || '');
  return Number.isFinite(t) ? t : 0;
}
async function initialReconcile(cfg, stats) {
  const fetched = await fetchRemote(cfg, '1970-01-01T00:00:00Z');
  const { maxUpdated } = fetched;
  const locals = await readLocalEntities();
  const metas = await readAllMeta(cfg.workspaceId);
  const failed = await resolveRows(cfg, fetched.rows, r => { const l = locals.get(entityKey(r.entity_type, r.entity_id)); return !l || contentHash(l.entityType, l.entityId, l.value) !== contentHash(r.entity_type, r.entity_id, r.payload); });
  if (failed.length) throw new Error(failed[0].error?.message || 'No se pudo bajar un archivo de la nube.');
  const rows = fetched.rows;
  const remoteKeys = new Set();
  await transact(STORES_FOR_APPLY, 'readwrite', async stores => {
    for (const r of rows) {
      const type = r.entity_type, id = r.entity_id, rev = Number(r.revision), deleted = Boolean(r.deleted_at);
      if (!storeForType(type)) continue;
      const ek = entityKey(type, id); remoteKeys.add(ek);
      const meta = metas.get(ek) || null;
      const localEnt = locals.get(ek) || null;
      const remoteHash = deleted ? null : contentHash(type, id, r.payload);
      const ent = localEnt || { entityType: type, entityId: id, storeName: storeForType(type), localKey: null };
      if (!localEnt) {
        // No existe en este equipo. Si nunca lo tuvo (o ya estaba borrado), se baja. Si el registro estaba
        // sincronizado y se borró aquí sin pasar por la cola, se respeta la versión del servidor igual (no se pierde nada).
        if (!deleted) { const local = await findLocal(stores, type, id); if (!local?.value || isPristineSeed(local.storeName, local.value)) { await applyRemoteLocally(stores, type, id, r.payload, false, local); stats.received++; } }
        setMeta(stores, cfg.workspaceId, type, id, { rev, hash: remoteHash, deleted });
        continue;
      }
      const localHash = contentHash(type, id, localEnt.value);
      // Cambio 143: primera unión de este equipo con el registro (sin historia en común): no se pregunta, queda el
      // más nuevo. Así una copia vieja restaurada no pisa lo que se cargó después en otro equipo, y lo que este
      // equipo cambió después sí se sube. Sin fecha local, gana la cuenta.
      const firstJoin = !meta && cfg.reconcileMode !== 'restore' && !isIdentity(type, id) && !isWorkspaces(type, id);
      if (firstJoin && deleted) {
        if (changedAt(localEnt.value) > (Date.parse(r.deleted_at) || 0)) { setMeta(stores, cfg.workspaceId, type, id, { rev, hash: null, deleted: true }); stores.sync_outbox.put(newOutboxEntry(cfg, ent, 'upsert')); stats.keptLocal = (stats.keptLocal || 0) + 1; }
        else { await applyRemoteLocally(stores, type, id, null, true, localEnt); stats.received++; setMeta(stores, cfg.workspaceId, type, id, { rev, hash: null, deleted: true }); }
        continue;
      }
      if (firstJoin && localHash !== remoteHash) {
        setMeta(stores, cfg.workspaceId, type, id, { rev, hash: remoteHash });
        if (changedAt(localEnt.value) > (changedAt(r.payload) || Date.parse(r.updated_at) || 0)) { stores.sync_outbox.put(newOutboxEntry(cfg, ent, 'upsert')); stats.keptLocal = (stats.keptLocal || 0) + 1; }
        else { await applyRemoteLocally(stores, type, id, r.payload, false, localEnt); stats.received++; }
        continue;
      }
      if (deleted) {
        if (meta && meta.hash === localHash) { await applyRemoteLocally(stores, type, id, null, true, localEnt); stats.received++; setMeta(stores, cfg.workspaceId, type, id, { rev, hash: null, deleted: true }); }
        else { stores.sync_conflicts.put(conflictRecord(cfg, ent, localEnt.value, r)); stats.conflicts++; }
        continue;
      }
      if (localHash === remoteHash) { setMeta(stores, cfg.workspaceId, type, id, { rev, hash: remoteHash }); continue; }
      // Cambió solo aquí. Después de restaurar una copia, eso puede ser una versión VIEJA: se pregunta (Cambio 124).
      if (meta && meta.rev === rev) {
        if (isWorkspaces(type, id)) { await mergeWorkspacesLocally(stores, cfg, ent, localEnt.value, r.payload, rev, remoteHash); continue; }
        if (cfg.reconcileMode === 'restore') { stores.sync_conflicts.put({ ...conflictRecord(cfg, ent, localEnt.value, r), fromRestore: true }); stats.conflicts++; continue; }
        stores.sync_outbox.put(newOutboxEntry(cfg, ent, 'upsert')); continue;
      }
      if (meta && meta.rev < rev && meta.hash === localHash) {                                                        // cambió solo en el servidor
        await applyRemoteLocally(stores, type, id, r.payload, false, localEnt); stats.received++;
        setMeta(stores, cfg.workspaceId, type, id, { rev, hash: remoteHash }); continue;
      }
      if (isWorkspaces(type, id)) { await mergeWorkspacesLocally(stores, cfg, ent, localEnt.value, r.payload, rev, remoteHash); continue; }
      // Cambio 129: equipo que se suma a la cuenta (nunca sincronizó su perfil): toma el de la cuenta, sin conflicto.
      if (isIdentity(type, id) && !meta && cfg.reconcileMode !== 'restore') {
        const merged = accountIdentity(localEnt.value, r.payload);
        stores.settings.put(merged); stats.received++;
        setMeta(stores, cfg.workspaceId, type, id, { rev, hash: remoteHash });
        if (contentHash(type, id, merged) !== remoteHash) stores.sync_outbox.put(newOutboxEntry(cfg, { ...ent, storeName: 'settings', localKey: 'identity' }, 'upsert'));
        continue;
      }
      stores.sync_conflicts.put(conflictRecord(cfg, ent, localEnt.value, r)); stats.conflicts++;                      // cambió en los dos
    }
    // Lo que solo existe en este equipo se sube como alta.
    for (const [ek, ent] of locals) {
      if (remoteKeys.has(ek)) continue;
      stores.sync_state.delete(metaKey(cfg.workspaceId, ent.entityType, ent.entityId));
      stores.sync_outbox.put(newOutboxEntry(cfg, ent, 'upsert'));
    }
  }, { silent: true });
  if (maxUpdated) { cfg.cursor = laterCursor(cfg.cursor, maxUpdated); await saveSyncConfig({ cursor: cfg.cursor }); }
}

// ---------- subir la cola ----------
async function pushOutbox(cfg, stats) {
  const entries = (await all('sync_outbox')).filter(e => e.workspaceId === cfg.workspaceId && e.status !== 'error').sort((a, b) => a.seq - b.seq);
  for (const entry of entries) {
    let retried = false;
    for (;;) {
      const step = await prepareEntry(cfg, entry);
      if (!step) break;  // no hacía falta subirla
      if (step.operation === 'upsert') {
        step.localValue = step.payload;
        try { step.payload = await externalizePayload(step.payload, { ...blobIO(cfg), wholeHash: step.hash }); }
        catch (e) {
          if (e instanceof OfflineError) throw e;
          if (e?.status === 401) throw new Error('La sesión venció: volvé a iniciar sesión para sincronizar.');
          await markEntryError(entry, e); stats.errors++; break;
        }
      }
      let res;
      try {
        res = await rpc('apply_sync_operation', { p_workspace_id: cfg.workspaceId, p_operation_id: step.opUuid, p_entity_type: entry.entityType, p_entity_id: entry.entityId,
          p_operation: step.operation, p_base_revision: step.base, p_payload: step.payload || {} });
      } catch (e) {
        if (e instanceof OfflineError) throw e;
        if (e?.status === 401 || /JWT|AUTH_REQUIRED/i.test(e?.message || '')) throw new Error('La sesión venció: volvé a iniciar sesión para sincronizar.');
        await markEntryError(entry, e); stats.errors++; break;
      }
      const outcome = await handleResult(cfg, entry, step, res, retried);
      if (outcome === 'applied') stats.uploaded++;
      if (outcome === 'conflict') stats.conflicts++;
      if (outcome === 'retry' && !retried) { retried = true; continue; }
      break;
    }
  }
}

// Lee el estado actual del registro y decide qué mandar. Devuelve null si no hace falta subir nada.
async function prepareEntry(cfg, entry) {
  return transact(STORES_FOR_APPLY, 'readwrite', async stores => {
    const current = await reqp(stores.sync_outbox.get(entry.operationId));
    if (!current) return null;
    const meta = await metaOf(stores, cfg.workspaceId, current.entityType, current.entityId);
    let value = null;
    if (current.operation === 'upsert') {
      value = current.localKey === null || current.localKey === undefined ? null : await reqp(stores[current.storeName].get(current.localKey));
      if (value === undefined || value === null || isPristineSeed(current.storeName, value)) { stores.sync_outbox.delete(current.operationId); return null; }
      const hash = contentHash(current.entityType, current.entityId, value);
      if (meta && !meta.deleted && meta.hash === hash) { stores.sync_outbox.delete(current.operationId); return null; }
      stores.sync_outbox.put({ ...current, lastSentHash: hash, attemptCount: (current.attemptCount || 0) + 1, lastAttemptAt: new Date().toISOString() });
      return { opUuid: current.opUuid, operation: 'upsert', base: meta?.rev ?? 0, payload: outgoingPayload(current.entityType, current.entityId, value), hash };
    }
    if (!meta || meta.deleted) { stores.sync_outbox.delete(current.operationId); return null; }  // el servidor nunca lo tuvo o ya está borrado
    stores.sync_outbox.put({ ...current, attemptCount: (current.attemptCount || 0) + 1, lastAttemptAt: new Date().toISOString() });
    return { opUuid: current.opUuid, operation: 'delete', base: meta.rev, payload: null, hash: null };
  }, { silent: true });
}

async function markEntryError(entry, error) {
  await transact(['sync_outbox'], 'readwrite', async stores => {
    const current = await reqp(stores.sync_outbox.get(entry.operationId));
    if (current) stores.sync_outbox.put({ ...current, status: 'error', lastError: String(error?.message || error).slice(0, 300) });
  }, { silent: true });
}

async function handleResult(cfg, entry, step, res, retried) {
  return transact(STORES_FOR_APPLY, 'readwrite', async stores => {
    const current = await reqp(stores.sync_outbox.get(entry.operationId));
    const sameOp = current && current.opUuid === step.opUuid;
    const { entityType: type, entityId: id } = entry;
    if (res?.status === 'applied') {
      setMeta(stores, cfg.workspaceId, type, id, { rev: Number(res.revision), hash: step.hash, deleted: step.operation === 'delete' });
      if (sameOp) stores.sync_outbox.delete(entry.operationId);
      return 'applied';
    }
    if (res?.status !== 'conflict') { if (current) stores.sync_outbox.put({ ...current, status: 'error', lastError: 'Respuesta inesperada del servidor.' }); return 'error'; }
    const remoteRev = Number(res.currentRevision);
    const remoteDeleted = Boolean(res.currentDeletedAt);
    const remoteHash = res.currentPayload && !remoteDeleted ? contentHash(type, id, res.currentPayload) : null;
    // Igual en los dos lados: no hay conflicto real.
    if ((step.operation === 'delete' && remoteDeleted) || (step.operation === 'upsert' && !remoteDeleted && remoteHash === step.hash)) {
      setMeta(stores, cfg.workspaceId, type, id, { rev: remoteRev, hash: remoteHash, deleted: remoteDeleted });
      if (sameOp) stores.sync_outbox.delete(entry.operationId);
      return 'same';
    }
    // Un envío anterior de este equipo llegó pero se perdió la respuesta: se adopta esa revisión y se reintenta.
    if (!retried && current?.lastSentHashPrev && remoteHash === current.lastSentHashPrev) {
      setMeta(stores, cfg.workspaceId, type, id, { rev: remoteRev, hash: remoteHash });
      // operation_id nuevo: el anterior ya tiene recibo (conflicto) en el servidor y devolvería lo mismo.
      const { lastSentHashPrev: _prev, ...rest } = current;
      stores.sync_outbox.put({ ...rest, opUuid: uuid() });
      return 'retry';
    }
    if (isWorkspaces(type, id) && step.operation === 'upsert' && !remoteDeleted && res.currentPayload) {
      const localNow = await reqp(stores.settings.get('workspaces'));
      const merged = unionWorkspaces(localNow, res.currentPayload);
      stores.settings.put(merged);
      setMeta(stores, cfg.workspaceId, type, id, { rev: remoteRev, hash: remoteHash });
      if (current) stores.sync_outbox.put({ ...current, opUuid: uuid() });
      return retried ? 'same' : 'retry';
    }
    const local = step.operation === 'upsert' ? (step.localValue ?? step.payload) : null;
    stores.sync_conflicts.put(conflictRecord(cfg, entry, local, { payload: res.currentPayload, deleted: remoteDeleted, revision: remoteRev }));
    if (current) stores.sync_outbox.delete(entry.operationId);
    return 'conflict';
  }, { silent: true });
}

// ---------- conflictos ----------
export async function listConflicts() {
  const cfg = await getSyncConfig();
  return (await all('sync_conflicts')).filter(c => c.workspaceId === cfg?.workspaceId && c.status === 'open').sort((a, b) => String(a.detectedAt).localeCompare(String(b.detectedAt)));
}

// choice: 'local' (quedarse con la versión de este equipo) o 'remote' (usar la del otro equipo).
export async function resolveConflict(conflictId, choice) {
  const cfg = await getSyncConfig();
  if (!cfg?.workspaceId) throw new Error('La sincronización no está activa.');
  // Cambio 125: si la versión del otro equipo trae archivos, se bajan antes de abrir la transacción.
  const before = await get('sync_conflicts', conflictId);
  const fullRemote = choice === 'remote' && before && !before.remoteDeleted && hasBlobRefs(before.remotePayload)
    ? await internalizePayload(before.remotePayload, blobIO(cfg)) : null;
  await transact(STORES_FOR_APPLY, 'readwrite', async stores => {
    let c = await reqp(stores.sync_conflicts.get(conflictId));
    if (!c || c.status !== 'open') return;
    if (fullRemote) { if (c.remoteRevision !== before.remoteRevision) return; c = { ...c, remotePayload: fullRemote }; }
    const remoteHash = c.remoteDeleted ? null : contentHash(c.entityType, c.entityId, c.remotePayload);
    const local = await findLocal(stores, c.entityType, c.entityId);
    if (choice === 'remote') {
      await applyRemoteLocally(stores, c.entityType, c.entityId, c.remotePayload, c.remoteDeleted, local);
      setMeta(stores, cfg.workspaceId, c.entityType, c.entityId, { rev: c.remoteRevision, hash: remoteHash, deleted: c.remoteDeleted });
    } else {
      // Se toma como base la revisión del servidor y se vuelve a subir lo que hay hoy en este equipo.
      setMeta(stores, cfg.workspaceId, c.entityType, c.entityId, { rev: c.remoteRevision, hash: remoteHash, deleted: c.remoteDeleted });
      const ent = { entityType: c.entityType, entityId: c.entityId, storeName: local?.storeName || c.storeName, localKey: local?.localKey ?? c.localKey };
      if (local?.value) stores.sync_outbox.put(newOutboxEntry(cfg, ent, 'upsert'));
      else if (!c.remoteDeleted) stores.sync_outbox.put(newOutboxEntry(cfg, ent, 'delete'));
    }
    stores.sync_conflicts.delete(conflictId);
  }, { silent: true });
  emit('sigestec-sync-status');
  if (choice === 'remote') emit('sigestec-sync-applied', { count: 1 });
  syncNow({ reason: 'conflict' });
}

// Errores permanentes (por ejemplo, un registro de más de 1 MB): volver a intentar o descartar el envío.
export async function retryErrors() {
  await transact(['sync_outbox'], 'readwrite', async stores => {
    for (const e of await reqp(stores.sync_outbox.getAll())) if (e.status === 'error') stores.sync_outbox.put({ ...e, status: 'pending', lastError: '' });
  }, { silent: true });
  return syncNow({ reason: 'retry' });
}

// ---------- sincronización automática ----------
let autoStarted = false, debounceTimer = null;
export function startAutoSync() {
  if (autoStarted || typeof window === 'undefined') return;
  autoStarted = true;
  const maybe = async reason => { const cfg = await getSyncConfig(); if (cfg?.enabled) syncNow({ reason }); };
  window.addEventListener('online', () => maybe('online'));
  window.addEventListener('sigestec-sync-queued', () => { clearTimeout(debounceTimer); debounceTimer = setTimeout(() => maybe('local-change'), 4000); });
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    const cfg = await getSyncConfig();
    if (cfg?.enabled && (!cfg.lastSyncAt || Date.now() - Date.parse(cfg.lastSyncAt) > 60000)) syncNow({ reason: 'visible' });
  });
  setInterval(() => { if (document.visibilityState === 'visible') maybe('interval'); }, AUTO_INTERVAL_MS);
  maybe('start');
}
