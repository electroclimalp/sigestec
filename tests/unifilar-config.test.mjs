// SIGESTEC · Cambio 108 parte 4 · Configuración v2 del unifilar (tableros editables). Ejecutar: node tests/unifilar-config.test.mjs
import assert from 'node:assert/strict';
import { migrateConfig, mergeCircuits, dpmsChanges, dpmsHashOf, rcdCoordination, validateUnifilar, buildEngineModel, newRcd, splitCircuit, unsplitCircuit, proposeDistribution, suggestCircuit, isInductive, circuitKind, newComponent, COMPONENT_TYPES } from '../src/unifilar.js';
import { generateUnifilar, validateModel, ENGINE_VERSION } from '../src/unifilar-engine.js';
import { calculateDPMS } from '../src/dpms.js';

let passed = 0; const results = [];
const test = (name, fn) => { try { fn(); passed++; results.push('OK   ' + name); } catch (e) { results.push('FAIL ' + name + ' :: ' + e.message); } };
const input = (supply = 'single') => ({ circuits: { iugSimpleBocas: 20, iugDerivedBocas: 0, tugBocas: 20, iueBocas: 0, tueBocas: 2 }, scope: { isDwelling: true, applicationArea: 120, variant: 0 }, voltage: supply === 'three' ? 380 : 220, supply, specialLoads: [] });
const dpmsOf = (supply = 'single') => { const i = input(supply); return { id: 'd1', jobId: 'j1', input: i, result: calculateDPMS(i) }; };
const ctx = { job: { id: 'j1', code: 'TR-2026-0001', name: 'Obra' }, client: { name: 'Laura' }, property: { name: 'Lago Puelo' }, identity: { name: 'Juan' } };
// Datos de la instalación de Juan: IUG 10 A 1,5 mm² · TUG 16 A 2,5 mm² · TUE 20 A 4 mm² · 2 ID 25 A tipo A.
const juanCircuit = c => /IUG/i.test(c.name) ? { breaker: '10', section: '1.5' } : /TUE/i.test(c.name) ? { breaker: '20', section: '4' } : { breaker: '16', section: '2.5' };
function base(dpms, extra = {}) {
  const r1 = { ...newRcd(1), id: 'rcd-a', tag: 'ID 1', rating: '25', sensitivity: '30', poles: '2', kind: 'A' };
  const r2 = { ...newRcd(2), id: 'rcd-b', tag: 'ID 2', rating: '25', sensitivity: '30', poles: '2', kind: 'A' };
  const circuits = dpms.result.circuitDetails.map((c, i) => ({ id: `c${i}`, name: c.name, dpmsVA: c.dpmsVA, symbol: 'generic', rcdId: i % 2 ? 'rcd-b' : 'rcd-a', ...juanCircuit(c) }));
  return { configVersion: 2, supplyProtection: '40', generalPoles: '2', generalCurve: 'C', generalBreaking: '6', feederSection: '10', feederLength: '25', feederMaterial: 'Cobre', feederInstallation: 'Aéreo', mainBoard: 'TP', subBoard: 'TS', earthSystem: 'TT', earthConductor: '6', earthElectrodeType: 'Jabalina', earthElectrodeLength: '1.5', earthElectrodeCount: '1', earthResistance: '12', earthMeasurementDate: '2026-12-01', circuitPoles: '2', circuitCurve: 'C', circuitBreaking: '4.5', rcds: [r1, r2], circuits, ...extra };
}
const nodes = (model, type) => { const out = []; const walk = n => { if (!n) return; if (n.type === type) out.push(n); (n.children || []).forEach(walk); }; walk(model.tree); return out; };
const render = (dpms, config, pat = null) => { const model = buildEngineModel({ ...ctx, dpms, config, pat }); return { model, out: generateUnifilar(model, {}) }; };

