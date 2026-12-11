// Cambios 155–157 (v0.6.31): datos del oficio Construcción, con su respaldo.
// Regla de SIGESTEC: cada valor dice de dónde sale. Lo que no tiene norma se marca como «regla de práctica»
// y el técnico lo puede cambiar. La app computa materiales y verifica requisitos de materiales; NO dimensiona
// estructuras (bases, losas, vigas, columnas, encadenados): eso lo define y firma el profesional matriculado.

export const NOT_STRUCTURAL = 'SIGESTEC computa y presupuesta lo que define el proyecto. No calcula estructuras ni reemplaza los planos, el cálculo estructural ni la dirección técnica, que firma el profesional matriculado.';
export const PRACTICE = 'Regla de práctica';   // etiqueta fija para lo que no sale de una norma

/* ─── Reglamentos vigentes (verificados el 11/12/2026) ─── */
export const REGULATIONS = Object.freeze([
  ['CIRSOC 200-2024', 'Tecnología del hormigón', 'Vigente desde el 22/1/2026 (Res. SOP 11/2026, BO 21/1/2026)'],
  ['CIRSOC 201-2025', 'Estructuras de hormigón', 'Vigente desde el 22/1/2026 (Res. SOP 11/2026)'],
  ['CIRSOC 101-2025 y 102-2025', 'Cargas y sobrecargas; viento', 'Vigentes desde el 22/1/2026 (Res. SOP 11/2026)'],
  ['CIRSOC 501-E-2023', 'Mampostería de bajo compromiso estructural (hasta 10 m o 3 pisos)', 'Vigente (Res. MOP 302/2023, BO 6/10/2023). Solo zona sísmica 0, viento básico ≤ 55 m/s y nieve ≤ 0,90 kN/m²'],
  ['INPRES-CIRSOC 103', 'Construcciones sismorresistentes (Parte I general; Parte III mampostería)', 'Vigente, edición 2018 (Res. 30/2019 y 112/2023)'],
  ['CIRSOC 104', 'Nieve y hielo', 'Vigente, edición 2005'],
  ['CIRSOC 601-2016', 'Estructuras de madera', 'Vigente (Res. 22/2016)'],
  ['IRAM 11601, 11603, 11605 y 11625', 'Aislamiento térmico: propiedades de materiales, zonas bioambientales, transmitancias máximas y condensación', 'Normas IRAM'],
  ['Ley 19.587 y Decreto 911/96', 'Higiene y seguridad en la construcción', 'Vigentes'],
  ['Código Civil y Comercial, arts. 1251 a 1279', 'Contrato de obra: presupuesto, modificaciones, recepción y responsabilidad', 'Vigente']
].map(([code, scope, status]) => Object.freeze({ code, scope, status })));

