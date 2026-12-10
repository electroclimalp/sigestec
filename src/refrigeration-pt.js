// Cambio 140 (v0.6.26 · SW v145): tablas presión-temperatura (PT) de los gases que usa Refrigeración y cálculos de saturación.
//
// FUENTES (valores transcriptos tal cual, en psig y °F, sin redondear):
//  · R22, R32 y R410A: Arkema, «Forane® Refrigerants Pressure Temperature Chart» (wall chart Américas),
//    https://forane.arkema.com/files/live/sites/fluorogases_forane_arkema/files/downloads/literature/general-forane-literature/forane-wall-chart-americas.pdf
//    Para R410A se usa la columna de líquido (es casi azeotrópico: líquido y vapor difieren menos de 0,2 °C).
//  · AN22 plus: el fabricante (Anton) no publica tabla PT. Su hoja de datos lo describe como mezcla de R125, R134a y R600,
//    no inflamable (A1), reemplazo directo del R22 con aceite mineral: es la misma familia que el R417A. Por eso se usa como
//    REFERENCIA la tabla del R417A de Chemours, «ISCEON® Refrigerants Pressure Temperature Guide» (K-18311),
//    https://www.meiersupply.com/customer/docs/skudocs/Document_Links/Vendors/Chemours/R-417A/Press-Temp/k18311_ISCEON_pressure_temp_guide_eng.pdf
//    Esa guía da presión de VAPOR (punto de rocío) de -20 a 50 °F y de LÍQUIDO (punto de burbuja) de 50 a 150 °F.
//    El lado que falta se estima con la relación de presiones absolutas a 50 °F (aproximación, se avisa en pantalla).
//
// Las presiones son manométricas (lo que marca el manifold). 1 psi = 0,0689476 bar. Se interpola en logaritmo de la presión
// absoluta, que sigue mucho mejor la curva de saturación que una recta.

const PSI_TO_BAR = 0.0689476;
const ATM_PSI = 14.696;
const fToC = f => (f - 32) / 1.8;
const cToF = c => c * 1.8 + 32;
const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

// Arkema, de -20 °F a 150 °F cada 5 °F (de -28,9 °C a 65,6 °C).
const ARKEMA_F = range(-20, 150, 5);
const ARKEMA = {
  R22: [10.2, 13.2, 16.5, 20.1, 24.0, 28.3, 32.8, 37.8, 43.1, 48.8, 55.0, 61.5, 68.6, 76.1, 84.1, 92.6, 101.6, 111.3, 121.4, 132.2, 143.6, 155.7, 168.4, 181.8, 195.9, 210.8, 226.4, 242.8, 260.0, 278.0, 296.9, 316.7, 337.4, 359.0, 381.7],
  R32: [26.8, 31.7, 37.1, 42.9, 49.3, 56.1, 63.5, 71.4, 80.0, 89.2, 99.1, 109.7, 121.0, 133.0, 145.9, 159.5, 174.1, 189.5, 205.8, 223.2, 241.5, 260.9, 281.3, 302.9, 325.7, 349.7, 374.9, 401.4, 429.3, 458.7, 489.5, 521.8, 555.8, 591.4, 628.8],
  R410A: [26.3, 31.2, 36.5, 42.2, 48.4, 55.2, 62.4, 70.3, 78.7, 87.7, 97.4, 107.7, 118.8, 130.6, 143.2, 156.5, 170.7, 185.8, 201.8, 218.7, 236.5, 255.4, 275.4, 296.4, 318.6, 341.9, 366.4, 392.3, 419.4, 447.9, 477.9, 509.4, 542.5, 577.3, 613.9]
};
// Chemours R417A, cada 2 °F.
const R417A_DEW_F = range(-20, 50, 2);
const R417A_DEW = [4.0, 5.0, 6.0, 7.0, 8.1, 9.2, 10.4, 11.6, 12.8, 14.1, 15.5, 16.9, 18.3, 19.8, 21.3, 22.9, 24.6, 26.3, 28.1, 29.9, 31.7, 33.7, 35.7, 37.7, 39.9, 42.0, 44.3, 46.6, 49.0, 51.5, 54.0, 56.6, 59.3, 62.0, 64.8, 67.8];
const R417A_BUBBLE_F = range(50, 150, 2);
const R417A_BUBBLE = [77.9, 81.1, 84.4, 87.7, 91.1, 94.6, 98.2, 101.9, 105.6, 109.5, 113.4, 117.5, 121.6, 125.8, 130.1, 134.5, 139.1, 143.7, 148.4, 153.2, 158.2, 163.2, 168.4, 173.6, 179.0, 184.5, 190.1, 195.8, 201.6, 207.6, 213.7, 219.9, 226.2, 232.6, 239.2, 245.9, 252.8, 259.7, 266.8, 274.1, 281.5, 289.0, 296.7, 304.5, 312.5, 320.6, 328.9, 337.3, 345.9, 354.6, 363.5];
// Relación entre presión absoluta de burbuja y de rocío a 50 °F, para estimar el lado que la guía no trae.
const R417A_RATIO = (77.9 + ATM_PSI) / (67.8 + ATM_PSI);

