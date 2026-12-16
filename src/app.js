import { get, put } from './db.js';
import { TRADE_CATALOG, normalizeWorkspaceConfig, tradeLabel } from './workspaces.js';
import { renderClients } from './clients.js';
import { renderProperties } from './properties.js';
import { renderJobs, renderMeasurementsHub, renderDocumentsHub } from './jobs.js';
import { renderInstruments } from './instruments.js';
import { renderLabor } from './labor.js';
import { renderHelp, showWelcomeTour } from './help.js';
import { renderUnifilar } from './unifilar.js';
import { renderRefrigerationRoot } from './refrigeration.js';
import { renderGasRoot } from './gas.js';   // Cambio 147
import { renderConstructionRoot } from './construction.js';   // Cambio 154
import { renderPlumbingRoot } from './plumbing.js';   // Cambio 162
import { renderCalculator } from './calculator.js';   // Cambio 176: calculadora por oficio (reemplaza la entrada del Cambio 174)
import { renderTrash } from './trash-ui.js';
import { DEFAULT_SUPABASE_CONFIG } from './supabase-connection.js';
import { getCurrentUser, getPlatformAccess, completeOAuthRedirect, cleanOAuthParams } from './supabase-auth.js';
import { app, safe, initials } from './app-context.js';
import { applyAppearance } from './appearance.js';
import { runScheduledBackup } from './backup.js';
import { startCloudBackupSchedule } from './cloud-backup.js';
import { renderAccessGate, restoreFromAccount, linkInBackground } from './account.js';
import { renderProfile } from './profile.js';
import { renderSetup, renderSettings } from './settings.js';
import { installSyncIndicator, renderSync } from './sync-ui.js';
import { startAutoSync } from './sync.js';
import { renderAbout } from './about.js';
import { countVisit, mountHomeUsageCard, renderUsageStats } from './usage-stats.js';   // Cambio 172
import { startTransferReceiver, showMoveNotice } from './mudanza.js';   // Cambio 186

// Cambio 118 (v0.6.11): app.js quedó con el arranque, la navegación y el inicio. Cuenta y acceso: account.js;
// configuración: settings.js; respaldo: backup.js; apariencia: appearance.js; estado compartido: app-context.js.
const root = app.root;

async function saveWorkspaceConfig(next) {
  app.workspaceConfig=normalizeWorkspaceConfig(next);
  await put('settings',{key:'workspaces',value:app.workspaceConfig});
  renderWorkspaceSwitcher();
}
function renderWorkspaceSwitcher(){
  const select=document.querySelector('#workspace-switcher');
  if(!select)return;
  select.innerHTML=app.workspaceConfig.activeTrades.map(id=>`<option value="${id}">${tradeLabel(id)}</option>`).join('');
  select.value=app.workspaceConfig.currentTrade;
  select.disabled=app.workspaceConfig.activeTrades.length<2;
  select.title=app.workspaceConfig.activeTrades.length<2?'Activá otro oficio en Configuración para cambiar de espacio':'Cambiar espacio de trabajo';
}

const modules = [
  {id:'clients', title:'Clientes', desc:'Personas y organizaciones', icon:'♙'},
  {id:'properties', title:'Inmuebles', desc:'Domicilios y propiedades', icon:'⌂'},
  {id:'papers', title:'Gestión documental', desc:'Expedientes, documentación técnica y presupuestos', icon:'▤'},
  {id:'field', title:'Operaciones técnicas', desc:'Herramientas, cálculos, mediciones y ensayos por especialidad', icon:'⌁'},
  {id:'instruments', title:'Instrumentos de medición', desc:'Biblioteca personal de equipos', icon:'⌁'},
  {id:'trash', title:'Papelera', desc:'Registros eliminados: restaurar o eliminar definitivamente', icon:'⌫'},
  {id:'profile', title:'Mi perfil', desc:'Datos, logotipo, colores y cuenta', icon:'☺'},
  {id:'settings', title:'Configuración', desc:'Oficios, apariencia, respaldo y preferencias', icon:'⚙'},
  {id:'about', title:'Acerca de', desc:'Quién hace SIGESTEC y cómo contactarlo', icon:'ⓘ'}  // Cambio 146
];

