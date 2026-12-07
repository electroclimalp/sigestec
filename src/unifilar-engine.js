/*
 * SIGESTEC · Motor generador de esquemas unifilares · v1.1.0
 *
 * Módulo puro: sin DOM, sin IndexedDB, sin dependencias, sin acceso a red.
 * Recibe un MODELO ELÉCTRICO (JSON) y devuelve un SVG con simbología de unifilar,
 * distribución automática y validación. No calcula nada eléctrico ni conoce el DPMS:
 * dibuja y valida COHERENCIA ESTRUCTURAL de lo que recibe. Los datos los resuelve
 * el adaptador de SIGESTEC (ver docs/UNIFILAR-ENGINE.md).
 *
 * API:
 *   generateUnifilar(model, options) -> { svg, width, height, status, issues, errors, warnings, summary, layout }
 *   validateModel(model, options)    -> issues[]   (level: 'error' | 'warning', blocking?: boolean)
 *   SYMBOLS                          -> catálogo de símbolos de carga disponibles
 *   stableHash(obj) / checkStale(model, currentSource) -> detección de esquema desactualizado
 */

export const ENGINE_VERSION = '1.1.0';   // 1.1.0: transferencia red/grupo con grupo electrógeno, protector de tensión, DPS, bornera, barras explícitas.
                                         // 1.0.1: el ID muestra la temporización selectiva (S).

const DEFAULT_THEME = Object.freeze({
  ink: '#111827', line: '#111827', muted: '#5b6472', frame: '#7b8794', pe: '#1b7a3a',
  warn: '#b45309', bad: '#b91c1c', ok: '#166534', paper: '#ffffff', panel: '#f3f6fa',
  font: 'Arial, Helvetica, sans-serif'
});

const GAP = 12;          // cable entre elementos en serie
const BUS_PRE = 26;      // tramo vertical hasta una barra
const BUS_DROP = 18;     // bajada de la barra a cada derivación
const LEAF_GAP = 14;     // separación horizontal entre ramas
const PADX = 14;         // margen interior de un tablero
const TITLE_ZONE = 26;   // franja del título de tablero
const LH = 14;           // interlineado
const FS = 12;
const STATUS = Object.freeze({
  preliminary: 'ESQUEMA PRELIMINAR',
  pending: 'COMPLETO · PENDIENTE DE VERIFICACIÓN',
  validated: 'ESQUEMA VALIDADO'
});

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const fmt = (v, d = 1) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: d }).format(v);
const r1 = n => Math.round(n * 10) / 10;
const has = v => v !== null && v !== undefined && String(v).trim() !== '';
const tw = (s, size = FS, bold = false) => String(s ?? '').length * size * (bold ? 0.62 : 0.57);

/* ───────────── Símbolos ───────────── (origen = terminal superior; y crece hacia abajo) */
const sT = (x, y, s, th, size = 12) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${th.ink}" stroke="none">${esc(s)}</text>`;

const DEVICES = {
  itm: { h: 34, name: 'Interruptor termomagnético (ITM)', draw: () => '<path d="M0 0V11M-4 7L4 15M-4 15L4 7M0 34V25L-9 11"/>' },
  rcd: { h: 58, name: 'Interruptor diferencial (ID)', draw: () => '<path d="M0 0V11M-4 7L4 15M-4 15L4 7M0 58V25L-9 11"/><circle cx="0" cy="44" r="7"/><path d="M-9 11H-15V44H-7" stroke-dasharray="3 3" stroke-width="1"/>' },
  switch: { h: 34, name: 'Seccionador / interruptor de maniobra', draw: () => '<path d="M0 0V11M-5 11H5M0 34V25L-9 11"/>' },
  fuse: { h: 34, name: 'Fusible', draw: () => '<path d="M0 0V7M0 27V34M0 7V27"/><rect x="-4" y="7" width="8" height="20"/>' },
  meter: { h: 32, name: 'Medidor de energía', draw: th => `<circle cx="0" cy="16" r="16"/>${sT(0, 16, 'kWh', th, 11)}` },
  voltageProtector: { h: 34, name: 'Protector de tensión (U< U>)', draw: th => `<path d="M0 0V6M0 28V34"/><rect x="-12" y="6" width="24" height="22"/>${sT(0, 17, 'U<>', th, 9)}` },
  spd: { h: 56, legendDx: 26, name: 'Protector de sobretensiones (DPS)', draw: th => `<path d="M0 0V56M0 14H-26V22M-26 40V46M-34 46H-18M-31 50H-21M-28 54H-24"/><circle cx="0" cy="14" r="2.6" fill="${th.line}"/><rect x="-31" y="22" width="10" height="18"/><path d="M-35 38L-17 24"/>` },
  terminal: { h: 20, name: 'Bornera', draw: () => '<path d="M0 0V4M0 16V20"/><rect x="-7" y="4" width="14" height="12"/><circle cx="0" cy="10" r="2.6"/>' },
  transfer: { h: 36, legendDx: 16, name: 'Transferencia red / grupo', draw: () => '<path d="M0 0V8M-14 0V8"/><circle cx="0" cy="10" r="2"/><circle cx="-14" cy="10" r="2"/><path d="M0 30L-3 12M0 32V36"/><circle cx="0" cy="30" r="2"/>' },
  generator: { h: 24, name: 'Grupo electrógeno', draw: th => `<circle cx="0" cy="12" r="12"/>${sT(0, 9, 'G', th, 10)}<path d="M-5 17Q-2.5 14 0 17T5 17"/>` }
};

export const SYMBOLS = Object.freeze({
  lamp: { name: 'Luminaria', h: 24, w: 12, draw: () => '<circle cx="0" cy="12" r="12"/><path d="M-8.5 3.5L8.5 20.5M-8.5 20.5L8.5 3.5"/>' },
  socket: { name: 'Tomacorriente', h: 18, w: 10, draw: () => '<path d="M-10 10A10 10 0 0 1 10 10Z"/><path d="M0 10V18"/>' },
  motor: { name: 'Motor', h: 24, w: 12, draw: th => `<circle cx="0" cy="12" r="12"/>${sT(0, 12, 'M', th)}` },
  pump: { name: 'Bomba', h: 24, w: 12, draw: th => `<circle cx="0" cy="12" r="12"/>${sT(0, 12, 'B', th)}` },
  heater: { name: 'Resistencia / termo', h: 28, w: 7, draw: () => '<rect x="-7" y="0" width="14" height="28"/>' },
  air: { name: 'Equipo de climatización', h: 22, w: 14, draw: th => `<rect x="-14" y="0" width="28" height="22"/>${sT(0, 11, 'AA', th, 11)}` },
  generic: { name: 'Carga genérica', h: 24, w: 12, draw: () => '<rect x="-12" y="0" width="24" height="24"/>' }
});