test('v1 → v2: cada texto de protección pasa a ser un ID propio; no se pierde nada y no cambia el original', () => {
  const v1 = { mainIDCurrent: 25, mainIDType: 'A', supplyProtection: 40, circuits: [{ id: 'c0', name: 'IUG 1', protection: 'ID 1' }, { id: 'c1', name: 'TUG 1', protection: 'ID 2' }, { id: 'c2', name: 'Bomba', protection: 'Sin ID' }, { id: 'c3', name: 'TUE', protection: '' }] };
  const copy = JSON.parse(JSON.stringify(v1)); const v2 = migrateConfig(v1);
  assert.deepEqual(v1, copy, 'migrar no modifica la configuración guardada');
  assert.equal(v2.configVersion, 2); assert.deepEqual(v2.rcds.map(r => [r.tag, r.rating, r.sensitivity, r.kind]), [['ID 1', '25', '30', 'A'], ['ID 2', '25', '30', 'A']]);
  assert.deepEqual(v2.circuits.map(c => c.rcdId), ['rcd-id-1', 'rcd-id-2', 'none', '']);
  assert.equal(v2.supplyProtection, 40); assert.equal(migrateConfig(v2).rcds.length, 2, 'migrar dos veces da lo mismo');
});
test('TP sin diferencial: no hay ID en el TP', () => { const d = dpmsOf(); const { model } = render(d, base(d)); assert.equal(model.tree.children[0].children[0].type, 'feeder'); assert.ok(!nodes(model, 'rcd').some(n => n.id === 'RCD-TP')); });
test('TP con diferencial: In e IΔn propios, aguas arriba del alimentador', () => {
  const d = dpmsOf(); const { model, out } = render(d, base(d, { tpRcdEnabled: 'yes', tpRcdRating: '40', tpRcdSensitivity: '300', tpRcdPoles: '2', tpRcdKind: 'A', tpRcdDelay: 'S' }));
  const tp = model.tree.children[0].children[0]; assert.equal(tp.id, 'RCD-TP'); assert.equal(tp.rating, 40); assert.equal(tp.sensitivity, 300); assert.equal(tp.children[0].type, 'feeder');
  assert.match(out.svg, /300 mA/); assert.match(out.svg, /S \(selectivo\)/);
});
test('TP selectivo 300 mA y TS instantáneos 30 mA: sin advertencias de coordinación (solo la nota orientativa)', () => {
  const d = dpmsOf(); const w = rcdCoordination(base(d, { tpRcdEnabled: 'yes', tpRcdRating: '40', tpRcdSensitivity: '300', tpRcdKind: 'A', tpRcdDelay: 'S' }));
  assert.equal(w.length, 1); assert.match(w[0], /orientativa/); assert.match(w[0], /no declara/);
});
test('selectividad: TP instantáneo, TP 30 mA sobre TS 30 mA y TP tipo AC sobre TS tipo A → advertencias', () => {
  const d = dpmsOf(); const w = rcdCoordination(base(d, { tpRcdEnabled: 'yes', tpRcdRating: '40', tpRcdSensitivity: '30', tpRcdKind: 'AC', tpRcdDelay: 'instant' }));
  assert.ok(w.some(x => /instantáneo/.test(x))); assert.ok(w.some(x => /3 veces/.test(x))); assert.ok(w.some(x => /menor categoría/.test(x)));
  assert.ok(!w.some(x => /es selectiv[oa] con|cumple/i.test(x)), 'nunca afirma selectividad ni cumplimiento');
});
test('TP 100 mA sobre TS 30 mA pasa el criterio 3×; 60 mA no (más mA solo no alcanza)', () => {
  const d = dpmsOf();
  assert.ok(!rcdCoordination(base(d, { tpRcdEnabled: 'yes', tpRcdSensitivity: '100', tpRcdDelay: 'S', tpRcdKind: 'A' })).some(x => /3 veces/.test(x)));
  assert.ok(rcdCoordination(base(d, { tpRcdEnabled: 'yes', tpRcdSensitivity: '60', tpRcdDelay: 'S', tpRcdKind: 'A' })).some(x => /3 veces/.test(x)));
});
test('varios ID en el TS (2) y tres o más (4), cada uno con sus circuitos', () => {
  const d = dpmsOf(); const cfg = base(d); cfg.rcds.push({ ...newRcd(3), id: 'rcd-c', tag: 'ID 3', rating: '40', sensitivity: '30', poles: '2', kind: 'A' }, { ...newRcd(4), id: 'rcd-d', tag: 'ID bomba', rating: '25', sensitivity: '30', poles: '2', kind: 'F' });
  cfg.circuits[0].rcdId = 'rcd-c'; cfg.circuits[cfg.circuits.length - 1].rcdId = 'rcd-d';
  const { model, out } = render(d, cfg); const rcds = nodes(model, 'rcd');
  assert.equal(rcds.length, 4); assert.ok(rcds.every(r => r.children.length >= 1), 'todos con circuitos');
  assert.equal(rcds.reduce((a, r) => a + r.children.length, 0), d.result.circuitDetails.length, 'todos los circuitos asignados una sola vez');
  assert.match(out.svg, /ID bomba/); assert.match(out.svg, /Tipo F/);
});
test('In e IΔn no se confunden: validación avisa si se cargó el mismo número', () => {
  const d = dpmsOf(); const cfg = base(d); cfg.rcds[0].rating = '30'; cfg.rcds[0].sensitivity = '30';
  assert.ok(validateUnifilar(cfg, d).warnings.some(x => /confundido la corriente nominal con la sensibilidad/.test(x)));
  cfg.rcds[0].sensitivity = ''; assert.ok(validateUnifilar(cfg, d).errors.some(x => /IΔn/.test(x)));
});
test('dos termomagnéticas principales (general del TP + principal del TS)', () => {
  const d = dpmsOf(); const { model, out } = render(d, base(d, { tsMainEnabled: 'yes', tsMainRating: '32', tsMainPoles: '2', tsMainCurve: 'C', tsMainBreaking: '6' }));
  const itms = nodes(model, 'itm'); assert.deepEqual(itms.map(i => i.role), ['general', 'sectional']); assert.match(out.svg, /ITM principal TS/);
});
test('monofásico y trifásico', () => {
  const m = dpmsOf('single'), t = dpmsOf('three');
  assert.equal(render(m, base(m)).model.supply.phases, 1); const tri = render(t, base(t, { circuitPoles: '4' }));
  assert.equal(tri.model.supply.phases, 3); assert.match(tri.out.svg, /Trifásica/); assert.equal(tri.model.supply.voltage, 380);
});
test('PAT medida y sin medición', () => {
  const d = dpmsOf();
  assert.equal(render(d, base(d), { date: '2026-12-01', technical: { earthResistance: '12.4' } }).model.earthing.resistance.status, 'measured');
  assert.equal(render(d, base(d)).model.earthing.resistance.status, 'none');
});
test('ITM con polos, curva y poder de corte (comunes y por circuito): el motor ya no los marca pendientes', () => {
  const d = dpmsOf(); const cfg = base(d); cfg.circuits[0].curve = 'B';
  const { model, out } = render(d, cfg); const c0 = nodes(model, 'circuit')[0];
  assert.deepEqual([c0.breaker.poles, c0.breaker.curve, c0.breaker.breaking], [2, 'B', 4.5]);
  assert.ok(!out.issues.some(i => /CIRCUIT_(POLES|CURVE|BREAKING)|ITM_(POLES|CURVE|BREAKING)|RCD_POLES/.test(i.code)), out.issues.map(i => i.code).join(','));
});
test('instalación completa de referencia: valida y el motor no da errores', () => {
  const d = dpmsOf(); const cfg = base(d, { tpRcdEnabled: 'yes', tpRcdRating: '40', tpRcdSensitivity: '300', tpRcdPoles: '2', tpRcdKind: 'A', tpRcdDelay: 'S', tsMainEnabled: 'yes', tsMainRating: '32', tsMainPoles: '2', tsMainCurve: 'C', tsMainBreaking: '6' });
  assert.equal(validateUnifilar(cfg, d).valid, true, validateUnifilar(cfg, d).errors.join(' | '));
  const { out } = render(d, cfg); assert.equal(out.errors.length, 0, out.errors.map(e => e.message).join(' | '));
});
test('circuitos agregados a mano se dibujan (antes se omitían)', () => {
  const d = dpmsOf(); const cfg = base(d); cfg.circuits.push({ id: 'x1', name: 'Portón eléctrico', custom: true, breaker: '10', section: '2.5', symbol: 'motor', rcdId: 'rcd-a' });
  const { out } = render(d, cfg); assert.match(out.svg, /Portón eléctrico/);
});
test('circuito sin asignar o con ID quitado: error claro; «Sin ID» pide justificar', () => {
  const d = dpmsOf(); const cfg = base(d); cfg.circuits[0].rcdId = ''; cfg.circuits[1].rcdId = 'rcd-borrado'; cfg.circuits[2].rcdId = 'none';
  const v = validateUnifilar(cfg, d); assert.ok(v.errors.some(e => /falta asignar/.test(e))); assert.ok(v.errors.some(e => /ya no existe/.test(e))); assert.ok(v.warnings.some(w => /Justificá/.test(w)));
});
test('DPMS modificado después de guardar: se detecta, se listan los cambios y no se pisa nada', () => {
  const d = dpmsOf(); const cfg = base(d); const saved = { config: cfg, dpmsHash: dpmsHashOf(d) };
  assert.equal(dpmsChanges(saved, d).changed, false);
  const i2 = { ...input(), circuits: { ...input().circuits, tueBocas: 0, tugBocas: 40 } }; const d2 = { ...d, input: i2, result: calculateDPMS(i2) };
  const ch = dpmsChanges(saved, d2); assert.equal(ch.changed, true); assert.ok(ch.added.length || ch.removed.length, JSON.stringify(ch));
  const old = { config: cfg, model: { source: { hash: dpmsHashOf(d) } } }; assert.equal(dpmsChanges(old, d2).changed, true, 'unifilares viejos usan la huella del modelo');
});
test('actualizar conservando lo personalizado: los datos siguen al circuito por nombre aunque el DPMS cambie de orden', () => {
  const saved = [{ id: 'c0', name: 'IUG 1', breaker: '10', section: '1.5', rcdId: 'rcd-a' }, { id: 'c1', name: 'TUG 1', breaker: '16', section: '2.5', rcdId: 'rcd-b' }, { id: 'x', name: 'Portón', custom: true, breaker: '10' }];
  const generated = [{ id: 'c0', name: 'TUG 1', dpmsVA: 2200 }, { id: 'c1', name: 'IUG 1', dpmsVA: 800 }, { id: 'c2', name: 'TUE 1', dpmsVA: 3300 }];
  const m = mergeCircuits(generated, saved);
  assert.deepEqual(m.map(c => [c.name, c.breaker, c.rcdId]), [['TUG 1', '16', 'rcd-b'], ['IUG 1', '10', 'rcd-a'], ['TUE 1', undefined, undefined], ['Portón', '10', undefined]]);
  assert.equal(m[0].dpmsVA, 2200, 'la demanda viene del DPMS nuevo');
});
test('recuperación de configuraciones personalizadas: guardar → reabrir da exactamente lo mismo', () => {
  const d = dpmsOf(); const cfg = base(d, { tpRcdEnabled: 'yes', tpRcdSensitivity: '300', tpRcdDelay: 'S' }); cfg.circuits.push({ id: 'x', name: 'Portón', custom: true });
  const stored = JSON.parse(JSON.stringify(cfg)); const again = migrateConfig(stored);
  assert.deepEqual(again.rcds, cfg.rcds); assert.deepEqual(mergeCircuits(d.result.circuitDetails.map((c, i) => ({ id: `c${i}`, name: c.name, dpmsVA: c.dpmsVA, symbol: 'generic' })), again.circuits).map(c => [c.name, c.rcdId, c.breaker]), cfg.circuits.map(c => [c.name, c.rcdId, c.breaker]));
});
/* ───────── v0.6.0 · distribución real editable (caso real de Juan: «DPMS Tomas el Peuco») ───────── */
const juanInput = () => ({ circuits: { iugSimpleBocas: 25, iugDerivedBocas: 0, tugBocas: 20, iueBocas: 0, tueBocas: 0 }, scope: { isDwelling: true, applicationArea: 100, variant: 0 }, voltage: 220, supply: 'single',
  dedicated: [{ label: 'Termotanque', quantity: 1, powerW: 1500, fp: 1 }, { label: 'Bomba presurizadora', quantity: 1, powerW: 250, fp: 0.9 }, { label: 'Bomba de riego', quantity: 1, powerW: 750, fp: 0.9 }] });
