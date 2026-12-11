// Cambio 161 (v0.6.31): catálogo de mano de obra y biblioteca de materiales de Construcción. Solo datos.
// Mano de obra: «Costo rubro por rubro» del CECCDU, UTN Facultad Regional Venado Tuerto, mayo 2026 (188.ª actualización):
// columna de mano de obra, valores promedio de Venado Tuerto, sin IVA, sin gastos generales ni beneficio, calculada
// «por rendimientos normales pagados por jornal». Es la única lista pública, mensual y por ítem que separa la mano de obra.
// Se toma como zona A de la UOCRA; en cada provincia se aplica el factor de su zona (Cambio 153). No es una tarifa oficial.
import { UNITS, BAR_DIAMETERS, CONCRETE_CLASSES } from './construction-norms.js';
import { MAT, barName, readyMixName } from './construction-calc.js';

export const CONSTRUCTION_SOURCES = Object.freeze({
  utn: { name: 'CECCDU UTN Venado Tuerto', date: 'Mayo 2026', ipcBase: '2026-05', note: 'Mano de obra por ítem, sin IVA, sin gastos generales ni beneficio.' },
  uocra: { name: 'Escala salarial UOCRA (CCT 76/75), zona A', date: 'Diciembre 2026', ipcBase: '2026-12', note: 'Jornal básico de convenio de 8 horas, sin cargas sociales ni ganancia del contratista.' }
});

