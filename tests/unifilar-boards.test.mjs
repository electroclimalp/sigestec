// SIGESTEC · Cambio 110 (v0.6.3) · TSG, 2.º TS, subtableros y TS trifásico con transferencia tetrapolar.
// Ejecutar: node tests/unifilar-boards.test.mjs
import assert from 'node:assert/strict';
import { migrateConfig, rcdCoordination, validateUnifilar, buildEngineModel, newRcd, mergeCircuits } from '../src/unifilar.js';
import { resolveBoards, validateBoards, boardKind, newBoard, feedsFrom } from '../src/unifilar-boards.js';
import { aeaReview } from '../src/aea-review.js';
import { generateUnifilar } from '../src/unifilar-engine.js';
import { calculateDPMS } from '../src/dpms.js';

let passed = 0; const results = [];
const test = (name, fn) => { try { fn(); passed++; results.push('OK   ' + name); } catch (e) { results.push('FAIL ' + name + ' :: ' + e.message); } };
const input = (supply = 'single') => ({ circuits: { iugSimpleBocas: 20, iugDerivedBocas: 0, tugBocas: 20, iueBocas: 0, tueBocas: 2 }, scope: { isDwelling: true, applicationArea: 120, variant: 0 }, voltage: supply === 'three' ? 380 : 220, supply, specialLoads: [] });
const dpmsOf = (supply = 'single') => { const i = input(supply); return { id: 'd1', jobId: 'j1', input: i, result: calculateDPMS(i) }; };
const ctx = { job: { id: 'j1', code: 'TR-2026-0001', name: 'Obra' }, client: { name: 'Laura' }, property: { name: 'Lago Puelo' }, identity: { name: 'Juan' } };
const pat = { technical: { earthResistance: '12' }, date: '2026-12-01' };
const juanCircuit = c => /IUG/i.test(c.name) ? { breaker: '10', section: '1.5' } : /TUE/i.test(c.name) ? { breaker: '20', section: '4' } : { breaker: '16', section: '2.5' };
function base(dpms, extra = {}) {
  const P = dpms.input.supply === 'three' ? '4' : '2';
  const r1 = { ...newRcd(1), id: 'rcd-a', tag: 'ID 1', rating: '40', sensitivity: '30', poles: '2', kind: 'A' };
  const r2 = { ...newRcd(2), id: 'rcd-b', tag: 'ID 2', rating: '40', sensitivity: '30', poles: '2', kind: 'A' };
  const circuits = dpms.result.circuitDetails.map((c, i) => ({ id: `c${i}`, name: c.name, dpmsVA: c.dpmsVA, symbol: 'generic', rcdId: i % 2 ? 'rcd-b' : 'rcd-a', ...juanCircuit(c) }));
  return { configVersion: 2, supplyProtection: '63', generalPoles: P, generalCurve: 'C', generalBreaking: '6', feederSection: '10', feederLength: '25', feederMaterial: 'Cobre', feederInstallation: 'Aéreo', mainBoard: 'TP', subBoard: 'TS', earthSystem: 'TT', earthConductor: '6', earthElectrodeType: 'Jabalina', earthElectrodeLength: '1.5', earthElectrodeCount: '1', earthResistance: '12', earthMeasurementDate: '2026-12-01', circuitPoles: '2', circuitCurve: 'C', circuitBreaking: '4.5', rcds: [r1, r2], circuits, ...extra };
}
const board = (id, tag, parent, extra = {}) => ({ ...newBoard(2, parent), id, tag, parent, outRating: '25', outPoles: '2', outCurve: 'C', outBreaking: '6', feederSection: '6', feederLength: '30', feederInstallation: 'Subterráneo', mainEnabled: 'switch', mainRating: '40', mainPoles: '2', ...extra });
const rcdIn = (id, tag, boardId, extra = {}) => ({ ...newRcd(), id, tag, rating: '25', sensitivity: '30', poles: '2', kind: 'A', boardId, ...extra });
const circ = (id, name, rcdId, extra = {}) => ({ id, name, custom: true, dpmsVA: 1000, symbol: 'socket', breaker: '16', section: '2.5', rcdId, ...extra });
const find = (n, pred, out = []) => { if (!n) return out; if (pred(n)) out.push(n); (n.children || []).forEach(k => find(k, pred, out)); return out; };
const byId = (model, id) => find(model.tree, n => n.id === id)[0];
const render = (dpms, config) => { const model = buildEngineModel({ ...ctx, dpms, config, pat }); return { model, out: generateUnifilar(model, {}) }; };
const errorsOf = out => (out.issues || []).filter(i => i.level === 'error').map(i => i.code);

