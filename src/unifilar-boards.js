/*
 * SIGESTEC · Cambio 110 (v0.6.3) · Segundo TS y subtableros del unifilar.
 *
 * Funciones puras (sin base de datos). La configuración v2 suma un campo OPCIONAL:
 *   boards: [{ id, tag, parent, feed, out*, outRcd*, feeder*, main*, barN, barPe }]
 *     parent: 'TP' (otro tablero seccional desde el TP) · 'TS' (subtablero del TS principal) · id de otro tablero.
 *     feed:   solo si cuelga del TP y el TP tiene diferencial: '' = debajo del ID del TP · 'direct' = directo, sin pasar por él.
 *     out*:   protección de salida en el tablero de aguas arriba (ITM y, opcional, ID).
 *     main*:  cabecera del tablero: mainEnabled '' (ninguna) · 'yes' (ITM) · 'switch' (seccionador).
 *     kind:   'TSG' (tablero seccional general) · 'TS' · 'ST' (subtablero). Si falta, se deduce del padre.
 *   tsParent: de dónde se alimenta el TS principal ('' o 'TP' = del TP, como siempre · id de un TSG u otro tablero).
 *   rcds[].boardId: tablero donde está el ID ('' o ausente = TS principal).
 *   circuits[].boardId: solo para circuitos sin ID o sin asignar ('' o ausente = TS principal).
 * Una configuración sin `boards` se dibuja exactamente igual que en la v0.6.2: no se agrega ningún campo al leerla.
 */
const blank = v => v === undefined || v === null || String(v).trim() === '';
const num = v => (blank(v) ? NaN : Number(String(v).replace(',', '.')));
const pos = v => Number.isFinite(v) && v > 0;
const rid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export const MAIN_TS = 'TS';
export const MAIN_TP = 'TP';

export const newBoard = (n = 2, parent = MAIN_TP) => ({
  id: `tb-${rid()}`, tag: parent === MAIN_TP ? `TS ${n}` : `ST ${n - 1}`, parent, feed: '',
  outRating: '', outPoles: '', outCurve: '', outBreaking: '',
  outRcd: '', outRcdTag: '', outRcdRating: '', outRcdSensitivity: '300', outRcdPoles: '', outRcdKind: 'A', outRcdDelay: 'S',
  feederMaterial: 'Cobre', feederSection: '', feederLength: '', feederInstallation: '',
  mainEnabled: '', mainRating: '', mainPoles: '', mainCurve: '', mainBreaking: '',
  barN: '', barPe: ''
});

export const extraBoards = config => (Array.isArray(config?.boards) ? config.boards : []);

/** Índice de tableros. Un tablero cuyo padre no existe o forma un ciclo se marca roto y se dibuja colgando del TS principal. */
export function resolveBoards(config = {}) {
  const list = extraBoards(config);
  const ids = new Map(list.map(b => [b.id, b]));
  const broken = new Set();
  for (const b of list) {
    let p = b.parent, seen = new Set([b.id]), ok = false;
    for (let i = 0; i <= list.length; i++) {
      if (p === MAIN_TP || p === MAIN_TS) { ok = true; break; }
      if (!ids.has(p) || seen.has(p)) break;
      seen.add(p); p = ids.get(p).parent;
    }
    if (!ok) broken.add(b.id);
  }
  // TS principal: si su padre no existe o el camino vuelve al TS, sale del TP como siempre.
  let tsParent = MAIN_TP, tsBroken = false;
  if (!blank(config.tsParent) && config.tsParent !== MAIN_TP) {
    let p = config.tsParent, seen = new Set(), ok = false;
    for (let i = 0; i <= list.length; i++) {
      if (p === MAIN_TP) { ok = true; break; }
      if (p === MAIN_TS || !ids.has(p) || seen.has(p) || broken.has(p)) break;
      seen.add(p); p = ids.get(p).parent;
    }
    if (ok) tsParent = config.tsParent; else tsBroken = true;
  }
  const parentOf = b => (broken.has(b.id) ? MAIN_TS : b.parent);
  const childrenOf = pid => list.filter(b => parentOf(b) === pid);
  return { list, ids, broken, parentOf, childrenOf, tsParent, tsBroken };
}