const juanDpms = () => { const i = juanInput(); return { id: 'd9', input: i, result: calculateDPMS(i) }; };
const fromDpms = d => ({ ...base(d), rcds: [], circuits: d.result.circuitDetails.map((c, i) => ({ id: `c${i}`, name: c.name, dpmsVA: c.dpmsVA, symbol: /bomba/i.test(c.name) ? 'pump' : /IUG/.test(c.name) ? 'lamp' : /TUG/.test(c.name) ? 'socket' : 'heater', breaker: '', section: '', rcdId: '' })) });
test('tipos de circuito y cargas inductivas', () => {
  assert.equal(circuitKind({ name: 'IUG sin tomacorrientes derivados 1' }), 'light'); assert.equal(circuitKind({ name: 'TUG 2' }), 'socket'); assert.equal(circuitKind({ name: 'TUE 1' }), 'tue');
  assert.equal(circuitKind({ name: 'Carga específica 1: Termotanque' }), 'specific');
  assert.ok(isInductive({ name: 'Carga específica 2: Bomba presurizadora' })); assert.ok(isInductive({ symbol: 'air', name: 'x' })); assert.ok(!isInductive({ name: 'Carga específica 1: Termotanque', symbol: 'heater' }));
});
test('sugerencias con los datos de Juan: IUG 10 A 1,5 · TUG 16 A 2,5 · TUE 20 A 4 · ACU según consumo con sección de TUG', () => {
  assert.deepEqual(suggestCircuit({ name: 'IUG 1' }), { breaker: '10', section: '1.5' }); assert.deepEqual(suggestCircuit({ name: 'TUG 1' }), { breaker: '16', section: '2.5' }); assert.deepEqual(suggestCircuit({ name: 'TUE 1' }), { breaker: '20', section: '4' });
  assert.deepEqual(suggestCircuit({ name: 'Bomba presurizadora', dpmsVA: 277.8 }), { breaker: '6', section: '2.5' }); assert.deepEqual(suggestCircuit({ name: 'Termotanque', dpmsVA: 1500 }), { breaker: '10', section: '2.5' });
  assert.deepEqual(suggestCircuit({ name: 'Horno', dpmsVA: 5000 }), { breaker: '25', section: '4' }, '22,7 A → 25 A y la sección sube');
});
test('dividir: IUG en 2 interiores + 1 exterior y TUG con una exclusiva para la cocina → 9 térmicas', () => {
  const d = juanDpms(); let cfg = fromDpms(d);
  const iug = cfg.circuits.findIndex(c => /^IUG/.test(c.name)); cfg = splitCircuit(cfg, iug, 2);
  const tug = cfg.circuits.findIndex(c => /^TUG/.test(c.name) && !c.hidden); cfg = splitCircuit(cfg, tug, 2);
  const shown = cfg.circuits.filter(c => !c.hidden);
  assert.equal(shown.length, d.result.circuitDetails.length + 2);
  const parts = cfg.circuits.filter(c => c.origin === cfg.circuits[iug].name); assert.equal(parts.length, 2);
  assert.ok(Math.abs(parts.reduce((a, c) => a + c.dpmsVA, 0) - cfg.circuits[iug].dpmsVA) < 0.2, 'la demanda se reparte, no se inventa');
  cfg.circuits[iug + 1].name = 'IUG interior'; cfg.circuits[iug + 2].name = 'IUG exterior';
  const p = proposeDistribution(cfg); const { model } = render(d, p);
  const drawn = nodes(model, 'circuit').map(n => n.tag); assert.ok(drawn.includes('IUG exterior')); assert.ok(!drawn.includes(cfg.circuits[iug].name), 'el circuito dividido no se dibuja');
  const back = unsplitCircuit(cfg, iug); assert.equal(back.circuits.filter(c => !c.hidden).length, shown.length - 1, 'volver a unir');
});
test('propuesta: máximo 5 térmicas por ID; con 3 por ID da los 3 ID que usó Juan; nada queda sin asignar', () => {
  const d = juanDpms(); let cfg = fromDpms(d); cfg = splitCircuit(cfg, cfg.circuits.findIndex(c => /^IUG/.test(c.name)), 2); cfg = splitCircuit(cfg, cfg.circuits.findIndex(c => /^TUG/.test(c.name) && !c.hidden), 2);
  const n = cfg.circuits.filter(c => !c.hidden).length;
  const p5 = proposeDistribution(cfg); assert.equal(p5.rcds.length, Math.ceil(n / 5));
  const p3 = proposeDistribution({ ...cfg, maxPerRcd: '3' }); assert.equal(p3.rcds.length, 3);
  for (const p of [p5, p3]) { const shown = p.circuits.filter(c => !c.hidden); assert.ok(shown.every(c => p.rcds.some(r => r.id === c.rcdId))); assert.ok(p.rcds.every(r => shown.filter(c => c.rcdId === r.id).length <= Number(p.maxPerRcd || 5))); }
  assert.equal(validateUnifilar(p3, d).valid, true, validateUnifilar(p3, d).errors.join(' | '));
});
test('propuesta: las cargas inductivas se reparten entre distintos ID', () => {
  const d = juanDpms(); const cfg = fromDpms(d); cfg.circuits.push({ id: 'm1', name: 'Motor portón', custom: true, symbol: 'motor', dpmsVA: 500 }, { id: 'm2', name: 'Aire acondicionado', custom: true, symbol: 'air', dpmsVA: 1200 });
  const p = proposeDistribution({ ...cfg, maxInductivePerRcd: '1' }); const ind = p.circuits.filter(isInductive);
  assert.equal(ind.length, 4); assert.equal(new Set(ind.map(c => c.rcdId)).size, 4, 'cada inductiva en un ID distinto');
  const p2 = proposeDistribution({ ...cfg, maxInductivePerRcd: '2' }); const byRcd = {}; p2.circuits.filter(isInductive).forEach(c => { byRcd[c.rcdId] = (byRcd[c.rcdId] || 0) + 1; });
  assert.ok(Object.values(byRcd).every(v => v <= 2));
});
test('propuesta: respeta térmicas y secciones ya cargadas y el «Sin ID»', () => {
  const d = juanDpms(); const cfg = fromDpms(d); cfg.circuits[0].breaker = '6'; cfg.circuits[1].rcdId = 'none';
  const p = proposeDistribution(cfg); assert.equal(p.circuits[0].breaker, '6'); assert.equal(p.circuits[1].rcdId, 'none');
});
test('renombrar un circuito del DPMS: se dibuja con el nombre del tablero y sigue vinculado al DPMS', () => {
  const d = juanDpms(); const cfg = proposeDistribution(fromDpms(d)); cfg.circuits[0].label = 'IUG living-comedor';
  const { model } = render(d, cfg); assert.equal(nodes(model, 'circuit')[0].tag, 'IUG living-comedor');
  const merged = mergeCircuits(d.result.circuitDetails.map((c, i) => ({ id: `c${i}`, name: c.name, dpmsVA: c.dpmsVA })), cfg.circuits); assert.equal(merged[0].label, 'IUG living-comedor');
});