// [id, rubro (categoría), tarea, unidad, {fuente: valor}, nota]
const LABOR = [
  ['con-0101', 'Trabajos preliminares', 'Limpieza y nivelación del terreno', 'm²', { utn: 4378.08 }],
  ['con-0102', 'Trabajos preliminares', 'Obrador, depósito y sanitarios', 'm²', { utn: 36323.89 }],
  ['con-0201', 'Trabajos preliminares', 'Cerco de obra', 'metro', { utn: 57056.30 }],
  ['con-0203', 'Trabajos preliminares', 'Replanteo', 'm²', { utn: 3774.26 }],
  ['con-0302', 'Demoliciones', 'Demolición de revoques', 'm²', { utn: 8175.97 }],
  ['con-0303', 'Demoliciones', 'Demolición de revestimientos', 'm²', { utn: 9174.46 }],
  ['con-0305', 'Demoliciones', 'Demolición de pisos con retiro de escombros', 'm²', { utn: 9659.24 }],
  ['con-0306', 'Demoliciones', 'Demolición de estructuras de hormigón', 'm³', { utn: 286025.07 }],
  ['con-0307', 'Demoliciones', 'Demolición de mampostería', 'm³', { utn: 59122.12 }],
  ['con-0308', 'Demoliciones', 'Demolición de contrapisos con retiro de escombros', 'm²', { utn: 21615.73 }],
  ['con-0401', 'Movimiento de suelo', 'Acarreo, carga y retiro de tierra', 'm³', { utn: 8673.86 }],
  ['con-0402', 'Movimiento de suelo', 'Desmonte del terreno (hasta 20 a 30 cm)', 'm³', { utn: 8935.71 }],
  ['con-0403', 'Movimiento de suelo', 'Excavación de cimientos', 'm³', { utn: 42595.40 }],
  ['con-0404', 'Movimiento de suelo', 'Excavación de bases', 'm³', { utn: 57810.83 }],
  ['con-0405', 'Movimiento de suelo', 'Excavación de vigas de fundación (zanjas)', 'm³', { utn: 57884.98 }],
  ['con-0501', 'Fundaciones', 'Cimiento zapata para muros de mampostería (cuantía 30 kg/m³)', 'm³', { utn: 106997.65 }],
  ['con-0502', 'Fundaciones', 'Llenado de cimientos 0,30 × 0,45', 'm³', { utn: 89001.83 }],
  ['con-0603', 'Fundaciones', 'Bases centradas de hormigón armado', 'm³', { utn: 136184.91 }],
  ['con-1701', 'Fundaciones', 'Platea de hormigón armado de 10 cm', 'm³', { utn: 211200.82 }],
  ['con-0601', 'Estructura de hormigón', 'Losa maciza de hormigón armado', 'm³', { utn: 690128.36 }],
  ['con-0604', 'Estructura de hormigón', 'Vigas de hormigón elaborado', 'm³', { utn: 736249.40 }],
  ['con-0605', 'Estructura de hormigón', 'Columnas de hormigón elaborado', 'm³', { utn: 500776.16 }],
  ['con-0606', 'Estructura de hormigón', 'Losa de viguetas y ladrillos cerámicos con capa de compresión', 'm²', { utn: 21750.81 }],
  ['con-1601', 'Estructura de hormigón', 'Encadenado 15 × 15 con 4 Ø8', 'metro', { utn: 7200.90 }],
  ['con-1602', 'Estructura de hormigón', 'Encadenado 20 × 20 con 4 Ø8', 'metro', { utn: 11051.15 }],
  ['con-1603', 'Estructura de hormigón', 'Encadenado 30 × 30 con 6 Ø8', 'metro', { utn: 14901.40 }],
  ['con-0703', 'Mampostería', 'Mampostería de ladrillo común en elevación, 15 cm', 'm³', { utn: 156651.81 }, 'La fuente cotiza por m³ de muro: 1 m² de muro de 15 cm son 0,15 m³.'],
  ['con-0704', 'Mampostería', 'Mampostería de ladrillo común a la vista, 15 cm', 'm³', { utn: 172669.37 }, 'Por m³ de muro.'],
  ['con-0705', 'Mampostería', 'Mampostería de ladrillo común en elevación, 30 cm', 'm³', { utn: 156142.60 }, 'Por m³ de muro.'],
  ['con-0707', 'Mampostería', 'Mampostería de ladrillo cerámico hueco 8 × 18 × 33', 'm²', { utn: 22228.44 }],
  ['con-0708', 'Mampostería', 'Mampostería de ladrillo cerámico hueco 12 × 18 × 33', 'm²', { utn: 22343.21 }],
  ['con-0706', 'Mampostería', 'Mampostería de ladrillo cerámico hueco 18 × 18 × 33', 'm²', { utn: 22572.76 }],
  ['con-0709', 'Mampostería', 'Mampostería de bloque cerámico portante 12 × 19 × 33', 'm²', { utn: 24633.33 }],
  ['con-0710', 'Mampostería', 'Mampostería de bloque cerámico portante 18 × 19 × 33', 'm²', { utn: 24977.65 }],
  ['con-0712', 'Mampostería', 'Mampostería de bloque de hormigón 13 × 20 × 40', 'm²', { utn: 25271.17 }],
  ['con-0711', 'Mampostería', 'Mampostería de bloque de hormigón 20 × 20 × 40', 'm²', { utn: 25410.56 }],
  ['con-0714', 'Mampostería', 'Mampostería de cimientos, 15 a 30 cm', 'm³', { utn: 156142.60 }],
  ['con-0702', 'Carpinterías', 'Colocación de carpinterías', 'm²', { utn: 28519.60 }],
  ['con-0701', 'Carpinterías', 'Colocación de barandas', 'metro', { utn: 24754.15 }],
  ['con-0801', 'Aislaciones', 'Film de polietileno bajo plateas o contrapisos', 'm²', { utn: 2566.83 }],
  ['con-0802', 'Aislaciones', 'Capa aisladora horizontal doble', 'm²', { utn: 10120.95 }],
  ['con-0804', 'Aislaciones', 'Aislación completa sobre losa plana', 'm²', { utn: 82684.89 }],
  ['con-0805', 'Aislaciones', 'Aislación vertical sobre muros', 'm²', { utn: 9442.85 }],
  ['con-0901', 'Cubiertas', 'Cubierta de teja colonial sobre madera', 'm²', { utn: 58127.23 }],
  ['con-0902', 'Cubiertas', 'Cubierta de teja francesa con aislación y madera cepillada', 'm²', { utn: 70994.66 }],
  ['con-0903', 'Cubiertas', 'Cubierta de madera a la vista y chapa', 'm²', { utn: 35971.04 }],
  ['con-1001', 'Contrapisos', 'Contrapiso de cascotes sobre terreno natural, 10 cm', 'm²', { utn: 14264.67 }],
  ['con-1002', 'Contrapisos', 'Contrapiso de hormigón pobre armado sobre terreno, 15 cm', 'm²', { utn: 18281.89 }],
  ['con-1003', 'Contrapisos', 'Contrapiso de hormigón de cascotes sobre losa, 7 cm', 'm²', { utn: 11206.08 }],
  ['con-1004', 'Contrapisos', 'Contrapiso de hormigón elaborado, 7 cm', 'm²', { utn: 9404.00 }],
  ['con-1101', 'Carpetas', 'Carpeta bajo piso, 2 cm', 'm²', { utn: 12300.11 }],
  ['con-1102', 'Carpetas', 'Carpeta bajo piso, 2,5 cm', 'm²', { utn: 15270.06 }],
  ['con-1201', 'Revoques', 'Revoque fino a la cal', 'm²', { utn: 10635.11 }],
  ['con-1203', 'Revoques', 'Revoque interior a la cal (grueso)', 'm²', { utn: 14729.37 }],
  ['con-1204', 'Revoques', 'Revoque bajo revestimiento', 'm²', { utn: 16807.75 }],
  ['con-1205', 'Revoques', 'Revoque grueso exterior a la cal', 'm²', { utn: 15647.66 }],
  ['con-1206', 'Revoques', 'Revoque impermeable exterior', 'm²', { utn: 18519.62 }],
  ['con-1207', 'Revoques', 'Revoque grueso y fino a la cal al fieltro', 'm²', { utn: 25648.25 }],
  ['con-1208', 'Revoques', 'Azotado impermeable con hidrófugo', 'm²', { utn: 5691.33 }],
  ['con-1202', 'Revoques', 'Material de frente', 'm²', { utn: 21818.07 }],
  ['con-1302', 'Revestimientos', 'Revestimiento cerámico en paredes', 'm²', { utn: 39449.91 }],
  ['con-1402', 'Pisos', 'Piso cerámico', 'm²', { utn: 19828.78 }],
  ['con-1401', 'Pisos', 'Piso de porcelanato', 'm²', { utn: 28424.64 }],
  ['con-1403', 'Pisos', 'Piso de mosaico granítico (colocación a la cal)', 'm²', { utn: 22626.26 }],
  ['con-1404', 'Pisos', 'Piso de cemento alisado', 'm²', { utn: 18866.70 }],
  ['con-1405', 'Pisos', 'Vereda de baldosa calcárea', 'm²', { utn: 22306.16 }],
  ['con-1501', 'Zócalos', 'Zócalo cerámico, de porcelanato o granítico', 'metro', { utn: 7544.97 }],
  ['con-1502', 'Zócalos', 'Zócalo de cemento alisado', 'metro', { utn: 9319.39 }],
  ['con-2301', 'Pintura', 'Pintura látex en muros', 'm²', { utn: 5967.43 }],
  ['con-2302', 'Pintura', 'Esmalte sintético sobre carpinterías de madera', 'm²', { utn: 22568.30 }],
  ['con-2303', 'Pintura', 'Esmalte sintético sobre carpinterías metálicas', 'm²', { utn: 12178.14 }],
  ['con-2304', 'Pintura', 'Pintura fibrada sobre losa', 'm²', { utn: 8682.40 }],
  ['con-2305', 'Pintura', 'Siliconado de ladrillo visto', 'm²', { utn: 7931.51 }],
  ['con-3201', 'Cielorrasos', 'Cielorraso de placa de yeso con junta tomada', 'm²', { utn: 10336.19 }],
  ['con-3202', 'Cielorrasos', 'Cielorraso desmontable', 'm²', { utn: 7786.60 }],
  ['con-3301', 'Construcción en seco', 'Tabique de placa de yeso simple con lana de vidrio', 'm²', { utn: 15504.29 }],
  ['con-3302', 'Construcción en seco', 'Tabique de placa de yeso doble con lana de vidrio', 'm²', { utn: 20672.39 }],
  ['con-3101', 'Limpieza y ayuda de gremios', 'Limpieza periódica de obra', 'mes', { utn: 237615.73 }],
  ['con-3102', 'Limpieza y ayuda de gremios', 'Limpieza final', 'm²', { utn: 3984.43 }],
  ['con-3103', 'Limpieza y ayuda de gremios', 'Ayuda de gremios', 'm²', { utn: 8699.68 }],
  ['con-j01', 'Jornales de convenio', 'Jornal de oficial especializado (8 h)', 'jornal', { uocra: 7828 * 8 }, 'Jornal básico de convenio, sin cargas sociales ni ganancia del contratista.'],
  ['con-j02', 'Jornales de convenio', 'Jornal de oficial (8 h)', 'jornal', { uocra: 6697 * 8 }, 'Jornal básico de convenio, sin cargas sociales ni ganancia del contratista.'],
  ['con-j03', 'Jornales de convenio', 'Jornal de medio oficial (8 h)', 'jornal', { uocra: 6188 * 8 }, 'Jornal básico de convenio, sin cargas sociales ni ganancia del contratista.'],
  ['con-j04', 'Jornales de convenio', 'Jornal de ayudante (8 h)', 'jornal', { uocra: 5696 * 8 }, 'Jornal básico de convenio, sin cargas sociales ni ganancia del contratista.']
];
export const CONSTRUCTION_LABOR = Object.freeze(LABOR.map(([id, category, name, unit, tradePrices, note]) =>
  Object.freeze({ id, tradeId: 'construction', tradeCatalog: true, category, name, unit, tradePrices, note: note || '' })));
