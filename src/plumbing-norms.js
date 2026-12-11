// Cambios 162–166 (v0.6.32): datos del oficio Plomería (instalaciones sanitarias domiciliarias), cada uno con su respaldo.
// Base: Normas y gráficos de instalaciones sanitarias domiciliarias e industriales de Obras Sanitarias de la Nación
// (Res. OSN 67.017/1981) y su actualización, la «Guía para ejecución de instalaciones sanitarias domiciliarias» del ERAS
// publicada por la Dirección Nacional de Agua Potable y Saneamiento (IF-2023-141050544-APN-DNAPYSMOP).
// Respaldos provinciales con los mismos valores: Reglamento de Instalaciones Sanitarias Internas de Salta (Res. ENRESP
// 1055/13, modif. 1260/14) y especificaciones técnicas generales de instalación sanitaria del IPV de Mendoza.
// Lo que no sale de una norma está marcado como «regla de práctica» o como «guía técnica».

export const OSN = 'Normas OSN (Res. 67.017/1981)';
export const GUIDE = 'Guía ERAS / DNAPyS';
export const SALTA = 'Reglamento de Salta, Res. ENRESP 1055/13';
export const IPV = 'ETG del IPV de Mendoza';
export const FREPLATA = 'Manual FREPLATA 2006 (guía técnica)';
export const NORM_NOTE = 'Base técnica: normas de Obras Sanitarias de la Nación y su actualización (guía del ERAS publicada por la Dirección Nacional de Agua Potable y Saneamiento). Si la prestadora o el municipio del lugar pide otra cosa, manda lo que pida la prestadora.';
export const NOT_FOR_FILING = 'Herramienta de apoyo para el técnico. No reemplaza los planos ni la documentación que el instalador o profesional matriculado presenta ante la prestadora o el municipio.';

export const BAR_TO_M = 10.2;   // 1 bar ≈ 10,2 m de columna de agua
export const G = 9.81;

/* ─────────── Agua: caudales, simultaneidad y presiones ─────────── */
// Caudal instantáneo de cada artefacto (Guía ERAS 2.9.1.2) y presión mínima en la boca (Guía ERAS 2.9.1.4, en bar).
// [id, nombre, caudal l/s, presión mínima bar, desagüe mm, reserva directa l, reserva con bombeo l]
const FX = [
  ['wc', 'Inodoro con depósito', 0.20, 0.60, 110, 350, 250],
  ['wcValve', 'Inodoro con válvula de descarga', 1.50, 1.50, 110, 350, 250],
  ['basin', 'Lavatorio', 0.20, 0.60, 40, 150, 100],
  ['bidet', 'Bidet', 0.20, 0.60, 40, 0, 0],
  ['shower', 'Ducha', 0.30, 0.60, 50, 0, 0],
  ['bath', 'Bañera', 0.30, 0.60, 50, 0, 0],
  ['kitchen', 'Pileta de cocina', 0.20, 0.60, 63, 150, 100],
  ['laundry', 'Pileta de lavar', 0.20, 0.60, 50, 150, 100],
  ['washer', 'Lavarropas', 0.20, 0.30, 50, 0, 0],
  ['dishwasher', 'Lavavajillas', 0.20, 0.30, 50, 0, 0],
  ['urinal', 'Mingitorio', 0.20, 0.90, 63, 250, 150],
  ['heater', 'Calentador instantáneo (calefón)', 0.20, 1.00, 0, 0, 0]
];
export const FIXTURES = Object.freeze(FX.map(([id, label, q, pMin, drain, resDirect, resPump]) => Object.freeze({ id, label, q, pMin, drain, resDirect, resPump })));
export const fixture = id => FIXTURES.find(f => f.id === id) || FIXTURES[0];
export const FLOW_REF = 'Guía ERAS 2.9.1.2 (caudales) y 2.9.1.4 (presiones mínimas)';
// Factor de mayoración «a» de la simultaneidad (Guía ERAS 2.9.2.2).
export const BUILDING_FACTORS = Object.freeze([
  { id: 'house', label: 'Vivienda individual u oficina privada', a: 1 },
  { id: 'multi', label: 'Vivienda multifamiliar, oficina pública o escuela', a: 2 },
  { id: 'public', label: 'Edificio público, aeropuerto o centro de salud', a: 3 },
  { id: 'commerce', label: 'Comercio, centro deportivo o terminal', a: 4 }
]);
export const SIMULTANEITY_REF = 'Guía ERAS 2.9.2: Qc = Σ caudales × Kc × a, con Kc = 1/√(n−1)';
export const VELOCITY = Object.freeze({ min: 1, max: 3, ref: 'Guía ERAS 2.12.1 (1 a 3 m/s en cañerías de 13 a 60 mm)' });
export const MAX_STATIC_M = 45;   // Guía ERAS 2.14
export const MAX_STATIC_REF = 'Guía ERAS 2.14 (presión estática máxima 45 m c.a.)';

