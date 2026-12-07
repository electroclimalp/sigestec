/*
 * SIGESTEC · Cambio 109 (v0.6.2) · Copia de respaldo automática para formularios.
 *
 * Mismo criterio que el unifilar (Cambio 108 parte 3):
 *  - Mientras se edita, una copia de lo escrito se guarda sola en `settings` con la clave `form-autosave:<módulo>:<id>`.
 *  - Nunca reemplaza al registro guardado. Al volver a abrir se ofrece «Continuar con esos cambios» o «Descartarlos».
 *  - Guardar borra la copia. «Salir sin guardar» pide confirmación si hay cambios y borra la copia.
 *  - Sin almacenes nuevos ni migraciones: usa el almacén `settings` que ya existe (DB_VERSION 14).
 */
import { get, put, remove } from './db.js';
import { stableHash } from './unifilar-engine.js';

export const FORM_AUTOSAVE_PREFIX = 'form-autosave:';
export const autosaveKeyFor = (module, id) => `${FORM_AUTOSAVE_PREFIX}${module}:${id}`;
export const sameData = (a, b) => stableHash(a ?? null) === stableHash(b ?? null);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const whenText = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }); };

export async function readAutosave(key) { return (await get('settings', key))?.value || null; }
export async function writeAutosave(key, data, meta = {}) { await put('settings', { key, value: { ...meta, savedAt: new Date().toISOString(), data } }); }
export async function clearAutosave(key) { await remove('settings', key); }

/**
 * Programador de copias: llamar `schedule()` en cada cambio. Escribe a los `delay` ms si los datos difieren de la base
 * (lo guardado); si son iguales, borra la copia. `collect` y `baseline` pueden ser async.
 */
export function createAutosaver({ key, collect, baseline, isAlive = () => true, delay = 700, meta = {}, onWrite = () => {} }) {
  let timer = null, stopped = false;
  const run = async () => {
    if (stopped || !isAlive()) return;
    const k = typeof key === 'function' ? key() : key;
    const data = await collect(); const base = await baseline();
    if (sameData(data, base)) await clearAutosave(k); else { await writeAutosave(k, data, meta); onWrite(); }
  };
  return {
    schedule() { if (stopped) return; clearTimeout(timer); timer = setTimeout(() => { run().catch(() => {}); }, delay); },
    async flush() { clearTimeout(timer); await run(); },
    stop() { stopped = true; clearTimeout(timer); },
    resume() { stopped = false; }
  };
}

/** Barra «Hay cambios sin guardar del …» con Continuar / Descartar. Devuelve el HTML; los botones llevan data-autosave. */
export const recoverBarHtml = saved => `<div class="warning form-autosave-recover" data-autosave-bar><p>Hay cambios sin guardar del ${esc(whenText(saved.savedAt))}.</p><button type="button" class="primary" data-autosave="continue">Continuar con esos cambios</button> <button type="button" class="secondary" data-autosave="discard">Descartarlos</button></div>`;
export function bindRecoverBar(host, { onContinue, onDiscard }) {
  const bar = host.querySelector('[data-autosave-bar]'); if (!bar) return;
  bar.querySelector('[data-autosave="continue"]').onclick = async () => { bar.remove(); await onContinue(); };
  bar.querySelector('[data-autosave="discard"]').onclick = async () => { bar.remove(); await onDiscard(); };
}