export const CONSTRUCTION_SOURCES_NOTE = 'Fuente: «Costo rubro por rubro» del CECCDU de la UTN Facultad Regional Venado Tuerto, mayo 2026, solo la columna de mano de obra (sin materiales, IVA, gastos generales ni beneficio). Jornales: escala salarial UOCRA, diciembre 2026, zona A. Son valores de zona A: en cada provincia se aplica el factor de su zona según la escala salarial de la UOCRA. No constituyen una tarifa oficial. Las tareas sin referencia quedan para que cargues tu precio.';

/** Tarea del catálogo que corresponde a cada resultado de las herramientas (para sugerir la mano de obra). */
export const LABOR_FOR = Object.freeze({
  'masonry:common:stretcher': 'con-0703', 'masonry:common:header': 'con-0705', 'masonry:hollow8': 'con-0707', 'masonry:hollow12': 'con-0708', 'masonry:hollow18': 'con-0706',
  'masonry:bearing12': 'con-0709', 'masonry:bearing18': 'con-0710', 'masonry:concrete13': 'con-0712', 'masonry:concrete20': 'con-0711',
  'render:scratch': 'con-1208', 'render:coarse': 'con-1203', 'render:coarseExt': 'con-1205', 'render:fine': 'con-1201', 'render:screed': 'con-1101',
  'subfloor:rubble': 'con-1001', 'subfloor:lean': 'con-1002', 'subfloor:sidewalk': 'con-1404',
  'tiles:floor': 'con-1402', 'tiles:wall': 'con-1302', 'paint': 'con-2301', 'roof:sheet': 'con-0903', 'skirting': 'con-1501',
  'drywall:1': 'con-3301', 'drywall:2': 'con-3302', 'drywall:ceiling': 'con-3201',
  'excavation:footing': 'con-0403', 'excavation:base': 'con-0404', 'excavation:beam': 'con-0405',
  'concrete:slab': 'con-0601', 'concrete:beam': 'con-0604', 'concrete:column': 'con-0605', 'concrete:base': 'con-0603', 'concrete:raft': 'con-1701', 'concrete:footing': 'con-0502'
});

