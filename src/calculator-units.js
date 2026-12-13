// Cambio 176 (v0.6.38): conversor de unidades de la Calculadora. Cada oficio ve solo sus magnitudes.
// Refrigeración trabaja en frigorías y watts: BTU no aparece en ningún lado (decisión de Juan).
// Cada magnitud: unidades con su factor a la unidad base (valor_base = valor × factor), o funciones (temperatura).
const lin = (id, label, factor) => ({ id, label, factor });
export const QUANTITIES = Object.freeze({
  power: { label: 'Potencia', units: [lin('W', 'W', 1), lin('kW', 'kW', 1000), lin('HP', 'HP', 745.7), lin('CV', 'CV', 735.5)], ref: '1 HP = 745,7 W · 1 CV = 735,5 W' },
  cooling: { label: 'Potencia frigorífica o térmica', units: [lin('frig', 'frigorías/h', 1.163), lin('kcal', 'kcal/h', 1.163), lin('W', 'W', 1), lin('kW', 'kW', 1000)], ref: '1 frigoría/h = 1 kcal/h = 1,163 W' },
  pressureRf: { label: 'Presión', units: [lin('psi', 'psi', 6.894757), lin('bar', 'bar', 100), lin('kPa', 'kPa', 1), lin('MPa', 'MPa', 1000), lin('kgcm2', 'kg/cm²', 98.0665)], ref: '1 psi = 0,0689 bar · 1 bar = 100 kPa' },
  vacuum: { label: 'Vacío', units: [lin('micron', 'micrones (µm Hg)', 0.000133322), lin('mbar', 'mbar', 0.1), lin('Pa', 'Pa', 0.001), lin('torr', 'torr (mm Hg)', 0.133322)], ref: '1 torr = 1.000 micrones = 1,333 mbar' },
  temperature: { label: 'Temperatura', units: [{ id: 'C', label: '°C', to: v => v, from: v => v }, { id: 'F', label: '°F', to: v => (v - 32) * 5 / 9, from: v => v * 9 / 5 + 32 }, { id: 'K', label: 'K', to: v => v - 273.15, from: v => v + 273.15 }], ref: '°F = °C × 9/5 + 32 · K = °C + 273,15' },
  mass: { label: 'Masa (carga de gas)', units: [lin('g', 'g', 1), lin('kg', 'kg', 1000), lin('oz', 'onzas', 28.3495), lin('lb', 'libras', 453.592)], ref: '1 onza = 28,35 g · 1 libra = 453,6 g' },
  heatGas: { label: 'Potencia térmica', units: [lin('kcal', 'kcal/h', 1.163), lin('W', 'W', 1), lin('kW', 'kW', 1000), lin('m3n', 'm³/h de gas natural', 9300 * 1.163), lin('m3g', 'm³/h de gas envasado (GLP)', 22380 * 1.163)], ref: 'Gas natural 9.300 kcal/m³ y GLP 22.380 kcal/m³ (NAG-200 (1982), tabla 5 del apéndice 1)' },
  pressureGas: { label: 'Presión', units: [lin('mmca', 'mm de columna de agua', 9.80665), lin('mbar', 'mbar', 100), lin('kPa', 'kPa', 1000), lin('kgcm2', 'kg/cm²', 98066.5), lin('bar', 'bar', 100000), lin('psi', 'psi', 6894.757)], ref: '1 mbar ≈ 10,2 mm de columna de agua · 1 kg/cm² = 10.000 mm de columna de agua' },
  pressureWater: { label: 'Presión', units: [lin('mca', 'm de columna de agua', 9.80665), lin('bar', 'bar', 100), lin('kgcm2', 'kg/cm²', 98.0665), lin('kPa', 'kPa', 1), lin('psi', 'psi', 6.894757)], ref: '1 bar ≈ 10,2 m de columna de agua · 1 kg/cm² = 10 m de columna de agua' },
  flow: { label: 'Caudal', units: [lin('ls', 'L/s', 1), lin('lmin', 'L/min', 1 / 60), lin('m3h', 'm³/h', 1000 / 3600), lin('lh', 'L/h', 1 / 3600)], ref: '1 L/s = 60 L/min = 3,6 m³/h' },
  length: { label: 'Largo y diámetro', units: [lin('mm', 'mm', 1), lin('cm', 'cm', 10), lin('m', 'm', 1000), lin('in', 'pulgadas', 25.4), lin('ft', 'pies', 304.8)], ref: '1 pulgada = 25,4 mm · 1 pie = 30,48 cm' },
  area: { label: 'Superficie', units: [lin('m2', 'm²', 1), lin('cm2', 'cm²', 0.0001), lin('ha', 'hectáreas', 10000), lin('ft2', 'pies²', 0.09290304)], ref: '1 m² = 10.000 cm²' },
  volume: { label: 'Volumen', units: [lin('m3', 'm³', 1), lin('l', 'litros', 0.001), lin('dm3', 'dm³', 0.001), lin('board', 'pies cuadrados de madera', 0.0023597372)], ref: '1 m³ = 1.000 litros · 1 pie cuadrado de madera = 1" × 12" × 1 pie = 2,36 dm³' },
  wireSection: { label: 'Sección del alambre', units: [{ id: 'mm2', label: 'mm²', to: v => v, from: v => v }, { id: 'dmm', label: 'diámetro (mm)', to: v => Math.PI * v * v / 4, from: v => Math.sqrt(4 * v / Math.PI) }], ref: 'S = π · d² / 4 (alambre macizo; en cables flexibles se mide la sección nominal, no el diámetro)' },
  resistivity: { label: 'Resistencia del conductor', units: [lin('ohmkm', 'Ω/km', 1), lin('ohmm', 'Ω/m', 1000), lin('ohm100', 'Ω/100 m', 10)], ref: '1 Ω/m = 1.000 Ω/km' },
  energy: { label: 'Energía', units: [lin('kWh', 'kWh', 3600), lin('Wh', 'Wh', 3.6), lin('MJ', 'MJ', 1000), lin('kcal', 'kcal', 4.1868)], ref: '1 kWh = 3,6 MJ = 860 kcal' }
});

export const TRADE_QUANTITIES = Object.freeze({
  electricity: ['power', 'wireSection', 'resistivity', 'energy', 'length', 'temperature'],
  refrigeration: ['cooling', 'pressureRf', 'temperature', 'vacuum', 'mass', 'length'],
  gas: ['heatGas', 'pressureGas', 'temperature', 'length', 'volume'],
  plumbing: ['pressureWater', 'flow', 'length', 'volume', 'temperature'],
  construction: ['area', 'volume', 'length', 'mass']
});

export const quantitiesFor = tradeId => (TRADE_QUANTITIES[tradeId] || TRADE_QUANTITIES.electricity).map(id => ({ id, ...QUANTITIES[id] }));

export function convert(quantityId, value, fromId) {
  const q = QUANTITIES[quantityId]; const v = Number(String(value ?? '').replace(',', '.'));
  if (!q || !Number.isFinite(v) || String(value ?? '').trim() === '') return null;
  const from = q.units.find(u => u.id === fromId) || q.units[0];
  const base = from.to ? from.to(v) : v * from.factor;
  return q.units.map(u => ({ id: u.id, label: u.label, value: u.from ? u.from(base) : base / u.factor }));
}
