// Cambio 145 (v0.6.28): biblioteca de códigos de error por marca, solo con documentación del fabricante.
// Criterio: cada marca cita sus fuentes (consultadas en diciembre de 2026) y su nivel de confianza (TRUST_LEVELS):
// oficial, servicio técnico / comunidad u OEM compartido. Los textos están resumidos en castellano, sin agregar nada que la fuente no diga.
// Las marcas sin tabla verificable quedan en BRANDS_PENDING y el técnico puede cargar sus propios códigos («Mis códigos»).

export const ERROR_CODES_CHECKED = 'diciembre de 2026';

export const ERROR_CODE_BRANDS = Object.freeze([
  {
    id: 'samsung', trust: 'oficial', name: 'Samsung', aliases: ['samsung'],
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
    id: 'lg', trust: 'oficial', name: 'LG', aliases: ['lg', 'l.g.', 'lg electronics'],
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
    id: 'midea', trust: 'oficial', name: 'Midea', aliases: ['midea'],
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
    id: 'daikin', trust: 'oficial', name: 'Daikin', aliases: ['daikin'],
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
    id: 'gree', trust: 'oficial', name: 'Gree', aliases: ['gree'],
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
  },
  {
    id: 'bgh-inverter', trust: 'oficial', name: 'BGH Silent Air Inverter', aliases: ['bgh', 'bgh silent air inverter', 'bgh inverter'],
    models: 'BSI26WCCR, BSI35WCCR, BSI53WCCR y BSI65WCCR',
    note: 'Tabla «Códigos de fallas unidad interior» del manual de BGH S.A. para la serie Silent Air Inverter CCR. Coincide código por código con la plataforma Midea (E0 a P4 y EC). Otras series inverter de BGH pueden usar otra tabla.',
    sources: [
      { title: 'BGH S.A. · Manual de instrucciones Split de pared BSI26/35/53/65WCCR, «Códigos de fallas unidad interior» (copia del manual en el sitio de un comercio)', url: 'https://maers.com.ar/uploads/products/documents/MANUAL%20SILENTAIR%20INVERTER%20BGH.pdf' },
      { title: 'Servidos · Códigos BGH Silent Air Inverter (revisado contra el manual de BGH, septiembre 2026)', url: 'https://servidos.ar/codigos-de-error/aire-acondicionado/bgh-silent-air-inverter' }
    ],
    codes: [
      ['E0', 'Error de placa electrónica.', 'falla'],
      ['E1', 'Error de comunicación entre unidad interior y exterior.', 'falla'],
      ['E2', 'Error de placa: el chip principal no detecta el paso por cero de la señal.', 'falla'],
      ['E3', 'Velocidad del ventilador interior fuera del rango normal.', 'falla'],
      ['E4', 'Sensor de temperatura ambiente abierto o en cortocircuito.', 'falla'],
      ['E5', 'Sensor de temperatura de caño (serpentina interior) abierto o en cortocircuito.', 'falla'],
      ['EC', 'Error de refrigerante / fuga de refrigerante.', 'falla'],
      ['F0', 'Protección por sobrecarga de corriente.', 'falla'],
      ['F1', 'Sensor de temperatura ambiente exterior abierto o en cortocircuito.', 'falla'],
      ['F2', 'Sensor de temperatura de caño del condensador abierto o en cortocircuito.', 'falla'],
      ['F3', 'Sensor de temperatura de descarga del compresor abierto o en cortocircuito.', 'falla'],
      ['F4', 'Error de placa electrónica (exterior).', 'falla'],
      ['F5', 'Velocidad del ventilador exterior fuera del rango normal.', 'falla'],
      ['P0', 'Mal funcionamiento del IPM o protección del IGBT por corriente alta.', 'falla'],
      ['P1', 'Protección por sobretensión o baja tensión.', 'falla'],
      ['P2', 'Protección por alta temperatura del módulo IPM.', 'falla'],
      ['P4', 'Error de accionamiento del compresor inverter.', 'falla']
    ]
  },
  {
    id: 'bgh-onoff', trust: 'oficial', name: 'BGH Silent Air On/Off', aliases: ['bgh silent air', 'bgh on off', 'bgh on/off'],
    models: '2600, 3500, 4500 y 5300 W (BS26/35WCCR, BS26/35/53WFCR, BS45CP) y 5500 W',
    note: 'Equipos on/off de BGH. El código también se cuenta en parpadeos del LED (E1 = 1 parpadeo, E5 = 5, E9 = 9; EC = 2 parpadeos). E7 y E9 figuran en la tabla del modelo 5500.',
    sources: [
      { title: 'BGH S.A. · Manual del Split de pared on/off, «Códigos de fallas unidad interior» (copia del manual en Guía de la Calefacción)', url: 'https://guiadelacalefaccion.com.ar/files/manuales/manual-split-bgh-on-off-c.pdf' },
      { title: 'Servidos · Códigos BGH Silent Air On/Off (revisado contra el manual de BGH, septiembre 2026)', url: 'https://servidos.ar/codigos-de-error/aire-acondicionado/bgh-silent-air' }
    ],
    codes: [
      ['E1', 'Error de placa electrónica (memoria EEPROM). 1 parpadeo.', 'falla'],
      ['E2', 'Error de placa electrónica. 2 parpadeos.', 'falla'],
      ['E3', 'Error de placa de ventilación: el ventilador no funciona bien. 3 parpadeos.', 'falla'],
      ['E5', 'Error de sensor de ambiente (abierto o en corto). 5 parpadeos.', 'falla'],
      ['E6', 'Error de sensor de caño (abierto o en corto). 6 parpadeos.', 'falla'],
      ['E7', 'Error de sensores de la unidad exterior (modelo 5500). 7 parpadeos.', 'falla'],
      ['E9', 'Error de comunicación entre unidades (modelo 5500). 9 parpadeos.', 'falla'],
      ['EC', 'Error de refrigerante (fuga).', 'falla']
    ]
  },
  {
    id: 'surrey-carrier', trust: 'oem', name: 'Surrey y Carrier', aliases: ['surrey', 'carrier', 'comfee'],
    models: 'Split de pared inverter de Midea Carrier Argentina (por ejemplo Surrey 553INQ y 553ICQ, Carrier 53HCV)',
    note: 'Los manuales oficiales de Surrey y Carrier Argentina solo explican EC (pérdida de refrigerante) y muestran el mismo formato de códigos E0, E1…, P0, P1… que Midea: son el mismo grupo (Midea Carrier, fabricados en Tierra del Fuego). Por eso esta tabla es la de la plataforma Midea. Confirmá con el manual de service del modelo. Los equipos más nuevos pueden mostrar el formato largo de Midea (EH 00, EL 01…): mirá la pestaña Midea.',
    sources: [
      { title: 'Surrey · Manual de instalación, usuario y control remoto 553INQ0901F/1201F, junio 2014 (oficial: EC y formato de códigos)', url: 'https://www.surrey.com.ar/productos/manuales/Inverter_553INQ-09-12-1M.pdf' },
      { title: 'Carrier Fueguina · Manual 53HCV0901F a 2201F, septiembre 2018 (oficial: EC y formato de códigos)', url: 'https://www.carrier.com.ar/wp-content/uploads/2017/11/53HCV-01M-2019.pdf' },
      { title: 'Midea · New Error Code System (Soporte Técnico de Midea): significado de cada código', url: 'https://uploads.prod01.london.platform-os.com/instances/827/assets/documentation/MURAL-XSA-12/Guide-depannage-Midea-Msag.pdf' },
      { title: 'Servidos · Códigos Midea, Surrey y Carrier inverter (plataforma Midea)', url: 'https://servidos.ar/codigos-de-error/aire-acondicionado/midea-surrey-carrier' }
    ],
    codes: [
      ['E0', 'Error de parámetros de la EEPROM de la unidad interior.', 'falla'],
      ['E1', 'Error de comunicación entre unidad interior y exterior.', 'falla'],
      ['E2', 'Error de detección del cruce por cero.', 'falla'],
      ['E3', 'Velocidad del ventilador interior fuera de control.', 'falla'],
      ['E4', 'Sensor de temperatura ambiente interior (T1) abierto o en cortocircuito.', 'falla'],
      ['E5', 'Sensor de la serpentina del evaporador (T2) abierto o en cortocircuito.', 'falla'],
      ['EC', 'Pérdida de refrigerante detectada (lo dicen los manuales oficiales de Surrey y Carrier).', 'falla'],
      ['F0', 'Protección por sobrecorriente.', 'falla'],
      ['F1', 'Sensor de temperatura ambiente exterior (T4) abierto o en cortocircuito.', 'falla'],
      ['F2', 'Sensor de la serpentina del condensador (T3) abierto o en cortocircuito.', 'falla'],
      ['F3', 'Sensor de descarga del compresor (T5) abierto o en cortocircuito.', 'falla'],
      ['F4', 'Error de parámetros de la EEPROM de la unidad exterior.', 'falla'],
      ['F5', 'Velocidad del ventilador exterior fuera de control.', 'falla'],
      ['P0', 'Falla del IPM o sobrecorriente del IGBT.', 'falla'],
      ['P1', 'Protección por tensión alta o baja.', 'falla'],
      ['P2', 'Alta temperatura en la parte superior del compresor o en el IPM.', 'falla'],
      ['P4', 'Error del driver del compresor inverter.', 'falla']
    ]
  },
  {
    id: 'tcl', trust: 'oficial', name: 'TCL', aliases: ['tcl'],
    models: 'Split inverter de pared TAC-09/12CHSD/XA82I',
    note: 'Es la tabla del manual de service de TCL para la serie XA82I, que no es la línea TACA que se vende en Argentina: puede no coincidir con tu equipo. Los códigos F0 y F1 se consultan desde el control remoto.',
    sources: [
      { title: 'TCL · Inverter Air Conditioner Service Manual TAC-09/12CHSD/XA82I, tabla de fallas parte II 3.1 (copia en el sitio del distribuidor de TCL en Ucrania)', url: 'https://tcl-aircon.ua/wp-content/uploads/2024/06/tcl-inverter-ac-service-manual-tac-09-12chsdxa82i.pdf' },
      { title: 'Servidos · Códigos TCL split inverter de pared (revisado contra el manual, septiembre 2026)', url: 'https://servidos.ar/codigos-de-error/aire-acondicionado/tcl-split-inverter' }
    ],
    codes: [
      ['E0', 'Falla de comunicación entre unidad interior y exterior.', 'falla'],
      ['E1', 'Falla del sensor de temperatura ambiente interior.', 'falla'],
      ['E2', 'Falla del sensor de serpentina interior.', 'falla'],
      ['E3', 'Falla del sensor de serpentina exterior.', 'falla'],
      ['E4', 'Anomalía del sistema de refrigeración (posible falta de gas).', 'falla'],
      ['E5', 'Unidad interior y exterior que no corresponden entre sí.', 'falla'],
      ['E6', 'Motor del ventilador interior (PG o DC) con funcionamiento anormal.', 'falla'],
      ['E7', 'Falla del sensor de temperatura ambiente exterior.', 'falla'],
      ['E8', 'Falla del sensor de temperatura de descarga.', 'falla'],
      ['E9', 'Anomalía del IPM o del control del compresor.', 'falla'],
      ['EA', 'Falla del circuito de medición de corriente de la unidad exterior.', 'falla'],
      ['Eb', 'Falla de comunicación entre la placa principal y el display.', 'falla'],
      ['EE', 'Falla de la EEPROM de la unidad exterior.', 'falla'],
      ['EF', 'Falla del motor de continua del ventilador exterior.', 'falla'],
      ['P0', 'Protección del módulo IPM.', 'falla'],
      ['P1', 'Protección por sobretensión o baja tensión.', 'falla'],
      ['P2', 'Protección por sobrecorriente.', 'falla'],
      ['P4', 'Protección por sobretemperatura de la cañería de descarga.', 'falla'],
      ['P5', 'Protección por subenfriamiento en frío.', 'falla'],
      ['P6', 'Protección por sobrecalentamiento en frío.', 'falla'],
      ['P7', 'Protección por sobrecalentamiento en calor.', 'falla'],
      ['P8', 'Protección por temperatura exterior demasiado alta o baja.', 'falla'],
      ['P9', 'Protección del driver del compresor (carga anormal).', 'falla'],
      ['F0', 'Falla del sensor infrarrojo de presencia (interior).', 'falla'],
      ['F1', 'Falla del módulo de medición de potencia (interior).', 'falla'],
      ['F2', 'Protección por falla del sensor de descarga.', 'falla'],
      ['F3', 'Protección por temperatura de serpentina exterior.', 'falla'],
      ['F4', 'Protección por flujo de gas anormal en el sistema.', 'falla'],
      ['F5', 'Protección PFC.', 'falla'],
      ['F6', 'Falta de fase o fase invertida del compresor.', 'falla'],
      ['F7', 'Protección por temperatura del módulo IPM.', 'falla'],
      ['F8', 'Inversión anormal de la válvula de 4 vías.', 'falla'],
      ['F9', 'Falla del circuito de medición de temperatura del módulo.', 'falla'],
      ['Fy', 'Protección por pérdida de gas.', 'falla'],
      ['PA', 'Falla de comunicación con la unidad TOP flow o conflicto de modo.', 'falla']
    ]
  },
  {
    id: 'hisense', trust: 'comunidad', name: 'Hisense', aliases: ['hisense'],
    models: 'Split inverter de pared (tabla del AS-09/12UR4SVETE5)',
    note: 'En los equipos con display de 7 segmentos el código se ve apretando 4 veces el botón SLEEP del control en menos de 10 segundos (10 veces con el control Hisense design). Si hay dos fallas, se vuelve a apretar para ver la segunda. Los números (1, 2, 5…) son los que aparecen en el display.',
    sources: [
      { title: 'Tabla de códigos de error Hisense (Trouble Shooting: Error Code Table), publicada por Parte y Pieza, repuestos Hisense en Chile', url: 'https://parteypieza.cl/hisense/wp-content/themes/flatsome-child/documentos-hisense/codigos-error.pdf' },
      { title: 'Manual de service Hisense AS-09UR4SVETE5, «Indication by the indoor unit» (copia en ManualsLib; confirma E2, E4 y EA)', url: 'https://www.manualslib.com/manual/1388567/Hisense-As-09ur4svete5.html?page=26' },
      { title: 'Servidos · Códigos Hisense split inverter (revisado contra el manual, septiembre 2026)', url: 'https://servidos.ar/codigos-de-error/aire-acondicionado/hisense-split-inverter' }
    ],
    codes: [
      ['0', 'Normal, sin falla.', 'aviso'],
      ['1', 'Falla del sensor de serpentina exterior.', 'falla'],
      ['2', 'Falla del sensor de temperatura de descarga del compresor.', 'falla'],
      ['5', 'Protección del módulo IPM.', 'falla'],
      ['6', 'Protección por tensión de alimentación alta o baja.', 'falla'],
      ['7', 'Falla de comunicación entre unidad interior y exterior.', 'falla'],
      ['8', 'Protección por sobrecarga de corriente.', 'falla'],
      ['9', 'Protección por corriente máxima.', 'falla'],
      ['10', 'Falla de comunicación entre la placa exterior y la placa driver.', 'falla'],
      ['11', 'Falla de la EEPROM exterior.', 'falla'],
      ['12', 'Protección por temperatura exterior demasiado baja.', 'falla'],
      ['13', 'Protección por temperatura de descarga demasiado alta.', 'falla'],
      ['14', 'Falla del sensor de temperatura ambiente exterior.', 'falla'],
      ['15', 'Protección por temperatura de la carcasa del compresor demasiado alta.', 'falla'],
      ['16', 'Protección antihielo interior (frío) o por sobrecarga interior (calor).', 'falla'],
      ['17', 'Protección PFC.', 'falla'],
      ['18', 'Falla de arranque del compresor de continua.', 'falla'],
      ['19', 'Falla del driver del compresor.', 'falla'],
      ['20', 'Protección por rotor trabado del ventilador exterior.', 'falla'],
      ['21', 'Protección por sobrecarga de la serpentina exterior en frío.', 'falla'],
      ['22', 'Precalentamiento del compresor (normal con frío).', 'aviso'],
      ['24', 'Falla del chip de la placa exterior.', 'falla'],
      ['26', 'Sobretemperatura del disipador exterior.', 'falla'],
      ['27', 'Protección por presión del sistema demasiado alta.', 'falla'],
      ['33', 'Falla del sensor de temperatura ambiente interior.', 'falla'],
      ['34', 'Falla del sensor de serpentina interior.', 'falla'],
      ['36', 'Falla de comunicación entre unidad interior y exterior.', 'falla'],
      ['38', 'Falla de la EEPROM interior.', 'falla'],
      ['39', 'Motor del ventilador interior con funcionamiento anormal.', 'falla'],
      ['41', 'Falla de la protección de puesta a tierra interior.', 'falla'],
      ['E2', 'Protección por sobretemperatura del evaporador en calor (más de 63 °C en la cañería).', 'falla'],
      ['E4', 'Ventilador interior por debajo de 200 rpm.', 'falla'],
      ['EA', 'Falla de comunicación entre la placa del display y la placa de control.', 'falla']
    ]
  },
  {
    id: 'philco', trust: 'comunidad', name: 'Philco', aliases: ['philco'],
    models: 'Split inverter PHIN39HC2AWFPI (y los que comparten esa tabla)',
    note: 'Hay dos familias. La tabla de abajo es la del manual del PHIN39HC2AWFPI (ojo: ahí E1 es sensor, no comunicación). Los Philco inverter más nuevos de Newsan traen otro manual, con el mismo formato que Midea (E0, E1…, P1…, F1…, CL a las 240 h, nF a las 2880 h, EC fuga): para esos mirá la pestaña Midea como referencia. Solo encontramos una fuente que transcribe la tabla del PHIN39; no pudimos abrir el PDF original.',
    sources: [
      { title: 'Servidos · Códigos Philco PHIN, transcripción del manual Newsan/Pilisar PHIN39HC2AWFPI (revisado noviembre 2026)', url: 'https://servidos.ar/codigos-de-error/aire-acondicionado/philco-phin' },
      { title: 'Newsan · Manual original PHIN39HC2AWFPI (enlace que cita la fuente anterior)', url: 'https://magnoliapublic2.newsan.com.ar/dam/jcr:4a350803-fb87-4c38-9f1f-9081c4684ff9/PHIN39HC2AWFPI_PHILCO_MU_ALTA.pdf' },
      { title: 'Newsan · Manual de usuario Philco split inverter 91PHIN32H17N (oficial: EC, CL, nF y formato tipo Midea)', url: 'https://conocimiento.gruponewsan.com.ar/Base%20de%20Conocimiento/PHILCO/Climatizacion/Aire%20Acondicionado/Residencial/Split/Inverter/91PHIN32H17N/Manual%20de%20usuario%2091PHIN32H17N.pdf' }
    ],
    codes: [
      ['CL', 'Aviso de limpieza de filtro.', 'aviso'],
      ['E0', 'Falla de comunicación entre unidad interior y exterior.', 'falla'],
      ['E1', 'Falla del sensor de temperatura ambiente interior.', 'falla'],
      ['E2', 'Falla del sensor de serpentina interior (evaporador).', 'falla'],
      ['E3', 'Falla del sensor de serpentina exterior.', 'falla'],
      ['E4', 'Fuga de refrigerante o falla del circuito de refrigeración.', 'falla'],
      ['E6', 'Falla del motor del ventilador interior.', 'falla'],
      ['E7', 'Falla del sensor de temperatura ambiente exterior.', 'falla'],
      ['E8', 'Falla del sensor de temperatura de descarga del compresor.', 'falla'],
      ['E9', 'Falla del módulo IPM.', 'falla'],
      ['EA', 'Falla del detector de corriente de la unidad exterior.', 'falla'],
      ['EE', 'Falla de la EEPROM de la unidad exterior.', 'falla'],
      ['EF', 'Falla del motor del ventilador exterior.', 'falla'],
      ['EH', 'Falla del sensor de temperatura de succión de la unidad exterior.', 'falla']
    ]
  },
  {
    id: 'noblex', trust: 'oem', name: 'Noblex', aliases: ['noblex'],
    models: 'Split inverter de Newsan (por ejemplo 91NBXIN32H17N)',
    note: 'El manual oficial de Noblex (Newsan) solo explica EC y muestra el mismo formato de códigos que Midea (E0, E1…, P1…, F1…). Usá la pestaña Midea como referencia, sin confirmar, y verificá con el manual de service.',
    sources: [
      { title: 'Newsan · Manual de usuario Noblex split inverter 91NBXIN32H17N (oficial)', url: 'https://conocimiento.gruponewsan.com.ar/Base%20de%20Conocimiento/NOBLEX/Climatizacion/Aire%20Acondicionado/Residencial/Split/Inverter/91NBXIN32H17N/Manual%20de%20usuario%2091NBXIN32H17N.pdf' },
      { title: 'Midea · New Error Code System (Soporte Técnico de Midea), como referencia', url: 'https://uploads.prod01.london.platform-os.com/instances/827/assets/documentation/MURAL-XSA-12/Guide-depannage-Midea-Msag.pdf' }
    ],
    codes: [
      ['EC', 'Detección de fuga de refrigerante (lo dice el manual oficial).', 'falla'],
      ['E0, E1, E2…', 'Códigos de falla de la unidad: el manual oficial no los detalla. Referencia: misma numeración que Midea (pestaña Midea), sin confirmar.', 'falla'],
      ['P1, P2, P3… / F1, F2, F3…', 'Protecciones y fallas de la unidad exterior: el manual oficial no los detalla. Referencia: Midea, sin confirmar.', 'falla']
    ]
  }
].map(b => Object.freeze({ ...b, codes: Object.freeze(b.codes.map(([code, meaning, level]) => Object.freeze({ code, meaning, level }))) })));