// Caños de polipropileno copolímero random para termofusión (IRAM 13470 y 13471), serie PN 20: la que los fabricantes
// recomiendan para agua fría y caliente. Diámetro interior = exterior − 2 × espesor de pared.
export const PIPES = Object.freeze([
  { od: 20, inch: '1/2"', wall: 3.4 }, { od: 25, inch: '3/4"', wall: 4.2 }, { od: 32, inch: '1"', wall: 5.4 },
  { od: 40, inch: '1 1/4"', wall: 6.7 }, { od: 50, inch: '1 1/2"', wall: 8.3 }, { od: 63, inch: '2"', wall: 10.5 }
].map(p => Object.freeze({ ...p, id: p.od, inner: +(p.od - 2 * p.wall).toFixed(1), label: `${p.od} mm (${p.inch})` })));
export const PIPE_NOTE = 'Termofusión PN 20 (IRAM 13470 y 13471), medidas interiores de fabricante. Coeficiente de Hazen-Williams C = 150 para caño plástico (dato de fabricantes).';
export const HAZEN_C = 150;
// Pérdidas localizadas Ks (Guía ERAS, tabla 7).
export const FITTINGS = Object.freeze([
  { id: 'elbow90', label: 'Codo a 90°', ks: 1.35 }, { id: 'bend90', label: 'Curva a 90°', ks: 0.81 }, { id: 'bend45', label: 'Curva a 45°', ks: 0.43 },
  { id: 'teeSide', label: 'Te, salida lateral', ks: 1.62 }, { id: 'teeRun', label: 'Te, paso recto', ks: 1 }, { id: 'valve', label: 'Llave de paso', ks: 9.18 },
  { id: 'gate', label: 'Válvula esclusa', ks: 0.17 }, { id: 'reducer', label: 'Reducción', ks: 0.75 }, { id: 'union', label: 'Unión', ks: 0.10 }
]);
export const FITTINGS_REF = 'Guía ERAS, tabla 7';

/* ─────────── Reserva y tanques ─────────── */
export const HOUSE_RESERVE = Object.freeze({ direct: 850, pumped: 600, ref: `${OSN}, reserva total diaria de vivienda unifamiliar; ${IPV}: tanque individual mínimo de 850 l` });
export const RESERVE_BY_FIXTURE_REF = `${OSN}, reserva por artefacto en edificios no residenciales (baño o inodoro, mingitorio, lavatorio, pileta)`;
export const PUMP_TANK = Object.freeze({ min: 1 / 5, max: 1 / 3, ref: `${OSN}: tanque de bombeo entre 1/5 y 1/3 de la reserva total diaria; ${GUIDE} 2.11.3` });
export const TANK_SPLIT_L = 4000;   // Guía ERAS 2.11: de 4.000 l o más, dos secciones
export const TANK_RULES = Object.freeze([
  ['Tanques elevados: está prohibido enterrarlos.', `${GUIDE} 2.11`],
  ['De 4.000 litros o más, divididos en dos o más secciones iguales.', `${GUIDE} 2.11`],
  ['Fondo con pendiente de 1:25 hacia el desagüe y chaflán de 0,20 m entre paredes y fondo.', `${GUIDE} 2.11`],
  ['Tapa de 0,50 m de luz como mínimo; 0,60 m libres debajo y 0,40 m arriba del tanque.', `${GUIDE} 2.11`],
  ['Ventilación de 0,025 m de diámetro como mínimo, curvada hacia abajo, a 2,50 m sobre piso transitable.', `${GUIDE} 2.11`],
  ['Separación de 0,80 m de las medianeras.', `${GUIDE} 2.11`],
  ['Base del tanque a 2,50 m como mínimo sobre la salida del brazo de la ducha.', IPV]
]);
export const TANK_HEIGHT_M = 2.5;
// Consumo por habitante (Guía ERAS 2.9.1.1), para estimar autonomía.
export const DOTATIONS = Object.freeze([
  { id: 'city', label: 'Gran ciudad (500 l por habitante y día)', l: 500 },
  { id: 'town', label: 'Población de menos de 50.000 habitantes (350 l)', l: 350 },
  { id: 'rural', label: 'Zona rural (150 l)', l: 150 }
]);
export const DOTATION_REF = `${GUIDE} 2.9.1.1`;
// Medidas comerciales habituales de tanques plásticos y termotanques eléctricos (dato de fabricantes, no de norma).
export const TANK_SIZES = Object.freeze([500, 600, 850, 1000, 1100, 1500, 2000, 2500, 2750]);
export const HEATER_SIZES = Object.freeze([30, 40, 50, 55, 65, 80, 85, 90, 110, 120, 150, 160]);