// Biblioteca de materiales de obra (sin herramientas ni insumos del técnico). Los nombres de los que calculan las
// herramientas coinciden con los de construction-calc.js, así el presupuesto toma el precio que cargues acá.
const M = (category, unit, name, standard = '') => ({ category, unit, name, standard });
export const CONSTRUCTION_MATERIAL_LIBRARY = Object.freeze([
  M('Aglomerantes', MAT.cement.unit, MAT.cement.name, 'IRAM 50000'), M('Aglomerantes', 'bolsa', 'Cemento portland (bolsa de 25 kg)', 'IRAM 50000'),
  M('Aglomerantes', MAT.lime.unit, MAT.lime.name), M('Aglomerantes', 'bolsa', 'Cal hidráulica (bolsa de 25 kg)'), M('Aglomerantes', 'bolsa', 'Cemento de albañilería (bolsa de 40 kg)'),
  M('Aglomerantes', MAT.waterproof.unit, MAT.waterproof.name), M('Aglomerantes', 'bolsa', 'Yeso (bolsa de 25 kg)'),
  M('Áridos', MAT.sand.unit, MAT.sand.name), M('Áridos', MAT.fineSand.unit, MAT.fineSand.name), M('Áridos', MAT.gravel.unit, MAT.gravel.name),
  M('Áridos', 'm³', 'Canto rodado'), M('Áridos', 'm³', 'Ripio'), M('Áridos', MAT.rubble.unit, MAT.rubble.name), M('Áridos', 'm³', 'Tosca o suelo seleccionado'),
  ...UNITS.map(u => M('Mampuestos', 'unidad', u.label, u.standard)),
  ...CONCRETE_CLASSES.filter(c => !['H-8', 'H-13'].includes(c)).map(c => M('Hormigón', 'm³', readyMixName(c))),
  M('Hormigón', 'm³', 'Hormigón elaborado H-30 con aire incorporado'),
  ...BAR_DIAMETERS.filter(d => d <= 16).map(d => M('Acero', 'barra', barName(d), 'IRAM-IAS U500-528')),
  M('Acero', 'barra', 'Barra de acero liso Ø4,2 mm para estribos (12 m)'), M('Acero', 'unidad', 'Malla electrosoldada 2,4 × 6 m', 'IRAM-IAS U500-06'),
  M('Acero', 'kg', 'Alambre de atar recocido N.º 16'), M('Acero', 'kg', 'Clavos de punta París'),
  M('Aislaciones', MAT.film.unit, MAT.film.name), M('Aislaciones', 'rollo', 'Membrana asfáltica con aluminio (rollo de 10 m²)'), M('Aislaciones', 'balde', 'Membrana líquida (balde de 20 kg)'),
  M('Aislaciones', 'm²', 'Poliestireno expandido en placas (20 kg/m³)'), M('Aislaciones', 'rollo', 'Lana de vidrio con foil de aluminio'), M('Aislaciones', 'rollo', 'Barrera de vapor'),
  M('Cubiertas', 'unidad', 'Chapa sinusoidal galvanizada'), M('Cubiertas', 'unidad', 'Chapa trapezoidal prepintada'), M('Cubiertas', 'unidad', 'Teja cerámica'),
  M('Cubiertas', 'unidad', 'Cumbrera de chapa'), M('Cubiertas', 'metro', 'Canaleta de chapa'), M('Cubiertas', 'unidad', 'Tornillo autoperforante con arandela para chapa'),
  M('Madera', 'pie²', 'Tirante de pino'), M('Madera', 'pie²', 'Tabla machimbre de pino'), M('Madera', 'pie²', 'Tabla de encofrado'), M('Madera', 'unidad', 'Placa fenólica para encofrado (1,22 × 2,44 m)'),
  M('Construcción en seco', MAT.board.unit, MAT.board.name), M('Construcción en seco', 'unidad', 'Placa de yeso resistente a la humedad 12,5 mm (1,20 × 2,40 m)'),
  M('Construcción en seco', 'unidad', 'Placa de yeso resistente al fuego 12,5 mm (1,20 × 2,40 m)'), M('Construcción en seco', MAT.stud.unit, MAT.stud.name), M('Construcción en seco', MAT.track.unit, MAT.track.name),
  M('Construcción en seco', 'balde', 'Masilla para juntas de placa de yeso'), M('Construcción en seco', 'rollo', 'Cinta de papel para juntas'), M('Construcción en seco', 'caja', 'Tornillos T2 para placa de yeso'),
  M('Terminaciones', 'm²', 'Cerámico'), M('Terminaciones', 'm²', 'Porcelanato'), M('Terminaciones', MAT.adhesive.unit, MAT.adhesive.name), M('Terminaciones', 'kg', 'Pastina'),
  M('Pintura', 'unidad', 'Pintura látex interior (envase de 20 l)'), M('Pintura', 'unidad', 'Pintura látex exterior (envase de 20 l)'), M('Pintura', 'unidad', 'Fijador sellador (envase de 4 l)'),
  M('Pintura', 'unidad', 'Enduido plástico interior (balde de 4 l)'), M('Pintura', 'unidad', 'Esmalte sintético (envase de 4 l)'), M('Pintura', 'unidad', 'Impermeabilizante para techos (balde de 20 l)')
]);
