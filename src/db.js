let DB_NAME = 'gestion-tecnica';
const DB_VERSION = 14;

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
export async function transact(storeNames, mode, work) {
  const names = [].concat(storeNames);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let tx; try { tx = db.transaction(names, mode); } catch (error) { reject(error); return; }
    let result, workDone = false, txDone = false, finished = false;
    const done = fn => { if (!finished) { finished = true; fn(); } };
    const maybeResolve = () => { if (workDone && txDone) done(() => resolve(result)); };
    tx.oncomplete = () => { txDone = true; maybeResolve(); };
    tx.onabort = () => done(() => reject(tx.error || new Error('La operación fue cancelada; no se aplicó ningún cambio.')));
    const stores = Object.fromEntries(names.map(name => [name, tx.objectStore(name)]));
    Promise.resolve().then(() => work(stores)).then(
      value => { result = value; workDone = true; maybeResolve(); },
      error => { try { tx.abort(); } catch (_) {} done(() => reject(error)); }
    );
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
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
  });
}

export async function remove(storeName, key) {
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