/* ─────────── Desagües cloacales ─────────── */
// Pendiente del desagüe primario: 110 mm entre 1:20 y 1:60; 160 mm entre 1:20 y 1:100 (Guía ERAS cap. 3; Salta 6.1.4).
export const SLOPES = Object.freeze({ 110: { steep: 20, flat: 60 }, 160: { steep: 20, flat: 100 } });
export const SLOPE_REF = `${GUIDE} cap. 3 y ${SALTA}, art. 6.1.4`;
export const SELF_CLEANING = Object.freeze({ v: 0.6, n: 0.015, ref: `${GUIDE} 3.5 c y tabla 4 (Manning, n = 0,015)` });
export const COVER = Object.freeze({ plastic: 0.4, castIron: 0.2, ref: `${GUIDE} 3.4` });
export const CHAMBER = Object.freeze({ maxRun: 30, fromLine: 10, toFloorDrain: 15, shallow: { depth: 1.2, size: '0,60 × 0,60 m' }, deep: { size: '1,00 × 0,60 m' }, ref: `${GUIDE} 3.1; ${SALTA}, art. 6.1.5; ${IPV}` });
export const ACCESS_BOX = 'Boca de acceso: afluentes de 0,060 m como máximo, salida de 0,100 m y 0,45 m de profundidad como máximo (Guía ERAS 3.11).';
export const VENT_RULE = 'Caño de descarga y ventilación de 0,100 m. El extremo termina 0,30 m sobre el techo no accesible más alto y a 2 m de terrazas accesibles, puertas o ventanas (OSN).';
export const TRAP_SEAL = 'Sifones de artefactos primarios con cierre hidráulico de 5 cm o más (Salta, art. 6.1.1).';
export const DRAIN_DIAMETERS = Object.freeze([
  ['Inodoro', '110 mm (0,100 m): es desagüe primario', OSN],
  ['Lavatorio y bidet', '40 mm', `${OSN} (mínimo 0,032 m); ${IPV}`],
  ['Ducha, bañera y pileta de lavar', '50 mm', `${IPV}; ${OSN}`],
  ['Lavarropas y lavavajillas', '50 mm', `${OSN} (mínimo 0,032 m)`],
  ['Pileta de cocina', 'sifón de 50 mm y desagüe de 63 mm (0,060 m) hasta 5 m', `${GUIDE} 3.12`],
  ['Mingitorio', '38 mm a pileta de piso a 3 m o menos; 50 mm hasta 5 m; 63 mm a más de 5 m', `${GUIDE} 3.10`],
  ['Cañería principal', '110 mm (0,100 m) como mínimo', `${OSN}; ${SALTA}, art. 6.1.3`]
]);

/* ─────────── Pluviales ─────────── */
export const RAIN_FLOW = 0.033;   // l/s por m² de techo (Guía ERAS 3.15), ≈ 120 mm/h
export const ROOF_TYPES = Object.freeze([
  { id: 'flat', label: 'Techo plano o azotea (pendiente hasta 5 %)', a100: 90, a150: 450 },
  { id: 'pitched', label: 'Techo inclinado', a100: 65, a150: 320 },
  { id: 'vented', label: 'Caño de lluvia ventilado', a100: 180, a150: 900 }
]);
export const RAIN_REF = `${GUIDE} 3.15 (0,033 l/s por m²) y ${OSN}, tabla de superficies por caño de lluvia`;

