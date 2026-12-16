// Cambio 170 (v0.6.33): actualización mensual de la mano de obra por IPC del INDEC, para todos los oficios.
// Pedido de Juan (2026-12-11): cada rubro conserva su lista de origen (AAIERIC, Electro Instalador, EPAC, CAR, CAIM,
// CAGP, UTN Venado Tuerto, UOCRA...) con su mes, y el valor mostrado se lleva a hoy con el IPC:
//   precio = valor de la lista × IPC del último mes publicado ÷ IPC del mes de la lista.
// Serie: IPC nivel general, cobertura nacional, base diciembre 2016 (INDEC), id 148.3_INIVELNAL_DICI_M_26 de la API
// de series de tiempo de datos.gob.ar (permite CORS para cualquier origen). Sin conexión se usa lo guardado y, si no
// hay nada guardado, la tabla que viene con la app. Nunca se ajustan los precios que cargó el usuario.
// La base se importa recién al usarla: así las funciones de cálculo sirven también en pruebas sin navegador.
const db = () => import('./db.js');

export const IPC_SERIES_ID = '148.3_INIVELNAL_DICI_M_26';
export const IPC_API_URL = `https://apis.datos.gob.ar/series/api/series/?ids=${IPC_SERIES_ID}&format=json&start_date=2024-12-01&limit=1000`;
export const IPC_SOURCE = 'IPC nivel general, cobertura nacional (INDEC, base diciembre 2016), API de series de tiempo de datos.gob.ar';
const SETTINGS_KEY = 'labor-ipc';            // { enabled }
const CACHE_KEY = 'labor-ipc-cache';         // { data: {'AAAA-MM': índice}, fetchedAt }
const STALE_MS = 12 * 60 * 60 * 1000;

// Tabla incluida en la app (consultada el 10/12/2026; noviembre sumado el 16/12/2026). La tarea mensual de los días 15 propone actualizarla.
export const EMBEDDED_IPC = Object.freeze({
  '2024-12': 7694.0075, '2025-01': 7864.1257, '2025-02': 8052.9927, '2025-03': 8353.3158, '2025-04': 8585.6078,
  '2025-05': 8714.4871, '2025-06': 8855.5681, '2025-07': 9023.973, '2025-08': 9193.2441, '2025-09': 9384.0922,
  '2025-10': 9603.8623, '2025-11': 9841.3581, '2025-12': 10121.3715, '2026-01': 10413.0309, '2026-02': 10714.6255,
  '2026-03': 11077.0608, '2026-04': 11363.0904, '2026-05': 11607.3937, '2026-06': 11826.4103, '2026-07': 12076.3937,
  '2026-08': 12276.766, '2026-09': 12514.1508, '2026-10': 12785.9321,
  // Noviembre 2026: INDEC informó +1,5 % el 15/12/2026; la serie de datos.gob.ar todavía no lo trae. Índice provisorio
  // = octubre × 1,015. Cuando la API lo publique, su valor exacto reemplaza a este (merge: la API pisa la tabla).
  '2026-11': 12977.7211
});
export const EMBEDDED_IPC_DATE = '2026-12-16';

const state = { enabled: true, data: { ...EMBEDDED_IPC }, fetchedAt: null, origin: 'embedded', loaded: false, refreshing: null, lastError: '' };

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthLabel = ym => { const m = /^(\d{4})-(\d{2})$/.exec(String(ym || '')); return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ''; };
export const pctLabel = pct => `${pct >= 0 ? '+' : '−'}${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(Math.abs(pct))} %`;

/** Convierte la respuesta de la API en {'AAAA-MM': índice}. Descarta filas raras. */
export function parseSeries(json) {
  const out = {};
  for (const row of (Array.isArray(json?.data) ? json.data : [])) {
    const ym = String(row?.[0] || '').slice(0, 7), v = Number(row?.[1]);
    if (/^\d{4}-\d{2}$/.test(ym) && Number.isFinite(v) && v > 0) out[ym] = v;
  }
  return out;
}

export const latestMonth = (data = state.data) => Object.keys(data).sort().pop() || '';

export function ipcState() {
  const latest = latestMonth();
  return { enabled: state.enabled, latest, latestLabel: monthLabel(latest), fetchedAt: state.fetchedAt, origin: state.origin, refreshing: !!state.refreshing, lastError: state.lastError };
}

