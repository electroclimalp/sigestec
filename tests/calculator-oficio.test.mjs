// Cambios 176 y 177 (v0.6.38): motor de los cálculos nuevos de Electricidad (src/electric-calc-extra.js)
// y conversor de unidades por oficio (src/calculator-units.js). Uso: node tests/calculator-oficio.test.mjs
import assert from 'node:assert/strict';
import * as x from '../src/electric-calc-extra.js';
import { convert, quantitiesFor, TRADE_QUANTITIES, QUANTITIES } from '../src/calculator-units.js';
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// Potencia y corriente
near(x.powerCurrent({ system: 'mono', voltage: 220, given: 'power', value: 2200, cosphi: 1 }).I, 10, 1e-9, '2200 W a 220 V');
near(x.powerCurrent({ system: 'tri', voltage: 380, given: 'power', value: 10000, cosphi: 0.85 }).I, 17.874, 0.01, 'tri 10 kW');
const pc = x.powerCurrent({ system: 'mono', voltage: 220, given: 'current', value: 10, cosphi: 0.8 }); near(pc.P, 1760, 1e-6, 'P'); near(pc.Q, 1320, 1e-6, 'Q');
// Ohm
near(x.ohm({ voltage: 220, resistance: 22 }).I, 10, 1e-9, 'I = U/R'); near(x.ohm({ voltage: 220, current: 10 }).R, 22, 1e-9, 'R');
assert.ok(x.ohm({ voltage: 220 }).error); assert.ok(x.ohm({ voltage: 220, current: 1, resistance: 22 }).error, 'tres datos que no cierran');
// Protección: 3500 W, 220 V, cos 0,85 → IB 18,7 A → ITM 20 A; 2,5 mm² embutido (21 A) cumple; 1,5 mm² (15 A) no.
let p = x.protection({ voltage: 220, power: 3500, cosphi: 0.85, installation: 'embutido', section: 2.5 });
assert.equal(p.In, 20); assert.equal(p.ok, true); near(p.Iz, 21, 1e-9, 'Iz 2,5 embutido');
p = x.protection({ voltage: 220, power: 3500, cosphi: 0.85, installation: 'embutido', section: 1.5 }); assert.equal(p.ok, false);
p = x.protection({ inputMode: 'current', current: 14, izMode: 'manual', iz: 18 }); assert.equal(p.In, 16); assert.deepEqual(p.valid, [16]);
// PE y PAT: Tabla 770.18.III, PE ≥ 2,5 y PAT ≥ 4
assert.deepEqual([1.5, 4, 25, 50, 95].map(s => x.protectiveConductor({ section: s }).pe), [2.5, 4, 16, 25, 50]);
assert.deepEqual([1.5, 2.5, 10].map(s => x.protectiveConductor({ section: s }).pat), [4, 4, 10]);
// Diferencial y PAT (770.18.4.2): 100 Ω con 30 o 300 mA
assert.equal(x.rcdEarth({ idnMa: 30, ra: 100 }).ok, true); assert.equal(x.rcdEarth({ idnMa: 30, ra: 101 }).ok, false);
assert.equal(x.rcdEarth({ idnMa: 500, ra: 10 }).ok, false); near(x.rcdEarth({ idnMa: 30, ra: 40 }).Uc, 1.2, 1e-9, 'UC');
// Aislación (Tabla 770.23.I)
assert.equal(x.insulation({ circuit: 'low' }).row.test, 500); assert.equal(x.insulation({ circuit: 'low', measured: 0.8 }).ok, false); assert.equal(x.insulation({ circuit: 'mbt', measured: 0.6 }).ok, true);
// Caños: Tabla 770.12.XIV, 3 × 2,5 mm² + PE → Ø20; Tabla 770.12.XIII RS 16 admite 2 × 1 mm² (tal cual la AEA)
assert.equal(x.conduitFill({ type: 'rigid', section: 2.5, count: 3 }).chosen.name, 'Rígido Ø20 mm (3/4")');
assert.equal(x.conduitFill({ type: 'rigid', section: 2.5, count: 13 }).chosen.name, 'Rígido Ø32 mm (1 1/4")');
assert.equal(x.CONDUITS.steel.rows.find(r => r.name === 'RS 16').counts[1], 2);
assert.equal(x.CONDUITS.steel.rows.find(r => r.name === 'RL 51').counts[70], 2);
assert.equal(x.conduitFill({ type: 'steel', circuit: 'feeder', section: 1, count: 2 }).chosen.name, 'RS 19', 'seccional: mínimo 19');
assert.ok(x.conduitFill({ type: 'corrugated', section: 16, count: 2 }).warn, 'aviso de la continuación de la Tabla 770.12.XV');
const mix = x.conduitFill({ type: 'corrugated', mode: 'mixed', mixed: [{ section: 2.5, count: 3 }, { section: 1.5, count: 2 }] });
near(mix.total, 3 * 13.85 + 2 * 9.62, 1e-9, 'sección ocupada'); assert.equal(mix.chosen.name, 'Corrugado Ø22 mm (7/8")', '60,79 mm² ≤ 0,35 · 198');
// Grado (Tabla 770.8.I) y circuitos (Tabla 770.8.II)
assert.deepEqual([60, 60.5, 130, 200, 201].map(a => x.electrificationGrade({ area: a }).grade.id), ['Mínimo', 'Medio', 'Medio', 'Elevado', 'Superior']);
assert.equal(x.electrificationGrade({ area: 250 }).grade.circuits, 6);
// Factor de potencia: 10 kW de 0,7 a 0,95 → 6,915 kvar; triángulo 380 V 50 Hz → 50,8 µF por fase
const pf = x.powerFactor({ power: 10, cos1: 0.7, cos2: 0.95 }); near(pf.Q, 6.915, 0.001, 'kvar'); near(pf.Cuf, 50.8, 0.1, 'µF');
near(x.powerFactor({ power: 10, cos1: 0.7, cos2: 0.95, system: 'mono', voltage: 220 }).Cuf, 454.8, 0.5, 'µF mono');
// Motor: 5,5 kW, 380 V, η 85 %, cos 0,85 → 11,57 A
near(x.motor({ power: 5.5 }).In, 11.57, 0.01, 'In motor'); near(x.motor({ power: 1, unit: 'HP', system: 'mono', voltage: 220, efficiency: 70, cosphi: 0.8 }).Pw, 745.7, 1e-9, 'HP');
// Energía
near(x.energy({ power: 1500, hours: 4, days: 30, price: 100 }).cost, 18000, 1e-6, 'costo');
// Todos los pasos traen fórmula y respaldo
for (const r of [x.protection({ voltage: 220, power: 2000, installation: 'embutido', section: 2.5 }), x.protectiveConductor({ section: 10 }), x.rcdEarth({ idnMa: 30, ra: 20 }), x.conduitFill({ section: 2.5, count: 2 })])
  r.steps.forEach(s => assert.ok(s.formula && s.ref, `paso sin fórmula o respaldo: ${s.title}`));