/* ─── Mampostería (CIRSOC 501-E-2023) ─── */
// Juntas: 10 a 15 mm, horizontales y verticales (art. 10.1.2).
export const JOINT = Object.freeze({ min: 10, max: 15, def: 12, ref: 'CIRSOC 501-E-2023, art. 10.1.2' });
// Morteros de asiento, en volumen (cemento : cal : arena). Tabla 5.2 «según la práctica actual».
export const MORTARS = Object.freeze([
  { id: 'E', label: 'E · resistencia elevada, cementicio puro (1 : 0 : 3)', parts: { cement: 1, lime: 0, sand: 3 } },
  { id: 'E2', label: 'E · resistencia elevada (1 : ¼ : 3)', parts: { cement: 1, lime: 0.25, sand: 3 } },
  { id: 'I', label: 'I · resistencia intermedia (1 : ½ : 4)', parts: { cement: 1, lime: 0.5, sand: 4 } },
  { id: 'N5', label: 'N · resistencia normal (1 : 1 : 5)', parts: { cement: 1, lime: 1, sand: 5 } },
  { id: 'N6', label: 'N · resistencia normal (1 : 1 : 6)', parts: { cement: 1, lime: 1, sand: 6 } }
].map(m => Object.freeze({ ...m, ref: 'CIRSOC 501-E-2023, tabla 5.2' })));
export const MORTAR_NOTE = 'Con armadura en la junta van solo morteros cementicios sin cal (CIRSOC 501-E-2023, art. 5.2.1).';
// Mampuestos. Medidas en mm (largo × alto × ancho). Las del ladrillo común varían mucho por zona: cargá las del corralón.
export const UNITS = Object.freeze([
  { id: 'common', label: 'Ladrillo común (macizo)', L: 260, H: 55, W: 125, hollow: false, standard: 'IRAM 12566-1', note: 'Medida típica; varía según el horno. Ancho mínimo 110 mm si es portante (CIRSOC 501-E, art. 5.1.1.1).' },
  { id: 'hollow8', label: 'Ladrillo cerámico hueco 8 × 18 × 33', L: 330, H: 180, W: 80, hollow: true, standard: '', note: 'No portante.' },
  { id: 'hollow12', label: 'Ladrillo cerámico hueco 12 × 18 × 33', L: 330, H: 180, W: 120, hollow: true, standard: '', note: 'No portante.' },
  { id: 'hollow18', label: 'Ladrillo cerámico hueco 18 × 18 × 33', L: 330, H: 180, W: 180, hollow: true, standard: '', note: 'No portante.' },
  { id: 'bearing12', label: 'Bloque cerámico portante 12 × 19 × 33', L: 330, H: 190, W: 120, hollow: true, standard: 'IRAM 12566-2', note: 'Ancho mínimo 120 mm (CIRSOC 501-E, art. 5.1.1.2).' },
  { id: 'bearing18', label: 'Bloque cerámico portante 18 × 19 × 33', L: 330, H: 190, W: 180, hollow: true, standard: 'IRAM 12566-2', note: '' },
  { id: 'concrete13', label: 'Bloque de hormigón 13 × 20 × 40', L: 390, H: 190, W: 130, hollow: true, standard: '', note: 'Medida real de fábrica (la nominal incluye la junta).' },
  { id: 'concrete20', label: 'Bloque de hormigón 20 × 20 × 40', L: 390, H: 190, W: 190, hollow: true, standard: '', note: 'Medida real de fábrica (la nominal incluye la junta).' }
].map(u => Object.freeze(u)));
// Tabla 7.1 del 501-E: espesor del muro → altura máxima de planta y distancia máxima entre soportes verticales. Solo aviso.
export const WALL_LIMITS = Object.freeze([
  { from: 110, to: 169, height: 2.8, span: 4.0, note: '3,0 m en el piso superior o en edificios de 2 o 3 pisos' },
  { from: 170, to: 240, height: 3.0, span: 4.5, note: '' },
  { from: 241, to: 300, height: 3.5, span: 6.0, note: '' }
]);
export const WALL_LIMITS_REF = 'CIRSOC 501-E-2023, tabla 7.1 (válida solo en zona sísmica 0)';