/** Factor para llevar un valor del mes `base` al último IPC publicado. null = sin ajuste (desactivado o mes desconocido). */
export function ipcFactor(base, data = state.data, enabled = state.enabled) {
  if (!enabled || !base) return null;
  const to = latestMonth(data);
  if (!to) return null;
  // Lista más nueva que el último IPC publicado: se usa tal cual, sin ajuste.
  if (base >= to) return { factor: 1, from: base, to, pct: 0 };
  const a = data[base], b = data[to];
  if (!a || !b) return null;
  const factor = b / a;
  return { factor, from: base, to, pct: (factor - 1) * 100 };
}

/** Valor ajustado y datos del ajuste. Sin ajuste devuelve el mismo valor con ipc null. */
export function applyIpc(value, base) {
  const f = ipcFactor(base);
  if (value == null || !f) return { value, ipc: null };
  return { value: Math.round(Number(value) * f.factor), ipc: f };
}

/** Texto corto para agregar al método del precio. */
export function ipcMethodNote(ipcs = []) {
  const list = ipcs.filter(Boolean);
  if (!list.length) return '';
  const to = list[0].to, pcts = list.map(x => x.pct);
  const lo = Math.min(...pcts), hi = Math.max(...pcts);
  if (hi <= 0) return ` · sin ajuste por IPC (la lista es más nueva que el último IPC publicado, ${monthLabel(to)})`;
  const range = Math.abs(hi - lo) < 0.05 ? pctLabel(hi) : `${pctLabel(lo)} a ${pctLabel(hi)}`;
  return ` · actualizado por IPC a ${monthLabel(to)} (${range})`;
}

/** Línea para el recuadro de la región: de qué mes es el IPC con el que se actualiza. */
export function ipcRegionNote() {
  const latest = state.enabled && latestMonth();
  return latest ? `Actualizado por IPC del INDEC a ${monthLabel(latest)}` : '';
}

function merge(cacheData) {
  state.data = { ...EMBEDDED_IPC, ...(cacheData || {}) };
}

/** Lee la preferencia y la caché. Si la caché es vieja y hay conexión, la renueva en segundo plano. */
export async function loadIpc({ background = true } = {}) {
  try {
    const { get } = await db();
    const pref = (await get('settings', SETTINGS_KEY))?.value;
    state.enabled = pref?.enabled !== false;
    const cache = (await get('settings', CACHE_KEY))?.value;
    if (cache?.data) { merge(cache.data); state.fetchedAt = cache.fetchedAt || null; state.origin = 'cache'; }
    state.loaded = true;
  } catch (_) { /* sin base: queda la tabla incluida */ }
  const stale = !state.fetchedAt || Date.now() - new Date(state.fetchedAt).getTime() > STALE_MS;
  if (background && state.enabled && stale) refreshIpc().catch(() => {});
  return ipcState();
}

/** Consulta la API (hasta 8 s). Si trae meses nuevos los guarda y avisa con el evento `sigestec:ipc-updated`. */
export function refreshIpc({ fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  if (state.refreshing) return state.refreshing;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { state.lastError = 'Sin conexión'; return Promise.resolve(ipcState()); }
  if (typeof fetchImpl !== 'function') return Promise.resolve(ipcState());
  state.refreshing = (async () => {
    const before = latestMonth();
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    try {
      const res = await fetchImpl(IPC_API_URL, { signal: ctl?.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = parseSeries(await res.json());
      if (!Object.keys(data).length) throw new Error('Respuesta sin datos');
      const fetchedAt = new Date().toISOString();
      merge(data); state.fetchedAt = fetchedAt; state.origin = 'api'; state.lastError = '';
      await (await db()).put('settings', { key: CACHE_KEY, value: { data, fetchedAt, seriesId: IPC_SERIES_ID } });
      if (latestMonth() !== before && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('sigestec:ipc-updated', { detail: ipcState() }));
    } catch (e) {
      state.lastError = e?.name === 'AbortError' ? 'La consulta tardó demasiado' : (e?.message || 'No se pudo consultar');
    } finally {
      if (timer) clearTimeout(timer);
      state.refreshing = null;
    }
    return ipcState();
  })();
  return state.refreshing;
}

export async function setIpcEnabled(enabled) {
  state.enabled = !!enabled;
  await (await db()).put('settings', { key: SETTINGS_KEY, value: { enabled: state.enabled, updatedAt: new Date().toISOString() } });
  return ipcState();
}

/** Solo para pruebas. */
export function _setIpcStateForTests(patch = {}) { Object.assign(state, patch); }
