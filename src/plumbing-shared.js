// Cambio 180 (v0.6.39): piezas comunes de las pantallas de Plomería (antes en plumbing.js, que pasó los 40 KB).
import {
  NORM_NOTE, NOT_FOR_FILING, FIXTURES, fixture, BUILDING_FACTORS, SIMULTANEITY_REF, VELOCITY, MAX_STATIC_M, MAX_STATIC_REF, PIPES, PIPE_NOTE,
  FITTINGS, FITTINGS_REF, FLOW_REF, HOUSE_RESERVE, RESERVE_BY_FIXTURE_REF, PUMP_TANK, TANK_RULES, TANK_HEIGHT_M, DOTATIONS, DOTATION_REF,
  SLOPES, SLOPE_REF, SELF_CLEANING, COVER, CHAMBER, ACCESS_BOX, VENT_RULE, TRAP_SEAL, DRAIN_DIAMETERS, ROOF_TYPES, RAIN_REF, SEPTIC,
  PERC_LIMITS, TRENCH_RULES, DISTANCES, PIT_RULE, WATER_TEST, DRAIN_TEST, HOT_WATER, BAR_TO_M, FREPLATA
} from './plumbing-norms.js';
import { num } from './plumbing-calc.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n, d = 0) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(Number(n) || 0);
export const heading = (eyebrow, title, sub, backId) => `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="muted">${sub}</p></div><button class="secondary" id="${backId}">← Plomería</button></div>`;
export const verdict = (level, html) => `<div class="rf-verdict ${level === 'ok' ? 'rf-ok' : level === 'bad' ? 'gas-bad' : 'rf-low'}">${html}</div>`;
export const opts = (list, value, label = x => x.label) => list.map(x => `<option value="${esc(x.id)}" ${String(x.id) === String(value) ? 'selected' : ''}>${esc(label(x))}</option>`).join('');
// Los avisos se atan a los paneles de la herramienta (no a root, que sigue vivo al cambiar de pantalla).
export const live = (root, calc) => { root.querySelectorAll('section.panel').forEach(el => { el.addEventListener('input', calc); el.addEventListener('change', calc); }); calc(); };
export const WATER_FX = FIXTURES.filter(f => f.id !== 'heater');
// Cambio 180: enganche con la Calculadora. Las herramientas de formulario guardan y recuperan sus campos tal cual
// (por nombre o por su atributo data-*); cada una arma los pasos del modo clase.
export const inCalcChrome = el => el.closest('.calc-toolbar, .calc-adopt');
export const domKey = (el, idx) => { if (el.name) return el.name; const a = [...el.attributes].find(x => x.name.startsWith('data-')); if (!a) return null; if (a.value) return `${a.name}=${a.value}`; idx[a.name] = (idx[a.name] ?? -1) + 1; return `${a.name}#${idx[a.name]}`; };
export const domFields = root => [...root.querySelectorAll('section.panel input, section.panel select')].filter(el => !inCalcChrome(el));
export const domState = root => { const idx = {}, out = {}; domFields(root).forEach(el => { const k = domKey(el, idx); if (k) out[k] = el.type === 'checkbox' ? el.checked : el.value; }); return out; };
export const restoreDom = (root, st) => { if (!st || typeof st !== 'object') return; const idx = {}; domFields(root).forEach(el => { const k = domKey(el, idx); if (k && st[k] !== undefined && typeof st[k] !== 'object') { if (el.type === 'checkbox') el.checked = !!st[k]; else el.value = st[k]; } }); };
export const withReport = (calc, hook, root, out, steps) => () => { calc(); if (!hook) return; let sp = []; try { sp = steps() || []; } catch (e) { console.error(e); } hook.report(domState(root), sp, out); };
/** Grilla de cantidades por artefacto. */
export const countsGrid = (prefix, counts = {}, list = WATER_FX) => `<div class="form-grid rf-grid-4 plb-counts">${list.map(f => `<label>${esc(f.label)}<input type="number" min="0" step="1" inputmode="numeric" data-${prefix}="${f.id}" value="${esc(counts[f.id] ?? '')}"></label>`).join('')}</div>`;
export const readCounts = (scope, prefix) => Object.fromEntries([...scope.querySelectorAll(`[data-${prefix}]`)].map(el => [el.dataset[prefix], el.value]).filter(([, v]) => num(v) > 0));
export const fittingsBlock = (fits = {}, attr = 'data-fit') => `<details class="gas-fittings"><summary>Accesorios (${FITTINGS.reduce((a, f) => a + num(fits[f.id]), 0)})</summary><div class="form-grid rf-grid-4">${FITTINGS.map(f => `<label>${esc(f.label)} <span class="optional">(Ks ${fmt(f.ks, 2)})</span><input ${attr}="${f.id}" type="number" min="0" inputmode="numeric" value="${esc(fits[f.id] || '')}"></label>`).join('')}</div></details>`;
