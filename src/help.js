import { get, put } from './db.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Cambio 124 (v0.6.18): textos reescritos en lenguaje simple y al día con la sincronización entre equipos.
const topics = [
  {group:'Conocé SIGESTEC',q:'¿Qué es SIGESTEC?',a:'Es una aplicación para ordenar tu trabajo técnico: clientes, inmuebles, trabajos, cálculos, unifilares, mediciones, presupuestos, materiales e instrumentos. Podés trabajar por oficio (electricidad, refrigeración y otros); los clientes y los inmuebles son los mismos para todos los oficios.'},
  {group:'Conocé SIGESTEC',q:'¿Necesito Internet para usarlo?',a:'No para el trabajo de todos los días. Una vez que abriste SIGESTEC con Internet, funciona aunque te quedes sin señal (por ejemplo, en una obra). Internet hace falta para instalarlo o actualizarlo, para iniciar sesión y para pasar tus datos a tus otros equipos.'},
  {group:'Datos y respaldos',q:'¿Dónde se guardan mis datos?',a:'Siempre en el equipo donde los cargás (la computadora o el celular). Si iniciás sesión y activás la sincronización entre equipos, además se guarda una copia en tu cuenta, para que los veas en todos tus equipos.'},
  {group:'Datos y respaldos',q:'¿Cómo paso mis datos a otro equipo?',a:'Lo más simple: iniciá sesión con la misma cuenta en los dos equipos y en cada uno entrá a Mi perfil → Sincronización entre equipos → «Activar sincronización». Desde ahí, lo que cargás en uno aparece en el otro (unos segundos después, si hay Internet). Sin cuenta, también podés descargar una copia de respaldo en un equipo y restaurarla en el otro.'},
  {group:'Datos y respaldos',q:'¿Qué se sincroniza y qué no?',a:'Se sincronizan clientes, inmuebles, trabajos, cálculos DPMS, dimensionamientos TP–TS, unifilares, mediciones, protocolos SRT, instrumentos, presupuestos, materiales, precios, tus datos de perfil con el logotipo, los oficios activos, los documentos emitidos con sus adjuntos y la papelera. No se sincronizan: los colores de la aplicación, el oficio que tenés elegido en ese momento ni los formularios a medio completar (esos quedan en el equipo donde los empezaste).'},
  {group:'Datos y respaldos',q:'¿Qué pasa si cambio lo mismo en dos equipos?',a:'SIGESTEC no pisa nada solo. Si un mismo registro se cambió en los dos equipos y quedó distinto, en la cabecera aparece «conflicto» y en Sincronización entre equipos te muestra qué datos son distintos para que elijas cuál versión conservar. La primera vez que vinculás un equipo nuevo es normal que aparezca «Mi perfil».'},
  {group:'Datos y respaldos',q:'¿Qué significa el texto de la cabecera (Sincronizado, por subir, sin conexión)?',a:'«Sincronizado»: todo está al día. «N cambios por subir»: hay cambios que todavía no llegaron a tu cuenta (se suben solos). «Sin conexión»: seguís trabajando normal y se sube cuando vuelva Internet. «Conflicto»: hay algo para que elijas. Tocando ese texto se abre la pantalla de sincronización.'},
  {group:'Datos y respaldos',q:'¿Cómo hago una copia de seguridad?',a:'En Configuración → Respaldo de datos tocá «Descargar copia de seguridad». Se descarga un archivo: guardalo en otro lugar seguro (un pendrive, tu correo o una carpeta en la nube). También podés programar copias automáticas en esa misma sección.'},
  {group:'Datos y respaldos',q:'¿Cómo restauro una copia?',a:'En Configuración → Respaldo de datos tocá «Restaurar desde archivo» y elegí el archivo de la copia. Antes de hacer nada, SIGESTEC te dice cuántos registros va a agregar o reemplazar. Si va a reemplazar algo distinto, primero descarga una copia de cómo estaba todo, por las dudas. No borra lo que no está en la copia. Si la sincronización está activa y la copia es más vieja que lo que hay en tu cuenta, te pregunta qué versión conservar.'},
  {group:'Organización',q:'¿Cómo mando un presupuesto o informe por WhatsApp o correo?',a:'Abrí el documento (presupuesto, informe, protocolo, listado o unifilar) y tocá «Compartir». En el celular se abre el menú para elegir WhatsApp, correo, Drive o la impresora, con el PDF listo. En una computadora que no tiene ese menú, el PDF se descarga y aparecen botones para abrir WhatsApp o el correo y adjuntarlo. Si el cliente tiene cargado su WhatsApp con el 54 adelante, se abre directo su chat. Para un PDF con texto que se pueda copiar, usá «Imprimir / Guardar PDF».'},
  {group:'Datos y respaldos',q:'¿Hay una copia de seguridad en la nube?',a:'Sí, si tenés la sincronización activa. Como en WhatsApp, SIGESTEC guarda solo una copia completa de tus datos en tu cuenta (por defecto una vez por semana) y conserva las últimas 5. Sirve para volver a cómo estaba todo hace unos días, aunque algo se haya borrado en todos tus equipos. La ves, la hacés al momento o la restaurás en Configuración › Respaldo de datos › Copia en la nube.'},
  {group:'Datos y respaldos',q:'Borré algo en un equipo, ¿dónde lo recupero?',a:'En la Papelera. Si tenés la sincronización activa, la papelera es la misma en todos tus equipos: lo que borraste en uno lo recuperás desde cualquiera, y al restaurarlo vuelve a aparecer en todos.'},
  {group:'Organización',q:'¿Cómo se vinculan clientes, inmuebles y trabajos?',a:'Cada cliente puede tener uno o más inmuebles, y cada trabajo se hace para un cliente en un inmueble. Las mediciones, presupuestos, listados y documentos quedan unidos a su trabajo.'},
  {group:'Organización',q:'¿Dónde cambio mis datos, mi logotipo o mis colores?',a:'En Mi perfil: tocá el botón de la cabecera (tu logo o tus iniciales) o la tarjeta «Mi perfil» del inicio. Ahí están tu cuenta, tus datos (nombre, nombre comercial, CUIT, teléfono, correo y domicilio), el logotipo y los colores que salen del logotipo. Otras combinaciones de colores se eligen en Configuración → Apariencia.'},
  {group:'Organización',q:'¿Cómo cambio de oficio?',a:'Con el selector «Oficio» de la cabecera. Para sumar o quitar oficios, entrá en Configuración → Oficios. Los clientes y los inmuebles son los mismos para todos los oficios; cada trabajo queda marcado con su oficio.'},
  {group:'Organización',q:'¿El unifilar queda guardado?',a:'Sí. Al tocar «Generar» el unifilar se guarda, y cuando lo volvés a abrir se muestra solo, sin tener que generarlo de nuevo. Si cambió el cálculo DPMS después, te avisa para que lo actualices.'},
  {group:'Instalación y actualizaciones',q:'¿Cómo instalo SIGESTEC en la computadora?',a:'Abrí SIGESTEC en Chrome o Edge. Si aparece el ícono de instalar en la barra de direcciones, o la opción «Instalar SIGESTEC» en el menú, tocála y confirmá. Queda un acceso como cualquier programa.'},
  {group:'Instalación y actualizaciones',q:'¿Cómo lo instalo en el celular (Android)?',a:'Abrí la dirección de SIGESTEC en Chrome. En el menú (los tres puntos) elegí «Instalar aplicación» o «Agregar a pantalla principal» y confirmá.'},
  {group:'Instalación y actualizaciones',q:'¿Es una aplicación de Play Store?',a:'No. Se instala desde el navegador y funciona igual que una aplicación, pero todavía no está publicada en Google Play.'},
  {group:'Instalación y actualizaciones',q:'¿Cómo actualizo SIGESTEC?',a:'Se actualiza sola cuando la abrís con Internet. Si seguís viendo la versión anterior, cerrala del todo y volvé a abrirla; a veces hace falta hacerlo dos veces.'},
  {group:'Instalación y actualizaciones',q:'¿Qué hago si no carga o se ve una versión vieja?',a:'Revisá la conexión y volvé a cargar. Si sigue igual, cerrá SIGESTEC y abrilo de nuevo. Antes de borrar los datos del navegador o desinstalarlo, asegurate de tener una copia de respaldo o la sincronización al día: borrar los datos del sitio borra lo que está guardado en ese equipo.'}
];

