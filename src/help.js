import { get, put } from './db.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const topics = [
  {group:'Conocé SIGESTEC',q:'¿Qué es SIGESTEC?',a:'SIGESTEC es un sistema de gestión técnica para organizar clientes, inmuebles, trabajos, documentación, presupuestos, materiales, mediciones e instrumentos. Su estructura permite trabajar por espacios de oficio y mantener compartidos los datos generales del cliente y del inmueble.'},
  {group:'Conocé SIGESTEC',q:'¿Necesito Internet para usarlo?',a:'No para el trabajo cotidiano una vez que la aplicación y sus recursos ya se descargaron. SIGESTEC guarda los datos en el navegador de este dispositivo y puede funcionar sin conexión. Internet sí puede ser necesario para la primera carga, publicar/obtener actualizaciones y otras funciones externas que se incorporen en el futuro.'},
  {group:'Datos y respaldos',q:'¿Dónde se guardan mis datos?',a:'Los registros se guardan localmente en la base de datos del navegador (IndexedDB) de este dispositivo. No se envían automáticamente a un servidor. Por eso, los datos de una computadora no aparecen por sí solos en otro equipo.'},
  {group:'Datos y respaldos',q:'¿Cómo hago una copia de seguridad?',a:'Entrá en Configuración → Respaldo de datos y elegí “Descargar copia de seguridad”. Guardá el archivo en otro lugar seguro, por ejemplo una unidad externa o un servicio de almacenamiento en la nube. El respaldo automático también puede configurarse desde esa misma sección.'},
  {group:'Datos y respaldos',q:'¿Cómo restauro una copia?',a:'En Configuración → Respaldo de datos elegí “Restaurar desde archivo” y seleccioná el JSON exportado previamente. La restauración incorpora los registros del respaldo y reemplaza los que tengan el mismo identificador; no elimina los demás datos.'},
  {group:'Datos y respaldos',q:'¿Qué pasa si cambio de computadora o teléfono?',a:'La instalación nueva comienza con su propio almacenamiento local. Para trasladar información, generá una copia de seguridad en el dispositivo anterior y restaurala en el nuevo. No existe todavía sincronización automática entre dispositivos.'},
  {group:'Organización',q:'¿Cómo se vinculan clientes, inmuebles y trabajos?',a:'Los clientes pueden tener inmuebles asociados y los trabajos pueden relacionarse con el cliente y el inmueble donde se realiza la intervención. Las mediciones, presupuestos, listados y documentos pueden conservar vínculos directos o heredados desde el trabajo, según el tipo de registro.'},
  {group:'Organización',q:'¿Dónde cambio mis datos, mi logotipo o mis colores?',a:'En Mi perfil: tocá el botón con la silueta de la cabecera o la tarjeta “Mi perfil” del inicio. Ahí están tu cuenta y acceso, tus datos (nombre, nombre comercial, CUIT, teléfono, correo y domicilio), el logotipo y los colores generados desde tu logotipo. Funciona igual si trabajás como invitado. Las paletas predefinidas se eligen en Configuración → Apariencia.'},
  {group:'Organización',q:'¿Cómo cambio el oficio o espacio de trabajo?',a:'Usá el selector “Oficio” de la cabecera. Para habilitar o deshabilitar espacios, entrá en Configuración y revisá la sección de oficios activos. Clientes e inmuebles son compartidos; los trabajos se identifican por oficio.'},
  {group:'Instalación y actualizaciones',q:'¿Cómo instalo SIGESTEC en Windows?',a:'Abrí SIGESTEC desde Chrome o Edge. Si el navegador ofrece el icono de instalación en la barra de direcciones o la opción “Instalar SIGESTEC” en el menú, elegila y confirmá. La instalación PWA crea un acceso como aplicación, pero sigue utilizando el navegador y su almacenamiento.'},
  {group:'Instalación y actualizaciones',q:'¿Cómo lo instalo en Android?',a:'Abrí la dirección de SIGESTEC en Chrome. Desde el menú del navegador elegí “Instalar aplicación” o “Agregar a pantalla principal”, según la versión, y confirmá. La disponibilidad de opciones puede variar entre dispositivos.'},
  {group:'Instalación y actualizaciones',q:'¿La PWA es lo mismo que una aplicación de Play Store?',a:'No. Una PWA se instala desde el navegador y utiliza tecnologías web. SIGESTEC todavía no es una aplicación publicada en Google Play Store.'},
  {group:'Instalación y actualizaciones',q:'¿Cómo actualizo SIGESTEC?',a:'Cuando se publica una versión nueva, abrí SIGESTEC con conexión a Internet y recargá la aplicación. Si seguís viendo una versión anterior, cerrá la pestaña o ventana, volvé a abrirla y esperá unos segundos para que el Service Worker actualice los recursos.'},
  {group:'Instalación y actualizaciones',q:'¿Qué hago si la aplicación no carga o muestra una versión anterior?',a:'Primero comprobá la conexión y volvé a cargar. Si el problema continúa, cerrá SIGESTEC y abrilo nuevamente. Antes de borrar datos del navegador o desinstalar la PWA, asegurate de tener un respaldo actualizado: borrar los datos del sitio puede eliminar la información local.'},
  {group:'Estado del sistema',q:'¿La sincronización entre dispositivos ya está disponible?',a:'No. La versión actual funciona con almacenamiento local por dispositivo y permite trasladar información mediante copias de seguridad. La sincronización real requiere una etapa futura de autenticación, servidor y resolución de conflictos.'}
];

