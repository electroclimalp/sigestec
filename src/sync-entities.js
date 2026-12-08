// Cambio 122 (v0.6.15): qué datos se sincronizan y con qué identificador viajan a Supabase.
// Módulo puro (sin IndexedDB ni red) para que db.js, sync.js y las pruebas lo compartan.
import { normSearch } from './labor-shared.js';

// Stores de negocio que viajan entre dispositivos. Quedan afuera por ahora: settings (salvo los
// dimensionamientos TP–TS), document_archives, trash, adjuntos y logotipos (Cambios 123 y 124).
export const SYNC_STORES = Object.freeze([
  'clients','properties','jobs','dpms_calculations','measurements','instruments',
  'labor_regions','labor_custom_items','materials','material_lists','labor_quotes','srt_protocols',
  'unifilar_configs'
]);
const SYNC_STORE_SET = new Set(SYNC_STORES);
export const SETTINGS_SYNC_PREFIXES = Object.freeze(['voltage-drop:']);
export const SYNC_CONFIG_KEY = 'sync-config';

export const isSyncStore = name => SYNC_STORE_SET.has(name) || name === 'settings';

// Los artículos de la biblioteca de materiales se crean en cada dispositivo con IDs que dependen
// del orden local; por eso viajan identificados por su nombre normalizado.
const isLibraryMaterial = value => Boolean(value?.isLibrary && value?.name);
const libraryEntityId = value => `lib:${normSearch(value.name)}`;

// Devuelve {entityType, entityId} o null si el registro no se sincroniza.
export function entityFor(storeName, key, value) {
  if (storeName === 'settings') {
    const k = String(key ?? value?.key ?? '');
    return SETTINGS_SYNC_PREFIXES.some(p => k.startsWith(p)) ? { entityType: 'settings', entityId: k } : null;
  }
  if (!SYNC_STORE_SET.has(storeName)) return null;
  if (key === undefined || key === null) return null;
  if (storeName === 'materials' && isLibraryMaterial(value)) return { entityType: 'materials', entityId: libraryEntityId(value) };
  return { entityType: storeName, entityId: String(key) };
}

// Artículos de biblioteca sin ningún dato propio del usuario: son la semilla que trae la app en cada equipo.
export function isPristineSeed(storeName, value) {
  return storeName === 'materials' && isLibraryMaterial(value) && (value.price === null || value.price === undefined || value.price === '') && !value.brand && !value.supplier;
}

// Contenido que se compara entre dispositivos. En la biblioteca de materiales el ID local no cuenta.
export function comparablePayload(entityType, entityId, value) {
  if (!value) return null;
  if (entityType === 'materials' && String(entityId).startsWith('lib:')) { const { id: _id, createdAt: _c, ...rest } = value; return rest; }
  return value;
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value === undefined ? null : value);
  if (Array.isArray(value)) return `[${value.map(v => stableStringify(v === undefined ? null : v)).join(',')}]`;
  const keys = Object.keys(value).filter(k => value[k] !== undefined).sort();
  return `{${keys.map(k => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

// Huella corta (cyrb53) del contenido. Sirve para saber si dos versiones son iguales, no es criptográfica.
export function contentHash(entityType, entityId, value) {
  const comparable = comparablePayload(entityType, entityId, value);
  if (comparable === null) return null;
  const str = stableStringify(comparable);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}:${str.length}`;
}

export const entityKey = (entityType, entityId) => `${entityType}|${entityId}`;
export const metaKey = (workspaceId, entityType, entityId) => `m|${workspaceId}|${entityType}|${entityId}`;
export const metaRange = workspaceId => [`m|${workspaceId}|`, `m|${workspaceId}|￿`];

// Nombre legible para la pantalla de conflictos.
const STORE_LABELS = { clients:'Cliente', properties:'Inmueble', jobs:'Trabajo', dpms_calculations:'Cálculo DPMS', measurements:'Medición', instruments:'Instrumento', labor_regions:'Región de precios', labor_custom_items:'Ítem de mano de obra', materials:'Material', material_lists:'Listado de materiales', labor_quotes:'Presupuesto', srt_protocols:'Protocolo SRT', unifilar_configs:'Esquema unifilar', settings:'Dimensionamiento TP–TS' };
export function entityLabel(entityType, value) {
  const kind = STORE_LABELS[entityType] || entityType;
  const v = value || {};
  const person = [v.firstName, v.lastName].filter(Boolean).join(' ');
  const name = v.legalName || v.tradeName || person || v.name || v.title || v.number || v.quoteNumber || v.address || v.street || v.description || '';
  return { kind, name: String(name).slice(0, 120) };
}
