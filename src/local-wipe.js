// Cambio 120 (v0.6.13): borrar todos los datos de SIGESTEC de este dispositivo (solo si el usuario lo elige al
// eliminar su cuenta). Borra la base IndexedDB y las preferencias de localStorage; la app instalada queda.
import { databaseName } from './db.js';

export function wipeLocalData({ timeoutMs = 8000 } = {}) {
  for (const key of Object.keys(localStorage)) if (key.startsWith('sigestec')) localStorage.removeItem(key);
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName());
    const timer = setTimeout(() => reject(new Error('El navegador no terminó de borrar los datos. Cerrá otras pestañas de SIGESTEC y probá de nuevo.')), timeoutMs);
    request.onsuccess = () => { clearTimeout(timer); resolve(true); };
    request.onerror = () => { clearTimeout(timer); reject(request.error || new Error('No se pudieron borrar los datos locales.')); };
    request.onblocked = () => {}; // las conexiones abiertas se cierran solas por onversionchange (db.js)
  });
}