const guideSections = [
  {title:'Primeros pasos',body:'Completá la identidad del profesional o empresa en el inicio; después podés cambiarla en Mi perfil. Luego revisá Configuración para definir los oficios activos y la apariencia. Desde el panel principal ingresá al área que necesites.'},
  {title:'Clientes e inmuebles',body:'Registrá primero al cliente y luego asociá sus inmuebles. Esto permite organizar trabajos y documentación por persona/organización y por domicilio.'},
  {title:'Trabajos y documentación',body:'Creá un expediente para registrar una intervención y asociarlo al cliente, inmueble y oficio. Desde Gestión documental podés consultar documentación técnica, presupuestos y listados de materiales.'},
  {title:'Operaciones técnicas',body:'En el espacio Electricidad se accede a cálculos eléctricos y al centro de mediciones e inspecciones. Los demás oficios pueden estar habilitados como espacios iniciales aunque todavía no tengan todas sus herramientas específicas.'},
  {title:'Presupuestos y materiales',body:'Desde Gestión documental → Presupuestos podés administrar mano de obra, materiales y servicios. Los listados de materiales y presupuestos se vinculan a sus datos asociados cuando se completa esa información.'},
  {title:'Respaldo y seguridad de datos',body:'Generá respaldos periódicos y conservá al menos una copia fuera del dispositivo. No borres los datos del navegador ni reinstales sin verificar antes que el respaldo esté disponible.'}
];