const guideSections = [
  {title:'Primeros pasos',body:'Cargá tus datos (nombre, nombre comercial, contacto); después los cambiás cuando quieras en Mi perfil. En Configuración elegí tus oficios y los colores. Si vas a usar SIGESTEC en más de un equipo, iniciá sesión y activá la sincronización en Mi perfil.'},
  {title:'Clientes e inmuebles',body:'Primero cargá el cliente y después sus inmuebles (domicilios). Así cada trabajo y cada documento queda ordenado por cliente y por lugar.'},
  {title:'Trabajos y documentación',body:'Cada intervención es un trabajo, unido a un cliente, un inmueble y un oficio. Desde Gestión documental ves la documentación, los presupuestos y los listados de materiales de cada trabajo.'},
  {title:'Operaciones técnicas',body:'En Electricidad están los cálculos (DPMS y alimentador TP–TS), el generador de unifilares y las mediciones e inspecciones. Los otros oficios ya tienen su espacio y se van a ir completando.'},
  {title:'Presupuestos y materiales',body:'En Gestión documental → Presupuestos armás presupuestos con mano de obra, materiales y servicios. Cada presupuesto recibe un número (por ejemplo 0007/2026). Si dos equipos llegaran a usar el mismo número sin Internet, la lista te avisa y te ofrece darle un número nuevo.'},
  {title:'Varios equipos y copias de seguridad',body:'Con la sincronización activa, tus datos están en este equipo y en tu cuenta. Igual conviene descargar una copia de respaldo de vez en cuando y guardarla fuera del equipo. No borres los datos del navegador sin tener la copia o la sincronización al día.'}
];

