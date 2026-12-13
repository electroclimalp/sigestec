// Cambio 178 (v0.6.39): pasos de las calculadoras de diagnóstico para el modo clase de la Calculadora.
// Separado de refrigeration-tools.js por tamaño. Las funciones se usan recién al calcular, así que la importación cruzada no molesta.
import { num, fmtN } from './refrigeration-shared.js';
import { satPressurePsi, satTempC, gasInfo, barToPsi } from './refrigeration-pt.js';
import { pressText, staticPressure, workingPressures, superheatSubcooling, airDelta, extraCharge, STATIC_TOLERANCE_C, LOW_SIDE_TOLERANCE_PSI, WORKING_RULES, SUPERHEAT_RANGE, SUBCOOLING_RANGE, AIR_DELTA } from './refrigeration-tools.js';

const filled = v => v !== undefined && v !== null && String(v).trim() !== '';
const toPsi = (value, unit) => (unit === 'bar' ? barToPsi(num(value)) : num(value));
/* ─────────── Cambio 178: pasos del cálculo para el modo clase ─────────── */
const src = gas => `Tabla presión-temperatura: ${gasInfo(gas)?.source || gas}`;
const FIELD = 'Regla práctica de campo (orientativa; manda el manual del equipo)';
export function ptSteps(v) {
  const out = [], g = gasInfo(v.gas); if (!g) return out;
  if (filled(v.temp)) { const t = num(v.temp), p = satPressurePsi(v.gas, t, 'bubble'); if (p !== null) out.push({ title: 'De temperatura a presión', formula: 'P = Psat(gas, T)  (se lee en la tabla e interpola entre filas)', values: `${v.gas} a ${fmtN(t, 1)} °C → ${pressText(p)}`, ref: src(v.gas) }); }
  if (filled(v.pressure)) { const p = toPsi(v.pressure, v.unit), t = satTempC(v.gas, p, g.blend ? 'dew' : 'bubble'); if (t !== null) out.push({ title: 'De presión a temperatura', formula: 'T = Tsat(gas, P)', values: `${v.gas} con ${pressText(p)} → ${fmtN(t, 1)} °C`, ref: src(v.gas) }); }
  if (out.length) out.push({ title: 'Unidades', formula: '1 psi = 0,0689 bar · presión manométrica (lo que marca el manifold)', values: '', ref: 'Conversión de unidades' });
  return out;
}
export function staticSteps(v) {
  const r = staticPressure({ gas: v.gas, ambientC: v.ambient, measured: v.measured, unit: v.unit }); if (!r || r.outOfRange) return [];
  const out = [{ title: 'Presión esperada con el equipo detenido', formula: 'P = Psat(gas, T ambiente)', values: `${v.gas} a ${fmtN(num(v.ambient), 1)} °C → ${pressText(r.expected)}`, ref: src(v.gas) },
    { title: 'Rango aceptable', formula: `Psat(T − ${STATIC_TOLERANCE_C} °C) a Psat(T + ${STATIC_TOLERANCE_C} °C)`, values: `${pressText(r.low)} a ${pressText(r.high)}`, ref: FIELD }];
  if (r.satT !== undefined && r.satT !== null) out.push({ title: 'Lo medido, pasado a temperatura', formula: 'Tsat(gas, P medida) comparada con T ambiente', values: `${pressText(r.measuredPsi)} → ${fmtN(r.satT, 1)} °C`, ref: src(v.gas) });
  return out;
}
export function workingSteps(v) {
  const e = workingPressures({ gas: v.gas, outdoorC: v.outdoorT }); if (!e || e.outOfRange) return [];
  return [{ title: 'Baja en frío (llave de servicio)', formula: 'R22: 32 + T · R410A: 82 + T · R32: (82 + T) × 1,10  [psi, T exterior en °C]', values: `${e.rule.text} = ${pressText(e.rule.center)} · normal ±${LOW_SIDE_TOLERANCE_PSI} psi`, ref: FIELD },
    { title: 'Evaporación que corresponde', formula: 'Tevap = Tsat(gas, P baja)', values: `${fmtN(e.evap[0], 1)} a ${fmtN(e.evap[1], 1)} °C`, ref: src(v.gas) },
    { title: 'Alta en frío', formula: `Tcond = T exterior + ${WORKING_RULES.condAboveOutdoor[0]} a ${WORKING_RULES.condAboveOutdoor[1]} °C → P = Psat(gas, Tcond)`, values: `${fmtN(e.cond[0], 0)} a ${fmtN(e.cond[1], 0)} °C → ${pressText(e.highP[0])} a ${pressText(e.highP[1])}`, ref: FIELD }];
}
export function superheatSteps(v) {
  const r = superheatSubcooling({ gas: v.gas, lowP: v.lowP, suctionC: v.suction, highP: v.highP, liquidC: v.liquid, unit: v.unit }); if (!r) return [];
  const out = [];
  if (r.evapT !== undefined && r.evapT !== null) out.push({ title: 'Temperatura de evaporación', formula: 'Tevap = Tsat(gas, P baja)', values: `${pressText(toPsi(v.lowP, v.unit))} → ${fmtN(r.evapT, 1)} °C`, ref: src(v.gas) });
  if (r.superheat !== undefined) out.push({ title: 'Recalentamiento', formula: 'RC = T caño de succión − Tevap', values: `RC = ${fmtN(num(v.suction), 1)} − ${fmtN(r.evapT, 1)} = ${fmtN(r.superheat, 1)} °C (orientativo ${SUPERHEAT_RANGE[0]} a ${SUPERHEAT_RANGE[1]} °C con capilar)`, ref: FIELD });
  if (r.condT !== undefined && r.condT !== null) out.push({ title: 'Temperatura de condensación', formula: 'Tcond = Tsat(gas, P alta)', values: `${pressText(toPsi(v.highP, v.unit))} → ${fmtN(r.condT, 1)} °C`, ref: src(v.gas) });
  if (r.subcooling !== undefined) out.push({ title: 'Subenfriamiento', formula: 'SE = Tcond − T caño de líquido', values: `SE = ${fmtN(r.condT, 1)} − ${fmtN(num(v.liquid), 1)} = ${fmtN(r.subcooling, 1)} °C (orientativo ${SUBCOOLING_RANGE[0]} a ${SUBCOOLING_RANGE[1]} °C con válvula de expansión)`, ref: FIELD });
  return out;
}
export function airDeltaSteps(v) {
  const r = airDelta({ mode: v.mode, returnC: v.returnT, supplyC: v.supplyT }); if (!r) return [];
  const heat = v.mode === 'heating';
  return [{ title: 'Salto térmico', formula: heat ? 'ΔT = T salida − T retorno' : 'ΔT = T retorno − T salida', values: heat ? `ΔT = ${fmtN(num(v.supplyT), 1)} − ${fmtN(num(v.returnT), 1)} = ${fmtN(r.delta, 1)} °C` : `ΔT = ${fmtN(num(v.returnT), 1)} − ${fmtN(num(v.supplyT), 1)} = ${fmtN(r.delta, 1)} °C`, ref: FIELD },
    { title: 'Criterio', formula: heat ? `${AIR_DELTA.heating[0]} a ${AIR_DELTA.heating[1]} °C` : `menos de ${AIR_DELTA.cooling[0]} °C bajo · ${AIR_DELTA.cooling[0]} a ${AIR_DELTA.cooling[1]} aceptable · más de ${AIR_DELTA.cooling[1]} bueno`, values: 'Turbina interior en velocidad mínima, 10 a 15 min funcionando', ref: FIELD }];
}
export function chargeSteps(v) {
  const pre = v.prechargedSel === 'other' ? v.precharged : v.prechargedSel;
  const r = filled(pre) ? extraCharge({ lengthM: v.length, prechargedM: pre, gramsPerM: v.gpm }) : null; if (!r) return [];
  return [{ title: 'Metros de más', formula: 'L extra = L real − L precargado', values: `${fmtN(num(v.length), 1)} − ${fmtN(num(pre), 1)} = ${fmtN(r.extraM, 1)} m`, ref: 'Manual del fabricante (largo precargado)' },
    { title: 'Gas a agregar', formula: 'm = L extra × g/m', values: `${fmtN(r.extraM, 1)} m × ${fmtN(num(v.gpm), 0)} g/m = ${fmtN(r.grams, 0)} g`, ref: 'Manual del fabricante (g/m del caño de líquido; la app sugiere el valor más común)' }];
}

