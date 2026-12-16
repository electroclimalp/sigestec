import { isSyncStore, entityFor, entityKey, SYNC_CONFIG_KEY } from './sync-entities.js';
let DB_NAME = 'gestion-tecnica';
const DB_VERSION = 20;

// Solo para pruebas automáticas: permite usar una base descartable sin tocar los datos reales.
// Debe llamarse antes de la primera operación. No se usa en la aplicación.
// Cambio 120: nombre de la base local, para poder borrarla completa si el usuario lo pide al eliminar su cuenta.
export function databaseName() { return DB_NAME; }
export function useDatabase(name) {
  closeConnection();
  DB_NAME = String(name);
}

// Una sola conexión compartida. Antes cada all/get/put/remove abría una conexión nueva y nunca la cerraba:
// cualquier ventana abierta con la versión anterior impedía subir la versión de IndexedDB (la actualización quedaba colgada).
let connectionPromise = null;
const notify = (type, detail) => { try { globalThis.dispatchEvent?.(new CustomEvent(type, { detail })); } catch (_) {} };
function closeConnection() {
  const pending = connectionPromise; connectionPromise = null;
  pending?.then(db => db.close(), () => {});
}

// Compatibilidad: los valores persistidos se conservan exactamente como llegan.
// No aplicar redondeos globales a datos técnicos, magnitudes eléctricas ni importes.
export function normalizeStoredValue(value) {
  return value;
}