export const PT_GASES = Object.freeze([
  { id: 'R410A', label: 'R410A', blend: false, source: 'Arkema Forane (tabla PT)' },
  { id: 'R32', label: 'R32', blend: false, source: 'Arkema Forane (tabla PT)' },
  { id: 'R22', label: 'R22', blend: false, source: 'Arkema Forane (tabla PT)' },
  { id: 'AN22 plus', label: 'AN22 plus', blend: true, source: 'Referencia R417A, Chemours ISCEON (Anton no publica tabla PT del AN22 plus)' }
]);
export const PT_MIN_C = fToC(-20);
export const PT_MAX_C = fToC(150);
export const psiToBar = psi => psi * PSI_TO_BAR;
export const barToPsi = bar => bar / PSI_TO_BAR;
export const gasInfo = id => PT_GASES.find(g => g.id === id) || null;

/** Interpola en ln(presión absoluta). xs en °F ascendente, ys en psig. Devuelve psig o null fuera de rango. */
function interp(xs, ys, f) {
  if (!Number.isFinite(f) || f < xs[0] - 1e-9 || f > xs[xs.length - 1] + 1e-9) return null;
  let i = xs.findIndex(x => x >= f); if (i <= 0) i = 1;
  const x0 = xs[i - 1], x1 = xs[i], y0 = Math.log(ys[i - 1] + ATM_PSI), y1 = Math.log(ys[i] + ATM_PSI);
  return Math.exp(y0 + (y1 - y0) * (f - x0) / (x1 - x0)) - ATM_PSI;
}

/**
 * Presión de saturación (psig) para una temperatura en °C.
 * phase: 'dew' (vapor, para la baja y el recalentamiento) o 'bubble' (líquido, para la alta, el subenfriamiento y el equipo detenido).
 * En gases puros (R22, R32) y casi puros (R410A) da lo mismo. Devuelve null fuera de la tabla o si el gas no existe.
 */
export function satPressurePsi(gas, tempC, phase = 'bubble') {
  const f = cToF(Number(tempC));
  if (ARKEMA[gas]) return interp(ARKEMA_F, ARKEMA[gas], f);
  if (gas === 'AN22 plus') {
    if (phase === 'dew') {
      if (f <= 50) return interp(R417A_DEW_F, R417A_DEW, f);
      const b = interp(R417A_BUBBLE_F, R417A_BUBBLE, f); return b === null ? null : (b + ATM_PSI) / R417A_RATIO - ATM_PSI;
    }
    if (f >= 50) return interp(R417A_BUBBLE_F, R417A_BUBBLE, f);
    const d = interp(R417A_DEW_F, R417A_DEW, f); return d === null ? null : (d + ATM_PSI) * R417A_RATIO - ATM_PSI;
  }
  return null;
}
/** true si el valor de la mezcla en esa temperatura sale de la estimación y no directo de la tabla del fabricante. */
export function isEstimated(gas, tempC, phase = 'bubble') {
  if (gas !== 'AN22 plus') return false;
  const f = cToF(Number(tempC));
  return phase === 'dew' ? f > 50 : f < 50;
}

/** Temperatura de saturación (°C) para una presión manométrica en psig. Devuelve null fuera de la tabla. */
export function satTempC(gas, psig, phase = 'bubble') {
  const p = Number(psig);
  if (!gasInfo(gas) || !Number.isFinite(p)) return null;
  let lo = PT_MIN_C, hi = PT_MAX_C;
  const pLo = satPressurePsi(gas, lo, phase), pHi = satPressurePsi(gas, hi, phase);
  if (pLo === null || pHi === null || p < pLo - 1e-6 || p > pHi + 1e-6) return null;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (satPressurePsi(gas, mid, phase) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** Filas de la tabla PT entre dos temperaturas (°C) con el paso indicado. */
export function ptRows(gas, { from = -20, to = 60, step = 5 } = {}) {
  const rows = [];
  for (let t = Math.max(from, Math.ceil(PT_MIN_C)); t <= Math.min(to, PT_MAX_C) + 1e-9; t += step) {
    const bubble = satPressurePsi(gas, t, 'bubble'), dew = satPressurePsi(gas, t, 'dew');
    rows.push({ tempC: t, bubble, dew, bubbleEstimated: isEstimated(gas, t, 'bubble'), dewEstimated: isEstimated(gas, t, 'dew') });
  }
  return rows;
}
