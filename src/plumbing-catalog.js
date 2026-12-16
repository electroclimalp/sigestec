// Cambio 168 (v0.6.32): catálogo de mano de obra y biblioteca de materiales de Plomería. Solo datos.
// Mano de obra: la única lista pública, mensual y por escrito que separa la mano de obra de una instalación sanitaria es el
// «Costo rubro por rubro» del CECCDU, UTN Facultad Regional Venado Tuerto, octubre 2026 (193.ª actualización), rubro 26.1:
// instalación sanitaria completa de vivienda (ducha, bidet, lavatorio, inodoro y cocina; agua fría y caliente, cloaca y
// ventilaciones), columna de mano de obra, sin IVA. El CAGP publica solo gas. Más los jornales de convenio de la UOCRA.
// En cada provincia se aplica el factor de su zona UOCRA (Cambio 153). Lo demás queda para «Poner mi precio».
// ipcBase: mes de la lista, para el ajuste por IPC (Cambio 170 de otro hilo).

export const PLUMBING_SOURCES = Object.freeze({
  utnSan: { name: 'CECCDU UTN Venado Tuerto, rubro 26 (instalación sanitaria)', date: 'Octubre 2026', ipcBase: '2026-10', note: 'Mano de obra de la instalación completa de una vivienda, sin IVA, sin gastos generales ni beneficio.' },
  uocraSan: { name: 'Escala salarial UOCRA (CCT 76/75), zona A', date: 'Diciembre 2026', ipcBase: '2026-12', note: 'Jornal básico de convenio de 8 horas, sin cargas sociales ni ganancia del contratista.' }
});
const UTN_261 = 3253625.80;   // rubro 26.1, mano de obra, octubre 2026
const JORNAL = 'Jornal básico de convenio, sin cargas sociales ni ganancia del contratista.';

// [id, categoría, tarea, unidad, {fuente: valor}, nota]
const LABOR = [
  ['plb-01', 'Instalaciones completas', 'Instalación sanitaria completa de vivienda: baño (ducha, bidet, lavatorio, inodoro) y cocina, con agua fría y caliente, cloaca y ventilaciones', 'global', { utnSan: UTN_261 }, 'Rubro 26.1 del «Costo rubro por rubro» de la UTN Venado Tuerto. Sin artefactos ni grifería.'],
  ['plb-02', 'Instalaciones completas', 'Artefacto completo: bocas de agua fría y caliente y desagüe hasta la cañería principal', 'artefacto', { utnSan: Math.round(UTN_261 / 5 * 100) / 100 }, 'Valor derivado: rubro 26.1 de la UTN dividido por sus 5 artefactos (ducha, bidet, lavatorio, inodoro y pileta de cocina).'],
  ['plb-03', 'Agua', 'Metro de cañería de agua por termofusión, embutida', 'metro', {}],
  ['plb-04', 'Agua', 'Metro de cañería de agua por termofusión, a la vista', 'metro', {}],
  ['plb-05', 'Agua', 'Conexión domiciliaria desde el medidor o la llave de vereda', 'unidad', {}],
  ['plb-06', 'Tanques y bombas', 'Colocación de tanque de reserva con colector, flotante y ventilación', 'unidad', {}],
  ['plb-07', 'Tanques y bombas', 'Limpieza y desinfección de tanque de reserva', 'unidad', {}],
  ['plb-08', 'Tanques y bombas', 'Instalación de bomba presurizadora', 'unidad', {}, 'La conexión eléctrica se cotiza en Electricidad.'],
  ['plb-09', 'Tanques y bombas', 'Instalación de bomba elevadora con automático de nivel', 'unidad', {}, 'La conexión eléctrica se cotiza en Electricidad.'],
  ['plb-10', 'Tanques y bombas', 'Cambio de flotante o de válvula de llenado', 'unidad', {}],
  ['plb-11', 'Agua caliente', 'Instalación de termotanque eléctrico', 'unidad', {}, 'Calefones y termotanques a gas: catálogo de Gas.'],
  ['plb-12', 'Agua caliente', 'Mantenimiento de termotanque eléctrico (ánodo, sarro, válvula)', 'unidad', {}],
  ['plb-13', 'Artefactos y grifería', 'Colocación de inodoro con depósito o mochila', 'unidad', {}],
  ['plb-14', 'Artefactos y grifería', 'Colocación de bidet', 'unidad', {}],
  ['plb-15', 'Artefactos y grifería', 'Colocación de lavatorio o bacha', 'unidad', {}],
  ['plb-16', 'Artefactos y grifería', 'Colocación de grifería', 'unidad', {}],
  ['plb-17', 'Artefactos y grifería', 'Cambio de flexible, cuerito o vástago', 'unidad', {}],
  ['plb-18', 'Artefactos y grifería', 'Reparación de mecanismo de depósito o mochila', 'unidad', {}],
  ['plb-19', 'Desagües', 'Metro de cañería de desagüe cloacal de 110 mm, enterrada', 'metro', {}],
  ['plb-20', 'Desagües', 'Construcción de cámara de inspección', 'unidad', {}],
  ['plb-21', 'Desagües', 'Colocación de pileta de patio o boca de acceso', 'unidad', {}],
  ['plb-22', 'Desagües', 'Destapación de cañería', 'servicio', {}],
  ['plb-23', 'Desagües', 'Conexión a la red cloacal', 'unidad', {}, 'El trámite ante la prestadora lo hace el instalador matriculado.'],
  ['plb-24', 'Desagües', 'Metro de canaleta o caño de lluvia', 'metro', {}],
  ['plb-25', 'Sin cloaca', 'Construcción o colocación de cámara séptica', 'unidad', {}],
  ['plb-26', 'Sin cloaca', 'Pozo absorbente', 'unidad', {}],
  ['plb-27', 'Sin cloaca', 'Metro de zanja de infiltración con piedra y caño perforado', 'metro', {}],
  ['plb-28', 'Sin cloaca', 'Ensayo de infiltración del terreno', 'ensayo', {}],
  ['plb-29', 'Pruebas y revisiones', 'Prueba hidráulica de agua y desagües con planilla', 'prueba', {}],
  ['plb-30', 'Pruebas y revisiones', 'Búsqueda de pérdida de agua', 'servicio', {}],
  ['plb-31', 'Pruebas y revisiones', 'Visita técnica de diagnóstico y presupuesto', 'servicio', {}],
  ['plb-j1', 'Jornales de convenio', 'Jornal de oficial especializado (8 h)', 'jornal', { uocraSan: 7828 * 8 }, JORNAL],
  ['plb-j2', 'Jornales de convenio', 'Jornal de oficial (8 h)', 'jornal', { uocraSan: 6697 * 8 }, JORNAL],
  ['plb-j3', 'Jornales de convenio', 'Jornal de medio oficial (8 h)', 'jornal', { uocraSan: 6188 * 8 }, JORNAL],
  ['plb-j4', 'Jornales de convenio', 'Jornal de ayudante (8 h)', 'jornal', { uocraSan: 5696 * 8 }, JORNAL]
];
export const PLUMBING_LABOR = Object.freeze(LABOR.map(([id, category, name, unit, tradePrices, note]) =>
  Object.freeze({ id, tradeId: 'plumbing', tradeCatalog: true, category, name, unit, tradePrices, note: note || '' })));