export function openDB() {
  if (connectionPromise) return connectionPromise;
  connectionPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    // Otra ventana (versión más nueva) necesita actualizar la base: cerramos para no bloquearla.
    // La próxima operación reabre; si esta ventana quedó vieja, fallará con VersionError y se avisa.
    request.onblocked = () => notify('sigestec-db-blocked', { name: DB_NAME, version: DB_VERSION });
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('clients')) {
        const store = db.createObjectStore('clients', { keyPath: 'id' });
        store.createIndex('name', 'name', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('properties')) {
        const store = db.createObjectStore('properties', { keyPath: 'id' });
        store.createIndex('clientId', 'clientId', { unique: false });
      }
      if (!db.objectStoreNames.contains('jobs')) {
        const store = db.createObjectStore('jobs', { keyPath: 'id' });
        store.createIndex('clientId', 'clientId', { unique: false });
        store.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('dpms_calculations')) {
        const store = db.createObjectStore('dpms_calculations', { keyPath: 'id' });
        store.createIndex('jobId', 'jobId', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('measurements')) {
        const store = db.createObjectStore('measurements', { keyPath: 'id' });
        store.createIndex('jobId', 'jobId', { unique: false });
        store.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('instruments')) {
        const store = db.createObjectStore('instruments', { keyPath: 'id' });
        store.createIndex('active', 'active', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('labor_regions')) db.createObjectStore('labor_regions', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('labor_custom_items')) db.createObjectStore('labor_custom_items', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('materials')) { const store = db.createObjectStore('materials', { keyPath: 'id' }); store.createIndex('category', 'category', { unique: false }); store.createIndex('updatedAt', 'updatedAt', { unique: false }); }
      if (!db.objectStoreNames.contains('material_lists')) { const store = db.createObjectStore('material_lists', { keyPath: 'id' }); store.createIndex('clientId', 'clientId', { unique: false }); store.createIndex('updatedAt', 'updatedAt', { unique: false }); }
      if (!db.objectStoreNames.contains('labor_quotes')) {
        const store = db.createObjectStore('labor_quotes', { keyPath: 'id' });
        store.createIndex('clientId', 'clientId', { unique: false });
        store.createIndex('propertyId', 'propertyId', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('srt_protocols')) {
        const store = db.createObjectStore('srt_protocols', { keyPath: 'id' });
        store.createIndex('jobId', 'jobId', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      // Configuración de esquemas unifilares: persistencia adicional, sin tocar registros existentes.
      if (!db.objectStoreNames.contains('unifilar_configs')) {
        const store = db.createObjectStore('unifilar_configs', { keyPath: 'id' });
        store.createIndex('jobId', 'jobId', { unique: false });
        store.createIndex('clientId', 'clientId', { unique: false });
        store.createIndex('propertyId', 'propertyId', { unique: false });
        store.createIndex('dpmsId', 'dpmsId', { unique: false });
      }
      // Historial documental inmutable: store aditivo, sin reescribir los 13 stores existentes.
      if (!db.objectStoreNames.contains('document_archives')) {
        const store = db.createObjectStore('document_archives', { keyPath: 'id' });
        store.createIndex('emittedAt', 'emittedAt', { unique: false });
        store.createIndex('documentType', 'documentType', { unique: false });
        store.createIndex('sourceRecordId', 'sourceRecordId', { unique: false });
        store.createIndex('jobId', 'jobId', { unique: false });
        store.createIndex('clientId', 'clientId', { unique: false });
        store.createIndex('propertyId', 'propertyId', { unique: false });
      }
      // Infraestructura local de sincronización. No contiene datos de negocio ni credenciales.
      if (!db.objectStoreNames.contains('sync_state')) db.createObjectStore('sync_state', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('sync_devices')) db.createObjectStore('sync_devices', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('sync_outbox')) {
        const store = db.createObjectStore('sync_outbox', { keyPath: 'operationId' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('entityKey', ['entityType','entityId'], { unique: false });
      }
      if (!db.objectStoreNames.contains('sync_conflicts')) {
        const store = db.createObjectStore('sync_conflicts', { keyPath: 'id' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('entityKey', ['entityType','entityId'], { unique: false });
      }
      // Papelera: copia de los registros eliminados, con sus dependientes, hasta restaurarlos o eliminarlos definitivamente.
      if (!db.objectStoreNames.contains('trash')) {
        const store = db.createObjectStore('trash', { keyPath: 'id' });
        store.createIndex('deletedAt', 'deletedAt', { unique: false });
        store.createIndex('kind', 'kind', { unique: false });
      }
      // Cambio 133 (v15): registros de Refrigeración (cálculos de carga térmica, equipos instalados y planillas de service).
      if (!db.objectStoreNames.contains('refrigeration_records')) {
        const store = db.createObjectStore('refrigeration_records', { keyPath: 'id' });
        ['kind', 'jobId', 'clientId', 'propertyId', 'equipmentId', 'updatedAt'].forEach(i => store.createIndex(i, i, { unique: false }));
      }
      // Cambio 150 (v16): registros de Gas (artefactos y planillas de revisión).
      if (!db.objectStoreNames.contains('gas_records')) {
        const store = db.createObjectStore('gas_records', { keyPath: 'id' });
        ['kind', 'jobId', 'clientId', 'propertyId', 'applianceId', 'updatedAt'].forEach(i => store.createIndex(i, i, { unique: false }));
      }
      // Cambio 154 (v17): registros de Construcción (obras, partes diarios, controles, certificados y actas).
      if (!db.objectStoreNames.contains('construction_records')) {
        const store = db.createObjectStore('construction_records', { keyPath: 'id' });
        ['kind', 'workId', 'jobId', 'clientId', 'propertyId', 'updatedAt'].forEach(i => store.createIndex(i, i, { unique: false }));
      }
      // Cambio 162 (v18): registros de Plomería (instalaciones sanitarias y sus planillas).
      if (!db.objectStoreNames.contains('plumbing_records')) {
        const store = db.createObjectStore('plumbing_records', { keyPath: 'id' });
        ['kind', 'installationId', 'jobId', 'clientId', 'propertyId', 'updatedAt'].forEach(i => store.createIndex(i, i, { unique: false }));
      }
      // Cambio 176 (v19): historial de la Calculadora por oficio (viaja con la sincronización).
      if (!db.objectStoreNames.contains('calc_history')) {
        const store = db.createObjectStore('calc_history', { keyPath: 'id' });
        ['tradeId', 'updatedAt'].forEach(i => store.createIndex(i, i, { unique: false }));
      }
      // Cambio 183 (v20): recibos de cobro (viajan con la sincronización y van a la papelera).
      if (!db.objectStoreNames.contains('receipts')) {
        const store = db.createObjectStore('receipts', { keyPath: 'id' });
        ['clientId', 'quoteId', 'tradeId', 'updatedAt'].forEach(i => store.createIndex(i, i, { unique: false }));
      }
// Sin migraciones destructivas: las aperturas normales no reescriben registros existentes.
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connectionPromise = null; notify('sigestec-db-outdated', { name: DB_NAME }); };
      db.onclose = () => { connectionPromise = null; };
      resolve(db);
    };
    request.onerror = () => { connectionPromise = null; reject(request.error); };
  });
  return connectionPromise;
}

// Convierte una petición de IndexedDB en promesa.
export const reqp = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });

// Transacción atómica sobre varios almacenes: o se aplican todos los cambios o ninguno.
// REGLA: dentro de `work` solo se puede esperar (await) peticiones de IndexedDB. Si se espera cualquier otra cosa
// (setTimeout, fetch, otra transacción), el navegador confirma lo ya escrito y cierra la transacción: lo posterior falla.
// En ese caso `transact` rechaza con el error (nunca informa éxito), pero lo ya confirmado no se puede deshacer.
// Cambio 122: en modo readwrite, los put/delete sobre stores sincronizables anotan el cambio en sync_outbox dentro
// de la MISMA transacción (si la sincronización está activa en este equipo). `silent:true` lo usa solo sync.js
// para aplicar cambios que llegan del servidor sin volver a anotarlos.
export async function transact(storeNames, mode, work, { silent = false } = {}) {
  const requested = [].concat(storeNames);
  const tracking = !silent && mode === 'readwrite' && requested.some(isSyncStore);
  const names = tracking ? [...new Set([...requested, ...SYNC_TX_STORES])] : requested;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let tx; try { tx = db.transaction(names, mode); } catch (error) { reject(error); return; }
    let result, workDone = false, txDone = false, finished = false;
    const done = fn => { if (!finished) { finished = true; fn(); } };
    const maybeResolve = () => { if (workDone && txDone) done(() => resolve(result)); };
    const tracker = tracking ? syncTracker(tx) : null;
    tx.oncomplete = () => { txDone = true; if (tracker?.queued) notify('sigestec-sync-queued', {}); maybeResolve(); };
    tx.onabort = () => done(() => reject(tx.error || new Error('La operación fue cancelada; no se aplicó ningún cambio.')));
    const stores = Object.fromEntries(requested.map(name => [name, tracker && isSyncStore(name) ? trackedStore(tx.objectStore(name), name, tracker) : tx.objectStore(name)]));
    Promise.resolve().then(() => work(stores)).then(
      value => { result = value; workDone = true; maybeResolve(); },
      error => { try { tx.abort(); } catch (_) {} done(() => reject(error)); }
    );
  });
}

// ---- Cambio 122: anotación de cambios para la sincronización ----
const SYNC_TX_STORES = ['sync_state', 'sync_outbox'];
const keyFromValue = (store, value) => { const path = store.keyPath; return typeof path === 'string' ? value?.[path] : undefined; };
// Una anotación por entidad: si se vuelve a modificar antes de subirla, se reemplaza (con un operationId nuevo).
export function outboxEntry(cfg, storeName, key, value, operation) {
  const entity = entityFor(storeName, key, value);
  if (!entity) return null;
  return { operationId: entityKey(entity.entityType, entity.entityId), ...entity, storeName, localKey: key, operation,
    opUuid: crypto.randomUUID(), workspaceId: cfg.workspaceId, status: 'pending', attemptCount: 0,
    createdAt: new Date().toISOString(), seq: Date.now() * 1000 + (outboxSeq = (outboxSeq + 1) % 1000) };
}
let outboxSeq = 0;
function syncTracker(tx) {
  const tracker = { queued: false, cfg: undefined, waiting: [] };
  const req = tx.objectStore('sync_state').get(SYNC_CONFIG_KEY);
  req.onsuccess = () => { tracker.cfg = req.result?.value || null; const w = tracker.waiting; tracker.waiting = []; w.forEach(fn => fn()); };
  tracker.record = (storeName, key, value, operation) => {
    const run = () => {
      const cfg = tracker.cfg;
      if (!cfg?.enabled || !cfg.workspaceId) return;
      const entry = outboxEntry(cfg, storeName, key, value, operation);
      if (!entry) return;
      // Se conserva la huella del último envío de la anotación reemplazada (por si su respuesta se perdió).
      const outbox = tx.objectStore('sync_outbox');
      const prev = outbox.get(entry.operationId);
      prev.onsuccess = () => {
        const old = prev.result;
        if (old?.lastSentHash || old?.lastSentHashPrev) entry.lastSentHashPrev = old.lastSentHash || old.lastSentHashPrev;
        outbox.put(entry); tracker.queued = true;
      };
    };
    if (tracker.cfg === undefined) tracker.waiting.push(run); else run();
  };
  return tracker;
}
function trackedStore(store, storeName, tracker) {
  return new Proxy(store, {
    get(target, prop) {
      if (prop === 'put' || prop === 'add') return (value, key) => { const req = target[prop](value, key); tracker.record(storeName, key ?? keyFromValue(target, value), value, 'upsert'); return req; };
      if (prop === 'delete') return key => {
        // Se lee el registro antes de borrarlo: los materiales de biblioteca se identifican por su nombre.
        const prev = target.get(key); prev.onsuccess = () => { if (prev.result !== undefined) tracker.record(storeName, key, prev.result, 'delete'); };
        return target.delete(key);
      };
      // clear() solo lo usan las pruebas automáticas: vacía el store local sin anotar bajas para el servidor.
      const v = target[prop]; return typeof v === 'function' ? v.bind(target) : v;
    }
  });
}

export async function all(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function put(storeName, value) {
  if (isSyncStore(storeName)) { await transact([storeName], 'readwrite', stores => { stores[storeName].put(value); }); return value; }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
  });
}

export async function remove(storeName, key) {
  if (isSyncStore(storeName)) { await transact([storeName], 'readwrite', stores => { stores[storeName].delete(key); }); return true; }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function get(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}
