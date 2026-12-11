// Cambio 147 (v0.6.30): datos normativos del oficio Gas, transcriptos de la NAG-200 (1982) vigente,
// «Disposiciones y normas mínimas para la ejecución de instalaciones domiciliarias de gas» (Gas del Estado,
// incorporada al Código Argentino de Gas por Res. ENARGAS 2747/02, con sus modificaciones hasta la Res. 395/2024).
// Cada dato lleva su referencia (capítulo, apartado o tabla). Solo datos: los cálculos están en gas-calc.js.
// El proyecto NAG-200 (2025) está en consulta pública (Res. ENARGAS 753/2025): NO se usa para calcular.

export const NORM = 'NAG-200 (1982)';
export const NORM_NOTE = 'NAG-200 (1982), vigente. El proyecto NAG-200 (2025) está en consulta pública y todavía no reemplaza a esta norma.';

// Tabla 5 del apéndice 1 y apartado 5.10 (ejemplos de cálculo con 9.300 kcal/m³). GLP: gas envasado grado 1 (propano).
export const GAS_TYPES = Object.freeze([
  { id: 'natural', label: 'Gas natural', kcalM3: 9300, density: 0.65, ref: 'NAG-200 (1982), apartado 5.10 y tabla 5 del apéndice 1' },
  { id: 'glp', label: 'Gas envasado (GLP)', kcalM3: 22380, density: 1.52, ref: 'NAG-200 (1982), tabla 5 del apéndice 1 (gas envasado grado 1)' }
]);
export const gasType = id => GAS_TYPES.find(g => g.id === id) || GAS_TYPES[0];

// Capítulo 1, definiciones: presión de suministro en mm de columna de agua.
export const SUPPLY_PRESSURE = Object.freeze({
  natural: { normal: 180, min: 90, max: 270 },
  glp: { normal: 280, min: 210, max: 330 },
  ref: 'NAG-200 (1982), capítulo 1, definición de presión'
});

// 3.3 (presiones de prueba) y 8.6.5 (pruebas de la instalación interna): hermeticidad de la instalación en baja presión.
export const TIGHTNESS_TEST = Object.freeze({
  pressureKgCm2: 0.2, pressureMbar: 196, minutes: 15,
  text: 'Con aire a 0,2 kg/cm² (≈ 196 mbar ≈ 2.000 mm de columna de agua) durante 15 minutos como mínimo, sin variación. Primero con las llaves de paso de los artefactos cerradas; después con esas llaves abiertas y los robinetes de los artefactos cerrados. Manómetro de 100 mm de cuadrante, rango 0 a 1 kg/cm².',
  ref: 'NAG-200 (1982), 3.3 y 8.6.5'
});

// 5.2.8 c) Pérdida de carga admitida entre el medidor y cada artefacto con todos funcionando.
export const MAX_PRESSURE_DROP_MM = 10;

