// Cambio 122 (v0.6.15): qué datos se sincronizan y con qué identificador viajan a Supabase.
// Módulo puro (sin IndexedDB ni red) para que db.js, sync.js y las pruebas lo compartan.
import { normSearch } from './labor-shared.js';
import { comparableBlobs, isWholeRef } from './sync-blobs.js';

// Stores que viajan entre dispositivos. De settings viajan solo el perfil, los oficios activos y los
// dimensionamientos TP–TS. Cambio 125: también la papelera y los documentos emitidos; los textos grandes
// (imágenes, adjuntos, HTML de documentos) viajan aparte como archivos (src/sync-blobs.js).
export const SYNC_STORES = Object.freeze([
  'clients','properties','jobs','dpms_calculations','measurements','instruments',
  'labor_regions','labor_custom_items','materials','material_lists','labor_quotes','srt_protocols',
  'unifilar_configs','document_archives','trash','refrigeration_records','gas_records','construction_records','plumbing_records','calc_history','receipts'
]);
const SYNC_STORE_SET = new Set(SYNC_STORES);
export const SETTINGS_SYNC_PREFIXES = Object.freeze(['voltage-drop:']);
// Cambio 123: perfil (datos del profesional y logotipo) y oficios activos. La apariencia y el oficio elegido en
// este momento (currentTrade) siguen siendo preferencias de cada equipo.
// Cambio 176: favoritos de la Calculadora por oficio.
export const SETTINGS_SYNC_KEYS = Object.freeze(['identity', 'workspaces', 'calc-favorites']);
// Hasta el Cambio 124 un logotipo de más de 700 KB no viajaba. Desde el 125 viaja como archivo aparte;
// el valor queda solo para reconocer lo que todavía suban equipos con versiones anteriores (logoNotSynced).
export const MAX_SYNC_LOGO_CHARS = 700000;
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
    return SETTINGS_SYNC_KEYS.includes(k) || SETTINGS_SYNC_PREFIXES.some(p => k.startsWith(p)) ? { entityType: 'settings', entityId: k } : null;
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

// Lo que se sube al servidor. Cambio 125: el logotipo ya no se omite (los textos grandes viajan como archivo).
export function outgoingPayload(_entityType, _entityId, value) {
  return value;
}

// Cómo se guarda en este equipo lo que llega del servidor, combinándolo con lo local cuando corresponde.
export function mergeIncoming(entityType, entityId, payload, localValue) {
  if (entityType !== 'settings' || !payload) return payload;
  if (entityId === 'workspaces') {
    const activeTrades = Array.isArray(payload.value?.activeTrades) ? payload.value.activeTrades : (localValue?.value?.activeTrades || ['electricity']);
    const current = localValue?.value?.currentTrade;
    return { key: 'workspaces', value: { ...(localValue?.value || {}), activeTrades, currentTrade: activeTrades.includes(current) ? current : (activeTrades[0] || '') } };
  }
  if (entityId === 'identity' && payload.value?.logoNotSynced) {
    const { logoNotSynced: _flag, ...rest } = payload.value;
    return { key: 'identity', value: { ...rest, ...(localValue?.value?.logo ? { logo: localValue.value.logo } : {}) } };
  }
  return payload;
}

// Cambio 124: los oficios activos nunca generan conflicto: se juntan los de los dos equipos.
export function unionWorkspaces(localValue, remotePayload) {
  const a = localValue?.value?.activeTrades || [], b = remotePayload?.value?.activeTrades || [];
  const activeTrades = [...new Set([...b, ...a])];
  return mergeIncoming('settings', 'workspaces', { key: 'workspaces', value: { activeTrades } }, localValue);
}
// Cambio 129: un equipo que se suma a la cuenta toma el perfil de la cuenta, sin preguntar. Lo que la cuenta tiene
// vacío y este equipo sí tiene (por ejemplo, un teléfono) se conserva, así no se pierde nada.
export function accountIdentity(localValue, remotePayload) {
  const value = { ...(localValue?.value || {}) };
  for (const [k, v] of Object.entries(remotePayload?.value || {})) if (v !== null && v !== undefined && v !== '' && k !== 'logoNotSynced') value[k] = v;
  return { key: 'identity', value };
}
export const isIdentity = (type, id) => type === 'settings' && id === 'identity';
const isWorkspaces = (type, id) => type === 'settings' && id === 'workspaces';
export { isWorkspaces };

// Contenido que se compara entre dispositivos. En la biblioteca de materiales el ID local no cuenta.
export function comparablePayload(entityType, entityId, value) {
  if (!value) return null;
  if (entityType === 'settings' && entityId === 'workspaces') return { key: 'workspaces', value: { activeTrades: [...(value.value?.activeTrades || [])] } };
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
  if (isWholeRef(value)) return value.h;  // registro que viajó completo como archivo: lleva su huella
  const comparable = comparablePayload(entityType, entityId, value);
  if (comparable === null) return null;
  const str = stableStringify(comparableBlobs(comparable));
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
const STORE_LABELS = { receipts:'Recibo', calc_history:'Cálculo del historial de la calculadora', refrigeration_records:'Registro de refrigeración', gas_records:'Registro de gas', construction_records:'Registro de construcción', plumbing_records:'Registro de plomería', clients:'Cliente', properties:'Inmueble', jobs:'Trabajo', dpms_calculations:'Cálculo DPMS', measurements:'Medición', instruments:'Instrumento', labor_regions:'Región de precios', labor_custom_items:'Ítem de mano de obra', materials:'Material', material_lists:'Listado de materiales', labor_quotes:'Presupuesto', srt_protocols:'Protocolo SRT', unifilar_configs:'Esquema unifilar', document_archives:'Documento emitido', trash:'Elemento de la papelera', settings:'Dimensionamiento TP–TS' };
export function entityLabel(entityType, value) {
  if (entityType === 'settings' && value?.key === 'identity') return { kind: 'Mi perfil', name: value.value?.tradeName || value.value?.name || 'Datos del profesional' };
  if (entityType === 'settings' && value?.key === 'workspaces') return { kind: 'Oficios activos', name: (value.value?.activeTrades || []).join(', ') };
  const kind = STORE_LABELS[entityType] || entityType;
  const v = value || {};
  const person = [v.firstName, v.lastName].filter(Boolean).join(' ');
  const name = v.legalName || v.tradeName || person || v.name || v.title || v.number || v.quoteNumber || v.address || v.street || v.description || '';
  return { kind, name: String(name).slice(0, 120) };
}