/* ─── Hormigón (CIRSOC 201-2025 y CIRSOC 200-2024) ─── */
// Tabla 19.3.5: hormigón mínimo y relación agua/cemento máxima según la clase de exposición.
export const EXPOSURE = Object.freeze([
  { id: 'A1', label: 'A1 · interior, ambiente seco o protegido', minClass: 'H-20', wc: 0.60 },
  { id: 'A2', label: 'A2 · exterior o ambiente húmedo, clima templado o frío, sin congelamiento', minClass: 'H-20', wc: 0.60 },
  { id: 'A3', label: 'A3 · exterior o ambiente húmedo, clima cálido', minClass: 'H-25', wc: 0.50 },
  { id: 'C1', label: 'C1 · congelamiento y deshielo, sin sales descongelantes (heladas)', minClass: 'H-30', wc: 0.45, air: true },
  { id: 'C2', label: 'C2 · congelamiento y deshielo con sales descongelantes', minClass: 'H-35', wc: 0.40, air: true },
  { id: 'M1', label: 'M1 · ambiente marino, a más de 1 km de la costa', minClass: 'H-30', wc: 0.50 },
  { id: 'Q1', label: 'Q1 · ataque químico moderado (sulfatos en suelo o agua)', minClass: 'H-30', wc: 0.50 }
].map(e => Object.freeze({ ...e, ref: 'CIRSOC 201-2025, tablas 19.3.1 a 19.3.5' })));
export const EXPOSURE_NOTE = 'Descripción resumida: la definición completa de cada clase está en las tablas 19.3.1 a 19.3.4 de la CIRSOC 201-2025. La clase la fija el proyecto.';
export const AIR_REF = 'Aire intencionalmente incorporado para las clases C1 y C2: CIRSOC 200-2024, tabla 4.3.';
// Tabla 20.5.1.3.1: recubrimiento mínimo en mm (con control de ejecución / sin control).
export const COVERS = Object.freeze([
  ['footing', 'Base de fundación sobre hormigón de limpieza', 55, 60],
  ['soil16', 'Contra el suelo o a la intemperie, barras hasta 16 mm', 35, 40],
  ['soil20', 'Contra el suelo o a la intemperie, barras de más de 16 mm', 40, 45],
  ['slab', 'Losas, tabiques y nervaduras interiores', 25, 30],
  ['beam', 'Vigas y columnas interiores, armadura principal', 35, 40],
  ['stirrup', 'Vigas y columnas interiores, estribos', 25, 30]
].map(([id, label, ctrl, noCtrl]) => Object.freeze({ id, label, ctrl, noCtrl })));
export const COVERS_REF = 'CIRSOC 201-2025, tabla 20.5.1.3.1, y CIRSOC 200-2024, art. 2.2.13.2';
export const CONCRETE_CLASSES = Object.freeze(['H-8', 'H-13', 'H-17', 'H-20', 'H-25', 'H-30', 'H-35']);
// Hormigones no estructurales hechos en obra: dosificación en volumen (regla de práctica, editable).
export const PLAIN_MIXES = Object.freeze([
  { id: 'rubble', label: 'Contrapiso de cascotes (¼ : 1 : 4 : 8)', parts: { cement: 0.25, lime: 1, sand: 4, rubble: 8 } },
  { id: 'lean', label: 'Hormigón pobre, contrapiso o limpieza (1 : 3 : 5)', parts: { cement: 1, sand: 3, gravel: 5 } },
  { id: 'sidewalk', label: 'Vereda o piso de hormigón no estructural (1 : 2 : 3)', parts: { cement: 1, sand: 2, gravel: 3 } }
].map(m => Object.freeze({ ...m, ref: PRACTICE })));
// Revoques y carpetas, en volumen (regla de práctica, editable). Espesores en cm.
export const RENDERS = Object.freeze([
  { id: 'scratch', label: 'Azotado hidrófugo (1 : 3 con hidrófugo)', parts: { cement: 1, sand: 3 }, thick: 0.5, waterproof: true },
  { id: 'coarse', label: 'Revoque grueso a la cal (¼ : 1 : 4)', parts: { cement: 0.25, lime: 1, sand: 4 }, thick: 1.5 },
  { id: 'fine', label: 'Revoque fino a la cal (⅛ : 1 : 3)', parts: { cement: 0.125, lime: 1, sand: 3 }, thick: 0.5 },
  { id: 'screed', label: 'Carpeta cementicia (1 : 3)', parts: { cement: 1, sand: 3 }, thick: 2 }
].map(m => Object.freeze({ ...m, ref: PRACTICE })));
// Conversión de volumen de mezcla a materiales sueltos (regla de práctica, editable).
export const MIX_DEFAULTS = Object.freeze({
  dryFactorMortar: 1.30,  // volumen de materiales secos sueltos por m³ de mortero
  dryFactorConcrete: 1.50, // ídem para hormigón
  cementDensity: 1400,     // kg/m³ aparente del cemento suelto
  limeDensity: 550,        // kg/m³ aparente de la cal hidratada en polvo
  cementBag: 50, limeBag: 25,
  hydrophobicPerBag: 1     // litros de hidrófugo por bolsa de cemento del azotado (dato del envase; editable)
});

/* ─── Acero (IRAM-IAS U500-528) ─── */
export const STEEL_DENSITY = 7850;   // kg/m³
export const BAR_DIAMETERS = Object.freeze([6, 8, 10, 12, 16, 20, 25]);
export const BAR_LENGTH = 12;        // m, largo comercial
export const STEEL_REF = 'Masa nominal = π·d²/4 × 7.850 kg/m³ (IRAM-IAS U500-528, barras ADN 420)';