export const PLUMBING_SOURCES_NOTE = 'Fuentes: «Costo rubro por rubro» del CECCDU de la UTN Facultad Regional Venado Tuerto, octubre 2026, rubro 26 (mano de obra de la instalación sanitaria completa de una vivienda, sin IVA, gastos generales ni beneficio), y jornales de convenio de la UOCRA, diciembre 2026, zona A. En cada provincia se aplica el factor de su zona según la escala salarial de la UOCRA. No constituyen una tarifa oficial. Las tareas sin referencia quedan para que cargues tu precio.';

// Biblioteca de materiales de instalación sanitaria (sin herramientas ni insumos del técnico). Los nombres no repiten
// los de otros oficios: la sincronización identifica estos artículos por el nombre.
const M = (category, unit, name, standard = '') => ({ category, unit, name, standard });
const PPR = 'IRAM 13470 y 13471', PPDRAIN = 'Polipropileno IRAM 13476 o PVC con sello IRAM';
export const PLUMBING_MATERIAL_LIBRARY = Object.freeze([
  ...['20 mm', '25 mm', '32 mm', '40 mm', '50 mm', '63 mm'].map(d => M('Agua · termofusión', 'tira 4 m', `Caño de agua por termofusión PN 20 ${d}`, PPR)),
  ...['20 mm', '25 mm', '32 mm'].flatMap(d => [M('Agua · termofusión', 'unidad', `Codo 90° de termofusión para agua ${d}`, PPR), M('Agua · termofusión', 'unidad', `Codo 45° de termofusión para agua ${d}`, PPR), M('Agua · termofusión', 'unidad', `Te de termofusión para agua ${d}`, PPR), M('Agua · termofusión', 'unidad', `Cupla de termofusión para agua ${d}`, PPR), M('Agua · termofusión', 'unidad', `Unión doble de termofusión para agua ${d}`, PPR), M('Agua · termofusión', 'unidad', `Llave de paso esférica para agua ${d}`, PPR)]),
  ...['20 mm × 1/2"', '25 mm × 3/4"'].flatMap(d => [M('Agua · termofusión', 'unidad', `Codo con rosca hembra para agua ${d}`, PPR), M('Agua · termofusión', 'unidad', `Cupla con rosca macho para agua ${d}`, PPR)]),
  ...['25 × 20 mm', '32 × 25 mm'].map(d => M('Agua · termofusión', 'unidad', `Buje de reducción de termofusión ${d}`, PPR)),
  M('Agua · termofusión', 'unidad', 'Tapón de prueba para termofusión 1/2"'),
  ...['40 mm', '50 mm', '63 mm', '110 mm', '160 mm'].map(d => M('Desagües', 'tira 4 m', `Caño de desagüe ${d}`, PPDRAIN)),
  ...['40 mm', '50 mm', '63 mm', '110 mm'].flatMap(d => [M('Desagües', 'unidad', `Curva de desagüe ${d}`, PPDRAIN), M('Desagües', 'unidad', `Ramal de desagüe ${d}`, PPDRAIN)]),
  M('Desagües', 'unidad', 'Caño cámara de desagüe 110 mm', PPDRAIN), M('Desagües', 'unidad', 'Codo con base para inodoro 110 mm', PPDRAIN),
  M('Desagües', 'unidad', 'Pileta de patio abierta 63 mm con rejilla'), M('Desagües', 'unidad', 'Pileta de patio cerrada con tapa'),
  M('Desagües', 'unidad', 'Boca de acceso con tapa'), M('Desagües', 'unidad', 'Rejilla de piso para baño'),
  M('Desagües', 'unidad', 'Cámara de inspección prefabricada 60 × 60 cm'), M('Desagües', 'unidad', 'Marco y tapa para cámara de inspección 60 × 60 cm'),
  M('Desagües', 'unidad', 'Sombrerete de ventilación 110 mm'), M('Desagües', 'unidad', 'Sombrerete de ventilación 63 mm'),
  M('Desagües', 'unidad', 'Adhesivo para caños de PVC (pomo)'), M('Desagües', 'unidad', 'Lubricante para juntas elásticas'),
  M('Pluviales', 'unidad', 'Embudo para caño de lluvia 100 mm'), M('Pluviales', 'unidad', 'Embudo para caño de lluvia 150 mm'), M('Pluviales', 'unidad', 'Abrazadera para caño de lluvia'),
  ...[500, 600, 850, 1000, 1100, 1500, 2500, 2750].map(l => M('Tanques', 'unidad', `Tanque de agua plástico de ${l} l`)),
  M('Tanques', 'unidad', 'Flotante mecánico para tanque 1/2"'), M('Tanques', 'unidad', 'Flotante mecánico para tanque 3/4"'), M('Tanques', 'unidad', 'Colector para tanque de agua'),
  M('Tanques', 'unidad', 'Ruptor de vacío (ventilación de bajada)'), M('Tanques', 'unidad', 'Base o soporte metálico para tanque'),
  M('Bombas', 'unidad', 'Bomba presurizadora'), M('Bombas', 'unidad', 'Bomba elevadora periférica'), M('Bombas', 'unidad', 'Automático de tanque (control de nivel)'),
  M('Bombas', 'unidad', 'Válvula de retención para agua'), M('Bombas', 'unidad', 'Válvula de pie con filtro'),
  ...[40, 55, 85, 120, 160].map(l => M('Agua caliente', 'unidad', `Termotanque eléctrico de ${l} l`)),
  M('Agua caliente', 'unidad', 'Válvula de seguridad para termotanque'), M('Agua caliente', 'unidad', 'Ánodo de magnesio para termotanque'),
  M('Artefactos', 'unidad', 'Inodoro largo'), M('Artefactos', 'unidad', 'Depósito de colgar (mochila exterior)'), M('Artefactos', 'unidad', 'Mochila de apoyo para inodoro'),
  M('Artefactos', 'unidad', 'Asiento para inodoro'), M('Artefactos', 'unidad', 'Bidet'), M('Artefactos', 'unidad', 'Lavatorio con pie'), M('Artefactos', 'unidad', 'Bacha de cocina de acero inoxidable'),
  M('Artefactos', 'unidad', 'Pileta de lavar'), M('Artefactos', 'unidad', 'Receptáculo de ducha'),
  M('Grifería', 'unidad', 'Grifería de ducha'), M('Grifería', 'unidad', 'Grifería de bidet'), M('Grifería', 'unidad', 'Grifería de lavatorio'), M('Grifería', 'unidad', 'Grifería monocomando de cocina'),
  M('Grifería', 'unidad', 'Canilla de servicio 1/2"'), M('Grifería', 'unidad', 'Llave de paso para baño o cocina'),
  ...['30 cm', '40 cm'].map(l => M('Conexiones', 'unidad', `Flexible mallado para agua ${l}`)),
  M('Conexiones', 'unidad', 'Sifón para lavatorio'), M('Conexiones', 'unidad', 'Sifón doble para bacha de cocina'), M('Conexiones', 'unidad', 'Conexión de goma para inodoro'),
  M('Conexiones', 'rollo', 'Cinta de teflón'), M('Conexiones', 'unidad', 'Sellador para roscas de agua'), M('Conexiones', 'unidad', 'Sellador siliconado para sanitarios'),
  M('Sin cloaca', 'unidad', 'Cámara séptica prefabricada'), M('Sin cloaca', 'tira 4 m', 'Caño perforado para zanja de infiltración 110 mm'), M('Sin cloaca', 'm³', 'Piedra partida para zanja de infiltración'),
  M('Sin cloaca', 'm²', 'Geotextil para zanja de infiltración')
]);