test('sin tableros agregados: el SVG es el mismo con o sin la lista vacía, y leer no agrega campos', () => {
  const d = dpmsOf(); const cfg = base(d);
  assert.equal(render(d, cfg).out.svg, render(d, { ...cfg, boards: [] }).out.svg);
  const m = migrateConfig(cfg);
  assert.ok(!('boards' in m) && !('tsParent' in m), 'migrar no inventa boards ni tsParent');
  assert.equal(rcdCoordination(cfg).length, rcdCoordination({ ...cfg, boards: [] }).length);
});

test('2.º TS desde el TP: el TP reparte a dos alimentadores y cada TS tiene sus ID y circuitos', () => {
  const d = dpmsOf();
  const cfg = base(d, { boards: [board('b2', 'TS Quincho', 'TP')] });
  cfg.rcds.push(rcdIn('rq', 'ID Quincho', 'b2'));
  cfg.circuits.push(circ('x1', 'TUG Quincho', 'rq'));
  const { model, out } = render(d, cfg);
  assert.deepEqual(errorsOf(out), []);
  const tp = byId(model, 'TP');
  assert.equal(tp.children.length, 2, 'el TP tiene dos salidas');
  const b2 = byId(model, 'b2');
  assert.equal(b2.title, 'Tablero seccional');
  assert.ok(find(b2, n => n.id === 'rq').length && find(b2, n => n.id === 'x1').length, 'el ID y su circuito quedan dentro del TS Quincho');
  assert.ok(!find(byId(model, 'TS'), n => n.id === 'rq').length, 'y no en el TS principal');
  assert.equal(byId(model, 'ALIM-b2').tag, 'Alimentador TP–TS Quincho');
  assert.equal(byId(model, 'ITM-SAL-b2').rating, 25);
  assert.equal(byId(model, 'SEC-b2').type, 'switch');
  assert.match(out.svg, /TS Quincho · Tablero seccional/);
});

test('TSG: el TS principal y otro TS cuelgan del TSG, que sale del TP', () => {
  const d = dpmsOf();
  const cfg = base(d, { subBoard: 'TS Casa', tsParent: 'g', tsOutRating: '40', tsOutPoles: '2', tsOutCurve: 'C', tsOutBreaking: '6', boards: [board('g', 'TSG', 'TP', { kind: 'TSG', outRating: '63', feederSection: '16' }), board('q', 'TS Quincho', 'g')] });
  cfg.rcds.push(rcdIn('rq', 'ID Quincho', 'q')); cfg.circuits.push(circ('x1', 'TUG Quincho', 'rq'));
  const { model, out } = render(d, cfg);
  assert.deepEqual(errorsOf(out), []);
  const R = resolveBoards(cfg);
  assert.equal(boardKind(R, R.ids.get('g')), 'TSG'); assert.equal(boardKind(R, R.ids.get('q')), 'TS', 'un TS que sale de un TSG es TS, no subtablero');
  assert.deepEqual(feedsFrom(R, 'g'), ['TS', 'q']);
  const g = byId(model, 'g');
  assert.equal(g.title, 'Tablero seccional general');
  assert.ok(find(g, n => n.id === 'TS').length && find(g, n => n.id === 'q').length, 'los dos TS quedan dentro del TSG');
  assert.equal(byId(model, 'TP').children.length, 1, 'del TP sale solo el TSG');
  assert.equal(byId(model, 'ALIM-TP-TS').tag, 'Alimentador TSG–TS Casa');
  assert.equal(byId(model, 'ITM-SAL-TS').rating, 40);
  assert.match(out.svg, /TSG · Tablero seccional general/);
  assert.equal(validateUnifilar(cfg, d).valid, true);
});

test('subtablero desde el TS principal: queda dentro del TS y se rotula «Subtablero»', () => {
  const d = dpmsOf();
  const cfg = base(d, { boards: [board('st', 'ST Taller', 'TS')] });
  cfg.rcds.push(rcdIn('rt', 'ID Taller', 'st')); cfg.circuits.push(circ('x3', 'TUE Taller', 'rt', { breaker: '20', section: '4' }));
  const { model, out } = render(d, cfg);
  assert.deepEqual(errorsOf(out), []);
  const st = byId(model, 'st'); assert.equal(st.title, 'Subtablero');
  assert.ok(find(byId(model, 'TS'), n => n.id === 'st').length, 'el subtablero cuelga del TS');
  assert.equal(byId(model, 'ALIM-st').tag, 'Alimentador TS–ST Taller');
});

test('circuito sin ID con tablero elegido va a ese tablero; sin tablero, al TS principal', () => {
  const d = dpmsOf();
  const cfg = base(d, { boards: [board('b2', 'TS 2', 'TP')] });
  cfg.circuits.push(circ('n1', 'Bomba', 'none', { boardId: 'b2' }), circ('n2', 'Portón', 'none'));
  const { model } = render(d, cfg);
  assert.ok(find(byId(model, 'b2'), n => n.id === 'n1').length);
  assert.ok(find(byId(model, 'TS'), n => n.id === 'n2').length);
});

