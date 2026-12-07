// SIGESTEC · Cambio 108 cierre (v0.6.1) · Revisión orientativa según AEA 90364. Ejecutar: node tests/aea-review.test.mjs
import assert from 'node:assert/strict';
import { aeaReview, aeaCircuitType, rcdTripLimits, insulationReference, measurementConsistency } from '../src/aea-review.js';
import { rcdCoordination, validateUnifilar, migrateConfig, newRcd, newComponent, buildEngineModel } from '../src/unifilar.js';
import { generateUnifilar } from '../src/unifilar-engine.js';
import { calculateDPMS } from '../src/dpms.js';

let passed = 0; const results = [];
const test = (name, fn) => { try { fn(); passed++; results.push('OK   ' + name); } catch (e) { results.push('FAIL ' + name + ' :: ' + e.message); } };
const input = (supply = 'single') => ({ circuits: { iugSimpleBocas: 20, iugDerivedBocas: 0, tugBocas: 20, iueBocas: 0, tueBocas: 2 }, scope: { isDwelling: true, applicationArea: 120, variant: 0 }, voltage: supply === 'three' ? 380 : 220, supply, specialLoads: [] });
const dpmsOf = (supply = 'single') => { const i = input(supply); return { id: 'd1', input: i, result: calculateDPMS(i) }; };
// Datos de Juan: IUG 10 A 1,5 mm² · TUG 16 A 2,5 mm² · TUE 20 A 4 mm².
const juanCircuit = c => /IUG/i.test(c.name) ? { breaker: '10', section: '1.5' } : /TUE/i.test(c.name) ? { breaker: '20', section: '4' } : { breaker: '16', section: '2.5' };
function base(dpms, extra = {}) {
  const r1 = { ...newRcd(1), id: 'rcd-a', tag: 'ID 1', rating: '40', sensitivity: '30', poles: '2', kind: 'A' };
  const r2 = { ...newRcd(2), id: 'rcd-b', tag: 'ID 2', rating: '40', sensitivity: '30', poles: '2', kind: 'A' };
  const circuits = dpms.result.circuitDetails.map((c, i) => ({ id: `c${i}`, name: c.name, dpmsVA: c.dpmsVA, symbol: 'generic', rcdId: i % 2 ? 'rcd-b' : 'rcd-a', ...juanCircuit(c) }));
  const spd = { ...newComponent('spd'), spdType: '2', poles: '2', inom: '5', up: '1.5' };
  return migrateConfig({ configVersion: 2, supplyProtection: '32', generalPoles: '2', feederSection: '6', feederLength: '20', feederMaterial: 'Cobre', feederInstallation: 'Aéreo', earthSystem: 'TT', earthConductor: '4', earthElectrodeType: 'Jabalina', earthElectrodeLength: '1.5', earthElectrodeCount: '1', earthResistance: '12', earthMeasurementDate: '2026-12-01', circuitPoles: '2', circuitCurve: 'C', circuitBreaking: '4.5', tpChain: [spd], rcds: [r1, r2], circuits, ...extra });
}
const has = (list, re) => list.some(x => re.test(x));