const grp = (x, y, inner, th) => `<g transform="translate(${r1(x)} ${r1(y)})" fill="none" stroke="${th.line}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
const ticks = (n, cy) => Array.from({ length: n }, (_, k) => { const dy = (k - (n - 1) / 2) * 5; return `<path d="M-5 ${r1(cy + dy + 3)}L5 ${r1(cy + dy - 3)}"/>`; }).join('');

/* ───────────── Utilidades de árbol ───────────── */
const KNOWN = new Set(['itm', 'rcd', 'switch', 'fuse', 'feeder', 'board', 'circuit', 'bus', 'transfer', 'spd', 'voltageProtector', 'terminal']);
const TERMINAL_POLES = { 1: 'unipolar', 2: 'bipolar', 3: 'tripolar', 4: 'tetrapolar' };
const TRANSFER_GX = 50;   // distancia del eje del grupo electrógeno al eje principal (a la izquierda)
function walk(node, fn, anc = []) {
  if (!node) return;
  fn(node, anc);
  (node.children || []).forEach(k => walk(k, fn, [...anc, node]));
}
const symbolId = n => (SYMBOLS[n?.load?.symbol] ? n.load.symbol : 'generic');
const brk = v => (!has(v) ? null : (num(v) !== null ? `${fmt(num(v))} kA` : String(v)));

/* ───────────── Validación ───────────── */
export function validateModel(model = {}, opt = {}) {
  const I = [];
  const add = (level, code, message, extra = {}) => I.push({ level, code, message, ...extra });
  const s = model.supply || {};
  const three = Number(s.phases) === 3;
  const where = n => n?.tag || n?.id || n?.type || 'elemento';

  if (![1, 3].includes(Number(s.phases))) add('error', 'SUPPLY_PHASES', 'Falta definir si el suministro es monofásico o trifásico.');
  if (!(num(s.voltage) > 0)) add('error', 'SUPPLY_VOLTAGE', 'Falta la tensión del suministro.');
  if (!has(s.system)) add('warning', 'SUPPLY_SYSTEM', 'Falta el esquema de conexión a tierra (TT, TN-S, TN-C-S…).', { blocking: true });

  const p = model.project || {};
  [['code', 'código/identificación del proyecto'], ['client', 'cliente'], ['property', 'inmueble'], ['professional', 'técnico responsable']]
    .forEach(([k, l]) => { if (!has(p[k])) add('warning', 'PROJECT_' + k.toUpperCase(), `Falta ${l}.`, { blocking: true }); });

  if (!model.tree) { add('error', 'NO_TREE', 'El modelo no tiene topología (tree).'); }
  const ids = new Map(); let boards = 0, general = 0;
  const circuits = [];
  walk(model.tree, (n, anc) => {
    if (!KNOWN.has(n.type)) add('error', 'NODE_TYPE', `Tipo de elemento desconocido: "${n.type}".`, { nodeId: n.id });
    if (has(n.id)) { if (ids.has(n.id)) add('error', 'DUP_ID', `Identificador repetido: ${n.id}.`, { nodeId: n.id }); ids.set(n.id, true); }
    if (n.type === 'board') boards++;
    if ((n.type === 'itm' || n.type === 'fuse') && n.role === 'general') general++;

    if (n.type === 'itm') {
      if (!(num(n.rating) > 0)) add('error', 'ITM_RATING', `${where(n)}: falta la corriente nominal del ITM.`, { nodeId: n.id });
      if (!has(n.poles)) add('warning', 'ITM_POLES', `${where(n)}: falta el número de polos.`, { nodeId: n.id, blocking: true });
      if (!has(n.curve)) add('warning', 'ITM_CURVE', `${where(n)}: falta la curva de actuación.`, { nodeId: n.id, blocking: true });
      if (!has(n.breaking)) add('warning', 'ITM_BREAKING', `${where(n)}: falta la capacidad de ruptura.`, { nodeId: n.id, blocking: true });
    }
    if (n.type === 'rcd') {
      if (!(num(n.rating) > 0)) add('error', 'RCD_RATING', `${where(n)}: falta la corriente nominal del ID.`, { nodeId: n.id });
      if (!(num(n.sensitivity) > 0)) add('error', 'RCD_SENS', `${where(n)}: falta la sensibilidad diferencial (mA).`, { nodeId: n.id });
      if (!['AC', 'A', 'F', 'B'].includes(String(n.kind))) add('error', 'RCD_KIND', `${where(n)}: falta el tipo de ID (AC, A, F o B).`, { nodeId: n.id });
      if (!has(n.poles)) add('warning', 'RCD_POLES', `${where(n)}: falta el número de polos del ID.`, { nodeId: n.id, blocking: true });
      if (!(n.children || []).length) add('warning', 'RCD_EMPTY', `${where(n)}: el ID no protege ningún circuito.`, { nodeId: n.id, blocking: true });
      const cs = []; walk(n, c => { if (c.type === 'circuit') cs.push(c); });
      const dc = cs.map(c => num(c.designCurrent));
      if (cs.length && dc.every(x => x !== null)) {
        const sum = dc.reduce((a, b) => a + b, 0);
        if (sum > num(n.rating)) add('warning', 'RCD_LOAD', `${where(n)}: la corriente de proyecto de sus circuitos (${fmt(sum)} A) supera su corriente nominal (${fmt(num(n.rating))} A).`, { nodeId: n.id, blocking: true });
      }
    }
    if (n.type === 'switch' && !(num(n.rating) > 0)) add('warning', 'SWITCH_RATING', `${where(n)}: falta la corriente nominal del seccionador.`, { nodeId: n.id, blocking: true });
    if (n.type === 'voltageProtector') {
      if (!(num(n.rating) > 0)) add('error', 'VP_RATING', `${where(n)}: falta la corriente nominal del protector de tensión.`, { nodeId: n.id });
      if (!(num(n.under) > 0) || !(num(n.over) > 0)) add('warning', 'VP_LIMITS', `${where(n)}: faltan los umbrales de corte por baja y alta tensión.`, { nodeId: n.id, blocking: true });
      else if (num(n.under) >= num(n.over)) add('error', 'VP_LIMITS_ORDER', `${where(n)}: el umbral de baja tensión (${fmt(num(n.under), 0)} V) debe ser menor que el de alta (${fmt(num(n.over), 0)} V).`, { nodeId: n.id });
    }
    if (n.type === 'spd') {
      if (!has(n.spdType)) add('warning', 'SPD_TYPE', `${where(n)}: falta el tipo de DPS (1, 2, 1+2 o 3).`, { nodeId: n.id, blocking: true });
      if (!(num(n.up) > 0)) add('warning', 'SPD_UP', `${where(n)}: falta el nivel de protección Up (kV).`, { nodeId: n.id });
      if (!(num(n.inom) > 0)) add('warning', 'SPD_IN', `${where(n)}: falta la corriente nominal de descarga In (kA).`, { nodeId: n.id });
    }
    if (n.type === 'terminal' && !has(n.poles)) add('warning', 'TERMINAL_POLES', `${where(n)}: falta indicar si la bornera es unipolar, bipolar, tripolar o tetrapolar.`, { nodeId: n.id, blocking: true });
    if (n.type === 'transfer') {
      if (!(num(n.rating) > 0)) add('warning', 'TRANSFER_RATING', `${where(n)}: falta la corriente nominal de la transferencia.`, { nodeId: n.id, blocking: true });
      if (!has(n.poles)) add('warning', 'TRANSFER_POLES', `${where(n)}: falta el número de polos de la transferencia.`, { nodeId: n.id, blocking: true });
      if (!['manual', 'automatica'].includes(n.mode)) add('warning', 'TRANSFER_MODE', `${where(n)}: falta indicar si la transferencia es manual o automática.`, { nodeId: n.id, blocking: true });
      if (!has(n.interlock)) add('warning', 'TRANSFER_INTERLOCK', `${where(n)}: no se indicó el enclavamiento que impide conectar red y grupo a la vez. Verificarlo en obra.`, { nodeId: n.id });
      const g = n.generator;
      if (!g) add('error', 'GEN_MISSING', `${where(n)}: la transferencia no tiene la segunda fuente (grupo electrógeno).`, { nodeId: n.id });
      else {
        if (!(num(g.kva) > 0)) add('warning', 'GEN_KVA', `${where(n)}: falta la potencia del grupo electrógeno (kVA).`, { nodeId: n.id, blocking: true });
        if (!(num(g.breaker?.rating) > 0)) add('error', 'GEN_BREAKER', `${where(n)}: falta la protección (ITM) de la salida del grupo electrógeno.`, { nodeId: n.id });
        else if (!has(g.breaker.poles)) add('warning', 'GEN_BREAKER_POLES', `${where(n)}: falta el número de polos del ITM del grupo.`, { nodeId: n.id, blocking: true });
      }
    }
    if (n.type === 'feeder') {
      if (!(num(n.section) > 0)) add('error', 'FEEDER_SECTION', `${where(n)}: falta la sección del alimentador.`, { nodeId: n.id });
      ['material', 'length', 'installation'].forEach(k => { if (!has(n[k])) add('warning', 'FEEDER_' + k.toUpperCase(), `${where(n)}: falta ${({ material: 'el material', length: 'la longitud', installation: 'el tipo de tendido' })[k]}.`, { nodeId: n.id, blocking: true }); });
    }
    if (n.type === 'circuit') {
      circuits.push(n);
      const name = where(n), b = n.breaker, c = n.cable;
      if (!b) add('error', 'CIRCUIT_NO_BREAKER', `${name}: el circuito no tiene protección termomagnética.`, { nodeId: n.id });
      else {
        if (!(num(b.rating) > 0)) add('error', 'CIRCUIT_RATING', `${name}: falta la corriente nominal de la protección.`, { nodeId: n.id });
        if (!has(b.poles)) add('warning', 'CIRCUIT_POLES', `${name}: falta el número de polos de la protección.`, { nodeId: n.id, blocking: true });
        if (!has(b.curve)) add('warning', 'CIRCUIT_CURVE', `${name}: falta la curva de la protección.`, { nodeId: n.id, blocking: true });
        if (!has(b.breaking)) add('warning', 'CIRCUIT_BREAKING', `${name}: falta la capacidad de ruptura.`, { nodeId: n.id, blocking: true });
      }
      if (!(num(c?.section) > 0)) add('error', 'CIRCUIT_SECTION', `${name}: falta la sección del conductor.`, { nodeId: n.id });
      if (!has(n.tag)) add('warning', 'CIRCUIT_TAG', 'Hay un circuito sin identificación.', { nodeId: n.id });
      if (has(n.load?.symbol) && !SYMBOLS[n.load.symbol]) add('warning', 'CIRCUIT_SYMBOL', `${name}: símbolo "${n.load.symbol}" desconocido; se dibuja como carga genérica.`, { nodeId: n.id });
      if (!anc.some(a => a.type === 'rcd')) add('warning', 'CIRCUIT_NO_RCD', `${name}: no tiene protección diferencial asignada.`, { nodeId: n.id, blocking: true });
      const ib = num(n.designCurrent), inn = num(b?.rating);
      if (ib !== null && inn !== null && inn < ib) add('error', 'IB_GT_IN', `${name}: la protección (${fmt(inn)} A) es menor que la corriente de proyecto (${fmt(ib)} A).`, { nodeId: n.id });
      if (typeof opt.ampacity === 'function' && num(c?.section) > 0) {
        const iz = num(opt.ampacity(num(c.section), { circuit: n, model }));
        if (iz !== null) {
          if (inn !== null && inn > iz) add('error', 'IN_GT_IZ', `${name}: la protección (${fmt(inn)} A) supera la capacidad del conductor (${fmt(iz)} A).`, { nodeId: n.id });
          if (ib !== null && ib > iz) add('error', 'IB_GT_IZ', `${name}: la corriente de proyecto (${fmt(ib)} A) supera la capacidad del conductor (${fmt(iz)} A).`, { nodeId: n.id });
        }
      }
      if (three) {
        if (!has(n.phase)) add('warning', 'PHASE_MISSING', `${name}: falta asignar fase (L1, L2 o L3).`, { nodeId: n.id, blocking: true });
        else if (!['L1', 'L2', 'L3'].includes(n.phase)) add('error', 'PHASE_INVALID', `${name}: fase inválida "${n.phase}".`, { nodeId: n.id });
      }
    }
  });
  if (!boards) add('error', 'NO_BOARD', 'El modelo no tiene ningún tablero.');
  if (!general) add('error', 'NO_GENERAL_PROTECTION', 'Falta la protección general (ITM o fusible con role "general").');
  if (model.tree && !circuits.length) add('warning', 'NO_CIRCUITS', 'El esquema no tiene circuitos terminales.', { blocking: true });

  if (three && circuits.length) {
    const sums = phaseSummary(circuits);
    const pct = num(opt.unbalanceWarnPct);
    const vals = ['L1', 'L2', 'L3'].map(k => sums[k]);
    if (pct !== null && Math.max(...vals) > 0) {
      const mean = vals.reduce((a, b) => a + b, 0) / 3, dev = (Math.max(...vals) - Math.min(...vals)) / (mean || 1) * 100;
      if (dev > pct) add('warning', 'PHASE_UNBALANCE', `Desequilibrio de carga entre fases de ${fmt(dev, 0)} % (referencia configurada: ${fmt(pct, 0)} %).`, { blocking: true });
    }
    if (sums.unassignedVA > 0) add('warning', 'PHASE_LOAD_UNKNOWN', 'Hay carga sin fase asignada: el equilibrio entre fases no está verificado.', { blocking: true });
  }

  const e = model.earthing;
  if (!e) add('warning', 'PAT_MISSING', 'Faltan los datos del sistema de puesta a tierra (PAT).', { blocking: true });
  else {
    if (!has(e.electrode?.type) || !has(e.electrode?.count)) add('warning', 'PAT_ELECTRODE', 'PAT: falta el tipo o la cantidad de electrodos.', { blocking: true });
    if (!has(e.conductor?.section)) add('warning', 'PAT_CONDUCTOR', 'PAT: falta la sección del conductor de protección PE.', { blocking: true });
    const res = e.resistance || {}, st = res.status || 'none';
    if (st === 'none' || !has(res.value)) add('warning', 'PAT_NO_MEASUREMENT', 'No hay medición de resistencia de PAT: el esquema no puede emitirse como completo y verificado.', { blocking: true });
    else if (st !== 'measured') add('warning', 'PAT_NOT_MEASURED', `La resistencia de PAT figura como ${st === 'estimated' ? 'estimada' : 'declarada'}, no medida: no se considera verificada.`, { blocking: true });
    else if (!has(res.date)) add('warning', 'PAT_DATE', 'PAT: falta la fecha de la medición.', { blocking: true });
  }
  return I;
}

function phaseSummary(circuits) {
  const out = { L1: 0, L2: 0, L3: 0, unassignedVA: 0 };
  circuits.forEach(c => {
    const va = num(c.load?.va) ?? 0;
    if (['L1', 'L2', 'L3'].includes(c.phase)) out[c.phase] += va; else out.unassignedVA += va;
  });
  return out;
}

/* ───────────── Información de dispositivos ───────────── */
function devInfo(n, model, th) {
  const L = [];
  const lb = (t, o = {}) => { if (has(t)) L.push({ t: String(t), ...o }); };
  const s = model.supply || {};
  let h = 0, sym = '', through = false, extraL = 0, genLines = null;
  switch (n.type) {
    case 'supply': {
      h = 34;
      const three = Number(s.phases) === 3;
      sym = `<circle cx="0" cy="3" r="3" fill="${th.line}"/><path d="M0 3V34"/>${ticks(three ? 4 : 2, 20)}`;
      lb(s.origin || 'Acometida', { bold: true });
      lb(`${three ? 'Trifásica' : Number(s.phases) === 1 ? 'Monofásica' : '—'} · ${has(s.voltage) ? fmt(num(s.voltage), 0) : '—'} V${three ? ' · 3F+N' : ''}`);
      lb(s.system ? `Esquema ${s.system}` : '');
      break;
    }
    case 'meter': h = DEVICES.meter.h; sym = DEVICES.meter.draw(th); lb(n.tag || 'Medidor', { bold: true }); lb(n.note); break;
    case 'itm': {
      h = DEVICES.itm.h; sym = DEVICES.itm.draw(th);
      lb(n.tag, { bold: true });
      lb(`${has(n.rating) ? fmt(num(n.rating)) : '—'} A${has(n.poles) ? ` · ${n.poles}P` : ''}${has(n.curve) ? ` · ${n.curve}` : ''}`, { bold: !has(n.tag) });
      lb(brk(n.breaking) ? `Icu ${brk(n.breaking)}` : '');
      lb(({ general: 'Protección general', sectional: 'Protección seccional' })[n.role] || '', { muted: true });
      break;
    }
    case 'rcd':
      h = DEVICES.rcd.h; sym = DEVICES.rcd.draw(th);
      lb(n.tag, { bold: true });
      lb(`${has(n.rating) ? fmt(num(n.rating)) : '—'} A · ${has(n.sensitivity) ? fmt(num(n.sensitivity), 0) : '—'} mA`, { bold: !has(n.tag) });
      lb(`Tipo ${n.kind || '—'}${has(n.poles) ? ` · ${n.poles}P` : ''}${n.delay === 'S' ? ' · S (selectivo)' : ''}`);
      break;
    case 'switch':
      h = DEVICES.switch.h; sym = DEVICES.switch.draw(th);
      lb(n.tag, { bold: true }); lb(has(n.rating) ? `${fmt(num(n.rating))} A` : ''); lb(n.kind === 'maniobra' ? 'Int. de maniobra' : 'Seccionador', { muted: true });
      break;
    case 'fuse':
      h = DEVICES.fuse.h; sym = DEVICES.fuse.draw(th);
      lb(n.tag, { bold: true }); lb(has(n.rating) ? `${fmt(num(n.rating))} A` : ''); lb(n.fuseClass, { muted: true });
      lb(({ general: 'Protección general' })[n.role] || '', { muted: true });
      break;
    case 'feeder': {
      h = 64; sym = `<path d="M0 0V64"/>${ticks(Math.min(Math.max(num(n.conductors) || (Number(s.phases) === 3 ? 4 : 2), 1), 6), 32)}`;
      lb(n.tag || 'Alimentador', { bold: true });
      lb(`${n.material || '—'} ${has(n.section) ? fmt(num(n.section), 2) : '—'} mm²`);
      lb(`${has(n.length) ? fmt(num(n.length)) : '—'} m${has(n.installation) ? ' · ' + n.installation : ''}`);
      break;
    }
    case 'voltageProtector':
      h = DEVICES.voltageProtector.h; sym = DEVICES.voltageProtector.draw(th);
      lb(n.tag || 'Protector de tensión', { bold: true });
      lb(`${has(n.rating) ? fmt(num(n.rating)) : '—'} A${has(n.poles) ? ` · ${n.poles}P` : ''}`);
      lb(`U< ${has(n.under) ? fmt(num(n.under), 0) : '—'} V · U> ${has(n.over) ? fmt(num(n.over), 0) : '—'} V`);
      lb(has(n.delay) ? `Reconexión ${fmt(num(n.delay) ?? 0, 0)} s` : '');
      break;
    case 'spd':
      h = DEVICES.spd.h; sym = DEVICES.spd.draw(th); extraL = 40;
      lb(n.tag || 'DPS', { bold: true });
      lb(`Tipo ${n.spdType || '—'}${has(n.poles) ? ` · ${n.poles}P` : ''}`);
      lb([has(n.inom) ? `In ${fmt(num(n.inom))} kA` : '', has(n.imax) ? `Imax ${fmt(num(n.imax))} kA` : ''].filter(has).join(' · '));
      lb([has(n.up) ? `Up ${fmt(num(n.up), 2)} kV` : '', has(n.backup) ? `Respaldo ${fmt(num(n.backup))} A` : ''].filter(has).join(' · '));
      lb('Sobretensiones transitorias', { muted: true });
      break;
    case 'terminal':
      h = DEVICES.terminal.h; sym = DEVICES.terminal.draw(th);
      lb(`${n.tag || 'Bornera'}${TERMINAL_POLES[n.poles] ? ' ' + TERMINAL_POLES[n.poles] : ''}`, { bold: true });
      lb([has(n.section) ? `${fmt(num(n.section), 2)} mm²` : '', has(n.rating) ? `${fmt(num(n.rating))} A` : ''].filter(has).join(' · '));
      break;
    case 'transfer': {
      h = 104; through = false;
      sym = `<path d="M0 0V76M${-TRANSFER_GX} 78H-14"/><circle cx="0" cy="78" r="2.2"/><circle cx="-14" cy="78" r="2.2"/><circle cx="0" cy="98" r="2.2"/><path d="M0 96L-3 81M0 100V104"/>`;
      lb(n.tag || 'Transferencia red / grupo', { bold: true });
      lb(`${has(n.rating) ? fmt(num(n.rating)) : '—'} A${has(n.poles) ? ` · ${n.poles}P` : ''}`);
      lb(({ manual: 'Manual', automatica: 'Automática (TTA)' })[n.mode] || '');
      lb(({ mecanico: 'Enclavamiento mecánico', electrico: 'Enclavamiento eléctrico', ambos: 'Enclavamiento mecánico y eléctrico' })[n.interlock] || '');
      lb('Normal: red · Emergencia: grupo', { muted: true });
      const g = n.generator || {}, b = g.breaker || {};
      const gl = [{ t: g.tag || 'Grupo electrógeno', bold: true }, { t: `${has(g.kva) ? fmt(num(g.kva)) : '—'} kVA${has(g.voltage) ? ` · ${fmt(num(g.voltage), 0)} V` : ''}${Number(g.phases) === 3 ? ' · 3F' : Number(g.phases) === 1 ? ' · 1F' : ''}` }];
      if (has(g.fuel)) gl.push({ t: g.fuel, muted: true });
      const bl = [{ t: b.tag || 'ITM grupo', bold: true }, ...breakerLines(b).map(t => ({ t }))];
      if (has(g.cable?.section)) bl.push({ t: `${fmt(num(g.cable.section), 2)} mm²`, muted: true });
      genLines = { gen: gl, brk: bl };
      extraL = TRANSFER_GX + 22 + Math.max(...[...gl, ...bl].map(x => tw(x.t, FS, x.bold)));
      break;
    }
    case 'board': h = TITLE_ZONE; through = true; break;
    case 'bus': h = 0; break;
    default: h = 20;
  }
  const maxW = L.reduce((m, x) => Math.max(m, tw(x.t, FS, x.bold)), 0);
  const isBoard = n.type === 'board';
  const labelDx = n.type === 'meter' ? 26 : 18;
  return { h: isBoard ? h : Math.max(h, L.length * LH + 2), symH: h, labelDx, sym, labels: L, through, genLines, halfL: isBoard ? 0 : Math.max(16, extraL), halfR: isBoard ? 0 : (L.length ? labelDx + maxW : 16) };
}

const cableLabel = c => {
  const sec = has(c?.section) ? `${fmt(num(c.section), 2)} mm²` : '— mm²';
  return `${has(c?.conductors) ? c.conductors + '×' : ''}${sec}${c?.material && c.material !== 'Cu' ? ' ' + c.material : ''}${c?.pe ? ' + PE' : ''}`;
};
const breakerLines = b => {
  const out = [`${has(b?.rating) ? fmt(num(b.rating)) : '—'} A`];
  const l2 = `${has(b?.poles) ? b.poles + 'P' : ''}${has(b?.poles) && has(b?.curve) ? ' · ' : ''}${has(b?.curve) ? b.curve : ''}`;
  if (l2) out.push(l2);
  if (brk(b?.breaking)) out.push(brk(b.breaking));
  return out;
};

/* ───────────── Motor ───────────── */
export function generateUnifilar(modelInput, options = {}) {
  const model = JSON.parse(JSON.stringify(modelInput || {}));
  const opt = { maxLeavesPerRow: 10, targetWidth: 1500, watermark: true, theme: {}, identity: null, ampacity: null, unbalanceWarnPct: null, ...options };
  const th = { ...DEFAULT_THEME, ...(opt.theme || {}) };

  const issues = validateModel(model, opt);
  const errors = issues.filter(i => i.level === 'error'), warnings = issues.filter(i => i.level === 'warning');
  const blocking = warnings.filter(i => i.blocking);
  // preliminar = faltan datos o hay errores · pendiente = completo, falta la verificación del profesional · validado = completo y confirmado por el profesional
  const status = (errors.length || blocking.length) ? 'preliminary' : (model.verification?.validated === true ? 'validated' : 'pending');
  const statusColor = status === 'validated' ? th.ok : status === 'pending' ? th.warn : th.bad;

  const circuits = []; const used = new Set(); const boardsList = [];
  walk(model.tree, n => { if (n.type === 'circuit') { circuits.push(n); used.add('load:' + symbolId(n)); used.add('itm'); } else if (DEVICES[n.type]) used.add(n.type); if (n.type === 'transfer') { used.add('generator'); used.add('itm'); } if (n.type === 'board') boardsList.push(n); });
  used.add('meter');
  const phases = Number(model.supply?.phases) === 3 ? phaseSummary(circuits) : null;

  // Cadena superior sintética: acometida → medidor → topología.
  const root = { type: 'supply', children: [] };
  let tail = root;
  if (model.supply?.meter !== false) { const m = { type: 'meter', children: [] }; root.children.push(m); tail = m; }
  if (model.tree) tail.children.push(model.tree);

  /* 1) Medición (ancho de cada subárbol respecto de su eje) */
  let perRow = Math.max(2, Number(opt.maxLeavesPerRow) || 10);
  function measure(n) {
    const kids = n.children || [];
    kids.forEach(measure);
    if (n.type === 'circuit') {
      const bl = breakerLines(n.breaker), cab = cableLabel(n.cable);
      const lines = [n.tag, ...(n.load?.lines || [])].filter(has);
      const textHalf = lines.reduce((m, t, i) => Math.max(m, tw(t, FS, i === 0) / 2), 0);
      const rightB = 16 + bl.reduce((m, t) => Math.max(m, tw(t)), 0);
      const rightC = 10 + tw(cab);
      const left = has(n.phase) ? 10 + tw(n.phase, FS, true) : 0;
      n._m = { l: Math.max(14, left, textHalf), r: Math.max(14, rightB, rightC, textHalf), offs: [], center: 0 };
      return;
    }
    const info = devInfo(n, model, th); n._info = info;
    let m;
    if (!kids.length) m = { l: info.halfL, r: info.halfR, offs: [], center: 0 };
    else if (kids.length === 1) m = { l: Math.max(info.halfL, kids[0]._m.l), r: Math.max(info.halfR, kids[0]._m.r), offs: [0], center: 0 };
    else {
      const wrap = kids.every(k => k.type === 'circuit') && kids.length > perRow;
      if (!wrap) {
        let x = 0; const pos = [];
        kids.forEach(k => { x += k._m.l; pos.push(x); x += k._m.r + LEAF_GAP; });
        const total = x - LEAF_GAP, center = (pos[0] + pos[pos.length - 1]) / 2;
        m = { l: Math.max(info.halfL, center), r: Math.max(info.halfR, total - center), offs: pos.map(p => p - center), center };
      } else {
        const rows = []; for (let i = 0; i < kids.length; i += perRow) rows.push(kids.slice(i, i + perRow).map(k => kids.indexOf(k)));
        const xs = new Array(kids.length); let maxRight = 0;
        rows.forEach(row => { let x = 16; row.forEach(i => { x += kids[i]._m.l; xs[i] = x; x += kids[i]._m.r + LEAF_GAP; }); maxRight = Math.max(maxRight, x - LEAF_GAP); });
        const r0 = rows[0], center = (xs[r0[0]] + xs[r0[r0.length - 1]]) / 2;
        m = { l: Math.max(info.halfL, center), r: Math.max(info.halfR, maxRight - center), offs: xs.map(p => p - center), center, rows };
      }
    }
    if (n.type === 'board') {
      const title = boardTitle(n);
      m.l = Math.max(m.l + PADX, tw(title, FS, true) + 28); m.r += PADX;
      const barW = (n.bars || []).reduce((w, b) => Math.max(w, 24 + 90 + 10 + tw(barLabel(b), 11)), 0);
      if (barW > m.l + m.r) m.r = barW - m.l;
    }
    n._m = m;
  }
  const busLabel = n => [n.tag, has(n.conductors) ? n.conductors : '', has(n.rating) ? `${fmt(num(n.rating))} A` : ''].filter(has).join(' · ');
  const barLabel = b => [b.label || ({ N: 'Barra de neutro', PE: 'Barra de tierra (PE)' })[b.kind] || 'Barra', has(b.section) ? `${fmt(num(b.section), 2)} mm²` : '', has(b.rating) ? `${fmt(num(b.rating))} A` : ''].filter(has).join(' · ');
  const boardTitle = n => [n.tag || 'Tablero', n.title, has(n.pe?.section) ? `PE ${fmt(num(n.pe.section), 2)} mm²` : ''].filter(has).join(' · ');

  /* 2) Dibujo */
  const back = [], front = [], boxes = []; const frames = [];
  const wire = (x, y1, y2) => { if (y2 > y1) front.push(`<path d="M${r1(x)} ${r1(y1)}V${r1(y2)}" stroke="${th.line}" stroke-width="1.6" fill="none"/>`); };
  const dot = (x, y) => front.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="3" fill="${th.line}"/>`);
  const text = (x, y, s, o = {}) => {
    if (!has(s)) return;
    const size = o.size || FS, w = tw(s, size, o.bold), anchor = o.anchor || 'start';
    const x1 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    boxes.push({ x1, y1: y - size / 2, x2: x1 + w, y2: y + size / 2, t: String(s) });
    front.push(`<text x="${r1(x)}" y="${r1(y)}" font-size="${size}"${o.bold ? ' font-weight="700"' : ''}${o.italic ? ' font-style="italic"' : ''} text-anchor="${anchor}" dominant-baseline="central" fill="${o.fill || th.ink}">${esc(s)}</text>`);
  };
  const labelBlock = (x, yc, labels) => {
    const y0 = yc - (labels.length - 1) * LH / 2;
    labels.forEach((l, i) => text(x, y0 + i * LH, l.t, { bold: l.bold, fill: l.muted ? th.muted : th.ink }));
  };

  function drawCircuit(n, cx, y) {
    let yy = y;
    if (n.breaker) {
      front.push(grp(cx, yy, DEVICES.itm.draw(th), th));
      labelBlock(cx + 16, yy + 17, breakerLines(n.breaker).map((t, i) => ({ t, bold: i === 0 })));
      yy += DEVICES.itm.h;
    }
    const cab = 36;
    wire(cx, yy, yy + cab);
    text(cx + 10, yy + cab / 2, cableLabel(n.cable), { fill: th.ink });
    if (has(n.phase)) text(cx - 10, yy + cab / 2, n.phase, { anchor: 'end', bold: true });
    yy += cab;
    const sid = symbolId(n), S = SYMBOLS[sid];
    front.push(grp(cx, yy, S.draw(th), th));
    yy += S.h;
    let ty = yy + 14;
    [n.tag, ...(n.load?.lines || [])].filter(has).forEach((t, i) => { text(cx, ty, t, { anchor: 'middle', bold: i === 0 }); ty += LH; });
    return ty - LH + 8;
  }

  function place(n, cx, y) {
    if (n.type === 'circuit') return drawCircuit(n, cx, y);
    const info = n._info, kids = n.children || [], m = n._m;
    if (info.sym) front.push(grp(cx, y, info.sym, th));
    if (info.through && kids.length) wire(cx, y, y + info.h);
    if (info.sym && info.h > info.symH) wire(cx, y + info.symH, y + info.h);
    if (info.labels.length) labelBlock(cx + info.labelDx, y + info.h / 2, info.labels);
    if (n.type === 'transfer') {
      const gx = cx - TRANSFER_GX;
      front.push(grp(gx, y, DEVICES.generator.draw(th), th));
      wire(gx, y + 24, y + 30);
      front.push(grp(gx, y + 30, DEVICES.itm.draw(th), th));
      wire(gx, y + 64, y + 78);
      const block = (y0, lines) => lines.forEach((l, i) => text(gx - 18, y0 + i * LH, l.t, { bold: l.bold, anchor: 'end', fill: l.muted ? th.muted : th.ink }));
      const g = info.genLines.gen;
      block(y + 12 - Math.min(g.length - 1, 1) * LH, g);
      block(Math.max(y + 40, y + 12 + (g.length - 1) * LH + LH + 4), info.genLines.brk);
    }
    const yEnd = y + info.h;
    let bottom = yEnd;
    if (kids.length === 1) {
      const g = n.type === 'bus' ? 0 : GAP; wire(cx, yEnd, yEnd + g);
      bottom = place(kids[0], cx, yEnd + g);
    } else if (kids.length > 1) {
      const busY = yEnd + BUS_PRE;
      wire(cx, yEnd, busY);
      if (!m.rows) {
        const xs = m.offs.map(o => cx + o);
        front.push(`<path d="M${r1(Math.min(...xs))} ${r1(busY)}H${r1(Math.max(...xs))}" stroke="${th.line}" stroke-width="4" fill="none"/>`);
        if (n.type === 'bus') text(Math.max(...xs), busY - 9, busLabel(n), { anchor: 'end', size: 11, bold: true });
        kids.forEach((k, i) => { wire(xs[i], busY, busY + BUS_DROP); dot(xs[i], busY); bottom = Math.max(bottom, place(k, xs[i], busY + BUS_DROP)); });
      } else {
        const riserX = cx - m.center; let by = busY, lastBus = busY;
        m.rows.forEach(row => {
          const xs = row.map(i => cx + m.offs[i]);
          front.push(`<path d="M${r1(riserX)} ${r1(by)}H${r1(Math.max(...xs))}" stroke="${th.line}" stroke-width="4" fill="none"/>`);
          if (n.type === 'bus' && by === busY) text(Math.max(...xs), by - 9, busLabel(n), { anchor: 'end', size: 11, bold: true });
          let rb = by;
          row.forEach((i, j) => { wire(xs[j], by, by + BUS_DROP); dot(xs[j], by); rb = Math.max(rb, place(kids[i], xs[j], by + BUS_DROP)); });
          lastBus = by; bottom = rb; by = rb + 26;
        });
        front.push(`<path d="M${r1(riserX)} ${r1(busY)}V${r1(lastBus)}" stroke="${th.line}" stroke-width="4" fill="none"/>`);
      }
    }
    if (n.type === 'board') {
      const x1 = cx - m.l + 2, x2 = cx + m.r - 2;
      (n.bars || []).forEach(b => {
        bottom += 22;
        const pe = b.kind === 'PE';
        front.push(`<path d="M${r1(x1 + 24)} ${r1(bottom)}H${r1(x1 + 114)}" stroke="${pe ? th.pe : th.line}" stroke-width="4" fill="none"/>`);
        text(x1 + 124, bottom, barLabel(b), { size: 11, fill: pe ? th.pe : th.ink });
      });
      const y2 = bottom + 12;
      back.push(`<rect x="${r1(x1)}" y="${r1(y)}" width="${r1(x2 - x1)}" height="${r1(y2 - y)}" rx="8" fill="none" stroke="${th.frame}" stroke-width="1.2" stroke-dasharray="6 4"/>`);
      const title = boardTitle(n), tx = x1 + 10, ty = y + 13;
      text(tx, ty, title, { bold: true });
      frames.push({ x1, x2, y1: y, y2 });
      bottom = y2;
    }
    return bottom;
  }

  /* 3) Composición */
  measure(root);
  let diagW = root._m.l + root._m.r;
  for (const k of [8, 6, 5, 4]) { if (diagW <= opt.targetWidth || k >= perRow) continue; perRow = k; measure(root); diagW = root._m.l + root._m.r; }
  const W = Math.max(860, Math.ceil(diagW + 100));
  const rootX = 50 + root._m.l + (W - 100 - diagW) / 2;
  const headerH = 74;
  const y0 = headerH + 26;
  let bottom = place(root, rootX, y0);

  // PE: conductor de protección común bajo los tableros + bloque PAT.
  let yy = bottom + 18;
  const e = model.earthing;
  if (frames.length) {
    const peY = bottom + 34, drops = frames.map(f => f.x1 + 16), xMin = Math.min(...drops) - 24, xMax = Math.max(...drops);
    frames.forEach((f, i) => front.push(`<path d="M${r1(drops[i])} ${r1(f.y2)}V${r1(peY)}" stroke="${th.pe}" stroke-width="1.8" stroke-dasharray="6 3" fill="none"/>`));
    front.push(`<path d="M${r1(xMin)} ${r1(peY)}H${r1(xMax)}" stroke="${th.pe}" stroke-width="1.8" stroke-dasharray="6 3" fill="none"/>`);
    front.push(`<path d="M${r1(xMin)} ${r1(peY)}V${r1(peY + 14)}M${r1(xMin - 10)} ${r1(peY + 14)}H${r1(xMin + 10)}M${r1(xMin - 6.5)} ${r1(peY + 19)}H${r1(xMin + 6.5)}M${r1(xMin - 3)} ${r1(peY + 24)}H${r1(xMin + 3)}" stroke="${th.pe}" stroke-width="1.8" fill="none"/>`);
    const pl = [{ t: `Puesta a tierra${has(model.supply?.system) ? ' · ' + model.supply.system : ''}`, bold: true }];
    if (e) {
      const el = e.electrode || {};
      pl.push({ t: [el.type, has(el.count) ? `×${el.count}` : '', has(el.length) ? `${el.length} m` : '', el.arrangement].filter(has).join(' · ') || 'Electrodo: sin datos' });
      if (has(e.conductor?.section)) pl.push({ t: `Conductor PE ${fmt(num(e.conductor.section), 2)} mm²${has(e.conductor.note) ? ' · ' + e.conductor.note : ''}` });
      const res = e.resistance || {}, st = res.status || 'none';
      if (st === 'measured' && has(res.value)) pl.push({ t: `R = ${fmt(num(res.value), 2)} Ω · MEDIDA${has(res.date) ? ' el ' + res.date : ''}`, bold: true, color: th.ok });
      else if (st === 'declared' && has(res.value)) pl.push({ t: `R = ${fmt(num(res.value), 2)} Ω · declarada por el usuario (no medida)`, bold: true, color: th.warn, italic: true });
      else if (st === 'estimated' && has(res.value)) pl.push({ t: `R ≈ ${fmt(num(res.value), 2)} Ω · estimada (no medida)`, bold: true, color: th.warn, italic: true });
      else pl.push({ t: 'SIN MEDICIÓN DE PAT', bold: true, color: th.bad });
    } else pl.push({ t: 'SIN DATOS DE PAT', bold: true, color: th.bad });
    pl.forEach((l, i) => text(xMin + 20, peY + 12 + i * LH, l.t, { bold: l.bold, fill: l.color || th.ink, italic: l.italic }));
    yy = peY + 12 + pl.length * LH + 22;
  }

  // Referencias
  const legend = [];
  [...used].forEach(k => {
    if (k === 'itm') legend.push({ name: DEVICES.itm.name, sym: DEVICES.itm.draw(th), h: DEVICES.itm.h });
    else if (DEVICES[k] && k !== 'itm') legend.push({ name: DEVICES[k].name, sym: DEVICES[k].draw(th), h: DEVICES[k].h, dx: DEVICES[k].legendDx || 0 });
    else if (k.startsWith('load:')) { const S = SYMBOLS[k.slice(5)]; legend.push({ name: S.name, sym: S.draw(th), h: S.h }); }
  });
  front.push(`<text x="40" y="${r1(yy)}" font-size="12" font-weight="700" dominant-baseline="central" fill="${th.ink}">Referencias</text>`);
  yy += 16;
  let lx = 40, rowTop = yy;
  const scale = .72;
  legend.forEach(it => {
    const dx = (it.dx || 0) * scale, w = 34 + dx + tw(it.name, 11) + 18;
    if (lx + w > W - 40) { lx = 40; rowTop += 40; }
    lx += dx;
    front.push(`<g transform="translate(${r1(lx + 12)} ${r1(rowTop)}) scale(${scale})" fill="none" stroke="${th.line}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${it.sym}</g>`);
    text(lx + 34, rowTop + 14, it.name, { size: 11 });
    lx += w - dx;
  });
  // Barra, PE, conductores
  const extra = [['bar', 'Barra de distribución'], ['pe', 'Conductor de protección PE'], ['tick', 'Trazos: cantidad de conductores']];
  extra.forEach(([k, name]) => {
    const w = 40 + tw(name, 11) + 18;
    if (lx + w > W - 40) { lx = 40; rowTop += 40; }
    if (k === 'bar') front.push(`<path d="M${lx} ${rowTop + 14}H${lx + 28}" stroke="${th.line}" stroke-width="4"/>`);
    if (k === 'pe') front.push(`<path d="M${lx} ${rowTop + 14}H${lx + 28}" stroke="${th.pe}" stroke-width="1.8" stroke-dasharray="6 3"/>`);
    if (k === 'tick') front.push(`<path d="M${lx} ${rowTop + 14}H${lx + 28}M${lx + 10} ${rowTop + 17}L${lx + 16} ${rowTop + 11}M${lx + 16} ${rowTop + 17}L${lx + 22} ${rowTop + 11}" stroke="${th.line}" stroke-width="1.6" fill="none"/>`);
    text(lx + 36, rowTop + 14, name, { size: 11 });
    lx += w;
  });
  yy = rowTop + 46;

  // Cajetín
  const p = model.project || {}, s = model.supply || {};
  const fields = [
    ['Proyecto', p.code], ['Título', p.title], ['Cliente', p.client], ['Inmueble', p.property], ['Trabajo', p.job],
    ['Técnico responsable', p.professional], ['Fecha', p.date],
    ['Suministro', Number(s.phases) === 3 ? `Trifásico ${has(s.voltage) ? fmt(num(s.voltage), 0) : '—'} V` : Number(s.phases) === 1 ? `Monofásico ${has(s.voltage) ? fmt(num(s.voltage), 0) : '—'} V` : '—'],
    ...((p.extra || []).map(x => [x.label, x.value]))
  ].filter(([, v]) => has(v));
  const labelW = Math.ceil(fields.reduce((m, [k]) => Math.max(m, tw(k + ':', 11)), 0)) + 10;
  const needW = fields.reduce((m, [, v]) => Math.max(m, labelW + tw(v, 11)), 0) + 28;
  const twoCols = needW * 2 <= W - 108;                 // si un dato es muy ancho, una sola columna: nunca se pisan
  const half = twoCols ? Math.ceil(fields.length / 2) : fields.length, colW = (W - 80) / 2;
  const notes = [...errors, ...blocking, ...warnings.filter(w => !w.blocking)].slice(0, 8);
  const phaseLine = phases ? `Carga por fase (VA): L1 ${fmt(phases.L1, 0)} · L2 ${fmt(phases.L2, 0)} · L3 ${fmt(phases.L3, 0)}${phases.unassignedVA > 0 ? ` · sin fase ${fmt(phases.unassignedVA, 0)}` : ''} — equilibrio no verificado por el motor.` : '';
  const cajH = 30 + half * 18 + (phaseLine ? 22 : 0) + 30 + notes.length * 16 + 14;
  front.push(`<rect x="40" y="${r1(yy)}" width="${W - 80}" height="${r1(cajH)}" rx="8" fill="${th.panel}" stroke="${th.frame}" stroke-width="0.8"/>`);
  text(54, yy + 16, 'Datos del proyecto', { bold: true });
  fields.forEach(([k, v], i) => {
    const col = i < half ? 0 : 1, row = i < half ? i : i - half, x = 54 + col * colW, yf = yy + 38 + row * 18;
    text(x, yf, k + ':', { size: 11, fill: th.muted }); text(x + labelW, yf, v, { size: 11 });
  });
  let cy = yy + 38 + half * 18;
  if (phaseLine) { text(54, cy + 4, phaseLine, { size: 11 }); cy += 22; }
  front.push(`<path d="M54 ${r1(cy + 6)}H${W - 54}" stroke="${th.frame}" stroke-width="0.6"/>`);
  text(54, cy + 20, STATUS[status], { bold: true, fill: statusColor });
  text(W - 54, cy + 20, `${errors.length} error(es) · ${blocking.length} dato(s) pendiente(s) · motor ${ENGINE_VERSION}`, { size: 11, anchor: 'end', fill: th.muted });
  const maxCh = Math.floor((W - 130) / (11 * 0.57));
  notes.forEach((x, i) => { const t = `${x.level === 'error' ? '✕' : '•'} ${x.message}`; text(60, cy + 40 + i * 16, t.length > maxCh ? t.slice(0, maxCh - 1) + '…' : t, { size: 11, fill: x.level === 'error' ? th.bad : th.ink }); });
  const H = Math.ceil(yy + cajH + 30);

  // Encabezado
  const idt = opt.identity || {}, brand = idt.tradeName || idt.name || '';
  const hdr = [];
  hdr.push(`<rect x="0" y="0" width="${W}" height="${headerH}" fill="${th.panel}"/><path d="M0 ${headerH}H${W}" stroke="${th.frame}" stroke-width="0.8"/>`);
  if (idt.logo && /^data:image\//.test(idt.logo)) hdr.push(`<image href="${esc(idt.logo)}" x="40" y="12" width="110" height="50" preserveAspectRatio="xMinYMid meet"/>`);
  const bx = idt.logo ? 164 : 40;
  if (brand) hdr.push(`<text x="${bx}" y="30" font-size="16" font-weight="700" dominant-baseline="central" fill="${th.ink}">${esc(brand)}</text><text x="${bx}" y="50" font-size="11" dominant-baseline="central" fill="${th.muted}">${esc([idt.phone, idt.email].filter(has).join(' · '))}</text>`);
  hdr.push(`<text x="${W - 40}" y="26" font-size="18" font-weight="700" text-anchor="end" dominant-baseline="central" fill="${th.ink}">Esquema unifilar</text>`);
  hdr.push(`<text x="${W - 40}" y="50" font-size="12" font-weight="700" text-anchor="end" dominant-baseline="central" fill="${statusColor}">${esc(STATUS[status])}</text>`);

  const mark = (opt.watermark && status !== 'validated')
    ? `<text transform="translate(${W / 2} ${H / 2}) rotate(-24)" font-size="${status === 'preliminary' ? 90 : 54}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${th.ink}" opacity="0.055">${status === 'preliminary' ? 'PRELIMINAR' : 'PENDIENTE DE VERIFICACIÓN'}</text>` : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(th.font)}" role="img"><title>Esquema unifilar${has(p.code) ? ' · ' + esc(p.code) : ''}</title><rect width="${W}" height="${H}" fill="${th.paper}"/>${mark}${hdr.join('')}${back.join('')}${front.join('')}</svg>`;

  return {
    svg, width: W, height: H, status, statusLabel: STATUS[status], issues, errors, warnings, blocking,
    summary: { circuits: circuits.length, boards: boardsList.length, phases },
    layout: { textBoxes: boxes, frames }
  };
}

/* ───────────── Detección de esquema desactualizado ─────────────
 * El adaptador guarda en model.source = { dpmsId, updatedAt, hash } y, al abrir el esquema,
 * compara contra el DPMS vigente. stableHash() da una huella estable de cualquier objeto JSON. */
export function stableHash(value) {
  const sort = v => Array.isArray(v) ? v.map(sort) : (v && typeof v === 'object') ? Object.keys(v).sort().reduce((o, k) => (o[k] = sort(v[k]), o), {}) : v;
  const s = JSON.stringify(sort(value)); let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
export function checkStale(model, currentSource) {
  const saved = model?.source;
  if (!saved || !currentSource) return { stale: false, reason: 'sin información de origen para comparar' };
  if (saved.hash && currentSource.hash && saved.hash !== currentSource.hash) return { stale: true, reason: 'El cálculo DPMS cambió después de generar este esquema.' };
  if (saved.updatedAt && currentSource.updatedAt && saved.updatedAt !== currentSource.updatedAt) return { stale: true, reason: 'El cálculo DPMS fue modificado después de generar este esquema.' };
  return { stale: false, reason: '' };
}