test('ID del TP: los TS «directos» no pasan por él; los demás sí', () => {
  const d = dpmsOf();
  const tp = { tpRcdEnabled: 'yes', tpRcdRating: '63', tpRcdSensitivity: '300', tpRcdPoles: '2', tpRcdKind: 'A', tpRcdDelay: 'S' };
  const cfg = base(d, { ...tp, boards: [board('a', 'TS A', 'TP'), board('b', 'TS B', 'TP', { feed: 'direct' })] });
  cfg.rcds.push(rcdIn('ra', 'ID A', 'a'), rcdIn('rb', 'ID B', 'b', { sensitivity: '300' }));
  const { model } = render(d, cfg);
  const rcd = byId(model, 'RCD-TP');
  assert.ok(find(rcd, n => n.id === 'a').length && find(rcd, n => n.id === 'TS').length, 'TS principal y TS A debajo del ID del TP');
  assert.ok(!find(rcd, n => n.id === 'b').length, 'TS B sale directo');
  const w = rcdCoordination(cfg).join('\n');
  assert.doesNotMatch(w, /ID B/, 'no se compara el ID del TP con un ID que no está aguas abajo');
});

test('ID de salida de un tablero: se dibuja antes del alimentador y se coordina con los ID de ese tablero', () => {
  const d = dpmsOf();
  const cfg = base(d, { boards: [board('b2', 'TS 2', 'TP', { outRcd: 'yes', outRcdTag: 'ID salida TS 2', outRcdRating: '40', outRcdSensitivity: '30', outRcdPoles: '2', outRcdKind: 'A', outRcdDelay: 'instant' })] });
  cfg.rcds.push(rcdIn('r2', 'ID 2A', 'b2'));
  const { model } = render(d, cfg);
  const out = byId(model, 'ID-SAL-b2');
  assert.equal(out.children[0].id, 'ALIM-b2');
  assert.equal(byId(model, 'ITM-SAL-b2').children[0].id, 'ID-SAL-b2');
  const w = rcdCoordination(cfg).join('\n');
  assert.match(w, /ID salida TS 2 es instantáneo/); assert.match(w, /no llega a 2 veces la sensibilidad de ID 2A/);
  assert.doesNotMatch(w, /sensibilidad de ID 1\b/, 'los ID del TS principal no están aguas abajo de esa salida');
});

test('validación: nombre vacío o repetido, sin alimentador, padre inexistente y ciclos', () => {
  const d = dpmsOf();
  const bad = base(d, { boards: [board('a', '', 'TP'), board('b', 'TS', 'TP'), board('c', 'TS C', 'TP', { feederSection: '', feederLength: '', feederInstallation: '' }), board('x', 'TS X', 'nada'), board('y', 'TS Y', 'z'), board('z', 'TS Z', 'y')] });
  const v = validateUnifilar(bad, d);
  const e = v.errors.join('\n');
  assert.equal(v.valid, false);
  assert.match(e, /falta el nombre del tablero/); assert.match(e, /TS: el nombre ya lo usa otro tablero/);
  assert.match(e, /TS C: falta la sección del alimentador/); assert.match(e, /TS C: falta la longitud/); assert.match(e, /TS C: falta el tipo de tendido/);
  assert.match(e, /TS X: el tablero del que se alimenta no existe/); assert.match(e, /TS Y: el tablero del que se alimenta no existe o se alimenta de sí mismo/);
  // Aun con errores, el modelo se arma (los rotos cuelgan del TS principal) para poder mostrar el preliminar.
  const { model } = render(d, bad);
  assert.ok(find(byId(model, 'TS'), n => n.id === 'y').length);
  const ts = validateBoards(base(d, { tsParent: 'borrado', boards: [board('a', 'TS A', 'TP')] }));
  assert.match(ts.errors.join('\n'), /TS: el tablero del que se alimenta no existe o forma un ciclo/);
});