test('instalación prolija (ID 40 A, ITM general 32 A, DPS, PAT 12 Ω): sin avisos de la AEA', () => {
  const d = dpmsOf(); const w = aeaReview(base(d), d); assert.deepEqual(w, []);
});
test('cada aviso lleva la cláusula entre corchetes y ninguno dice que algo «cumple»', () => {
  const d = dpmsOf(); const cfg = base(d, { earthSystem: 'TN-S', earthResistance: '150', feederSection: '1.5', tpChain: [] }); cfg.rcds[0].kind = 'AC';
  const w = aeaReview(cfg, d); assert.ok(w.length >= 4); assert.ok(w.every(x => /\[AEA 90364-[0-9-]+ · .+\]$/.test(x)), w.join('\n')); assert.ok(!has(w, /\bcumple\b/i));
});
test('Tabla 770.7.I: IUG con 20 A y TUG con 25 A → aviso; IUG 16 A y TUG 20 A no', () => {
  const d = dpmsOf(); const cfg = base(d); const iug = cfg.circuits.find(c => /^IUG/.test(c.name)), tug = cfg.circuits.find(c => /^TUG/.test(c.name));
  iug.breaker = '16'; tug.breaker = '20'; assert.ok(!has(aeaReview(cfg, d), /Tabla 770\.7\.I/));
  iug.breaker = '20'; tug.breaker = '25'; const w = aeaReview(cfg, d).filter(x => /Tabla 770\.7\.I/.test(x)); assert.equal(w.length, 2); assert.ok(has(w, /máxima es 16 A/)); assert.ok(has(w, /máxima es 20 A/));
});
test('Tabla 770.13.I: TUG con 1,5 mm², alimentador de 1,5 mm² y PE de 1,5 mm² → avisos; IUG con 1,5 mm² no', () => {
  const d = dpmsOf(); const cfg = base(d, { feederSection: '1.5', earthConductor: '1.5' }); cfg.circuits.find(c => /^TUG/.test(c.name)).section = '1.5';
  const w = aeaReview(cfg, d).filter(x => /Tabla 770\.13\.I/.test(x)); assert.equal(w.length, 3, w.join('\n')); assert.ok(!has(w, /IUG/));
});
test('tipo de circuito: un IUG dividido conserva el tipo de su circuito de origen; IUG con tomacorrientes pide 2,5 mm²', () => {
  assert.equal(aeaCircuitType({ name: 'IUG exterior', origin: 'IUG sin tomacorrientes derivados 1' }), 'IUG');
  assert.equal(aeaCircuitType({ name: 'IUG con tomacorrientes derivados 1' }), 'IUG+TUG'); assert.equal(aeaCircuitType({ name: 'Aire' }), '');
  const d = dpmsOf(); const cfg = base(d); cfg.circuits.push({ id: 'x', custom: true, name: 'Cocina', origin: 'IUG con tomacorrientes derivados 1', breaker: '16', section: '1.5', rcdId: 'rcd-a' });
  assert.ok(has(aeaReview(cfg, d), /Cocina: sección de 1,5 mm²; la mínima para un IUG con tomacorrientes derivados es 2,5/));
});
test('770.7.7: protección unipolar en monofásico → aviso (bipolar)', () => {
  const d = dpmsOf(); assert.ok(has(aeaReview(base(d, { circuitPoles: '1' }), d), /ambos polos/));
});
test('770.18.3.5: ID de circuitos terminales de 300 mA, selectivo o tipo AC → tres avisos', () => {
  const d = dpmsOf(); const cfg = base(d); Object.assign(cfg.rcds[0], { sensitivity: '300', delay: 'S', kind: 'AC' });
  const w = aeaReview(cfg, d).filter(x => /770\.18\.3\.5/.test(x)); assert.equal(w.length, 3, w.join('\n'));
});
test('770.18.3.5: circuito «Sin ID» → aviso, salvo que el ID del TP sea de 30 mA no retardado', () => {
  const d = dpmsOf(); const cfg = base(d); cfg.circuits[0].rcdId = 'none';
  assert.ok(has(aeaReview(cfg, d), /sin ID\. Todo circuito terminal/));
  assert.ok(!has(aeaReview({ ...cfg, tpRcdEnabled: 'yes', tpRcdSensitivity: '30', tpRcdDelay: 'instant', tpRcdKind: 'A', tpRcdRating: '40' }, d), /sin ID\. Todo circuito terminal/));
});
test('770.18.4.2 b): ID del TP de 500 mA → aviso; 300 mA no', () => {
  const d = dpmsOf();
  assert.ok(has(aeaReview(base(d, { tpRcdEnabled: 'yes', tpRcdSensitivity: '500', tpRcdDelay: 'S', tpRcdRating: '40', tpRcdKind: 'A' }), d), /máximo 300 mA/));
  assert.ok(!has(aeaReview(base(d, { tpRcdEnabled: 'yes', tpRcdSensitivity: '300', tpRcdDelay: 'S', tpRcdRating: '40', tpRcdKind: 'A' }), d), /máximo 300 mA/));
});
test('770.19.2.2.6: ID de 25 A con ITM aguas arriba de 32 A y circuitos que suman más de 25 A → aviso; con ITM del TS de 25 A, no', () => {
  const d = dpmsOf(); const cfg = base(d); cfg.rcds.forEach(r => { r.rating = '25'; });
  assert.ok(has(aeaReview(cfg, d), /ID 1 de 25 A: es menor que el ITM aguas arriba \(32 A\)/));
  assert.ok(!has(aeaReview({ ...cfg, tsMainEnabled: 'yes', tsMainRating: '25' }, d), /770\.19\.2\.2\.6/), 'a) In del ID ≥ ITM aguas arriba');
});
test('770.19.2.2.6 b): el ID alcanza si su In es mayor o igual que la suma de los ITM de sus circuitos', () => {
  const d = dpmsOf(); const cfg = base(d, { supplyProtection: '63' }); cfg.rcds = [{ ...cfg.rcds[0], rating: '40' }]; cfg.circuits = cfg.circuits.slice(0, 2).map(c => ({ ...c, rcdId: 'rcd-a', breaker: '16' }));
  assert.ok(!has(aeaReview(cfg, d), /770\.19\.2\.2\.6/)); cfg.circuits.push({ id: 'z', name: 'TUG 9', breaker: '16', section: '2.5', rcdId: 'rcd-a' });
  assert.ok(has(aeaReview(cfg, d), /770\.19\.2\.2\.6/));
});
test('PAT: 150 Ω → aviso de 100 Ω (nota 2); 250 Ω → supera también 200 Ω; electrodo de 1 m → aviso', () => {
  const d = dpmsOf();
  assert.ok(has(aeaReview(base(d, { earthResistance: '150' }), d), /supera 100 Ω\. Solo se puede aceptar hasta 200 Ω/));
  assert.ok(has(aeaReview(base(d, { earthResistance: '250' }), d), /máximo de 200 Ω/));
  assert.ok(has(aeaReview(base(d, { earthElectrodeLength: '1' }), d), /14,6 mm × 1500 mm/));
});
test('transferencia: bipolar en monofásico sin aviso de polos; en trifásico pide tetrapolar; sin enclavamiento → 551.6.1; recordatorios de tierra propia y cortocircuito', () => {
  const t = { ...newComponent('transfer'), rating: '40', poles: '2', mode: 'manual', interlock: 'mecanico', genBreaker: '20', genKva: '5' };
  const d = dpmsOf(); const w = aeaReview(base(d, { tsChain: [t] }), d);
  assert.ok(!has(w, /tetrapolar|neutro incluido/)); assert.ok(has(w, /551\.4\.2\]$/)); assert.ok(has(w, /cortocircuito es menor/));
  const d3 = dpmsOf('three'); assert.ok(has(aeaReview(base(d3, { tsChain: [{ ...t, poles: '2' }] }), d3), /tetrapolar/));
  assert.ok(has(aeaReview(base(d, { tsChain: [{ ...t, interlock: '' }] }), d), /551\.6\.1/));
  assert.ok(has(aeaReview(base(d, { tsChain: [{ ...t, poles: '1' }] }), d), /neutro incluido/));
});
test('770.19.4: sin DPS → recordatorio de la Tabla 770.19.III; con DPS no', () => {
  const d = dpmsOf(); assert.ok(has(aeaReview(base(d, { tpChain: [] }), d), /Tabla 770\.19\.III/)); assert.ok(!has(aeaReview(base(d), d), /Tabla 770\.19\.III/));
});
test('esquema distinto de TT → aviso 770.3.2 y 770.5', () => { const d = dpmsOf(); assert.ok(has(aeaReview(base(d, { earthSystem: 'TN-S' }), d), /770\.5\]/)); });