/* ─── Aislación térmica (IRAM 11601:2002 y 11605) ─── */
// Resistencias superficiales, m²·K/W (IRAM 11601, tabla 2).
export const SURFACE_R = Object.freeze({
  wall: { rsi: 0.13, rse: 0.04, label: 'Muro (flujo horizontal)' },
  roof: { rsi: 0.10, rse: 0.04, label: 'Techo en invierno (flujo ascendente)' }
});
// Conductividad λ en W/(m·K), IRAM 11601:2002, tabla A.1 (con su densidad).
export const MATERIALS_LAMBDA = Object.freeze([
  ['concrete2400', 'Hormigón normal (2.400 kg/m³)', 1.63], ['concrete2200', 'Hormigón normal (2.200 kg/m³)', 1.40], ['concrete2000', 'Hormigón normal (2.000 kg/m³)', 1.16],
  ['brick1600', 'Ladrillo macizo común (1.600 kg/m³)', 0.81], ['brick1800', 'Ladrillo macizo común (1.800 kg/m³)', 0.91],
  ['mortar13', 'Mortero de cemento y arena 1 : 3 (1.900 kg/m³)', 0.89], ['renderExt', 'Revoque exterior (1.800 a 2.000 kg/m³)', 1.16], ['renderInt', 'Revoque interior (1.900 kg/m³)', 0.93],
  ['limeGypsum', 'Mortero de cal y yeso (1.400 kg/m³)', 0.70], ['crushedBrick', 'Hormigón de ladrillo triturado (1.600 kg/m³)', 0.76],
  ['eps15', 'Poliestireno expandido (15 kg/m³)', 0.037], ['eps20', 'Poliestireno expandido (20 kg/m³)', 0.035], ['eps25', 'Poliestireno expandido (25 kg/m³)', 0.033], ['eps30', 'Poliestireno expandido (30 kg/m³)', 0.032],
  ['glass10', 'Lana de vidrio (8 a 10 kg/m³)', 0.045], ['glass14', 'Lana de vidrio (11 a 14 kg/m³)', 0.043], ['glass18', 'Lana de vidrio (15 a 18 kg/m³)', 0.040], ['glass30', 'Lana de vidrio (19 a 30 kg/m³)', 0.037],
  ['pine', 'Madera de pino, perpendicular a las fibras (400 a 600 kg/m³)', 0.13], ['gypsum800', 'Placa de yeso (800 kg/m³)', 0.37],
  ['tile', 'Teja cerámica', 0.76], ['asphalt', 'Membrana asfáltica (2.000 kg/m³)', 0.70], ['steel', 'Chapa de acero', 58]
].map(([id, label, lambda]) => Object.freeze({ id, label, lambda })));
export const LAMBDA_REF = 'IRAM 11601:2002 (con la modificación 1:2004), tabla A.1. Para bloques huecos la norma da la resistencia del muro entero (tablas A.2 y A.3): cargala como capa con R conocida, o usá el dato del fabricante.';
// Cámara de aire no ventilada, superficies comunes (alta emitancia), m²·K/W (IRAM 11601, tabla 3).
export const AIR_GAP = Object.freeze([[5, 0.11, 0.11], [10, 0.14, 0.13], [20, 0.16, 0.14], [50, 0.17, 0.14]].map(([mm, wall, roof]) => Object.freeze({ mm, wall, roof })));
// K máximo admisible en invierno (W/m²·K) según la temperatura exterior de diseño (IRAM 11605). Filas de 0 a −15 °C.
export const K_MAX_WINTER = Object.freeze([
  [0, 0.38, 1.00, 1.85, 0.32, 0.83, 1.00], [-1, 0.36, 0.99, 1.75, 0.31, 0.80, 1.00], [-2, 0.35, 0.95, 1.67, 0.30, 0.77, 1.00], [-3, 0.33, 0.91, 1.59, 0.29, 0.74, 1.00],
  [-4, 0.32, 0.87, 1.52, 0.28, 0.72, 1.00], [-5, 0.31, 0.83, 1.45, 0.27, 0.69, 1.00], [-6, 0.30, 0.80, 1.39, 0.26, 0.67, 1.00], [-7, 0.29, 0.77, 1.33, 0.25, 0.65, 1.00],
  [-8, 0.28, 0.74, 1.28, 0.24, 0.63, 1.00], [-9, 0.27, 0.72, 1.23, 0.23, 0.61, 1.00], [-10, 0.26, 0.69, 1.19, 0.23, 0.60, 1.00], [-11, 0.25, 0.67, 1.15, 0.22, 0.58, 1.00],
  [-12, 0.25, 0.65, 1.11, 0.21, 0.56, 1.00], [-13, 0.24, 0.63, 1.08, 0.21, 0.55, 1.00], [-14, 0.23, 0.61, 1.04, 0.20, 0.53, 1.00], [-15, 0.23, 0.60, 1.01, 0.20, 0.52, 1.00]
].map(([ted, wA, wB, wC, rA, rB, rC]) => Object.freeze({ ted, wall: { A: wA, B: wB, C: wC }, roof: { A: rA, B: rB, C: rC } })));
export const K_MAX_REF = 'IRAM 11605, condición de invierno: nivel A recomendado, B medio, C mínimo. La temperatura exterior de diseño de la localidad sale de la IRAM 11603.';