export const BOARD_KINDS = Object.freeze([['TSG', 'Tablero seccional general (TSG)'], ['TS', 'Tablero seccional (TS)'], ['ST', 'Subtablero']]);
export const BOARD_TITLES = Object.freeze({ TSG: 'Tablero seccional general', TS: 'Tablero seccional', ST: 'Subtablero' });
/** Tipo del tablero: el elegido, o TS si sale del TP o de un TSG, y subtablero si sale de un TS. */
export const boardKind = (R, b) => {
  if (BOARD_TITLES[b.kind]) return b.kind;
  const p = R.parentOf(b);
  return p === MAIN_TP || R.ids.get(p)?.kind === 'TSG' ? 'TS' : 'ST';
};
/** Tableros que cuelgan de `pid`, incluido el TS principal si sale de ahí (como 'TS'). */
export const feedsFrom = (R, pid) => [...(R.tsParent === pid && pid !== MAIN_TP ? [MAIN_TS] : []), ...R.childrenOf(pid).map(b => b.id)];
export const boardOfRcd = (R, r) => (r && !blank(r.boardId) && R.ids.has(r.boardId) ? r.boardId : MAIN_TS);
export function boardOfCircuit(R, rcds, c) {
  const r = (rcds || []).find(x => x.id === c.rcdId);
  if (r) return boardOfRcd(R, r);
  return !blank(c.boardId) && R.ids.has(c.boardId) ? c.boardId : MAIN_TS;
}
export function boardName(config, id) {
  if (id === MAIN_TP) return config.mainBoard || 'TP';
  if (id === MAIN_TS) return config.subBoard || 'TS';
  return resolveBoards(config).ids.get(id)?.tag || 'Tablero';
}
/** Cadena de tableros desde `id` hasta el TP (inclusive). */
export function boardPath(R, id) {
  const out = [];
  let cur = id;
  for (let i = 0; i <= R.list.length + 2 && cur; i++) {
    out.push(cur);
    if (cur === MAIN_TP) break;
    cur = cur === MAIN_TS ? R.tsParent : R.parentOf(R.ids.get(cur));
  }
  return out;
}
/** ¿El tablero queda aguas abajo del diferencial del TP? */
export function underTpRcd(config, R, id) {
  if (config.tpRcdEnabled !== 'yes') return false;
  const path = boardPath(R, id);
  const top = path[path.length - 2]; // el tablero que cuelga directo del TP
  if (top === MAIN_TS) return true;
  return R.ids.get(top)?.feed !== 'direct';
}
/** Todos los tableros del subárbol (incluido el propio). */
export function subtree(R, id) {
  const out = [id];
  for (const c of feedsFrom(R, id)) out.push(...subtree(R, c));
  return out;
}
/** Protecciones (ITM) aguas arriba de los circuitos de un tablero, sin la protección general ni la cadena del TP. */
export function boardUpstreamItms(config, R, id) {
  const out = [];
  for (const bid of boardPath(R, id)) {
    if (bid === MAIN_TP) break;
    if (bid === MAIN_TS) {
      if (config.tsMainEnabled === 'yes') out.push(num(config.tsMainRating));
      (config.tsChain || []).filter(k => k.type === 'itm').forEach(k => out.push(num(k.rating)));
      continue;
    }
    const b = R.ids.get(bid);
    if (b.mainEnabled === 'yes') out.push(num(b.mainRating));
    out.push(num(b.outRating));
  }
  return out.filter(pos);
}

const tagSet = config => [config.mainBoard || 'TP', config.subBoard || 'TS'];

/** Validación de los tableros agregados. Errores bloquean la generación; avisos no. */
export function validateBoards(config = {}) {
  const errors = [], warnings = [];
  const R = resolveBoards(config);
  if (!R.list.length) { if (R.tsBroken) errors.push(`${config.subBoard || 'TS'}: el tablero del que se alimenta ya no existe. Elegí de dónde sale.`); return { errors, warnings }; }
  const names = new Map(tagSet(config).map(t => [String(t).trim().toLowerCase(), true]));
  const shown = (config.circuits || []).filter(c => !c.hidden);
  R.list.forEach((b, i) => {
    const tag = String(b.tag || '').trim(), label = tag || `Tablero agregado ${i + 1}`;
    if (!tag) errors.push(`${label}: falta el nombre del tablero.`);
    else if (names.has(tag.toLowerCase())) errors.push(`${label}: el nombre ya lo usa otro tablero. Cada tablero necesita un nombre propio.`);
    else names.set(tag.toLowerCase(), true);
    if (b.kind === 'TSG' && R.parentOf(b) !== MAIN_TP) warnings.push(`${label}: figura como TSG pero no sale del TP. El TSG es el que recibe el circuito seccional desde el tablero principal.`);
    if (R.broken.has(b.id)) errors.push(`${label}: el tablero del que se alimenta no existe o se alimenta de sí mismo. Elegí de dónde sale.`);
    if (!pos(num(b.feederSection))) errors.push(`${label}: falta la sección del alimentador.`);
    if (!pos(num(b.feederLength))) errors.push(`${label}: falta la longitud del alimentador.`);
    if (blank(b.feederInstallation)) errors.push(`${label}: falta el tipo de tendido del alimentador.`);
    if (b.mainEnabled === 'yes' && !pos(num(b.mainRating))) errors.push(`${label}: falta la corriente nominal del ITM de cabecera.`);
    if (b.mainEnabled === 'switch' && !pos(num(b.mainRating))) warnings.push(`${label}: falta la corriente nominal del seccionador de cabecera.`);
    if (b.outRcd === 'yes') {
      const t = b.outRcdTag || `ID salida ${label}`;
      if (!pos(num(b.outRcdRating))) errors.push(`${t}: falta la corriente nominal In (A).`);
      if (!pos(num(b.outRcdSensitivity))) errors.push(`${t}: falta la sensibilidad diferencial IΔn (mA).`);
      if (!['AC', 'A', 'F', 'B'].includes(String(b.outRcdKind))) errors.push(`${t}: falta el tipo (AC, A, F o B).`);
    }
    const hasCircuits = shown.some(c => boardOfCircuit(R, config.rcds, c) === b.id);
    if (!hasCircuits && !feedsFrom(R, b.id).length) warnings.push(`${label}: no tiene circuitos ni tableros asociados. Asignale diferenciales o circuitos.`);
  });
  if (R.tsBroken) errors.push(`${config.subBoard || 'TS'}: el tablero del que se alimenta no existe o forma un ciclo. Elegí de dónde sale.`);
  return { errors, warnings };
}