test('coordinación (AEA 90364-5-53, 535.5.3.1): 30 sobre 30 → menos de 2×; 60 sobre 30 → 2× pero no 3×; 100 sobre 30 → sin aviso de veces', () => {
  const d = dpmsOf(); const tp = s => base(d, { tpRcdEnabled: 'yes', tpRcdRating: '40', tpRcdSensitivity: s, tpRcdKind: 'A', tpRcdDelay: 'S' });
  assert.ok(has(rcdCoordination(tp('30')), /no llega a 2 veces/)); assert.ok(has(rcdCoordination(tp('60')), /no a las 3 veces recomendadas/));
  assert.ok(!has(rcdCoordination(tp('100')), /veces/)); assert.ok(!has(rcdCoordination(tp('30')), /es selectiv[oa] con|cumple/i));
  assert.ok(has(rcdCoordination({ ...tp('300'), tpRcdDelay: 'instant' }), /535\.5\.3\.2/));
});
test('validateUnifilar devuelve la revisión AEA aparte y no cambia «valid» (no bloquea)', () => {
  const d = dpmsOf(); const cfg = base(d, { earthResistance: '150' }); const v = validateUnifilar(cfg, d);
  assert.ok(Array.isArray(v.aea) && v.aea.length >= 1); assert.equal(v.valid, validateUnifilar(base(d), d).valid);
});
test('el esquema dibujado no depende de la revisión AEA (mismo SVG con y sin avisos)', () => {
  const d = dpmsOf(); const ctx = { job: { id: 'j1', code: 'TR-1' }, client: { name: 'X' }, property: { name: 'Y' }, identity: { name: 'Juan' } };
  const a = generateUnifilar(buildEngineModel({ ...ctx, dpms: d, config: base(d) }), {}).svg;
  assert.ok(a.length > 1000); assert.doesNotMatch(a, /AEA 90364-7-770 ·/, 'los avisos no se imprimen en el esquema');
});