async function init() {
  installSectionNavigation();
  document.querySelector('#home-shortcut').onclick = () => renderHome();
  document.querySelector('#account-shortcut').onclick = () => navigate('account');
  document.querySelector('#settings-shortcut').onclick = () => navigate('settings');
  document.querySelector('#help-shortcut').onclick = () => navigate('help');
  document.querySelector('#calc-shortcut')?.addEventListener('click', () => navigate('calculator'));   // Cambio 176
  // Cambio 146: enlace «Acerca de» del pie; desde la pantalla de acceso vuelve a ella.
  document.querySelector('#footer-about')?.addEventListener('click', () => root.querySelector('.access-gate') ? renderAbout(root, () => renderAccessGate()) : navigate('about'));
  // Cambio 143: pedir al navegador que NO borre los datos de SIGESTEC cuando le falta espacio en el disco.
  // Sin este pedido, Chrome puede vaciar los datos del sitio (base local y sesión) y la app aparece como recién instalada.
  navigator.storage?.persisted?.().then(ok => ok || navigator.storage.persist()).catch(() => {});
  installSyncIndicator();  // Cambio 122: el indicador de conexión muestra también el estado de la sincronización
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(registration => registration.update())
      .catch(error => console.warn('No se pudo actualizar el Service Worker:', error));
  }
  startTransferReceiver();  // Cambio 186: pestaña abierta desde la dirección vieja para recibir los datos
  const savedConnection = await get('sync_state','connection');
  if (!savedConnection?.value) await put('sync_state',{key:'connection',value:DEFAULT_SUPABASE_CONFIG});
  let identity = await get('settings', 'identity');
  const accessMode = await get('settings','access-mode');
  const appearance = await get('settings', 'appearance');
  const workspaceRecord = await get('settings','workspaces');
  app.workspaceConfig = normalizeWorkspaceConfig(workspaceRecord?.value || {});
  await put('settings',{key:'workspaces',value:app.workspaceConfig});
  renderWorkspaceSwitcher();
  document.querySelector('#workspace-switcher')?.addEventListener('change', async e=>{
    await saveWorkspaceConfig({...app.workspaceConfig,currentTrade:e.target.value});
    const area=currentArea();
    if(area==='calculator') await navigate('calculator');   // Cambio 176: la calculadora sigue al oficio
    else if(area==='electricity' || area==='field') await navigate('field');
    else if(area==='papers' && root.querySelector('h1')?.textContent?.trim()==='Presupuestos') await renderLabor(root,renderHome,{tradeId:app.workspaceConfig.currentTrade});
    else if(area==='papers' && /^Documentación ·/.test(root.querySelector('h1')?.textContent?.trim()||'')) await renderDocumentsHub(root,renderHome,(jobId)=>{const jobsReturn=()=>renderDocumentsHub(root,renderHome,()=>{});import('./jobs.js').then(m=>m.openJob(root,jobId,jobsReturn,renderHome));});
    else if(area==='instruments') await navigate('instruments');  // Cambio 131: los instrumentos cambian con el oficio
    else if(area==='home') await renderHome();
  });
  applyAppearance(appearance?.value || {});
  // Cambio 119: vuelta desde Google (?code=…) o error del proveedor. Se limpia la dirección en ambos casos.
  const oauth = await completeOAuthRedirect().catch(error => ({ error: error.message }));
  if (oauth) { cleanOAuthParams(); if (oauth.signedIn) await put('settings',{key:'access-mode',value:'account'}); }
  const user = await getCurrentUser().catch(()=>null);
  // Cambio 142: sesión iniciada en un equipo vacío (por ejemplo, al volver de Google): se traen los datos de la cuenta.
  if (user && !identity?.value?.completed && !oauth?.error && (await restoreFromAccount({ fromLogin: true }))?.linked) identity = await get('settings', 'identity');
  app.platformAccess = user ? await getPlatformAccess().catch(()=>null) : null;
  app.currentUser = user; await updateAccountButton(identity?.value || {}, user);
  countVisit();  // Cambio 172: anota la visita en segundo plano (sin datos personales)
  if (oauth?.error) {
    if (identity?.value?.completed) { updateBrand(identity.value); await renderProfile(oauth.error); }
    else await renderAccessGate(oauth.error);
  }
  else if (!identity?.value?.completed && !accessMode?.value && !user) await renderAccessGate();
  else if (!identity?.value?.completed) { await renderSetup(); }
  else if (new URLSearchParams(location.search).get('abrir') === 'calculadora') {   // Cambio 176: acceso directo del ícono de la app
    updateBrand(identity.value); history.replaceState(null, '', location.pathname + location.hash); await navigate('calculator');
  }
  else { updateBrand(identity.value); await renderHome(); await showWelcomeTour(root); }
  showMoveNotice({ signedIn: !!user }).catch(() => {});  // Cambio 186: aviso de mudanza en la dirección vieja
  startAutoSync();
  if (user) linkInBackground({ fromLogin: !!oauth?.signedIn });  // Cambio 143: con sesión, la sincronización se activa sola
  startCloudBackupSchedule();  // Cambio 126: copia automática en la nube
  await runScheduledBackup();
}
// Cambio 119: el botón de la cabecera sirve para ingresar (sin sesión) y para abrir Mi perfil (con sesión).
const PERSON_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg>';
async function updateAccountButton(identity, user = app.currentUser) {
  const button = document.querySelector('#account-shortcut'); if (!button) return;
  if (!identity) identity = (await get('settings','identity'))?.value || {};
  const name = identity.name || identity.tradeName || user?.email || '';
  const avatar = !user ? PERSON_ICON : identity.logo ? `<img src="${safe(identity.logo)}" alt="">` : `<span class="account-initials">${safe(initials(name))}</span>`;
  button.classList.toggle('signed-in', !!user);
  button.innerHTML = `<span class="account-avatar" aria-hidden="true">${avatar}</span><span class="account-label">${user ? 'Mi perfil' : 'Ingresar'}</span>`;
  button.setAttribute('aria-label', user ? `Mi perfil (${user.email || 'cuenta conectada'})` : 'Ingresar o crear cuenta');
  button.title = user ? `Mi perfil · ${user.email || 'cuenta conectada'}` : 'Ingresar con Google o con tu correo, o ver tu perfil';
}
function updateBrand(identity = {}) {
  updateAccountButton(identity);
  // La cabecera identifica exclusivamente al sistema. La identidad del usuario
  // se presenta en el banner del inicio y no duplica la marca SIGESTEC.
  const home = document.querySelector('.welcome');
  if (home) renderWelcomeIdentity(home, identity);
}
function renderWelcomeIdentity(home, identity = {}) {
  const personalName = identity.name || identity.tradeName || 'Tu espacio de trabajo';
  const businessName = identity.tradeName && identity.tradeName !== identity.name ? identity.tradeName : '';
  const logo = identity.logo ? `<img class="welcome-logo" src="${safe(identity.logo)}" alt="Logotipo de ${safe(businessName || personalName)}">` : '';
  home.innerHTML = `<div class="welcome-copy"><p class="eyebrow">PANEL PRINCIPAL</p><h1>${safe(personalName)}</h1>${businessName ? `<p class="welcome-business-name">${safe(businessName)}</p>` : ''}</div>${logo ? `<div class="welcome-branding">${logo}</div>` : ''}`;
}