// Conversor: cada oficio ve solo sus magnitudes; Refrigeración sin BTU.
assert.ok(quantitiesFor('refrigeration').every(q => q.units.every(u => !/btu/i.test(u.label))), 'nada de BTU');
assert.ok(!JSON.stringify(QUANTITIES).match(/btu/i));
near(convert('cooling', 3000, 'frig').find(u => u.id === 'W').value, 3489, 1e-9, '3000 frigorías = 3489 W');
near(convert('temperature', 100, 'C').find(u => u.id === 'F').value, 212, 1e-9, '100 °C');
near(convert('pressureRf', 100, 'psi').find(u => u.id === 'bar').value, 6.894757, 1e-6, 'psi a bar');
near(convert('pressureGas', 1, 'kgcm2').find(u => u.id === 'mmca').value, 10000, 1e-6, 'kg/cm² a mmca');
near(convert('heatGas', 9300, 'kcal').find(u => u.id === 'm3n').value, 1, 1e-9, '9300 kcal/h = 1 m³/h de gas natural');
near(convert('wireSection', 2.5, 'mm2').find(u => u.id === 'dmm').value, 1.784, 0.001, 'diámetro 2,5 mm²');
assert.equal(convert('power', '', 'W'), null);
assert.deepEqual(Object.keys(TRADE_QUANTITIES).sort(), ['construction', 'electricity', 'gas', 'plumbing', 'refrigeration']);
console.log('OK: calculadora por oficio (Cambios 176 y 177): motor eléctrico y conversor.');
