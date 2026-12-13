// Cambio 174 (v0.6.36): pruebas del motor de la Calculadora eléctrica (src/electric-calc.js).
// Uso: node tests/electric-calc.test.mjs
import assert from 'node:assert/strict';
import * as c from '../src/electric-calc.js';
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// 1) Con R a 70 °C (conductor flexible), X = 0,08 Ω/km y cos φ = 0,8 se reproduce la Tabla 770.19.V (V/A·km, monofásico).
for (const [s, v] of [[1.5, 26], [2.5, 15], [4, 10], [6, 6.5], [10, 3.8], [16, 2.4], [25, 1.6], [35, 1.2]]) {
  const d = c.voltageDrop({ system: 'mono', I: 1, lengthM: 1000, section: s, conductor: 'flexible', cosphi: 0.8, U: 220 });
  assert.ok(Math.abs(d.perAkm - v) / v <= 0.05, `Tabla 770.19.V ${s} mm²: ${d.perAkm.toFixed(2)} vs ${v}`);
}
// 2) Corrientes admisibles copiadas de la AEA 770.
assert.equal(c.ampacityFor('embutido', 'mono', 2.5), 21); assert.equal(c.ampacityFor('embutido', 'tri', 2.5), 18);
assert.equal(c.ampacityFor('b2', 'tri', 35), 86); assert.equal(c.ampacityFor('e', 'mono', 35), 129);
assert.equal(c.ampacityFor('enterrado', 'mono', 16), 112); assert.equal(c.ampacityFor('cano-enterrado', 'tri', 16), 75);
assert.equal(c.ampacityFor('enterrado', 'mono', 25), null, 'La Tabla 770.16.IV llega a 16 mm²');
// 3) La forma de instalación carga sola la temperatura y el agrupamiento.
assert.equal(c.installationDefaults('embutido').ambient, 40); assert.equal(c.installationDefaults('enterrado').ambient, 25);
assert.equal(c.temperatureFactor('air', 30), 1.15); assert.equal(c.temperatureFactor('air', 40), 1);
near(c.temperatureFactor('ground', 20), 1.054, 0.001, 'suelo 20 °C'); assert.equal(c.temperatureFactor('ground', 25), 1);
assert.equal(c.groupingFactor('bunched', 2), 0.8); assert.equal(c.groupingFactor('bunched', 3), 0.7);
// 4) Elegir cable: TUG 3000 W a 40 m embutido → ITM 16 A; 2,5 mm² por corriente, 4 mm² por caída.
const r = c.chooseCable({ system: 'mono', inputMode: 'power', power: 3000, voltage: 220, cosphi: 0.9, length: 40, installation: 'embutido', circuitType: 'tug', circuits: 1 });
assert.equal(r.In, 16); assert.equal(r.byCurrent.section, 2.5); assert.equal(r.byDrop.section, 4); assert.equal(r.chosen.section, 4);
assert.ok(r.chosen.pct <= 3 && r.steps.length >= 6);
// Con 3 circuitos en el caño y 45 °C la corriente admisible baja: 2,5 mm² ya no alcanza para 16 A.
const r3 = c.chooseCable({ system: 'mono', inputMode: 'current', current: 15, voltage: 220, cosphi: 0.9, length: 5, installation: 'embutido', circuitType: 'tug', circuits: 3, ambient: 45 });
near(r3.table.find(x => x.section === 2.5).Iz, 21 * 0.91 * 0.7, 1e-9, 'Iz 2,5 mm² corregida'); assert.equal(r3.chosen.section, 4);
// IUG: 2/3 de la carga en el extremo para la caída; mínimo 1,5 mm².
const ri = c.chooseCable({ system: 'mono', inputMode: 'current', current: 6, voltage: 220, length: 10, installation: 'embutido', circuitType: 'iug' });
near(ri.b.Icalc, 4, 1e-9, '2/3'); assert.equal(ri.chosen.section, 1.5);
// Fuera de tabla: carga grande enterrada.
assert.equal(c.chooseCable({ system: 'tri', inputMode: 'current', current: 150, voltage: 380, length: 10, installation: 'enterrado', circuitType: 'seccional' }).chosen, null);
// 5) Verificar cable.
const v = c.verifyCable({ system: 'tri', inputMode: 'current', current: 30, voltage: 380, cosphi: 0.85, length: 80, installation: 'enterrado', circuitType: 'seccional', section: 10 });
assert.equal(v.row.It, 74); assert.equal(v.currentOk, true); assert.equal(v.dropOk, false);
near(v.row.dU, Math.sqrt(3) * 30 * 0.08 * (1.83 * (1 + 0.00393 * 50) * 0.85 + 0.08 * Math.sqrt(1 - 0.85 ** 2)), 1e-9, 'ΔU trifásica');
const dc = c.verifyCable({ system: 'dc', inputMode: 'power', power: 600, voltage: 24, length: 5, installation: 'vista', circuitType: 'libre', section: 6 });
near(dc.b.Ib, 25, 1e-9, 'continua I = P/U'); near(dc.row.dU, 2 * 25 * 0.005 * 3.30 * (1 + 0.00393 * 50), 1e-9, 'continua sin reactancia');
// 6) Jabalinas.
near(c.rodResistance(100, 1.5, 14.6), 100 / (2 * Math.PI * 1.5) * (Math.log(4 * 1.5 / 0.0073) - 1), 0.05, 'Dwight una jabalina');
near(c.mutualResistance(100, 3, 300), 100 / (2 * Math.PI * 300), 0.001, 'lejos, la mutua tiende a ρ/(2πs)');
const two = c.groupResistance({ rho: 100, L: 1.5, d: 14.6, count: 2, spacing: 3 });
assert.ok(two.R > two.R1 / 2 && two.R < two.R1, 'dos jabalinas: entre R1/2 y R1');
const close = c.groupResistance({ rho: 100, L: 1.5, d: 14.6, count: 2, spacing: 0.5 });
assert.ok(close.efficiency < two.efficiency, 'más juntas rinden menos');
let prev = Infinity; for (let s = 0.2; s <= 20; s += 0.1) { const g = c.groupResistance({ rho: 100, L: 3, d: 14.6, count: 3, spacing: s }); assert.ok(g.R <= prev + 1e-9, 'R baja al separar'); prev = g.R; }
const p = c.calculatePat({ mode: 'count', soil: 'arido', length: 2, diameter: 14.6, spacing: 4, target: '40' });
assert.ok(p.reachable && p.R <= 40); assert.ok(c.groupResistance({ rho: 500, L: 2, d: 14.6, count: p.count - 1, spacing: 4 }).R > 40, 'es la cantidad mínima');
assert.equal(c.calculatePat({ soil: 'arido', length: 1.5, diameter: 14.6, count: 1 }).tenR, 3.2, 'Tabla 770.3.1');
near(c.calculatePat({ soil: 'medida', wennerA: 3, wennerR: 10, length: 1.5, diameter: 14.6 }).rho, 2 * Math.PI * 30, 1e-9, 'Wenner');
assert.equal(c.patTarget({ target: 'ul', ul: 24, idn: 0.03 }).value, 800);
assert.ok(c.calculatePat({ soil: 'arido', length: 1, diameter: 12.6 }).warnings.some(w => /14,6 mm × 1,5 m/.test(w)), 'mínimo AEA');
console.log('OK: calculadora eléctrica (Cambio 174)');