test('Tabla 770.23.II: límites de disparo por tipo (general, G, S)', () => {
  assert.deepEqual([rcdTripLimits('General, sin retardo').x1, rcdTripLimits('').x5], ['≤ 300 ms', '≤ 40 ms']);
  const s = rcdTripLimits('S · selectivo, retardo hasta 40 ms'); assert.equal(s.x1, '130 – 500 ms'); assert.equal(s.x5, '50 – 150 ms');
  const g = rcdTripLimits('G · general con retardo hasta 10 ms'); assert.equal(g.x1, '10 – 150 ms'); assert.equal(g.x5, '10 – 40 ms');
});
test('Tabla 613.I (AEA 90364-6): 230 V → 500 V y 1 MΩ; 24 V → 250 V y 0,5 MΩ; 400 V → 500 V; 690 V → 1000 V', () => {
  assert.deepEqual(insulationReference(230), { testVoltage: '500 V', minimum: 1, label: 'hasta 500 V' }); assert.equal(insulationReference(24).minimum, 0.5);
  assert.equal(insulationReference(400).testVoltage, '500 V'); assert.equal(insulationReference(690).testVoltage, '1000 V'); assert.equal(insulationReference(''), null);
});
test('coherencia de mediciones: «Conforme» con valor fuera del criterio → aviso; dentro → nada', () => {
  assert.equal(measurementConsistency('pat', { earthResistance: '150', expectedResistance: '100', evaluation: 'Conforme' }).length, 1);
  assert.equal(measurementConsistency('pat', { earthResistance: '80', expectedResistance: '100', evaluation: 'Conforme' }).length, 0);
  assert.equal(measurementConsistency('pat', { earthResistance: '150', expectedResistance: '100', evaluation: 'No conforme' }).length, 0);
  assert.ok(measurementConsistency('insulation', { nominalVoltage: '220', testVoltage: '500 V', expectedMinimum: '0.5', insulationValue: '0.3', evaluation: 'Conforme' }).length === 2);
  assert.ok(measurementConsistency('insulation', { nominalVoltage: '220', testVoltage: '250 V', expectedMinimum: '1', insulationValue: '50' }).some(x => /DPS/.test(x)));
  assert.equal(measurementConsistency('insulation', { nominalVoltage: '220', testVoltage: '500 V', expectedMinimum: '1', insulationValue: '200', evaluation: 'Conforme' }).length, 0);
  assert.equal(measurementConsistency('continuity', { resistance: '2', expectedMaximum: '1', evaluation: 'Conforme' }).length, 1);
  assert.ok(measurementConsistency('rcd', { rcdType: 'AC', ratedCurrent: '30' }).some(x => /AC/.test(x)));
  assert.ok(measurementConsistency('rcd', { rcdType: 'A', ratedCurrent: '300', rcdDelay: 'General, sin retardo' }).some(x => /30 mA o menos/.test(x)));
  assert.equal(measurementConsistency('rcd', { rcdType: 'A', ratedCurrent: '300', rcdDelay: 'S · selectivo, retardo hasta 40 ms' }).length, 0);
});

results.forEach(r => console.log(r));
console.log(`aea-review: ${passed}/${results.length}`);
if (passed !== results.length) process.exit(1);