// Tablas 3 (gas natural, densidad 0,65) y 4 (gas envasado, densidad 1,52) del apéndice 1:
// caudal en litros por hora para caños de acero, con 10 mm de columna de agua de pérdida.
export const TABLE_LENGTHS = Object.freeze([2,3,4,5,6,7,8,9,10,12,14,16,18,20,22,24,26,28,30,32,34,36,38,40,42,44,46,48,50,55,60,65,70,75,80,85,90,95,100,110,120,130,140,150,160,170,180,190,200]);
export const PIPE_SIZES = Object.freeze([
  { mm: 9.5, inch: '3/8"' }, { mm: 13, inch: '1/2"' }, { mm: 19, inch: '3/4"' }, { mm: 25, inch: '1"' },
  { mm: 32, inch: '1 1/4"' }, { mm: 38, inch: '1 1/2"' }, { mm: 51, inch: '2"' }
]);
export const FLOW_TABLES = Object.freeze({
  natural: [
    [1745,1425,1235,1105,1005,930,870,820,780,710,660,615,580,550,525,500,480,465,450,435,420,410,400,390,380,370,360,355,350,330,315,305,295,285,275,265,260,250,245,235,225,215,205,200,195,190,185,175,170],
    [3580,2925,2535,2265,2070,1915,1790,1690,1600,1460,1355,1265,1195,1130,1080,1035,990,960,925,895,870,845,820,800,780,765,745,730,715,685,655,630,605,585,565,550,535,520,505,485,460,445,430,415,400,390,380,370,360],
    [9895,8065,6985,6250,5705,5280,4940,4655,4420,4035,3735,3495,3290,3125,2980,2850,2740,2640,2550,2470,2395,2330,2265,2210,2155,2105,2060,2015,1975,1885,1805,1730,1670,1615,1565,1515,1470,1435,1400,1330,1275,1225,1180,1140,1105,1070,1045,1015,990],
    [20260,16540,14325,12810,11695,10835,10130,9550,9060,8270,7655,7160,6750,6405,6105,5845,5620,5415,5230,5065,4910,4775,4650,4525,4420,4320,4220,4135,4035,3860,3695,3550,3420,3310,3200,3105,3015,2940,2865,2730,2615,2515,2420,2340,2265,2195,2135,2070,2025],
    [35695,28900,25080,22685,20435,18920,17695,16685,15825,14450,13375,12510,11795,11180,10670,10215,9815,9460,9135,8850,8580,8340,8120,7910,7720,7545,7375,7225,7075,6750,6460,6210,5980,5780,5595,5425,5270,5135,5005,4770,4570,4390,4230,4090,3955,3835,3730,3625,3540],
    [55835,45585,39480,35310,32230,29845,27910,26320,24965,22790,21100,19595,18605,17655,16830,16110,15485,14920,14400,13955,13535,13155,12805,12480,12180,11900,11635,11395,11165,10845,10190,9695,9430,9115,8830,8555,8315,8100,7895,7530,7210,6930,6670,6450,6240,6050,5890,5730,5580],
    [114615,93580,81050,72490,66165,61265,57295,54025,51245,46790,43315,40515,38190,36240,34550,33050,31785,30630,29580,29075,27785,27005,26295,25615,25005,24430,23885,23395,22920,21850,20920,20105,19360,18715,18120,17565,17070,16630,16205,15460,14800,14225,13695,13340,12815,12425,12085,11765,11460]
  ],
  glp: [
    [1030,925,780,690,650,595,555,530,505,465,420,400,380,355,340,330,315,300,295,281,274,267,258,253,246,242,236,232,226,215,206,199,191,185,178,174,169,163,160,153,146,142,134,131,126,122,119,115,112],
    [2120,1895,1600,1420,1340,1230,1130,1095,1030,950,865,815,770,725,695,665,640,620,595,575,560,545,535,520,505,490,484,475,463,440,421,404,393,376,365,355,347,337,328,313,300,286,278,267,258,250,244,237,232],
    [5895,5045,4455,3930,3735,3410,3160,3045,2880,2640,2455,2385,2155,2020,1940,1865,1785,1720,1670,1605,1565,1525,1475,1445,1405,1375,1350,1290,1265,1230,1180,1130,1090,1055,1020,990,964,938,912,870,821,800,772,744,720,702,680,660,646],
    [12075,10780,9125,8060,7650,6975,6470,6245,5870,5420,4940,4655,4415,4150,3980,3830,3650,3595,3425,3290,3210,3125,3025,2955,2890,2815,2750,2710,2640,2520,2415,2300,2230,2140,2090,2015,1970,1910,1865,1785,1705,1635,1580,1525,1475,1430,1395,1355,1320],
    [20920,18770,15795,13950,13255,12110,11200,10840,10530,9380,8565,8060,7650,7190,6895,6625,6320,6105,5925,5700,5560,5405,5245,5095,5005,4870,4775,4690,4565,4350,4185,4010,3875,3740,3620,3510,3425,3325,3245,3090,2960,2835,2735,2640,2560,2480,2415,2350,2290],
    [33025,29485,24920,22015,20905,19085,17660,17060,16035,14770,13480,12690,12060,11330,10865,10445,9970,9615,9335,8985,8745,8520,8270,8075,7895,7695,7540,7385,7215,6880,6600,6320,6105,5940,5700,5585,5390,5280,5110,4870,4660,4480,4325,4170,4045,3915,3805,3705,3610],
    [77925,60650,51290,45235,42975,39285,36305,35100,32950,30370,27730,26115,24780,23305,22325,21480,20500,19795,19205,18476,17845,17535,16990,16580,16230,15795,15470,15190,14800,14180,13580,13085,12580,12115,11725,11430,11090,10810,10530,10040,9590,9210,8885,8580,8310,8060,7975,7635,7470]
  ]
});
export const FLOW_TABLE_REF = { natural: 'NAG-200 (1982), tabla 3 del apéndice 1', glp: 'NAG-200 (1982), tabla 4 del apéndice 1' };