// Marcas comunes en Argentina sin tabla de códigos que se pueda verificar. Se pueden cargar a mano desde el manual.
export const BRANDS_PENDING = Object.freeze([
  { name: 'Electra', aliases: ['electra'], why: 'El manual de Electra Inverter (Aires del Sur S.A., INV26 a INV67) no trae tabla de códigos: solo el aviso FC de limpieza de filtro (unas 200 horas) y el LED Run que parpadea durante el descongelamiento.' }
]);

// Nivel de confianza de cada marca, para mostrar en la app.
export const TRUST_LEVELS = Object.freeze({
  oficial: { label: 'Oficial', hint: 'Manual o página del fabricante (a veces en copia publicada por un comercio o distribuidor).' },
  comunidad: { label: 'Servicio técnico / comunidad', hint: 'Tablas de servicio técnico o repuestos que coinciden entre sí, sin documento oficial accesible.' },
  oem: { label: 'OEM compartido', hint: 'La marca usa la plataforma de otro fabricante: el manual oficial confirma el formato, el significado viene del fabricante original.' }
});

const norm = v => String(v || '').trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Busca la marca verificada que corresponde a lo escrito en la ficha del equipo («Samsung Wind-Free» → Samsung). */
export function findBrand(text) {
  const t = norm(text); if (!t) return null;
  // Gana el alias más largo que coincida («bgh silent air» → On/Off; «bgh silent air inverter» o «bgh» → Inverter).
  let best = null, len = -1;
  for (const b of ERROR_CODE_BRANDS) for (const a of b.aliases) if ((t === a || t.startsWith(`${a} `)) && a.length > len) { best = b; len = a.length; }
  return best;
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