/* ─── Madera, chapa y placas (unidades comerciales y datos de fabricante) ─── */
export const FOOT_M = 0.3048;   // 1 pie = 0,3048 m (exacto)
export const BOARD_FOOT_NOTE = 'Pie cuadrado de madera = ancho (pulgadas) × espesor (pulgadas) × largo (pies) ÷ 12.';
export const DRYWALL_DEFAULTS = Object.freeze({ board: [1.2, 2.4], studSpacing: 0.40, profileLength: 2.6, waste: 10, ref: 'Manual técnico del fabricante del sistema de placas de yeso (valores editables)' });
export const SHEET_DEFAULTS = Object.freeze({ usefulWidth: 1.0, overlap: 0.20, waste: 5, ref: 'Ancho útil, solape y pendiente mínima: manual del fabricante de la chapa (valores editables)' });

/* ─── Movimiento de suelo ─── */
export const SWELL_DEFAULT = 25;   // % de esponjamiento (regla de práctica, editable)

/* ─── Rubros del presupuesto de obra (orden de obra, como el listado del CECCDU UTN) ─── */
export const RUBROS = Object.freeze([
  ['prelim', 'Trabajos preliminares'], ['demol', 'Demoliciones'], ['earth', 'Movimiento de suelo'], ['found', 'Fundaciones'], ['struct', 'Estructura de hormigón'],
  ['masonry', 'Mampostería'], ['insul', 'Aislaciones'], ['roof', 'Cubiertas'], ['subfloor', 'Contrapisos'], ['screed', 'Carpetas'], ['render', 'Revoques'],
  ['cladding', 'Revestimientos'], ['floors', 'Pisos'], ['skirting', 'Zócalos'], ['joinery', 'Carpinterías'], ['paint', 'Pintura'], ['ceiling', 'Cielorrasos'],
  ['drywall', 'Construcción en seco'], ['install', 'Instalaciones'], ['cleaning', 'Limpieza y ayuda de gremios'], ['other', 'Otros']
].map(([id, label]) => Object.freeze({ id, label })));
export const rubroLabel = id => RUBROS.find(r => r.id === id)?.label || 'Otros';

/* ─── Datos de la obra ─── */
export const WORK_TYPES = Object.freeze(['Obra nueva', 'Ampliación', 'Refacción', 'Reparación', 'Terminaciones']);
export const SYSTEMS = Object.freeze(['Mampostería tradicional', 'Hormigón armado', 'Madera', 'Construcción en seco (placas, steel frame)', 'Mixto']);
export const SEISMIC_ZONES = Object.freeze(['', '0', '1', '2', '3', '4']);
export function seismicNote(zone) {
  if (zone === '') return 'Cargá la zona sísmica de la localidad (tabla del INPRES-CIRSOC 103, Parte I).';
  if (zone === '0') return 'Zona sísmica 0: para mampostería de bajo compromiso estructural rige el CIRSOC 501-E-2023 (si además el viento básico es de 55 m/s o menos y la nieve de 0,90 kN/m² o menos).';
  return `Zona sísmica ${zone}: el CIRSOC 501-E-2023 no se aplica. La mampostería se rige por el INPRES-CIRSOC 103, Parte III, y la define el profesional.`;
}