// Tabla 18 del apéndice 1: longitud equivalente de accesorios a rosca, en diámetros. Las reducciones se desprecian (5.10).
export const FITTINGS = Object.freeze([
  { id: 'elbow90', label: 'Codo a 90°', d: 30 }, { id: 'elbow45', label: 'Codo a 45°', d: 14 },
  { id: 'bend', label: 'Curva', d: 20 }, { id: 'teeThrough', label: 'Te, flujo a través', d: 20 },
  { id: 'tee90', label: 'Te, flujo a 90°', d: 60 }, { id: 'plugValve', label: 'Válvula macho (llave de paso)', d: 100 },
  { id: 'gateValve', label: 'Válvula esclusa', d: 7 }, { id: 'globeValve', label: 'Válvula globo', d: 333 }
]);

// Tabla 1 del apéndice 1: consumo medio de artefactos domésticos (kcal/h). Se toma el valor mayor del rango.
export const APPLIANCE_CONSUMPTION = Object.freeze([
  { id: 'burner-s', label: 'Hornalla chica', kcal: 1000 }, { id: 'burner-m', label: 'Hornalla mediana', kcal: 1400 },
  { id: 'burner-l', label: 'Hornalla grande', kcal: 2000 }, { id: 'oven', label: 'Quemador de horno', kcal: 4000 },
  { id: 'cooker', label: 'Cocina de 4 hornallas con horno (2 chicas, 1 mediana, 1 grande y horno)', kcal: 9400 },
  { id: 'wh-3', label: 'Calefón de 3 l/min', kcal: 5000 }, { id: 'wh-8', label: 'Calefón de 8 l/min', kcal: 12500 },
  { id: 'wh-10', label: 'Calefón de 10 l/min', kcal: 16000 }, { id: 'wh-12', label: 'Calefón de 12 l/min', kcal: 19000 },
  { id: 'wh-14', label: 'Calefón de 14 l/min', kcal: 22400 }, { id: 'wh-16', label: 'Calefón de 16 l/min', kcal: 25500 },
  { id: 'tank-50', label: 'Termotanque de 50 l', kcal: 5000 }, { id: 'tank-75', label: 'Termotanque de 75 l', kcal: 6500 },
  { id: 'tank-110', label: 'Termotanque de 110 l', kcal: 8000 }, { id: 'tank-150', label: 'Termotanque de 150 l', kcal: 9500 },
  { id: 'heater-2500', label: 'Calefactor de 2.500 kcal/h', kcal: 2500 }, { id: 'heater-3000', label: 'Calefactor de 3.000 kcal/h', kcal: 3000 },
  { id: 'heater-4500', label: 'Calefactor de 4.500 kcal/h', kcal: 4500 }, { id: 'heater-6000', label: 'Calefactor de 6.000 kcal/h', kcal: 6000 },
  { id: 'heater-9000', label: 'Calefactor de 9.000 kcal/h', kcal: 9000 }, { id: 'heater-10000', label: 'Calefactor de 10.000 kcal/h', kcal: 10000 },
  { id: 'dryer', label: 'Secarropas', kcal: 4000 }, { id: 'custom', label: 'Otro (consumo de la placa del artefacto)', kcal: 0 }
]);