export async function showWelcomeTour(root, onFinish, {force=false}={}) {
  const state = await get('settings','help-tour-completed');
  if (state?.value === true && !force) return;
  const steps = [
    ['Bienvenido a SIGESTEC','Un espacio para organizar tu actividad técnica: clientes, inmuebles, trabajos, documentación y herramientas.'],
    ['Organizá tus clientes e inmuebles','Registrá personas u organizaciones y sus domicilios. Esa información se comparte entre los espacios de oficio.'],
    ['Gestioná trabajos y documentos','Cada intervención puede tener su expediente, mediciones, presupuestos, materiales e informes vinculados.'],
    ['Trabajá por especialidad','Elegí el oficio desde la cabecera. Electricidad cuenta con herramientas técnicas; otros espacios se irán completando por etapas.'],
    ['Tus datos permanecen en este dispositivo','SIGESTEC trabaja localmente y permite exportar respaldos. La sincronización automática entre dispositivos todavía no está disponible.']
  ];
  let index=0;
  const overlay=document.createElement('div'); overlay.className='help-tour-overlay'; overlay.setAttribute('role','dialog'); overlay.setAttribute('aria-modal','true'); overlay.setAttribute('aria-label','Recorrido inicial de SIGESTEC');
  const finish=async()=>{await put('settings',{key:'help-tour-completed',value:true});overlay.remove();onFinish?.();};
  const paint=()=>{const [title,body]=steps[index];overlay.innerHTML=`<section class="help-tour-card"><p class="eyebrow">RECORRIDO INICIAL · ${index+1} DE ${steps.length}</p><div class="help-tour-progress">${steps.map((_,i)=>`<i class="${i<=index?'active':''}"></i>`).join('')}</div><h2>${title}</h2><p>${body}</p><div class="help-tour-actions"><button type="button" class="secondary" data-skip>Omitir recorrido</button><div><button type="button" class="secondary" data-prev ${index===0?'disabled':''}>Anterior</button><button type="button" class="primary" data-next>${index===steps.length-1?'Finalizar':'Siguiente'}</button></div></div></section>`;
    overlay.querySelector('[data-skip]').onclick=finish;
    overlay.querySelector('[data-prev]').onclick=()=>{if(index>0){index--;paint();}};
    overlay.querySelector('[data-next]').onclick=()=>{if(index<steps.length-1){index++;paint();}else finish();};
  };
  paint();document.body.append(overlay);
}

export function renderHelp(root, onHome, {startTour}={}) {
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">CENTRO DE AYUDA</p><h1>Ayuda y tutoriales</h1><p class="muted">Guías breves para conocer y aprovechar SIGESTEC.</p></div><button class="secondary" id="help-home">← Inicio</button></div>
  <section class="help-hero panel"><div><p class="eyebrow">ASISTENCIA INTEGRADA</p><h2>¿En qué podemos ayudarte?</h2><p class="muted">Consultá cómo empezar, organizar tus datos y mantenerlos protegidos.</p></div><button class="primary" id="repeat-tour">Repetir recorrido inicial</button></section>
  <section class="help-section"><h2>Guías de uso</h2><div class="help-guide-grid">${guideSections.map((item,i)=>`<details class="help-guide"><summary>${esc(item.title)}</summary><p>${esc(item.body)}</p></details>`).join('')}</div></section>
  <section class="help-section"><div class="help-faq-heading"><div><h2>Preguntas frecuentes</h2><p class="muted">Buscá por palabra o tema.</p></div><label class="help-search"><span class="sr-only">Buscar en preguntas frecuentes</span><input id="help-search-input" type="search" placeholder="Buscar una pregunta…"></label></div><div id="help-faq-list"></div><p class="local-note" id="help-no-results" hidden>No encontramos preguntas que coincidan con esa búsqueda.</p></section>
  <section class="panel help-status"><h2>Estado de las funciones</h2><p>SIGESTEC funciona localmente y permite exportar/restaurar respaldos. La sincronización automática entre dispositivos y la publicación como aplicación en Play Store todavía no están disponibles.</p></section>`;
  root.querySelector('#help-home').onclick=onHome;
  root.querySelector('#repeat-tour').onclick=()=>startTour?.();
  const list=root.querySelector('#help-faq-list'), search=root.querySelector('#help-search-input'), noResults=root.querySelector('#help-no-results');
  const draw=()=>{const query=search.value.trim().toLocaleLowerCase('es');const filtered=topics.filter(item=>`${item.group} ${item.q} ${item.a}`.toLocaleLowerCase('es').includes(query));list.innerHTML=filtered.map(item=>`<details class="help-faq-item"><summary><span class="help-faq-group">${esc(item.group)}</span>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('');noResults.hidden=filtered.length>0;};
  search.addEventListener('input',draw);draw();
}