async function navigate(id) {
  if (id === 'home') return renderHome();
  if (id === 'electricity') return renderElectricityRoot();
  if (id === 'refrigeration') return renderRefrigerationRoot(root, renderHome);
  if (id === 'gas') return renderGasRoot(root, renderHome);
  if (id === 'construction') return renderConstructionRoot(root, renderHome);
  if (id === 'plumbing') return renderPlumbingRoot(root, renderHome);
  if (id === 'clients') return renderClients(root, renderHome);
  if (id === 'properties') return renderProperties(root, renderHome);
  if (id === 'jobs') return renderJobs(root, renderHome);
  if (id === 'papers') { root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">GESTIÓN DOCUMENTAL Y COMERCIAL</p><h1>Gestión documental</h1><p class="muted">Expedientes, documentación técnica y presupuestos de cada trabajo.</p></div><button class="secondary" id="back-home">← Inicio</button></div><section class="module-grid"><button class="module-card" id="open-jobs"><span class="module-icon">▤</span><strong>Expedientes de trabajo</strong><small>Legajo de cada intervención, vinculado al cliente y al inmueble.</small></button><button class="module-card" id="open-documents"><span class="module-icon">▧</span><strong>Documentación técnica</strong><small>Informes, protocolos, registros y documentos de los trabajos.</small></button><button class="module-card" id="open-budgets"><span class="module-icon">$</span><strong>Presupuestos</strong><small>Mano de obra, materiales y servicios.</small></button></section>`; root.querySelector('#back-home').onclick=renderHome; root.querySelector('#open-jobs').onclick=()=>renderJobs(root,renderHome); root.querySelector('#open-documents').onclick=()=>renderDocumentsHub(root,renderHome,(jobId)=>{const jobsReturn=()=>renderDocumentsHub(root,renderHome,()=>{});import('./jobs.js').then(m=>m.openJob(root,jobId,jobsReturn,renderHome));}); root.querySelector('#open-budgets').onclick=()=>renderLabor(root,renderHome,{tradeId:app.workspaceConfig.currentTrade}); return; }
  if (id === 'field') {
    const trade=app.workspaceConfig.currentTrade;
    if(trade==='electricity') return renderElectricityRoot();
    if(trade==='refrigeration') return renderRefrigerationRoot(root,renderHome);  // Cambio 130
    if(trade==='gas') return renderGasRoot(root,renderHome);  // Cambio 147
    if(trade==='construction') return renderConstructionRoot(root,renderHome);  // Cambio 154
    if(trade==='plumbing') return renderPlumbingRoot(root,renderHome);  // Cambio 162
    root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">ESPACIO DE TRABAJO</p><h1>${tradeLabel(trade)}</h1><p class="muted">Este oficio ya está habilitado como espacio independiente.</p></div></div><section class="panel trade-context"><strong>${tradeLabel(trade)} · espacio inicial</strong><p class="muted">La estructura de trabajo está preparada. Sus herramientas, catálogos y formularios específicos se incorporarán en su etapa correspondiente. Los clientes e inmuebles continúan siendo compartidos.</p><p class="local-note">Mientras tanto podés registrar trabajos de este oficio desde Gestión documental → Expedientes de trabajo.</p><button class="primary" id="open-trade-jobs">Ver trabajos de ${tradeLabel(trade)}</button></section>`;
    root.querySelector('#open-trade-jobs').onclick=()=>renderJobs(root,renderHome,null,trade);
    return;
  }
  if (id === 'settings') return renderSettings();
  if (id === 'sync') return renderSync();
  if (id === 'account' || id === 'profile') return renderProfile();
  // Cambio 173: la vieja «Administración de plataforma» pedía un código TOTP y en el celular de Juan fallaba (HTTP 405).
  // Su tarjeta ya no se muestra; si algo llega a ese destino, abre las estadísticas, que no piden ese paso.
  if (id === 'platform-admin') return renderUsageStats(root, renderHome);
  if (id === 'calculator') return renderCalculator(root, renderHome, app.workspaceConfig.currentTrade);   // Cambio 176
  if (id === 'trash') return renderTrash(root, renderHome);
  if (id === 'about') return renderAbout(root, renderHome);  // Cambio 146
  if (id === 'usage-stats') return renderUsageStats(root, renderHome);  // Cambio 172: solo la cuenta del dueño
  if (id === 'help') return renderHelp(root,renderHome,{startTour:()=>showWelcomeTour(root,null,{force:true})});
  if (id === 'instruments') return renderInstruments(root, renderHome);
  if (id === 'labor') return renderLabor(root, renderHome,{tradeId:app.workspaceConfig.currentTrade});
  if (id === 'finance' || id === 'labor') return renderLabor(root,renderHome,{tradeId:app.workspaceConfig.currentTrade});
  const item = modules.find(m => m.id === id);
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">MÓDULO</p><h1>${item.title}</h1><p class="muted">${item.desc}</p></div><button class="secondary" id="back-home">← Inicio</button></div><section class="panel coming"><div class="empty-icon">${item.icon}</div><h2>Módulo previsto para una próxima etapa</h2><p>La arquitectura ya reserva este espacio. Lo incorporaremos sin rehacer el núcleo de la aplicación.</p></section>`;
  root.querySelector('#back-home').onclick = renderHome;
}
function renderElectricityRoot() {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">OPERACIONES TÉCNICAS</p><h1>Electricidad</h1><p class="muted">Herramientas para el análisis y la verificación de instalaciones.</p></div></div><section class="module-grid"><button class="module-card" id="open-dpms"><span class="module-icon">∑</span><strong>Cálculos eléctricos</strong><small>DPMS y dimensionamiento.</small></button><button class="module-card" id="open-measurements"><span class="module-icon">▧</span><strong>Mediciones e inspecciones</strong><small>PAT, diferenciales, aislación, continuidad, tensión y verificaciones.</small></button><button class="module-card" id="open-unifilar"><span class="module-icon">⌁</span><strong>Esquemas unifilares</strong><small>Configuración, validación y generación de esquemas desde DPMS.</small></button><button class="module-card" id="open-electric-calc"><span class="module-icon">⌀</span><strong>Calculadora</strong><small>Caída de tensión, cables, protecciones, jabalinas y más, sin cliente. Con modo clase.</small></button></section>`;
  root.querySelector('#open-dpms').onclick=()=>renderJobs(root,()=>navigate('electricity'));
  root.querySelector('#open-measurements').onclick=()=>renderMeasurementsHub(root,()=>navigate('electricity'),()=>navigate('electricity'));
  root.querySelector('#open-unifilar').onclick=()=>renderUnifilar(root,()=>navigate('electricity'));
  root.querySelector('#open-electric-calc').onclick=()=>navigate('calculator');   // Cambio 176
}

function currentArea() {
  if (root.querySelector('.calc-screen')) return 'calculator';   // Cambio 176
  const h = root.querySelector('h1')?.textContent?.trim().toLocaleLowerCase('es') || '';
  const eyebrow = root.querySelector('.eyebrow')?.textContent?.toLocaleLowerCase('es') || '';
  const allText = `${h} ${eyebrow}`;
  const matchedTrade=TRADE_CATALOG.find(t=>h===t.label.toLocaleLowerCase('es'));
  if(matchedTrade)return matchedTrade.id==='electricity'?'electricity':'field';
  if (/presupuesto|document|expediente|carpeta de trabajo/.test(allText)) return 'papers';
  if (/medicion|inspeccion|ensayo|protocolo|dpms|cálculo|calculo|electricidad|trabajo ·/.test(allText)) return 'electricity';
  if (/trabajos/.test(allText)) return 'papers';
  if (/cliente/.test(allText)) return 'clients';
  if (/inmueble|propiedad/.test(allText)) return 'properties';
  if (/instrument/.test(allText)) return 'instruments';
  if (/configuración|preferencias/.test(allText)) return 'settings';
  if (/papelera/.test(allText)) return 'trash';
  if (/acerca de/.test(allText)) return 'about';
  return 'home';
}
function installSectionNavigation() {
  const observer = new MutationObserver(() => {
    if (!root.firstElementChild || root.querySelector('.sigestec-section-nav')) return;
    // El panel principal no necesita controles de retorno: ya es la raíz de navegación.
    if (root.querySelector('.welcome')) return;
    const area = currentArea();
    const nav = document.createElement('nav'); nav.className='sigestec-section-nav'; nav.setAttribute('aria-label','Navegación de sección');
    nav.innerHTML = `<button type="button" class="secondary" data-nav-back>← Atrás</button>`;
    nav.querySelector('[data-nav-back]').onclick = () => {
      const legacy = [...root.querySelectorAll('button')].find(b => b !== nav.querySelector('[data-nav-back]') && (b.id === 'back-home' || b.id?.startsWith('back-') || b.id?.endsWith('-back') || b.id === 'srt-back' || b.id === 'dpms-back'));
      if (legacy) legacy.click(); else renderHome();
    };
    root.insertBefore(nav,root.firstElementChild);
    root.querySelectorAll('.page-heading button[id^="back-"], .page-heading button[id$="-back"], .page-heading #srt-back, .page-heading #dpms-back').forEach(b=>b.classList.add('legacy-navigation-control'));
  });
  observer.observe(root,{childList:true});
}

// Cambio 176: primera tarjeta del Panel principal, con el nombre del oficio elegido.
const calcHomeCard = () => `<button class="module-card calc-home-card" data-module="calculator"><span class="module-icon">${CALC_ICON}</span><strong>Calculadora · ${tradeLabel(app.workspaceConfig.currentTrade)}</strong><small>Los cálculos de tu oficio, sin cliente. Con modo clase.</small><span class="card-arrow">→</span></button>`;
const CALC_ICON = '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="2.5" width="14" height="19" rx="2.5"/><rect x="8" y="5.5" width="8" height="4" rx="1"/><path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/></svg>';
async function renderHome() {
  const identityRecord = await get('settings', 'identity');
  const identity = identityRecord?.value || {};
  const personalName = identity.name || identity.tradeName || 'Tu espacio de trabajo';
  const businessName = identity.tradeName && identity.tradeName !== identity.name ? identity.tradeName : '';
  const welcomeLogo = identity.logo ? `<div class="welcome-branding"><img class="welcome-logo" src="${safe(identity.logo)}" alt="Logotipo de ${safe(businessName || personalName)}"></div>` : '';
  root.innerHTML = `<section class="welcome"><div class="welcome-copy"><p class="eyebrow">PANEL PRINCIPAL</p><h1>${safe(personalName)}</h1>${businessName ? `<p class="welcome-business-name">${safe(businessName)}</p>` : ''}</div>${welcomeLogo}</section>
    ${app.platformAccess?.role ? '<div id="usage-home" class="usage-home"></div>' : ''}
    <div class="section-title home-section-title"><div><h2>Áreas de trabajo</h2><p class="muted">Elegí dónde querés trabajar.</p></div></div>
    <section class="module-grid">${calcHomeCard()}${modules.map(m => `<button class="module-card" data-module="${m.id}"><span class="module-icon">${m.icon}</span><strong>${m.title}</strong><small>${m.desc}</small><span class="card-arrow">→</span></button>`).join('')}</section>
    <p class="local-note">Espacios activos: ${app.workspaceConfig.activeTrades.map(tradeLabel).join(' · ')}. Clientes e inmuebles son compartidos; los trabajos se identifican por oficio.</p>`;
  root.querySelectorAll('[data-module]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.module)));
  mountHomeUsageCard(root.querySelector('#usage-home'), () => navigate('usage-stats'));  // Cambio 172
  // Ayuda siempre disponible desde el panel principal y la cabecera global.
}

Object.assign(app, { renderHome, navigate, updateBrand, saveWorkspaceConfig, updateAccountButton });
init().catch(err => { console.error(err); root.innerHTML = '<section class="panel"><h1>No se pudo iniciar la aplicación</h1><p>Revisá que el navegador permita almacenamiento local y volvé a cargar.</p></section>'; });