// Capítulo II, tabla 1: gas que entrega un cilindro en régimen continuo, según la temperatura mínima media.
export const CYLINDER_OUTPUT = Object.freeze([
  { range: 'A', tMin: -10, kcal: 6000 }, { range: 'B', tMin: -5, kcal: 8000 },
  { range: 'C', tMin: 0.5, kcal: 9000 }, { range: 'D', tMin: 5, kcal: 11000 }
]);
// Capítulo II, tabla 3: factores de uso (pasan los consumos intermitentes a consumo continuo).
export const USE_FACTORS = Object.freeze([
  { id: 'cooker', label: 'Cocina', factor: 0.4 }, { id: 'instant', label: 'Calefón (calentador instantáneo)', factor: 0.125 },
  { id: 'tank', label: 'Termotanque (calentador de acumulación)', factor: 0.4 }, { id: 'heater', label: 'Estufa o calefactor', factor: 0.5 },
  { id: 'boiler', label: 'Caldera de calefacción', factor: 0.5 }, { id: 'fridge', label: 'Heladera', factor: 0.25 },
  { id: 'dryer', label: 'Secarropas', factor: 0 }, { id: 'central', label: 'Calefactor central por aire caliente', factor: 0.7 }
]);
// Capítulo II, tabla 2: temperatura mínima media (°C) de localidades (Servicio Meteorológico Nacional, 10 años).
export const LOCALITIES = Object.freeze([
  ['Buenos Aires', 'Capital Federal', 6.6], ['Buenos Aires', 'Azul', 2.6], ['Buenos Aires', 'Balcarce', 3.5], ['Buenos Aires', 'Coronel Suárez', 1.5],
  ['Buenos Aires', 'Mar del Plata', 4.2], ['Buenos Aires', 'Carmen de Patagones', 2.6], ['Córdoba', 'Córdoba', 3.9], ['Córdoba', 'Laboulaye', 2.9],
  ['Córdoba', 'Río Cuarto', 2.7], ['Chubut', 'Comodoro Rivadavia', 3.0], ['Chubut', 'Esquel', -1.5], ['Chubut', 'Trelew', 1.5],
  ['La Pampa', 'General Pico', 1.1], ['La Pampa', 'Santa Rosa', 1.2], ['Mendoza', 'Colonia Alvear', 0.0], ['Mendoza', 'Mendoza', 3.5],
  ['Neuquén', 'Chos Malal', 0.2], ['Neuquén', 'Las Lajas', -1.8], ['Neuquén', 'Plaza Huincul', 0.2], ['Río Negro', 'Cipolletti', -0.4],
  ['Río Negro', 'Choele Choel', 1.4], ['Río Negro', 'General Conesa', 1.4], ['Río Negro', 'San Carlos de Bariloche', -0.6],
  ['Santa Cruz', 'Cañadón León', -2.3], ['Santa Cruz', 'Colonia Las Heras', -0.8], ['Santa Cruz', 'Río Gallegos', -2.4],
  ['Tierra del Fuego', 'Río Grande', -2.5], ['Tierra del Fuego', 'Ushuaia', -1.5]
].map(([province, name, tMin]) => Object.freeze({ province, name, tMin })));

// Capítulo VII, tabla 7.5.1: salida de aire viciado (cm² libres), a 1,80 m o más del piso.
export const VENT_OUTLET = Object.freeze([
  { id: 'kitchen-cooking', label: 'Cocina que solo tiene artefactos de cocción', cm2: 100 },
  { id: 'kitchen-other', label: 'Cocina con otros artefactos sin conducto, además de los de cocción (no infrarrojos)', cm2: 150 },
  { id: 'other-one', label: 'Otro local (lavadero, despensa) con un solo artefacto sin conducto (no infrarrojo)', cm2: 50 },
  { id: 'other-many', label: 'Otro local con varios artefactos sin conducto (no infrarrojos)', cm2: 150 }
]);
// Capítulo VII, tabla 7.5.2: entrada de aire para la combustión (cm² libres), a 0,30 m o menos del piso.
export const VENT_INLET_REF = 'NAG-200 (1982), tabla 7.5.2';
export const VENT_OUTLET_REF = 'NAG-200 (1982), tabla 7.5.1';