test('revisión AEA de los tableros agregados (con cláusula, sin declarar cumplimiento)', () => {
  const d = dpmsOf();
  const cfg = migrateConfig(base(d, { boards: [board('a', 'TS A', 'TP', { outRating: '', mainEnabled: '', feederSection: '1.5', outRcd: 'yes', outRcdRating: '40', outRcdSensitivity: '500', outRcdKind: 'A' }), board('s', 'ST', 'a', { outRating: '' }), board('g', 'TSG', 'TP', { kind: 'TSG' })] }));
  const a = aeaReview(cfg, d).join('\n');
  assert.match(a, /TS A: del TP sale más de un circuito seccional.*\[AEA 90364-7-770 · 770\.20\.7\.2\.1\]/);
  assert.match(a, /TS A: no tiene aparamenta de cabecera.*770\.20\.7\.2\.2\]/);
  assert.match(a, /alimentador TP–TS A de 1,5 mm².*Tabla 770\.13\.I/);
  assert.match(a, /500 mA; entre tableros el ID puede tener como máximo 300 mA.*770\.18\.4\.2 b\)/);
  assert.match(a, /ST: el alimentador desde TS A no tiene ITM de salida propio.*770\.19\.2\]/);
  assert.match(a, /TSG: figura como TSG pero no alimenta a ningún tablero seccional/);
  assert.doesNotMatch(a, /\bcumple\b/i);
});

test('ID de un tablero agregado frente a su protección de aguas arriba (770.19.2.2.6)', () => {
  const d = dpmsOf();
  const cfg = base(d, { boards: [board('a', 'TS A', 'TP', { outRating: '25', mainEnabled: 'switch' })] });
  cfg.rcds.push(rcdIn('ra', 'ID A', 'a', { rating: '25' }), rcdIn('rb', 'ID B', 'a', { rating: '16' }));
  cfg.circuits.push(circ('x1', 'TUG A1', 'ra'), circ('x2', 'TUG A2', 'ra'), circ('x3', 'TUG B1', 'rb'), circ('x4', 'TUG B2', 'rb'));
  const a = aeaReview(migrateConfig(cfg), d).join('\n');
  assert.doesNotMatch(a, /ID A de 25 A/, 'ID de 25 A detrás de un ITM de salida de 25 A: sin aviso');
  assert.match(a, /ID B de 16 A: es menor que el ITM aguas arriba \(25 A\)/);
});

test('TS trifásico con transferencia tetrapolar: se dibuja, sin avisos de polos, y con 3 polos avisa', () => {
  const d = dpmsOf('three');
  const transfer = poles => ({ id: 'k1', type: 'transfer', tag: 'Transferencia red/grupo', rating: '40', poles, mode: 'manual', interlock: 'mecanico', genTag: 'Grupo electrógeno', genKva: '15', genVoltage: '380', genPhases: '3', genFuel: 'Gasoil', genBreaker: '32', genPoles: '4' });
  const cfg = base(d, { tsMainEnabled: 'yes', tsMainRating: '40', tsMainPoles: '4', tsMainCurve: 'C', tsMainBreaking: '6', tsChain: [transfer('4')], boards: [board('b2', 'TS 2', 'TP', { outPoles: '4', mainPoles: '4' })] });
  cfg.rcds.push(rcdIn('r2', 'ID TS 2', 'b2', { poles: '4' })); cfg.circuits.push(circ('x1', 'TUG galpón', 'r2'));
  const { model, out } = render(d, cfg);
  assert.deepEqual(errorsOf(out), []);
  assert.equal(model.supply.phases, 3);
  const t = find(model.tree, n => n.type === 'transfer')[0];
  assert.ok(t && t.poles === 4, 'transferencia tetrapolar en el modelo');
  assert.ok(find(byId(model, 'TS'), n => n.type === 'transfer').length, 'la transferencia está en el TS');
  assert.equal(byId(model, 'ALIM-TP-TS').conductors, 4, 'alimentador trifásico con neutro: 4 conductores');
  assert.equal(byId(model, 'ALIM-b2').conductors, 4);
  assert.match(out.svg, /Transferencia red\/grupo/); assert.match(out.svg, /Grupo electrógeno/); assert.match(out.svg, /4P/);
  const a4 = aeaReview(migrateConfig(cfg), d).join('\n');
  assert.doesNotMatch(a4, /debe ser tetrapolar/);
  assert.match(a4, /neutro del grupo electrógeno necesita su propia toma de tierra/, 'recordatorio 551.4.2');
  const a3 = aeaReview(migrateConfig({ ...cfg, tsChain: [transfer('3')] }), d).join('\n');
  assert.match(a3, /Transferencia red\/grupo: en trifásico la conmutación red\/grupo debe ser tetrapolar.*551\.4\.2/);
});

test('mergeCircuits conserva el tablero elegido en circuitos sin ID', () => {
  const merged = mergeCircuits([{ id: 'c0', name: 'TUE 1', dpmsVA: 2000 }], [{ id: 'c0', name: 'TUE 1', rcdId: 'none', boardId: 'b2' }]);
  assert.equal(merged[0].boardId, 'b2');
});

results.forEach(r => console.log(r));
console.log(`unifilar-boards: ${passed}/${results.length}`);
if (passed !== results.length) process.exit(1);