export async function showWelcomeTour(root, onFinish, {force=false}={}) {
  const state = await get('settings','help-tour-completed');
  if (state?.value === true && !force) return;
  const steps = [
    ['Bienvenido a SIGESTEC','Un espacio para organizar tu actividad técnica: clientes, inmuebles, trabajos, documentación y herramientas.'],
    ['Organizá tus clientes e inmuebles','Registrá personas u organizaciones y sus domicilios. Esa información se comparte entre los espacios de oficio.'],
    ['Gestioná trabajos y documentos','Cada intervención puede tener su expediente, mediciones, presupuestos, materiales e informes vinculados.'],
    ['Trabajá por especialidad','Elegí el oficio desde la cabecera. Electricidad cuenta con herramientas técnicas; otros espacios se irán completando por etapas.'],
    ['Tus datos, en todos tus equipos','Todo se guarda en este equipo y funciona sin Internet. Si querés usar SIGESTEC en la PC y en el celular, iniciá sesión y activá la sincronización en Mi perfil.']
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
  <section class="panel help-status"><h2>Estado de las funciones</h2><p>SIGESTEC funciona sin Internet, guarda copias de respaldo y, con tu cuenta, sincroniza tus datos entre la computadora y el celular. Todavía no está publicada en Play Store.</p></section>`;
  root.querySelector('#help-home').onclick=onHome;
  root.querySelector('#repeat-tour').onclick=()=>startTour?.();
  const list=root.querySelector('#help-faq-list'), search=root.querySelector('#help-search-input'), noResults=root.querySelector('#help-no-results');
  const draw=()=>{const query=search.value.trim().toLocaleLowerCase('es');const filtered=topics.filter(item=>`${item.group} ${item.q} ${item.a}`.toLocaleLowerCase('es').includes(query));list.innerHTML=filtered.map(item=>`<details class="help-faq-item"><summary><span class="help-faq-group">${esc(item.group)}</span>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('');noResults.hidden=filtered.length>0;};
  search.addEventListener('input',draw);draw();
}
