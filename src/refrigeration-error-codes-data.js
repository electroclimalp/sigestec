// Cambio 145 (v0.6.28): biblioteca de códigos de error por marca, solo con documentación del fabricante.
// Criterio: mejor pocas marcas bien verificadas que muchas dudosas. Cada marca cita sus fuentes oficiales (consultadas en
// diciembre de 2026). Los textos están resumidos en castellano, sin agregar nada que la fuente no diga.
// Las marcas sin documentación oficial accesible quedan en BRANDS_PENDING y el técnico puede cargar sus propios códigos
// desde el manual del equipo («Mis códigos»).

export const ERROR_CODES_CHECKED = 'diciembre de 2026';

export const ERROR_CODE_BRANDS = Object.freeze([
  {
    id: 'samsung', name: 'Samsung', aliases: ['samsung'],
    note: 'Según el año del equipo, el código empieza con E o con C, y en pantallas de dos dígitos se ve alternado (por ejemplo «E1» y después «21» = E121). Los códigos con números titilan en el display.',
    sources: [
      { title: 'Samsung Turquía · Códigos de error del aire acondicionado y soluciones (página oficial de soporte)', url: 'https://www.samsung.com/tr/support/home-appliances/what-are-samsung-air-conditioner-error-codes-and-solutions' },
      { title: 'Samsung Argentina · Códigos de error en la unidad interior (página oficial de soporte)', url: 'https://www.samsung.com/ar/support/home-appliances/error-codes-on-your-samsung-indoor-air-conditioner/' },
      { title: 'Samsung Emiratos · Códigos de error de la unidad interior (página oficial de soporte)', url: 'https://www.samsung.com/ae/support/home-appliances/error-codes-on-samsung-indoor-air-conditioner/' }
    ],
    codes: [
      ['CF', 'Aviso de limpieza de filtro (aparece cada 14 días de uso aprox.). Limpiar el filtro y reiniciar el aviso con el control.', 'aviso'],
      ['CL', 'Limpieza automática interna en curso (o activada para cuando se apague). No es falla.', 'aviso'],
      ['dF', 'Descongelamiento automático en calefacción (de 5 a 12 minutos). Es normal que salga vapor de la unidad exterior.', 'aviso'],
      ['E101 / E102 / E202', 'Sin comunicación entre unidad interior y exterior durante 1 minuto.', 'falla'],
      ['E121 (E1 · 21 / C1 · 21)', 'Falla del sensor de temperatura ambiente de la unidad interior.', 'falla'],
      ['E122 (E1 · 22 / C1 · 22)', 'Falla del sensor de cañería (intercambiador) de la unidad interior.', 'falla'],
      ['E154 (E1 · 54 / C1 · 54)', 'Motor del ventilador interior: no llega a 450 rpm en 15 segundos (no gira o gira lento).', 'falla'],
      ['E162 / E163 (E1 · 63 / C1 · 63)', 'Error de EEPROM (memoria de la placa interior con datos incorrectos o borrados).', 'falla'],
      ['E186', 'Error de realimentación MPI (así lo nombra Samsung).', 'falla'],
      ['E203', 'Falla de comunicación entre la placa principal exterior y el micro del inverter.', 'falla'],
      ['E221', 'Falla del sensor de temperatura ambiente de la unidad exterior.', 'falla'],
      ['E237', 'Falla de sensor de temperatura de la unidad exterior (Samsung lo describe igual que E221).', 'falla'],
      ['E251', 'Falla del sensor de temperatura de descarga del compresor.', 'falla'],
      ['E416', 'Temperatura de descarga demasiado alta.', 'falla'],
      ['E458', 'Falla del ventilador de la unidad exterior.', 'falla'],
      ['E461', 'Falla de arranque del compresor.', 'falla'],
      ['E462', 'Disparo por corriente / sobrecorriente del PFC.', 'falla'],
      ['E464', 'Sobrecorriente del IPM (módulo de potencia del inverter).', 'falla'],
      ['E465', 'Límite de tensión del compresor.', 'falla'],
      ['E467', 'Falla de rotación del compresor.', 'falla'],
      ['E468', 'Falla del sensor de corriente.', 'falla'],
      ['E469', 'Falla del sensor de tensión del bus de continua (DC).', 'falla'],
      ['E471', 'Error OTP (así lo nombra Samsung).', 'falla'],
      ['E472', 'Falla de la señal de tensión de alimentación (AC).', 'falla'],
      ['E554', 'Fuga de gas refrigerante.', 'falla'],
      ['E556', 'No coincide la capacidad entre unidades (no se puede comparar la capacidad).', 'falla']
    ]
  },
  {
    id: 'lg', name: 'LG', aliases: ['lg', 'l.g.', 'lg electronics'],
    note: 'LG usa el prefijo CH y, según el modelo, una letra equivalente (por ejemplo CH05 = E0, CH38 = F4). Ante un código que no figure, LG indica pedir revisión técnica. Después de un reset (cortar la alimentación 5 minutos), si el código vuelve, no seguir usando el equipo.',
    sources: [
      { title: 'LG Argentina · [Aire acondicionado LG] Guía de códigos de error (biblioteca de ayuda oficial, 23/02/2026)', url: 'https://www.lg.com/ar/soporte/ayuda-producto/CT20084080-20155047720009' },
      { title: 'LG Estados Unidos · Cómo resolver los códigos CH01, CH02, CH06, CH12, CH41–CH48, CH21, CH23, CH26, CH29 (biblioteca de ayuda oficial)', url: 'https://www.lg.com/us/support/help-library/how-to-troubleshoot-error-codes-ch01-ch02-ch06-ch12-ch41-ch42-ch43-ch44-ch45-ch46-ch47-ch48-e1-e2-e3-e7-e8-f2-f3-ch21-ch23-ch26-ch29-and-e9-on-your-lg-air-conditioner-CT10000014-20155399529696' },
      { title: 'Manual de service LG AS-W2463RH2 (uso interno LG), pág. 63: CH01, CH02, CH06 — copia en ManualsLib', url: 'https://www.manualslib.com/manual/834275/Lg-As-W2463rh2.html?page=63' }
    ],
    codes: [
      ['CH01', 'Sensor de temperatura del aire de la unidad interior (sensor flojo, desconectado, dañado o placa).', 'falla'],
      ['CH02', 'Sensor de cañería de entrada de la unidad interior.', 'falla'],
      ['CH06', 'Sensor de cañería de salida de la unidad interior.', 'falla'],
      ['CH12, CH41 a CH48 (E1, E2, E3, E7, E8, F2, F3)', 'Problema de un sensor (temperatura o cañería): sensor dañado, flojo o desconectado, falla de placa o problema eléctrico momentáneo. LG no detalla cuál sensor es cada uno en su página pública: confirmar con el manual de service del modelo.', 'falla'],
      ['CH04 (FL)', 'Problema de drenaje: el agua de condensado no sale o la bandeja está llena.', 'falla'],
      ['CH05 / CH53 (E0)', 'Error de comunicación entre unidad interior y exterior.', 'falla'],
      ['CH07', 'Modos incompatibles entre unidades de un multi split (una en frío y otra en calor).', 'aviso'],
      ['CH10 (E6)', 'Problema con el ventilador de la unidad interior.', 'falla'],
      ['CH21, CH23, CH26, CH29 (E9)', 'Problema en el compresor de la unidad exterior o en sus circuitos de mando y protección (alimentación, compresor, driver o componente eléctrico de la exterior).', 'falla'],
      ['CH38 (F4)', 'Poco refrigerante.', 'falla'],
      ['CH54', 'Fase invertida (suele aparecer después de un corte o de trabajos eléctricos).', 'falla'],
      ['CH61 (P4, P6, P7, P8, CH34)', 'Sobretemperatura: de la unidad exterior en frío (mala ventilación, obstáculos) o de la interior en calor (filtro sucio). No se borra solo.', 'falla'],
      ['CH66', 'Problema en la línea de comunicación o en la conexión de las cañerías entre unidades.', 'falla'],
      ['CH67 (EF)', 'Problema con el ventilador de la unidad exterior.', 'falla'],
      ['CH90 / CH91 (F4 en algunos modelos)', 'Protección durante la prueba de funcionamiento: revisar las conexiones de cañería con el instalador.', 'falla'],
      ['CH93', 'Problema de comunicación entre unidades. En modelos posteriores a 2021 también puede ser que la unidad exterior no tenga alimentación.', 'falla'],
      ['CH237 / CH238', 'Modelos posteriores a 2021 con alimentación independiente en cada unidad: las dos tienen que estar enchufadas (sin zapatilla) y con la térmica levantada.', 'falla'],
      ['EO', 'En algunos modelos aparece mientras está activo el kW Manager. No es una falla.', 'aviso']
    ]
  },
  {
    id: 'midea', name: 'Midea', aliases: ['midea'],
    note: 'Midea pasó a un sistema nuevo de códigos de cuatro caracteres (EH 00, EL 01, PC 00…). Los equipos nuevos muestran el código nuevo y los anteriores el viejo; acá están los dos. Los manuales de Midea Argentina (Split MSAGFC y MSAUC 36H) confirman EL0C / EC como detección de fuga de refrigerante.',
    sources: [
      { title: 'Midea · New Error Code System: Typical Troubleshooting Cases (Departamento de Soporte Técnico de Midea)', url: 'https://uploads.prod01.london.platform-os.com/instances/827/assets/documentation/MURAL-XSA-12/Guide-depannage-Midea-Msag.pdf' },
      { title: 'Midea Argentina · Manual de usuario Split de pared MSAGFC (EL0C fuga de refrigerante, CL, nF)', url: 'https://www.midea.com/content/dam/midea-aem/ar/residencial/split-on-off-ag/Manual%20MGAGMIDEA%2002-22.pdf' },
      { title: 'Midea Argentina · Manual Split MSAUC-36H, edición noviembre 2021 (EC fuga de refrigerante)', url: 'https://www.midea.com/content/dam/midea-aem/ar/residencial/aire-acondicionado/acondicionador-de-aire-split-8000/acondicionador-de-aire-split-8000/MSAUC-36H-00M%20v2.pdf' }
    ],
    codes: [
      ['CL', 'Aviso de limpieza de filtro (después de 240 horas de uso) o función de limpieza interna activada.', 'aviso'],
      ['nF', 'Aviso de cambio de filtro (después de 2880 horas de uso).', 'aviso'],
      ['E0 · EH 00', 'Error de parámetros de la EEPROM de la unidad interior.', 'falla'],
      ['E1 · EL 01', 'Error de comunicación entre unidad interior y exterior.', 'falla'],
      ['E2 · EH 02', 'Error de detección del cruce por cero (no aplica a motores interiores de continua).', 'falla'],
      ['E3 · EH 03', 'Velocidad del ventilador interior fuera de control.', 'falla'],
      ['E4 · EH 60', 'Sensor de temperatura ambiente interior (T1) abierto o en cortocircuito.', 'falla'],
      ['E5 · EH 61', 'Sensor de la serpentina del evaporador (T2) abierto o en cortocircuito.', 'falla'],
      ['E6 / Eb · EH 0b', 'Error de comunicación entre la placa interior y la placa del display.', 'falla'],
      ['EC · EL 0C', 'Detección de fuga de refrigerante.', 'falla'],
      ['F0 · PC 08', 'Protección por sobrecorriente.', 'falla'],
      ['F1 · EC 53', 'Sensor de temperatura ambiente exterior (T4) abierto o en cortocircuito.', 'falla'],
      ['F2 · EC 52', 'Sensor de la serpentina del condensador (T3) abierto o en cortocircuito.', 'falla'],
      ['F3 · EC 54', 'Sensor de temperatura de descarga del compresor (T5) abierto o en cortocircuito.', 'falla'],
      ['F4 · EC 51', 'Error de parámetros de la EEPROM de la unidad exterior.', 'falla'],
      ['F5 · EC 07', 'Velocidad del ventilador exterior fuera de control (solo motores de continua).', 'falla'],
      ['P0 · PC 00', 'Falla del IPM o protección por sobrecorriente del IGBT.', 'falla'],
      ['P1 · PC 01', 'Tensión de continua entre P y N fuera de rango (tensión alta o baja).', 'falla'],
      ['P2 · PC 02', 'Protección por alta temperatura en la parte superior del compresor o en el IPM.', 'falla'],
      ['P4 · PC 04', 'Error del driver del compresor inverter.', 'falla'],
      ['P7 · FH 0P', 'Modo AP activado sin módulo WiFi instalado.', 'aviso']
    ]
  },
  {
    id: 'daikin', name: 'Daikin', aliases: ['daikin'],
    note: 'Listado de equipos residenciales (Room Air). En muchos controles Daikin el código se ve manteniendo apretado el botón de cancelar temporizador unos 5 segundos hasta que titila «00», y apretándolo de nuevo hasta que suena un pitido largo: el código que queda en pantalla es la falla. Algunos códigos (E5, E6, UA) cambian de significado en equipos VRV o Sky Air.',
    sources: [
      { title: 'Daikin Filipinas (filial de Daikin Industries) · Error Code Search Tool (página oficial)', url: 'https://www.daikin.com.ph/services/error-code-search-tool/' },
      { title: 'Daikin Malasia · Cómo ver el código de falla con el control remoto (página oficial)', url: 'https://daikin.com.my/?p=2005' }
    ],
    codes: [
      ['A1', 'Falla de la placa de la unidad interior.', 'falla'],
      ['A3', 'Falla del sistema de control de nivel de drenaje.', 'falla'],
      ['A5', 'Control de alta presión en calefacción o protección antiescarcha en frío.', 'falla'],
      ['A6', 'Motor del ventilador interior trabado, con sobrecarga o sobrecorriente.', 'falla'],
      ['AH', 'Falla del colector de polvo del purificador de aire.', 'falla'],
      ['C4', 'Falla del termistor de la cañería de líquido del intercambiador interior.', 'falla'],
      ['C7', 'Falla del motor del panel frontal.', 'falla'],
      ['C9', 'Falla del termistor del aire de aspiración (retorno).', 'falla'],
      ['E1', 'Falla de la placa de la unidad exterior.', 'falla'],
      ['E5', 'Sobrecalentamiento del motor del compresor inverter (en equipos residenciales).', 'falla'],
      ['E7', 'Falla del motor del ventilador de la unidad exterior.', 'falla'],
      ['E8', 'Sobrecorriente del compresor inverter.', 'falla'],
      ['EA', 'Falla de la válvula de 4 vías.', 'falla'],
      ['F3', 'Temperatura anormal en la cañería de descarga.', 'falla'],
      ['F6', 'Alta presión anormal en frío.', 'falla'],
      ['H0', 'Falla del sistema de sensores del compresor.', 'falla'],
      ['H6', 'Falla del sensor de detección de posición (del compresor).', 'falla'],
      ['H8', 'Falla del sistema de entrada (CT) del compresor.', 'falla'],
      ['H9', 'Falla del termistor de aire exterior.', 'falla'],
      ['J3', 'Falla del termistor de la cañería de descarga.', 'falla'],
      ['J6', 'Falla del termistor del intercambiador (unidad exterior).', 'falla'],
      ['L3', 'Aumento de temperatura en la caja eléctrica.', 'falla'],
      ['L4', 'Aumento de temperatura de las aletas disipadoras del inverter.', 'falla'],
      ['L5', 'Sobrecorriente instantánea del inverter (DC).', 'falla'],
      ['P4', 'Falla del sensor de temperatura de las aletas disipadoras.', 'falla'],
      ['U0', 'Falta de refrigerante.', 'falla'],
      ['U2', 'Falla de la tensión de alimentación o corte instantáneo de energía.', 'falla'],
      ['U4', 'Falla de transmisión (comunicación) entre unidad interior y exterior.', 'falla'],
      ['UA', 'Falla de alimentación entre unidad interior y exterior (en equipos residenciales).', 'falla']
    ]
  },
  {
    id: 'gree', name: 'Gree', aliases: ['gree'],
    note: 'Gree publica pocos códigos en sus páginas públicas: estos son los confirmados por el fabricante. H1 es un estado (descongelamiento), no una falla.',
    sources: [
      { title: 'GREE Comfort (Gree Estados Unidos) · Understanding GREE mini split error codes, 30/01/2024 (página oficial)', url: 'https://greecomfort.com/news-and-events/understanding-gree-mini-split-error-codes' },
      { title: 'Gree Electric Appliances · Manual de service All-Match Inverter R32 (tabla de fallas y estados, sección 9.3)', url: 'https://www.greecomfort.com/assets/our-products/all-match-mini-console-r32/documents/all-match-mini-console-r32-service-manual-a.pdf' }
    ],
    codes: [
      ['E1', 'Alta presión en el sistema (serpentinas sucias, restricciones o exceso de carga).', 'falla'],
      ['E3', 'Baja presión.', 'falla'],
      ['E5', 'Protección por sobrecorriente (tensión de línea alta o tensión baja inestable).', 'falla'],
      ['E6', 'Falla de comunicación.', 'falla'],
      ['E7', 'Conflicto de modos: unidades interior y exterior en modos distintos.', 'falla'],
      ['F1', 'Sensor de temperatura ambiente interior abierto o en cortocircuito.', 'falla'],
      ['F2', 'Sensor del evaporador interior abierto o en cortocircuito.', 'falla'],
      ['F3', 'Falla del sensor de temperatura ambiente exterior.', 'falla'],
      ['F4', 'Falla del sensor de cañería exterior.', 'falla'],
      ['F5', 'Falla del sensor de descarga.', 'falla'],
      ['H1', 'Descongelamiento (código de estado, no es falla).', 'aviso'],
      ['H5', 'Protección del IPM (módulo de potencia) por tensión o temperatura.', 'falla'],
      ['H6', 'Sin realimentación del motor de la unidad interior.', 'falla'],
      ['C5', 'Falla del puente (jumper cap) de la placa.', 'falla'],
      ['U3', 'Caída de tensión en el bus de continua (DC).', 'falla'],
      ['L9', 'Protección de potencia (por ejemplo, un pico de tensión importante).', 'falla']
    ]
  }
].map(b => Object.freeze({ ...b, codes: Object.freeze(b.codes.map(([code, meaning, level]) => Object.freeze({ code, meaning, level }))) })));