// 6.7.3.2: calderas de cámara abierta instaladas en cocinas, volumen mínimo del local según la potencia.
export const KITCHEN_BOILER_VOLUME = Object.freeze([[15000, 15], [20000, 20], [25000, 25], [30000, 30], [40000, 40]]);

// Locales y artefactos para la verificación de ubicación (capítulo VI, 6.7).
export const ROOMS = Object.freeze([
  { id: 'kitchen', label: 'Cocina' }, { id: 'living', label: 'Living, comedor u otro ambiente' }, { id: 'bedroom', label: 'Dormitorio' },
  { id: 'bathroom', label: 'Baño' }, { id: 'passage', label: 'Paso comunicado con dormitorios' }, { id: 'studio', label: 'Ambiente único (monoambiente)' },
  { id: 'laundry', label: 'Lavadero o despensa' }, { id: 'garage', label: 'Garaje' }, { id: 'basement', label: 'Sótano o subsuelo' },
  { id: 'meters', label: 'Local con medidores de gas o luz' }, { id: 'boilerRoom', label: 'Local exclusivo para la caldera' }, { id: 'outdoor', label: 'Galería o exterior' }
]);
// chamber: 'open' (cámara abierta) o 'sealed' (cámara estanca, tiro balanceado). flue: con conducto al exterior.
export const APPLIANCE_TYPES = Object.freeze([
  { id: 'cooker', label: 'Cocina', chamber: 'open', flue: false, use: 'cooker' },
  { id: 'cooktop', label: 'Anafe', chamber: 'open', flue: false, use: 'cooker' },
  { id: 'oven', label: 'Horno', chamber: 'open', flue: false, use: 'cooker' },
  { id: 'instantOpen', label: 'Calefón de tiro natural', chamber: 'open', flue: true, use: 'instant', waterHeater: true },
  { id: 'instantSealed', label: 'Calefón de tiro balanceado', chamber: 'sealed', flue: true, use: 'instant', waterHeater: true },
  { id: 'tankOpen', label: 'Termotanque de tiro natural', chamber: 'open', flue: true, use: 'tank', waterHeater: true },
  { id: 'tankSealed', label: 'Termotanque de tiro balanceado', chamber: 'sealed', flue: true, use: 'tank', waterHeater: true },
  { id: 'heaterSealed', label: 'Calefactor de tiro balanceado', chamber: 'sealed', flue: true, use: 'heater', heater: true },
  { id: 'heaterFlue', label: 'Calefactor de tiro natural (con conducto)', chamber: 'open', flue: true, use: 'heater', heater: true },
  { id: 'heaterNoFlue', label: 'Estufa sin salida al exterior', chamber: 'open', flue: false, use: 'heater', heater: true },
  { id: 'infrared', label: 'Calefactor infrarrojo (pantalla)', chamber: 'open', flue: false, use: 'heater', heater: true, infrared: true },
  { id: 'boilerSealed', label: 'Caldera de cámara estanca', chamber: 'sealed', flue: true, use: 'boiler', boiler: true },
  { id: 'boilerOpen', label: 'Caldera de cámara abierta (tiro natural)', chamber: 'open', flue: true, use: 'boiler', boiler: true },
  { id: 'dryer', label: 'Secarropas', chamber: 'open', flue: true, use: 'dryer' },
  { id: 'other', label: 'Otro artefacto', chamber: 'open', flue: false, use: 'heater' }
]);
export const applianceType = id => APPLIANCE_TYPES.find(t => t.id === id) || APPLIANCE_TYPES[APPLIANCE_TYPES.length - 1];
// 6.7 h) y 6.7.4.1: potencia máxima de 50 kcal/h por m³, más 2,5 kcal/h por m³ por cada grado bajo cero de temperatura media.
export const KCAL_PER_M3 = 50, KCAL_PER_M3_PER_DEGREE = 2.5;
export const KCAL_TO_W = 1.163;