/* ── Cambio 108 parte 5 · v0.6.0 · componentes de instalación real (punto 12) ── */
const overlaps = out => { const b = out.layout.textBoxes; let n = 0; for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i], B = b[j]; if (A.x1 < B.x2 - 1 && B.x1 < A.x2 - 1 && A.y1 < B.y2 - 1 && B.y1 < A.y2 - 1) n++; } return n; };
const comp = (type, extra) => ({ ...newComponent(type), ...extra });
// TS de referencia de Juan: 2.º ITM, protector de tensión, transferencia, ITM del grupo, bornera bipolar y 3 ID.
function juanTs() {
  const d = juanDpms(); let cfg = fromDpms(d);
  cfg = splitCircuit(cfg, cfg.circuits.findIndex(c => /^IUG/.test(c.name)), 2); cfg = splitCircuit(cfg, cfg.circuits.findIndex(c => /^TUG/.test(c.name) && !c.hidden), 2);
  cfg = proposeDistribution({ ...cfg, maxPerRcd: '3' });
  cfg.tsMainEnabled = 'yes'; cfg.tsMainRating = '32'; cfg.tsMainPoles = '2'; cfg.tsMainCurve = 'C'; cfg.tsMainBreaking = '4.5';
  cfg.tsChain = [
    comp('voltageProtector', { rating: '40', poles: '2', under: '180', over: '250', delay: '180' }),
    comp('transfer', { rating: '40', poles: '2', mode: 'manual', interlock: 'mecanico', genKva: '5.5', genVoltage: '220', genPhases: '1', genFuel: 'Nafta', genBreaker: '25', genPoles: '2', genCurve: 'C', genBreaking: '4.5', genSection: '4' }),
    comp('terminal', { tag: 'Bornera', poles: '2', section: '10', rating: '63' })
  ];
  cfg.tpChain = [comp('spd', { spdType: '2', poles: '2', inom: '20', imax: '40', up: '1.5', backup: '25' })];
  cfg.tsBusLabel = 'Barra L+N'; cfg.tsBusRating = '63'; cfg.tsBarN = 'yes'; cfg.tsBarPe = 'yes';
  return { d, cfg };
}
test('motor v1.1.0: grupo electrógeno + selector de transferencia se dibujan con su ITM y sin superposiciones', () => {
  assert.equal(ENGINE_VERSION, '1.1.0');
  const { d, cfg } = juanTs(); const { model, out } = render(d, cfg);
  const tr = nodes(model, 'transfer'); assert.equal(tr.length, 1);
  assert.equal(tr[0].generator.kva, 5.5); assert.equal(tr[0].generator.breaker.rating, 25); assert.equal(tr[0].mode, 'manual');
  assert.match(out.svg, /Grupo electrógeno/); assert.match(out.svg, /ITM grupo/); assert.match(out.svg, /Transferencia red \/ grupo/); assert.match(out.svg, /Enclavamiento mecánico/);
  assert.equal(out.errors.length, 0, out.errors.map(e => e.message).join(' | '));
  assert.equal(overlaps(out), 0, 'ningún texto se pisa');
});
test('protector de tensión: umbrales en el esquema; U< ≥ U> es error en el formulario y en el motor', () => {
  const { d, cfg } = juanTs(); const { out } = render(d, cfg);
  assert.match(out.svg, /U&lt; 180 V · U&gt; 250 V/); assert.match(out.svg, /Reconexión 180 s/);
  const bad = JSON.parse(JSON.stringify(cfg)); bad.tsChain[0].under = '260';
  assert.ok(validateUnifilar(bad, d).errors.some(e => /baja tensión debe ser menor/.test(e)));
  assert.ok(render(d, bad).out.errors.some(e => e.code === 'VP_LIMITS_ORDER'));
});
test('bornera bipolar, barra rotulada y barras de neutro y PE', () => {
  const { d, cfg } = juanTs(); const { model, out } = render(d, cfg);
  assert.equal(nodes(model, 'terminal')[0].poles, '2'); assert.match(out.svg, /Bornera bipolar/); assert.match(out.svg, /10 mm² · 63 A/);
  assert.match(out.svg, /Barra L\+N · 63 A/); assert.match(out.svg, /Barra de neutro · 63 A/); assert.match(out.svg, /Barra de tierra \(PE\)/);
});
test('TS de referencia de Juan: orden real ITM TS → protector → transferencia → bornera → barra → 3 ID', () => {
  const { d, cfg } = juanTs(); const { model } = render(d, cfg);
  const ts = nodes(model, 'board').find(b => b.id === 'TS'); const seq = []; let n = ts.children[0];
  while (n && n.children?.length === 1) { seq.push(n.type); n = n.children[0]; } seq.push(n.type);
  assert.deepEqual(seq, ['itm', 'voltageProtector', 'transfer', 'terminal', 'bus']);
  assert.equal(n.children.length, 3); assert.ok(n.children.every(k => k.type === 'rcd'));
  assert.equal(validateUnifilar(cfg, d).valid, true, validateUnifilar(cfg, d).errors.join(' | '));
  const tp = nodes(model, 'board').find(b => b.id === 'TP'); assert.equal(tp.children[0].type, 'spd', 'el DPS va en el TP');
});
test('transferencia sin ITM del grupo: error claro; sin enclavamiento: advertencia', () => {
  const { d, cfg } = juanTs(); cfg.tsChain[1].genBreaker = ''; cfg.tsChain[1].interlock = '';
  const v = validateUnifilar(cfg, d); assert.ok(v.errors.some(e => /ITM de la salida del grupo/.test(e))); assert.ok(v.warnings.some(e => /enclavamiento/.test(e)));
  const issues = validateModel(buildEngineModel({ ...ctx, dpms: d, config: cfg })); assert.ok(issues.some(i => i.code === 'GEN_BREAKER')); assert.ok(issues.some(i => i.code === 'TRANSFER_INTERLOCK' && !i.blocking));
});
test('seccionador y DPS: se dibujan; datos faltantes quedan como pendientes, no como error', () => {
  const { d, cfg } = juanTs(); cfg.tpChain = [comp('switch', { rating: '' }), comp('spd', {})];
  const { out } = render(d, cfg); assert.match(out.svg, /Seccionador/); assert.match(out.svg, /DPS/);
  assert.ok(out.blocking.some(i => i.code === 'SWITCH_RATING')); assert.ok(out.blocking.some(i => i.code === 'SPD_TYPE')); assert.equal(out.status, 'preliminary');
});
test('componentes: mover y quitar no pierde datos; migrar conserva las listas y no comparte arreglos con el valor por defecto', () => {
  const { cfg } = juanTs(); const m = migrateConfig(JSON.parse(JSON.stringify(cfg)));
  assert.deepEqual(m.tsChain.map(k => k.type), ['voltageProtector', 'transfer', 'terminal']); assert.equal(m.tsChain[1].genKva, '5.5');
  const a = migrateConfig({}), b = migrateConfig({}); a.tsChain.push(newComponent('spd')); assert.equal(b.tsChain.length, 0);
  assert.deepEqual(Object.keys(COMPONENT_TYPES).sort(), ['itm', 'spd', 'switch', 'terminal', 'transfer', 'voltageProtector']);
});
test('esquema sin componentes nuevos: el árbol es idéntico al de v0.5.99 (no cambia lo ya guardado)', () => {
  const d = juanDpms(); const cfg = proposeDistribution(fromDpms(d)); const { model } = render(d, cfg);
  assert.equal(nodes(model, 'transfer').length + nodes(model, 'spd').length + nodes(model, 'terminal').length + nodes(model, 'bus').length, 0);
  const ts = nodes(model, 'board').find(b => b.id === 'TS'); assert.ok(!ts.bars);
});

test('al reabrir, las partes de un circuito dividido quedan justo debajo de su circuito del DPMS', () => {
  const d = juanDpms(); let cfg = fromDpms(d); const i = cfg.circuits.findIndex(c => /^IUG/.test(c.name)); cfg = splitCircuit(cfg, i, 3);
  cfg.circuits.push({ id: 'x', name: 'Agregado a mano', custom: true });
  const merged = mergeCircuits(d.result.circuitDetails.map((c, k) => ({ id: `c${k}`, name: c.name, dpmsVA: c.dpmsVA })), cfg.circuits);
  assert.ok(merged[i].hidden); assert.deepEqual(merged.slice(i + 1, i + 4).map(c => c.origin), [merged[i].name, merged[i].name, merged[i].name]); assert.equal(merged.at(-1).name, 'Agregado a mano');
});

results.forEach(r => console.log(r));
console.log(`unifilar-config: ${passed}/${results.length}`);
if (passed !== results.length) process.exit(1);