/* ─────────── Sin cloaca: cámara séptica, pozo y zanjas ─────────── */
export const SEPTIC = Object.freeze({ perPerson: 250, min: 1500, ref: `${OSN}, tabla de cámaras sépticas (250 l por persona y por día; 5 personas 1.500 l, 10 personas 2.500 l); ${IPV}: mínimo 1.500 l` });
// Medidas útiles de cámara séptica de una sola cámara, tabla 2 del manual FREPLATA: [volumen l, largo, profundidad, ancho].
export const SEPTIC_SIZES = Object.freeze([[1500, 1.9, 1.2, 0.6], [1750, 2.1, 1.2, 0.7], [2000, 2.2, 1.2, 0.7], [2250, 2.3, 1.2, 0.8], [2500, 2.5, 1.2, 0.8], [2700, 2.6, 1.2, 0.9], [2900, 2.6, 1.2, 0.9], [3100, 2.7, 1.2, 0.9], [3300, 2.8, 1.2, 0.9], [3500, 2.9, 1.2, 1.0]]);
// Largo de zanja de infiltración para 4 personas según la velocidad de infiltración (min/cm), tabla 3 del manual FREPLATA.
// Zanjas de 0,60 m de ancho y 0,60 m de profundidad, separadas 1,80 m, de 30 m como máximo cada una.
export const TRENCH_4P = Object.freeze({ 2: 33, 3: 35, 4: 36, 5: 38, 6: 40, 7: 42, 8: 44, 9: 46, 10: 48, 11: 49, 12: 51, 13: 53, 14: 55, 15: 57, 16: 59, 17: 61, 18: 63, 19: 64, 20: 66, 21: 68, 22: 70, 23: 72, 24: 74 });
export const PERC_LIMITS = Object.freeze({ min: 2, max: 24, ref: `${FREPLATA}: suelo apto entre 2 y 24 min/cm` });
export const TRENCH_RULES = 'Zanjas de 0,60 m de ancho y 0,60 m de profundidad, separadas 1,80 m entre ejes, de 30 m de largo como máximo cada una, con 0,30 m de piedra y caño perforado. Entre el fondo de la zanja y la napa, 1,20 m de suelo seco como mínimo.';
// Distancias mínimas. [id, rótulo, cámara séptica, zanjas, pozo absorbente, respaldo]
export const DISTANCES = Object.freeze([
  ['privateWell', 'Perforación o pozo de agua propio o vecino', 15, 30, 10, `${FREPLATA}, tabla 1; pozo absorbente: ${OSN}`],
  ['publicWell', 'Pozo de agua de abastecimiento público', 150, 150, 150, `${FREPLATA}, tabla 1`],
  ['stream', 'Arroyo, río, lago o canal', 15, 15, 15, `${FREPLATA}, tabla 1`],
  ['waterLine', 'Cañería de agua potable', 3, 8, 3, `${FREPLATA}, tabla 1`],
  ['boundary', 'Línea divisoria del terreno', 1.5, 1.5, 1.5, `${FREPLATA}, tabla 1; pozo: ${OSN}`],
  ['building', 'Edificación', 4.5, 9, 1.5, `${FREPLATA}, tabla 1; pozo: ${OSN}`]
]);
export const PIT_RULE = 'Pozo absorbente: unos 1,00 m de diámetro y 3 m de profundidad como mínimo recomendado, sin llegar a la napa ni al estrato impermeable, siempre con cámara séptica antes (OSN).';

/* ─────────── Pruebas hidráulicas ─────────── */
export const WATER_TEST = Object.freeze({ pressure: 10, minutes: 30, text: 'Agua fría y caliente: cañería llena y purgada de aire, a 10 kg/cm² (1 MPa) sin pérdidas ni exudaciones (IPV Mendoza pide 24 horas; Salta, 30 minutos a 1,5 veces la presión nominal).', ref: `${IPV}, art. 3; ${SALTA}, art. 5.1.13` });
export const DRAIN_TEST = Object.freeze({ column: 2, minutes: 60, text: 'Desagües cloacales y pluviales: tapar la salida y llenar hasta 2 m de columna de agua sobre el piso; el nivel no tiene que bajar durante 1 hora como mínimo (IPV Mendoza pide 12 horas). Después, paso de sonda o tapón para comprobar que no hay obstrucciones.', ref: `${SALTA}, art. 6.1.23; ${IPV}, art. 3` });

/* ─────────── Agua caliente eléctrica (regla de práctica) ─────────── */
export const HOT_WATER = Object.freeze({ showerLpm: 8, showerMin: 8, useTemp: 40, storeTemp: 60, coldTemp: 10, kwhPerLK: 1 / 860,
  practice: 'Regla de práctica: ducha de 8 l/min durante 8 minutos a 40 °C; agua fría de la red a 10 °C (en la Patagonia, en invierno, puede bajar más). Cambialos si el cliente usa otra cosa.',
  legionella: 'Guardar el agua a 60 °C o más evita la legionela (recomendación de la OMS, «Legionella and the prevention of legionellosis», 2007).' });