// Marcas comunes en Argentina que NO se incluyeron: no se encontró manual de service ni página de soporte del fabricante
// con la tabla de códigos (las que circulan son de sitios de terceros). Se pueden cargar a mano desde el manual del equipo.
export const BRANDS_PENDING = Object.freeze([
  { name: 'BGH', aliases: ['bgh'], why: 'No encontramos manual de service ni tabla oficial de BGH publicada.' },
  { name: 'Surrey', aliases: ['surrey'], why: 'Sin tabla oficial publicada. Surrey, Carrier y Midea en Argentina son del mismo grupo (Midea Carrier) y muchos modelos usan códigos parecidos a los de Midea, pero no está confirmado por el fabricante: verificá con el manual.' },
  { name: 'Carrier', aliases: ['carrier'], why: 'Sin tabla oficial publicada para los split residenciales de Argentina. Pueden coincidir con Midea (mismo grupo), sin confirmar.' },
  { name: 'Philco', aliases: ['philco'], why: 'No encontramos documentación oficial con códigos de error.' },
  { name: 'Hisense', aliases: ['hisense'], why: 'Los manuales oficiales que encontramos (México, España) no traen tabla de códigos.' },
  { name: 'TCL', aliases: ['tcl'], why: 'TCL solo publica códigos oficiales de equipos portátiles, no de split.' },
  { name: 'Electra', aliases: ['electra'], why: 'No encontramos documentación oficial con códigos de error.' },
  { name: 'Noblex', aliases: ['noblex'], why: 'No encontramos documentación oficial con códigos de error.' }
]);

const norm = v => String(v || '').trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Busca la marca verificada que corresponde a lo escrito en la ficha del equipo («Samsung Wind-Free» → Samsung). */
export function findBrand(text) {
  const t = norm(text); if (!t) return null;
  return ERROR_CODE_BRANDS.find(b => b.aliases.some(a => t === a || t.startsWith(`${a} `))) || null;
}
export function findPendingBrand(text) {
  const t = norm(text); if (!t) return null;
  return BRANDS_PENDING.find(b => b.aliases.some(a => t === a || t.startsWith(`${a} `))) || null;
}
/** Filtra los códigos por texto: busca en el código (sin espacios ni puntos) y en la descripción. */
export function searchCodes(codes, query) {
  const q = norm(query); if (!q) return codes.slice();
  const qc = q.replace(/[\s·./-]/g, '');
  return codes.filter(c => norm(c.code).replace(/[\s·./-]/g, '').includes(qc) || norm(c.meaning).includes(q));
}
