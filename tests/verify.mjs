import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeStoredValue } from '../src/db.js';
import { validateUnifilar, resolveFeederData } from '../src/unifilar.js';
import { TRADE_CATALOG, normalizeWorkspaceConfig, tradeLabel, getJobTradeId, filterJobsByTrade } from '../src/workspaces.js';
import * as ipc from '../src/ipc.js';
// Cambio 170: las comprobaciones de precios de las listas usan los valores originales; el ajuste por IPC se prueba al final.
ipc._setIpcStateForTests({ enabled: false });

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Cambio 117 (v0.6.10): labor.js y jobs.js se dividieron en varios módulos. Las comprobaciones de texto que
// leen 'src/labor.js' o 'src/jobs.js' revisan el conjunto de archivos que antes formaban ese único archivo.
const MODULE_GROUPS = {
  'src/labor.js': ['src/labor.js', 'src/labor-shared.js', 'src/labor-catalog-data.js', 'src/labor-pricing.js', 'src/labor-print.js', 'src/labor-material-library.js', 'src/labor-material-library-data.js', 'src/labor-materials-ui.js'],
  'src/app.js': ['src/app.js', 'src/app-context.js', 'src/account.js', 'src/local-wipe.js', 'src/profile.js', 'src/settings.js', 'src/backup.js', 'src/appearance.js'],
  'styles.css': ['styles.css', ...fs.readdirSync(path.join(root, 'css')).filter(f => f.endsWith('.css')).sort().map(f => 'css/' + f)],
  'src/jobs.js': ['src/jobs.js', 'src/jobs-shared.js', 'src/measurements.js', 'src/measurement-forms.js', 'src/measurement-print.js', 'src/documents-hub.js']
};
const readFile = p => fs.readFileSync(path.join(root, p), 'utf8');
const read = p => (MODULE_GROUPS[p] || [p]).map(readFile).join('\n');
const manifest = JSON.parse(read('manifest.webmanifest'));

assert.equal(manifest.short_name, 'SIGESTEC');
assert.equal(manifest.start_url, './');
assert.equal(manifest.scope, './');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'El manifiesto debe declarar al menos dos iconos.');
for (const [size, file] of [[192, 'icons/icon-192.png'], [512, 'icons/icon-512.png']]) {
  assert.ok(fs.existsSync(path.join(root, file)), `Falta ${file}`);
  const png = fs.readFileSync(path.join(root, file));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} no es PNG válido`);
  assert.equal(png.readUInt32BE(16), size, `${file}: ancho incorrecto`);
  assert.equal(png.readUInt32BE(20), size, `${file}: alto incorrecto`);
  assert.ok(manifest.icons.some(icon => icon.src.split("?")[0] === file && icon.sizes === `${size}x${size}`), `El manifiesto no referencia ${file}`);
}

const index = read('index.html');
assert.match(index, /v0\.6\.42/);
assert.doesNotMatch(index, /id="business-logo"/, 'El logo de empresa no debe duplicarse en la cabecera SIGESTEC.');
assert.match(index, /rel="manifest" href="manifest\.webmanifest"/);
assert.match(index, /icons\/icon-192\.png/);

const sw = read('sw.js');
assert.match(sw, /sigestec-shell-v163/);
for (const file of ['index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'src/app.js', 'src/sync.js', 'src/supabase-connection.js', 'src/unifilar.js', 'src/unifilar-engine.js', 'src/help.js', 'src/workspaces.js', 'src/db.js', 'src/clients.js', 'src/properties.js', 'src/jobs.js', 'src/dpms.js', 'src/srt.js', 'src/instruments.js', 'src/labor.js']) {
  assert.ok((sw.includes(`'./${file}'`) || sw.includes(`'./${file}?v=`)), `El Service Worker no precarga ${file}`);
}
// Cambio 118: styles.css importa todas las hojas de css/ en orden y el Service Worker las precarga.
{ const cssFiles = fs.readdirSync(path.join(root, 'css')).filter(f => f.endsWith('.css')).sort(); const main = readFile('styles.css');
  assert.deepEqual([...main.matchAll(/@import url\('css\/([^']+)'\);/g)].map(m => m[1]), cssFiles, 'styles.css debe importar todas las hojas de css/ en orden.');
  for (const f of cssFiles) assert.ok(sw.includes(`'./css/${f}'`), `El Service Worker no precarga css/${f}`); }
// Cambio 117: todo módulo de src/ debe estar precargado por el Service Worker (si falta uno, la app no abre sin conexión).
for (const file of fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js'))) assert.ok(sw.includes(`'./src/${file}'`), `El Service Worker no precarga src/${file}`);
// Cambio 117: ningún archivo de src/ vuelve a superar 40 KB salvo los pendientes de dividir y los de datos.
const SIZE_EXCEPTIONS = new Set(['unifilar.js', 'dpms.js', 'unifilar-engine.js', 'labor-material-library-data.js']);
for (const file of fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js') && !SIZE_EXCEPTIONS.has(f))) assert.ok(fs.statSync(path.join(root, 'src', file)).size <= 40 * 1024, `src/${file} supera 40 KB: dividirlo antes de seguir agregando código.`);
assert.match(sw, /key\.startsWith\(CACHE_PREFIX\)/, 'El Service Worker solo debe eliminar cachés propias.');
assert.match(sw, /self\.skipWaiting\(\)/);
assert.match(sw, /self\.clients\.claim\(\)/);

const change89Css = read('styles.css');
assert.match(change89Css, /@media\(max-width:900px\)[\s\S]*?\.top-actions\{width:100%/);
assert.match(change89Css, /\.welcome-logo\{display:block/);
const db = read('src/db.js');
assert.match(db, /\.put\(value\)/, 'La persistencia debe guardar el valor sin normalización destructiva.');
assert.doesNotMatch(db, /Math\.round\s*\(/, 'No debe existir redondeo global en la capa de persistencia.');
assert.doesNotMatch(db, /openCursor\s*\(/, 'No debe reescribirse toda la base al abrirla.');
assert.deepEqual(normalizeStoredValue({ powerFactor: 0.95, section: 0.75, voltage: 230.45 }), { powerFactor: 0.95, section: 0.75, voltage: 230.45 });
assert.match(db, /const DB_VERSION = 20;/, 'La versión del esquema sube de forma aditiva (v14 agrega la papelera).');
for (const store of ['sync_state','sync_devices','sync_outbox','sync_conflicts']) assert.ok(db.includes(`contains('${store}')`), `Falta el almacén ${store}`);
assert.match(read('src/sync.js'), /getOrCreateDevice/);
assert.match(read('src/supabase-connection.js'), /auth\/v1\/health/);
assert.match(read('src/supabase-auth.js'), /grant_type=password/);
assert.match(read('src/supabase-auth.js'), /apply_sync_operation|workspace_members/);
assert.ok(fs.existsSync(path.join(root,'supabase/migrations/20261201000300_sigestec_sync_rpc.sql')));
const syncRpc = read('supabase/migrations/20261201000300_sigestec_sync_rpc.sql');
assert.match(syncRpc, /create or replace function public\.apply_sync_operation/);
assert.match(syncRpc, /pg_advisory_xact_lock/);
assert.match(syncRpc, /sync_operation_receipts/);
assert.match(syncRpc, /create or replace function public\.pull_sync_changes/);
assert.match(syncRpc, /grant execute on function public\.apply_sync_operation/);
assert.doesNotMatch(read('src/app.js'), /save-supabase-config|supabase-url|supabase-anon-key|supabase-login|supabase-create-workspace|Conexión con Supabase|Cuenta y espacio Electroclima/, 'La configuración y administración de Supabase no debe aparecer en Configuración.');
// Cambio 119: Google vuelve a estar disponible (se había quitado en el Cambio 116), siempre con flujo PKCE.
assert.match(read('src/app.js'), /Continuar con Google/); assert.match(read('src/app.js'), /access-google/); assert.match(read('src/app.js'), /account-google/);
assert.match(read('src/app.js'), /Ingresar como invitado/);
assert.ok(fs.existsSync(path.join(root,'supabase/migrations/20261201000100_sigestec_sync_foundation.sql')));

const helpModule = read('src/help.js');
assert.match(helpModule, /help-tour-completed/);
assert.match(helpModule, /force=false/);
assert.match(helpModule, /¿Cómo paso mis datos a otro equipo\?/);
assert.match(helpModule, /Repetir recorrido inicial/);
const change89App = read('src/app.js');
assert.match(change89App, /showWelcomeTour\(root\)/);
assert.match(change89App, /renderAccessGate/);
assert.match(change89App, /Ingresar como invitado/);

assert.match(change89App, /id === 'help'/);
assert.match(index, /id="help-shortcut"/);
assert.match(change89App, /updateViaCache:\s*'none'/);
assert.match(index, /id="home-shortcut"/, 'La cabecera debe ofrecer acceso global al panel principal.');
assert.match(index, /id="workspace-switcher"/, 'La cabecera debe incluir el selector persistente de oficio.');
assert.match(change89App, /key:'workspaces'/, 'Los espacios de trabajo deben persistirse en settings sin migración.');
assert.match(change89App, /normalizeWorkspaceConfig/, 'La selección de oficios debe normalizarse.');
assert.doesNotMatch(change89App, /t\.id==='electricity'\?'disabled'/, 'Electricidad debe ser seleccionable como los demás oficios.');
assert.match(change89App, /data-active-trade/, 'Configuración debe permitir activar y desactivar oficios.');
assert.match(read('src/jobs.js'), /captureDocumentSnapshot/, 'El paquete documental debe capturar una identidad de emisión.');
assert.match(read('src/document-engine.js'), /schemaVersion: 1/, 'El motor documental debe versionar el snapshot de identidad.');
assert.match(change89App, /currentTrade/, 'Debe persistirse el oficio actualmente seleccionado.');
assert.match(change89App, /renderLabor\(root,renderHome,\{tradeId:(?:app\.)?workspaceConfig\.currentTrade\}\)/, 'La navegación debe pasar el oficio activo al módulo de presupuestos.');
assert.match(change89App, /area==='papers'.*Presupuestos/s, 'Cambiar el oficio dentro de Presupuestos debe refrescar el módulo.');
assert.match(read('src/jobs.js'), /gas:'Gas', construction:'Construcción', masonry:'Construcción'/, 'Los trabajos deben mostrar Gas y Construcción, conservando el alias histórico.');
assert.match(read('src/labor.js'), /isElectricity\?catalog:tradeCatalog/, 'El catálogo eléctrico no debe filtrarse a otros oficios (Cambio 132: cada oficio usa el suyo).');
assert.match(read('src/labor.js'), /tradeId:activeTradeId/, 'Los nuevos presupuestos y conceptos deben conservar su oficio.');
assert.match(change89App, /registration\.update\(\)/);
assert.match(change89App, /const personalName = identity\.name/);
assert.match(change89App, /welcome-logo/);
assert.doesNotMatch(change89App, /name="displayName"/, 'No debe mantenerse un tercer campo de nombre redundante.');
assert.match(change89App, /extractBrandPalette/);
assert.match(change89App, /detectedColors/);
assert.match(change89App, /palette\.logo/);
assert.match(change89App, /data-color-role/);
assert.match(change89App, /collision\.value=previous/, 'Al reasignar una función debe intercambiarse con la asignación anterior.');
assert.match(change89App, /dataset\.previousRole/, 'Cada muestra debe recordar su función previa para permitir intercambios.');
assert.match(change89App, /--accent-strong/);
const papersCheck = change89App.indexOf("if (/presupuesto|document|expediente|carpeta de trabajo/.test(allText)) return 'papers';");
const electricityCheck = change89App.indexOf("if (/medicion|inspeccion|ensayo|protocolo|dpms|cálculo|calculo|electricidad|trabajo ·/.test(allText)) return 'electricity';");
assert.ok(papersCheck >= 0 && papersCheck < electricityCheck, 'La navegación documental debe prevalecer sobre la palabra Electricidad en el subtítulo.');
const jobs = read('src/jobs.js');
assert.match(jobs, /tradeId:data\.specialty/, 'Cada trabajo nuevo debe guardar su oficio real, no forzarse a Electricidad.');
assert.match(jobs, /activeTrade/, 'La documentación debe respetar el oficio activo.');
assert.ok(jobs.indexOf('const activeTrade=workspace.currentTrade') < jobs.indexOf('const entries = ['), 'El oficio activo debe inicializarse antes de filtrar documentación.');
assert.match(jobs, /job-trade-filter/, 'La lista de trabajos debe permitir filtrar por oficio.');
assert.match(jobs, /get\('settings','workspaces'\)/, 'Los formularios de trabajo deben leer los oficios activos.');
assert.match(change89App, /value\.customPalette\.contrast/, 'Debe adaptar paletas guardadas en versiones anteriores.');
assert.doesNotMatch(change89App, /normalizeStoredValue/);

// Comprueba que todas las importaciones relativas apunten a archivos existentes.
for (const file of fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js'))) {
  const source = read(`src/${file}`);
  for (const match of source.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)) {
    const target = path.resolve(root, 'src', match[1]);
    assert.ok(fs.existsSync(target), `${file}: importación inexistente ${match[1]}`);
  }
}

assert.deepEqual(normalizeWorkspaceConfig({activeTrades:['electricity','air_conditioning','bad','refrigeration'],currentTrade:'air_conditioning'}),{activeTrades:['electricity','refrigeration'],currentTrade:'refrigeration'});
assert.deepEqual(normalizeWorkspaceConfig({activeTrades:[],currentTrade:'plumbing'}),{activeTrades:[],currentTrade:''});
assert.equal(tradeLabel('masonry'),'Construcción','Los registros históricos de albañilería deben agruparse en Construcción.');
assert.equal(tradeLabel('air_conditioning'),'Refrigeración','El identificador histórico debe mostrarse como Refrigeración.');
assert.equal(getJobTradeId({specialty:'air_conditioning',tradeId:'electricity'}),'refrigeration','Los trabajos históricos de aire acondicionado se agrupan en Refrigeración.');
assert.equal(filterJobsByTrade([{id:'1',specialty:'electricity'},{id:'2',specialty:'plumbing'}],'plumbing').length,1);
assert.equal(TRADE_CATALOG.length,5);
assert.deepEqual(TRADE_CATALOG.map(x=>x.label),['Electricidad','Refrigeración','Plomería','Gas','Construcción']);
assert.ok(TRADE_CATALOG.some(x=>x.id==='gas'),'Gas debe estar disponible desde el inicio.');
assert.ok(TRADE_CATALOG.some(x=>x.id==='construction'),'Construcción debe estar disponible desde el inicio.');
assert.ok(!TRADE_CATALOG.some(x=>x.id==='masonry'),'Albañilería se reemplaza por Construcción.');
assert.ok(!TRADE_CATALOG.some(x=>x.id==='electronics'),'Electrónica no debe ofrecerse como oficio inicial.');
console.log('OK: PWA, persistencia, selector de oficios, asignación y filtros por especialidad.');

const brandModule = read('src/brand-colors.js');
assert.match(brandModule, /alpha < 0\.18/, 'Debe ignorar píxeles transparentes.');
assert.match(brandModule, /neutralPenalty/, 'Debe reducir la influencia de fondos neutros en logos cromáticos.');

const labor = read('src/labor.js');
assert.match(labor, /<\/section><\/section>`:\(TRADE_SOURCES_NOTE\[activeTradeId\]\?.*?:''\)\+'<\/section>'}\s*<aside/s, 'La sección de referencias debe cerrar su condición antes del panel del presupuesto.');
assert.match(labor, /function printQuote\(q,region,clients,properties,jobs=\[\],tradeId='electricity'\)/, 'La impresión debe recibir el oficio sin depender del ámbito de renderLabor.');
assert.match(labor, /const isElectricity=activeTrade==='electricity'/, 'La impresión debe determinar su oficio dentro de su propio ámbito.');


// Cambio 86: identidad comercial con logotipo independiente de la paleta visual.
assert.match(change89App, /identity-logo-file/);
assert.match(change89App, /identity-logo-remove/);
assert.match(change89App, /let logo=canvas\.toDataURL\('image\/png'\)/);
assert.match(change89App, /key:'identity',value:identity/);
assert.match(change89App, /const submitted=Object\.fromEntries\(new FormData\(form\)\)/);
assert.match(change89App, /delete identity\.logo/);
assert.match(change89App, /file\.size>5\*1024\*1024/);
assert.match(change89App, /maxSide=1200/);
assert.match(read('styles.css'), /identity-logo-preview/);

// Cambio 87: el logo institucional debe mostrarse en la cabecera global y actualizarse al quitarlo.
assert.match(change89App, /function updateBrand\(identity = \{\}\)/);
assert.match(change89App, /updateBrand\(identity\);/);
assert.match(read('styles.css'), /\.business-logo\{display:block/);
assert.match(read('styles.css'), /object-fit:contain/);

assert.match(change89App, /const personalName = identity\.name \|\| identity\.tradeName/);
assert.match(change89App, /const businessName = identity\.tradeName/);
assert.doesNotMatch(change89App, /name="displayName"/, 'La configuración no debe pedir un tercer nombre redundante.');
assert.match(change89App, /button class="primary" type="submit">Guardar cambios/);
assert.match(change89App, /const saved=await get\('settings','identity'\)/, 'El guardado debe verificar la persistencia.');
assert.match(change89Css, /\.topbar #settings-shortcut\{grid-column:3;grid-row:1/);
assert.match(change89Css, /\.topbar \.workspace-control\{grid-column:1 \/ 4;grid-row:2/);

// Cambio 91: acceso global Inicio en cabecera y Atrás contextual en pantallas internas.
assert.match(index, /id="home-shortcut"/, 'La cabecera debe ofrecer acceso global al panel principal.');
assert.match(change89App, /if \(root\.querySelector\('\.welcome'\)\) return/, 'El panel principal no debe mostrar navegación Atrás/Inicio.');
assert.match(change89App, /data-nav-back/, 'Las pantallas internas deben conservar navegación Atrás.');
assert.doesNotMatch(change89App, /data-nav-root/, 'La navegación contextual no debe duplicar el acceso global Inicio.');
assert.match(change89App, /legacy\.click\(\); else renderHome\(\)/, 'Atrás debe priorizar la navegación propia de cada módulo.');

// Cambio 94: presupuestos y materiales consumen el motor documental común.
const laborDocs = read('src/labor.js');
assert.match(laborDocs, /from '\.\/document-engine\.js'/, 'Presupuestos y materiales deben importar el motor documental común.');
assert.match(laborDocs, /captureDocumentSnapshot\(identityRecord\?\.value\|\|\{\},'material-list'\)/);
assert.match(laborDocs, /captureDocumentSnapshot\(identityRecord\?\.value\|\|\{\},'quote'\)/);
assert.match(laborDocs, /documentBrandMarkup\(snapshot,'Listado de materiales'\)/);
assert.match(laborDocs, /documentBrandMarkup\(documentSnapshot\)/);
assert.match(laborDocs, /documentFooterMarkup\(snapshot\)/);
assert.match(laborDocs, /documentFooterMarkup\(documentSnapshot\)/);
assert.ok(laborDocs.indexOf('const w=openDocumentPrintWindow()') < laborDocs.indexOf("const identityRecord=await get('settings','identity')", laborDocs.indexOf('async function printMaterialList')), 'La ventana de materiales debe abrirse antes de la lectura asíncrona.');
const quoteStart = laborDocs.indexOf('async function printQuote');
const quoteEnd = laborDocs.indexOf('function rootQuoteNotes()', quoteStart);
const quoteBody = laborDocs.slice(quoteStart, quoteEnd);
assert.equal((quoteBody.match(/const w=openDocumentPrintWindow\(\)/g)||[]).length, 1, 'La impresión de presupuestos debe abrir una única ventana mediante el motor común.');
assert.ok(laborDocs.indexOf('const w=openDocumentPrintWindow()', quoteStart) < laborDocs.indexOf("const identityRecord=await get('settings','identity')", quoteStart), 'La ventana de presupuesto debe abrirse antes de la lectura asíncrona.');


// Cambio 95: limpieza de encabezados y eliminación de identificadores internos en PDFs.
const jobsDocs = read('src/jobs.js');
assert.doesNotMatch(quoteBody, /Para Chubut y Río Negro se presentan valores regionales estimativos/, 'El PDF de presupuesto no debe incluir justificaciones regionales sobre los valores.');
assert.match(quoteBody, /Los valores de mano de obra son orientativos y pueden variar/, 'El PDF de presupuesto debe aclarar de forma general que los valores son orientativos.');
assert.match(quoteBody, /documentBrandMarkup\(documentSnapshot\)/, 'El presupuesto debe mostrar una única marca sin subtítulo redundante.');
assert.doesNotMatch(jobsDocs, /DOCUMENTACIÓN TÉCNICA · ELECTRICIDAD/, 'El paquete técnico no debe duplicar el título de documentación técnica en la cabecera.');
assert.doesNotMatch(jobsDocs, /record-reference|Registro \$\{esc\((?:e|r)\.id\)\}/, 'Los PDF no deben exponer UUID internos como registros.');
assert.match(read('sw.js'), /sigestec-shell-v163/);

// Cambio 96: configuración común de papel, orientación y márgenes en todas las salidas PDF.
const printEngine=read('src/document-engine.js');
assert.match(printEngine,/openDocumentPrintWindow/);
assert.match(printEngine,/renderDocumentPrint/);
assert.match(printEngine,/sp-paper/);
assert.match(printEngine,/sp-orientation/);
assert.match(printEngine,/sp-margin/);
assert.match(printEngine,/window\.open\(window\.location\.href, '_blank'\)/,'La vista de impresión debe abrirse sobre una URL de SIGESTEC y evitar about:blank.');
assert.match(jobsDocs,/renderDocumentPrint\(w,html/,'La documentación técnica debe usar el motor de impresión común.');
assert.match(read('src/dpms.js'),/renderDocumentPrint/);
assert.match(read('src/srt.js'),/renderDocumentPrint/);
assert.match(read('src/jobs.js'),/Informe de demanda/,'DPMS debe usar un título alternativo descriptivo cuando no hay título personalizado.');

// Cambio 97: mediciones vinculadas directamente a cliente e inmueble; el trabajo es opcional.
assert.match(jobsDocs,/function chooseContextForMeasurement/,'El alta de ensayos debe solicitar cliente e inmueble, no exigir una carpeta de trabajo.');
assert.match(jobsDocs,/Trabajo \(opcional\)/,'La asociación a un trabajo debe ser opcional.');
assert.match(jobsDocs,/name=\"clientId\"/,'El formulario de medición debe permitir seleccionar el cliente.');
assert.match(jobsDocs,/name=\"propertyId\"/,'El formulario de medición debe permitir seleccionar el inmueble.');
assert.match(jobsDocs,/clientId:data\.clientId\|\|null/,'El registro debe persistir el vínculo directo con el cliente.');
assert.match(jobsDocs,/propertyId:data\.propertyId\|\|null/,'El registro debe persistir el vínculo directo con el inmueble.');
assert.match(jobsDocs,/clientMap\.get\(r\.clientId\|\|job\.clientId\)/,'La exportación debe resolver primero el cliente directo y mantener compatibilidad con registros históricos.');
assert.match(jobsDocs,/propertyMap\.get\(r\.propertyId\|\|job\.propertyId\)/,'La exportación debe resolver primero el inmueble directo y mantener compatibilidad histórica.');
assert.match(jobsDocs,/showMeasurementDetail\(root,jobMap\.get\(record\.jobId\)\|\|null/,'Los ensayos sin trabajo deben poder abrirse desde el historial.');
assert.match(read('src/clients.js'),/allMeasurements\.filter\(x => x\.clientId === id \|\| propertyIds\.has\(x\.propertyId\) \|\| jobIds\.has\(x\.jobId\)\)/,'La ficha del cliente debe contar mediciones vinculadas directamente.');
assert.match(read('src/properties.js'),/allMeasurements\.filter\(x => x\.propertyId === id \|\| jobIds\.has\(x\.jobId\)\)/,'La ficha del inmueble debe contar mediciones vinculadas directamente.');
assert.match(db,/const DB_VERSION = 20;/,'La versión actual incorpora almacenes locales de sincronización.');

// Cambio 98: exportación integral por expediente, cliente e inmueble, con identidad profesional arriba y firma libre abajo.
assert.match(jobsDocs,/exportRelatedDocuments\(\{jobId:job\.id\}\)/,'La carpeta de trabajo debe permitir exportar toda su documentación.');
assert.match(read('src/clients.js'),/exportRelatedDocuments\(\{clientId:id\}\)/,'La exportación integral debe poder acotarse al cliente.');
assert.match(read('src/properties.js'),/exportRelatedDocuments\(\{propertyId:id\}\)/,'La exportación integral debe poder acotarse al inmueble.');
assert.match(jobsDocs,/kind:'quote'/,'El paquete integral debe incluir presupuestos.');
assert.match(jobsDocs,/kind:'material-list'/,'El paquete integral debe incluir listados de materiales.');
assert.match(jobsDocs,/professional-data/,'Los datos del profesional y la empresa deben ubicarse en la zona superior.');
assert.match(jobsDocs,/Firma y aclaración/,'La zona inferior debe conservar únicamente la firma y fecha.');
assert.match(read('src/clients.js'),/exportRelatedDocuments/);
assert.match(read('src/properties.js'),/exportRelatedDocuments/);

// Cambio 99: biblioteca completa e historial documental persistente.
const db99=read('src/db.js');
assert.match(db99,/createObjectStore\('document_archives'/);
assert.match(db99,/createObjectStore\('document_archives'/);
const engine99=read('src/document-engine.js');
assert.match(engine99,/archiveDocument\(archiveRecord\)/); // Cambio 108: el historial se guarda sin copias idénticas
const jobs99=read('src/jobs.js');
assert.match(jobs99,/kind:'quote'/);
assert.match(jobs99,/kind:'material-list'/);
assert.match(jobs99,/all\('document_archives'\)/);
assert.match(read('src/db.js'), /createIndex\('clientId'/, 'El historial debe poder consultarse por cliente.');
assert.match(read('src/db.js'), /createIndex\('propertyId'/, 'El historial debe poder consultarse por inmueble.');
assert.match(read('src/document-engine.js'), /identitySnapshot: defaults\.identitySnapshot/);
assert.match(read('src/document-engine.js'), /sourceRecordId: defaults\.sourceRecordId/);
assert.match(read('src/jobs.js'), /option value="quote"/);
assert.match(read('src/jobs.js'), /option value="material-list"/);
assert.match(read('src/jobs.js'), /option value="archive"/);

const unifilar = read('src/unifilar.js');
assert.match(unifilar,/export function validateUnifilar/);
assert.match(unifilar,/unifilar_configs/);
assert.match(unifilar,/disabled=!result.valid/);
assert.match(change89App,/open-unifilar/);
assert.match(db,/const DB_VERSION = 20;/);

const invalidUnifilar = validateUnifilar({}, { result: { circuitDetails: [] } });
assert.equal(invalidUnifilar.valid, false, 'No debe habilitarse un esquema sin datos complementarios.');
assert.ok(invalidUnifilar.errors.length >= 10, 'Debe informar los datos faltantes de alimentación, PAT y DPMS.');
const validConfig = { supplyProtection:40, feederSection:10, feederLength:25, feederMaterial:'Cobre', feederInstallation:'Aéreo', mainIDCurrent:25, earthSystem:'TT', earthConductor:6, earthElectrodeType:'Jabalina', earthElectrodeLength:2, earthElectrodeCount:1, earthResistance:20, earthMeasurementDate:'2026-12-01', circuits:[{name:'IUG 1',breaker:10,section:1.5,protection:'ID 1',symbol:'lamp'}] };
assert.equal(validateUnifilar(validConfig,{result:{circuitDetails:[{}]}}).valid,true,'Debe habilitarse con todos los datos obligatorios completos.');

// El unifilar recupera TP–TS del DPMS exacto sin pisar valores manuales.
const feederSettings=[{key:'voltage-drop:job-1',value:[{id:'vd-1',input:{installation:'aerial',distance:25},result:{dpms:{recordId:'dpms-1'},protection:{rating:40},cu:{section:10},al:{section:16}}}]}];
assert.deepEqual(resolveFeederData({feederMaterial:'Cobre'},feederSettings,'job-1','dpms-1'),{feederMaterial:'Cobre',supplyProtection:'40',feederSection:'10',feederLength:'25',feederInstallation:'Aéreo'});
assert.equal(resolveFeederData({feederMaterial:'Aluminio'},feederSettings,'job-1','dpms-1').feederSection,'16');
assert.equal(resolveFeederData({feederMaterial:'Cobre',feederSection:'6',feederLength:'12'},feederSettings,'job-1','dpms-1').feederSection,'6','No debe sobrescribir una sección manual.');
assert.equal(resolveFeederData({},feederSettings,'job-otro','dpms-1').feederSection,undefined,'No debe vincular datos de otro trabajo.');

// Cambio 103: respaldo verificable, compatibilidad y revisión de integridad.
assert.match(change89App, /formatVersion:2/);
assert.match(change89App, /SHA-256/);
assert.match(change89App, /verifyBackupIntegrity/);
assert.match(change89App, /validateBackupStructure/);
assert.match(change89App, /previo-restauracion/);
assert.match(change89App, /checkDataIntegrity/);
assert.match(change89App, /formatVersion===1/);
assert.match(index, /application-version\" content=\"0.6.42/);
console.log('OK: respaldo SHA-256, validación previa, compatibilidad v1 y revisión de integridad.');

const hardening = read('supabase/migrations/20261201000200_sigestec_rls_hardening.sql');
assert.match(hardening, /trg_workspace_owner_membership/);
assert.match(hardening, /revoke insert, update, delete on public\.sync_records/);
assert.match(hardening, /revoke insert, update, delete on public\.workspace_members/);
assert.match(read('docs/CAMBIO-105-ENDURECIMIENTO-SUPABASE.md'), /No se transmiten datos/);
console.log('OK: endurecimiento estático de permisos Supabase.');

// Papelera (Cambio 108): almacén aditivo, incluido en el respaldo como opcional en cualquier versión de formato.
assert.ok(db.includes("contains('trash')"), 'Falta el almacén trash.');
assert.match(db, /onversionchange/, 'La conexión debe cerrarse ante un cambio de versión para no bloquear actualizaciones.');
assert.match(db, /export async function transact/, 'Falta el helper de transacciones atómicas.');
const appSource = read('src/app.js');
assert.match(appSource, /BACKUP_STORES = \[[^\]]*'trash'(?:,'refrigeration_records')?(?:,'gas_records')?(?:,'construction_records')?(?:,'plumbing_records')?\]/, 'La papelera debe incluirse en el respaldo.');
assert.match(appSource, /name==='trash'(?: \|\| name==='refrigeration_records')?(?: \|\| name==='gas_records')?(?: \|\| name==='construction_records')?(?: \|\| name==='plumbing_records')?\)\) continue/, 'Los respaldos v2 anteriores (sin papelera) deben seguir pudiendo restaurarse.');
console.log('OK: papelera (almacén aditivo, conexión única, transacciones atómicas, compatibilidad de respaldos).');

// Papelera (Cambio 108 parte 2): ninguna acción "Eliminar" de los módulos borra directamente; todas pasan por la papelera.
for (const [file, store] of [['src/jobs.js', 'measurements'], ['src/srt.js', 'srt_protocols'], ['src/instruments.js', 'instruments'], ['src/labor.js', 'labor_custom_items'], ['src/labor.js', 'material_lists'], ['src/labor.js', 'labor_quotes'], ['src/dpms.js', 'dpms_calculations']]) {
  assert.doesNotMatch(read(file), new RegExp(`remove\\('${store}'`), `${file} todavía borra ${store} sin pasar por la papelera.`);
}
assert.doesNotMatch(read('src/labor.js'), /remove\('materials',b\.dataset/, 'Eliminar material de la biblioteca debe pasar por la papelera.');
assert.doesNotMatch(read('src/dpms.js'), /Eliminar definitivamente SOLO este dimensionamiento/, 'El dimensionamiento TP–TS debe pasar por la papelera.');
for (const [file, kind] of [['src/jobs.js', 'measurement'], ['src/srt.js', 'srt'], ['src/instruments.js', 'instrument'], ['src/labor.js', 'customItem'], ['src/labor.js', 'material'], ['src/labor.js', 'materialList'], ['src/labor.js', 'quote'], ['src/dpms.js', 'dpms'], ['src/dpms.js', 'voltageDrop'], ['src/unifilar.js', 'unifilar']]) {
  assert.match(read(file), new RegExp(`moveToTrash\\('${kind}'`), `${file} no envía ${kind} a la papelera.`);
}
assert.match(appSource, /\{id:'trash', title:'Papelera'/, 'Falta la entrada Papelera en el menú principal.');
assert.match(read('sw.js'), /'\.\/src\/trash-ui\.js'/);
console.log('OK: papelera conectada en todos los módulos y en el menú principal.');

// Cambio 108 parte 3: el historial de documentos no se duplica y todo documento se puede eliminar; borradores del unifilar.
const docEngine = read('src/document-engine.js');
assert.match(docEngine, /archiveDocument\(archiveRecord\)/, 'El historial debe guardarse sin duplicar copias idénticas.');
assert.match(docEngine, /defaults\.archive !== false/, 'Reabrir una copia histórica no debe crear otra.');
const jobsSrc = read('src/jobs.js');
assert.match(jobsSrc, /archive:false/, 'Abrir una copia histórica debe pasar archive:false.');
assert.match(jobsSrc, /data-document-delete/, 'Cada documento de la documentación debe poder eliminarse.');
assert.match(jobsSrc, /document-delete-selected/); assert.match(jobsSrc, /trashDuplicateArchives/);
const uniSrc = read('src/unifilar.js');
for (const id of ['unifilar-save', 'unifilar-discard', 'unifilar-delete', 'unifilar-purge']) assert.ok(uniSrc.includes(`id="${id}"`), `Falta el botón ${id}.`);
assert.doesNotMatch(uniSrc, /unifilar-add-circuit'\)\.onclick=async\(\)=>\{[^}]*put\('unifilar_configs'/, 'Agregar circuito no debe guardar solo.');
console.log('OK: historial sin copias repetidas, eliminar documentos y borradores del unifilar.');

// Cambio 108 parte 4: tableros editables del unifilar (las pruebas de comportamiento están en tests/unifilar-config.test.mjs).
for (const name of ['migrateConfig', 'mergeCircuits', 'dpmsChanges', 'rcdCoordination', 'buildEngineModel']) assert.match(uniSrc, new RegExp(`export function ${name}`), `Falta ${name}.`);
assert.match(uniSrc, /id="unifilar-add-rcd"/); assert.match(uniSrc, /data-field="tpRcdEnabled"/); assert.match(uniSrc, /data-field="tsMainEnabled"/);
assert.doesNotMatch(uniSrc, /sensitivity:30,/, 'La sensibilidad no puede estar fija en el código.');
console.log('OK: tableros editables del unifilar.');

// Cambio 108 parte 5 (v0.6.0): instalación real (pruebas de comportamiento en tests/unifilar-config.test.mjs y tests/e2e-instalacion-real.cjs).
const engSrc = read('src/unifilar-engine.js');
assert.match(engSrc, /ENGINE_VERSION = '1\.1\.0'/, 'El motor debe ser v1.1.0.');
for (const t of ['transfer', 'spd', 'voltageProtector', 'terminal']) assert.match(engSrc, new RegExp(`'${t}'`), `El motor no conoce ${t}.`);
for (const name of ['splitCircuit', 'unsplitCircuit', 'proposeDistribution']) assert.match(uniSrc, new RegExp(`export function ${name}`), `Falta ${name}.`);
assert.match(uniSrc, /export const COMPONENT_TYPES/); assert.match(uniSrc, /id="unifilar-propose"/); assert.match(uniSrc, /data-add-comp=/); assert.match(uniSrc, /data-field="tsBusLabel"/);
assert.doesNotMatch(read('src/dpms.js'), /unifilar-engine|COMPONENT_TYPES/, 'El motor DPMS no se toca.');
console.log('OK: instalación real del unifilar (motor 1.1.0, distribución editable y componentes).');

// Cambio 108 cierre (v0.6.1): revisión orientativa según AEA 90364 (pruebas de comportamiento en tests/aea-review.test.mjs).
const aeaSrc = read('src/aea-review.js');
for (const name of ['aeaReview', 'rcdTripLimits', 'insulationReference', 'measurementConsistency']) assert.match(aeaSrc, new RegExp(`export function ${name}`), `Falta ${name}.`);
assert.ok(read('sw.js').includes("'./src/aea-review.js'"), 'El Service Worker debe precargar aea-review.js.');
assert.doesNotMatch(aeaSrc, /\bcumple\b/i, 'La revisión AEA nunca afirma que algo cumple.');
assert.match(uniSrc, /aeaReview\(config,dpms\)/); assert.match(read('src/jobs.js'), /measurementConsistency\(type,t\)/);
assert.doesNotMatch(read('src/dpms.js'), /aea-review/, 'El motor DPMS no se toca.');
console.log('OK: revisión orientativa según AEA 90364 (unifilar y mediciones).');

// Cambio 109 (v0.6.2): copia de respaldo automática en mediciones, SRT, presupuestos y listados (pruebas con clics en tests/e2e-autoguardado.cjs).
const fa = read('src/form-autosave.js');
for (const name of ['readAutosave', 'writeAutosave', 'clearAutosave', 'createAutosaver', 'bindRecoverBar']) assert.match(fa, new RegExp(`export (async )?function ${name}`), `Falta ${name}.`);
assert.ok(read('sw.js').includes("'./src/form-autosave.js'"), 'El Service Worker debe precargar form-autosave.js.');
for (const [file, module] of [['src/jobs.js', 'measurement'], ['src/srt.js', 'srt'], ['src/labor.js', 'quote'], ['src/labor.js', 'material-list']]) assert.match(read(file), new RegExp(`autosaveKeyFor\\('${module}'`), `${file}: falta la copia de respaldo de ${module}.`);
assert.doesNotMatch(read('src/db.js'), /form-autosave/, 'La copia de respaldo usa settings: sin almacenes nuevos.');
assert.match(read('src/db.js'), /DB_VERSION = (?:1[56789]|20)/, 'Sin migración en ese Cambio (Cambio 133 pasa a 15 con un almacén nuevo).');
console.log('OK: copia de respaldo automática en mediciones, SRT, presupuestos y listados.');

// Cambio 110 (v0.6.3): TSG, 2.º TS y subtableros + prueba de TS trifásico con transferencia tetrapolar
// (pruebas de comportamiento en tests/unifilar-boards.test.mjs y tests/e2e-tableros-multiples.cjs).
const ub = read('src/unifilar-boards.js');
for (const fn of ['resolveBoards', 'validateBoards', 'boardOfRcd', 'boardOfCircuit', 'boardKind', 'feedsFrom', 'newBoard']) assert.match(ub, new RegExp(`export (const|function) ${fn}\\b`), `unifilar-boards.js: falta ${fn}.`);
assert.ok(read('sw.js').includes("'./src/unifilar-boards.js'"), 'El Service Worker debe precargar unifilar-boards.js.');
assert.match(read('src/unifilar.js'), /Agregar TSG/, 'El editor del unifilar debe ofrecer agregar un TSG.');
assert.doesNotMatch(ub, /\bcumple\b/i, 'Nunca declarar cumplimiento.');
assert.match(read('src/db.js'), /DB_VERSION = (?:1[56789]|20)/, 'Sin migración en ese Cambio (Cambio 133 pasa a 15 con un almacén nuevo).');
console.log('OK: TSG, 2.º TS y subtableros (v0.6.3).');

// Cambio 114: el rol de plataforma debe depender de autorización SQL y MFA AAL2.
const platformSql = read('supabase/migrations/20261205000400_sigestec_platform_owner_security.sql');
assert.match(platformSql, /create table if not exists public\.platform_admins/);
assert.match(platformSql, /revoke all on public\.platform_admins from public, anon, authenticated/);
assert.match(platformSql, /auth\.jwt\(\)->>'aal'.*'aal2'/s);
assert.match(platformSql, /RESERVED_WORKSPACE_NAME/);
assert.match(platformSql, /owner_id is distinct from auth\.uid\(\)/);
assert.match(read('src/supabase-auth.js'), /get_my_platform_access/);
assert.match(read('src/supabase-auth.js'), /factors/);
assert.match(read('src/app.js'), /renderPlatformAdmin/);
assert.match(read('src/app.js'), /verifyPlatformTotp/);
assert.match(read('docs/CAMBIO-114-SEGURIDAD-PLATAFORMA.md'), /CORREO_PROPIETARIO_ELECTROCLIMA/);


// Cambio 116: acceso permanente desde cualquier sesión sin borrar datos locales.
assert.match(index, /id="account-shortcut"/);
assert.match(read('src/app.js'), /id === 'account'/);
assert.match(read('src/app.js'), /async function renderAccountAccess/);
assert.match(read('src/app.js'), /requestPasswordReset/);
assert.match(read('src/app.js'), /await signOut\(\)/);
assert.match(read('src/app.js'), /access-mode',value:'guest'/);
assert.match(read('src/supabase-auth.js'), /export async function signOut/);
assert.match(read('src/supabase-auth.js'), /export async function requestPasswordReset/);
assert.match(read('docs/CAMBIO-116-ACCESO-PERMANENTE-CUENTA.md'), /No se modifica ninguna política ni migración SQL/);
console.log('OK: acceso permanente, login/alta/recuperación, cierre de sesión y conservación local (verificación estática).');

// Cambio 119 (v0.6.12): Google con PKCE, botón de cuenta en la cabecera y contraseña visible.
{ const auth = read('src/supabase-auth.js'), appAll = read('src/app.js');
  assert.match(auth, /code_challenge_method:'s256'/); assert.match(auth, /grant_type=pkce/); assert.match(auth, /auth_code:code, code_verifier:pending\.verifier/);
  assert.doesNotMatch(auth, /client_secret|service_role/i, 'El navegador no debe contener secretos.');
  assert.match(auth, /\/auth\/v1\/settings/, 'Antes de redirigir, verificar que Google esté habilitado en Supabase.');
  assert.match(appAll, /completeOAuthRedirect\(\)/); assert.match(appAll, /cleanOAuthParams\(\)/);
  assert.match(appAll, /password-toggle/); assert.match(appAll, /'Mi perfil' : 'Ingresar'/);
  assert.doesNotMatch(index, /♙/, 'El botón de cuenta ya no usa el símbolo anterior.'); assert.match(index, /class="icon-button account-button" id="account-shortcut"/);
  console.log('OK: Google (PKCE), botón Ingresar/Mi perfil y mostrar contraseña (verificación estática).'); }

// Cambio 120 (v0.6.13): eliminar la propia cuenta.
{ const sql = read('supabase/migrations/20261207000500_sigestec_delete_account.sql'), appAll = read('src/app.js'), auth = read('src/supabase-auth.js');
  assert.match(sql, /security definer/); assert.match(sql, /set search_path = ''/); assert.match(sql, /caller uuid := auth\.uid\(\)/);
  assert.doesNotMatch(sql, /delete_my_account\([^)]*uuid/, 'La función no debe recibir el id de otro usuario.');
  assert.match(sql, /platform_admins/); assert.match(sql, /confirmation is distinct from 'ELIMINAR'/);
  assert.match(sql, /revoke all on function public\.delete_my_account\(text\) from public, anon;/); assert.match(sql, /grant execute on function public\.delete_my_account\(text\) to authenticated;/);
  assert.match(auth, /\/rest\/v1\/rpc\/delete_my_account/); assert.match(appAll, /account-delete-confirm/); assert.match(appAll, /wipeLocalData/);
  assert.match(read('privacidad.html'), /Eliminar mi cuenta/); assert.match(appAll, /privacidad\.html/);
  console.log('OK: eliminar cuenta (función segura, confirmación escrita, datos locales opcionales) y política de privacidad enlazada.'); }

// Cambio 121 (v0.6.14): el service worker no pisa index.html con otras páginas, y «función no habilitada» solo ante PGRST202/404.
{
  const swText = read('sw.js'); const authText = read('src/supabase-auth.js');
  assert.doesNotMatch(swText, /cache\.put\('\.\/index\.html',\s*'/, 'cache.put con argumentos extra');
  assert.match(swText, /isApp \? '\.\/index\.html' : request/);
  assert.match(swText, /caches\.match\(request, \{ ignoreSearch: true \}\)/);
  assert.match(authText, /error\.code === 'PGRST202' \|\| error\.status === 404/);
  assert.doesNotMatch(authText, /delete_my_account\|PGRST202\|schema cache/);
  assert.ok(fs.existsSync(path.join(root,'google10df0681af15f53b.html')), 'falta el archivo de verificación de Google');
  assert.equal(read('google10df0681af15f53b.html').trim(), 'google-site-verification: google10df0681af15f53b.html');
  console.log('OK: service worker respeta privacidad.html y errores reales al eliminar cuenta (Cambio 121).');
}

// Cambio 122 (v0.6.15): sincronización entre dispositivos.
{
  const dbText = read('src/db.js'), syncText = read('src/sync.js'), ent = read('src/sync-entities.js'), ui = read('src/sync-ui.js'), swText = read('sw.js');
  assert.match(dbText, /import \{ isSyncStore, entityFor, entityKey, SYNC_CONFIG_KEY \} from '\.\/sync-entities\.js'/);
  assert.match(dbText, /SYNC_TX_STORES = \['sync_state', 'sync_outbox'\]/, 'La cola se escribe en la misma transacción que el dato.');
  assert.match(dbText, /\{ silent = false \} = \{\}/);
  assert.match(syncText, /apply_sync_operation/); assert.match(syncText, /pull_sync_changes/);
  assert.match(syncText, /PULL_OVERLAP_MS/); assert.match(syncText, /export async function resolveConflict/);
  assert.doesNotMatch(syncText, /service_role/i);
  assert.match(ent, /'unifilar_configs'/); assert.match(ent, /'voltage-drop:'/); assert.match(ent, /lib:/);
  assert.match(ui, /Quedarme con la de este equipo/); assert.match(ui, /Usar la del otro equipo/);
  for (const f of ['./src/sync-entities.js', './src/sync-ui.js', './css/08-sincronizacion.css', './css/09-cabecera-movil.css']) assert.ok(swText.includes(f), `sw.js debe cachear ${f}`);
  assert.ok(fs.existsSync(path.join(root, 'css/08-sincronizacion.css')));
  assert.match(read('src/app.js'), /if \(id === 'sync'\) return renderSync\(\)/);
  assert.match(read('src/backup.js'), /requestFullReconcile/);
  console.log('OK: sincronización entre dispositivos (verificación estática, Cambio 122).');
}

// Cambio 122 · corrección v0.6.16: crear el espacio sin return=representation (RLS de lectura en el mismo INSERT).
{ const auth = read('src/supabase-auth.js'); const fn = auth.slice(auth.indexOf('export async function createWorkspace'), auth.indexOf('export async function setActiveWorkspace'));
  assert.match(fn, /return=minimal/); assert.doesNotMatch(fn, /Prefer:'return=representation'/); assert.match(fn, /crypto\.randomUUID\(\)/);
  console.log('OK: el espacio de trabajo se crea con ID propio y return=minimal (v0.6.16).'); }

// Cambio 123 (v0.6.17): perfil y oficios activos sincronizados; numeración de presupuestos entre equipos.
{ const ent = read('src/sync-entities.js'), pricing = read('src/labor-pricing.js'), labor = read('src/labor.js');
  assert.match(ent, /SETTINGS_SYNC_KEYS = Object\.freeze\(\['identity', 'workspaces'(?:, 'calc-favorites')?\]\)/);
  assert.match(ent, /MAX_SYNC_LOGO_CHARS/); assert.match(ent, /export function mergeIncoming/); assert.match(ent, /export function outgoingPayload/);
  assert.match(pricing, /export function duplicateQuoteNumbers/); assert.match(pricing, /export async function renumberQuote/); assert.match(pricing, /refreshFromOtherDevices\(\)/);
  assert.match(labor, /data-renumber/);
  const { duplicateQuoteNumbers } = await import(new URL('../src/labor-pricing.js', import.meta.url).href).catch(() => ({}));
  if (duplicateQuoteNumbers) assert.deepEqual([...duplicateQuoteNumbers([{ number: '0001/2026' }, { number: '0001/2026' }, { number: '0002/2026' }])], ['0001/2026']);
  console.log('OK: perfil, logotipo y oficios activos sincronizados; números de presupuesto repetidos detectados (Cambio 123).'); }

// Cambio 124 (v0.6.18): unifilar guardado, electrodo PAT, conflictos legibles, respaldo sin copia duplicada, textos.
{ const uni = read('src/unifilar.js'), ui = read('src/sync-ui.js'), bk = read('src/backup.js'), help = read('src/help.js'), sy = read('src/sync.js');
  assert.match(uni, /config\.earthElectrodeType=config\.earthElectrodeType\|\|normalizeElectrodeType\(/, 'La medición PAT no debe pisar el electrodo elegido.');
  assert.match(uni, /async function saveNow\(\{generated=false\}=\{\}\)/); assert.match(uni, /showDiagram\(saved\.model/);
  const { normalizeElectrodeType } = await import(new URL('../src/unifilar.js', import.meta.url).href).catch(() => ({}));
  if (normalizeElectrodeType) { assert.equal(normalizeElectrodeType('jabalina 1,5 m'), 'Jabalina'); assert.equal(normalizeElectrodeType('MALLA'), 'Malla'); assert.equal(normalizeElectrodeType(''), ''); }
  assert.match(ui, /describeRecord/); assert.match(ui, /plainDifferences/); assert.doesNotMatch(ui, /diffFields/);
  const d = await import(new URL('../src/sync-describe.js', import.meta.url).href);
  const diff = d.plainDifferences('clients', { firstName: 'A', clientId: 'x', updatedAt: '1' }, { firstName: 'B', clientId: 'y', updatedAt: '2' });
  assert.deepEqual(diff.rows.map(r => r.label), ['Nombre']); assert.equal(diff.hidden, 1);
  assert.match(bk, /async function restoreImpact/); assert.match(bk, /if\(impact\.changed\)\{const safetyBackup/); assert.doesNotMatch(bk, /appVersion:'0\.5\.92'/);
  assert.match(sy, /reconcileMode === 'restore'/); assert.match(sy, /unionWorkspaces/);
  assert.doesNotMatch(help, /IndexedDB|Service Worker|todavía no está disponible/);
  assert.ok(read('sw.js').includes('./src/sync-describe.js'));
  console.log('OK: unifilar guardado y electrodo PAT, conflictos en palabras, respaldo sin copia duplicada, ayuda al día (Cambio 124).'); }

// Cambio 124 (logo): íconos de la app en icons/ y logo en la cabecera.
{
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable' && i.src === 'icons/icon-maskable-512.png?v=136'));
  assert.match(read('index.html'), /class="brand-mark brand-logo" src="icons\/icon-192\.png\?v=136"/);
  assert.match(read('index.html'), /apple-touch-icon" href="icons\/apple-touch-icon\.png\?v=136"/);
  for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon-32.png']) assert.match(read('sw.js'), new RegExp(`icons/${f.replace('.', '\\.')}`));
  console.log('OK: logo de SIGESTEC en cabecera e íconos de la app (Cambio 124).');
}

// Cambio 125 (v0.6.19): papelera, documentos emitidos y archivos grandes sincronizados.
{
  const ent = read('src/sync-entities.js'); const blobs = read('src/sync-blobs.js'); const syncSrc = read('src/sync.js');
  assert.match(ent, /'unifilar_configs','document_archives','trash'/);
  assert.match(blobs, /export async function externalizePayload/); assert.match(blobs, /export async function internalizePayload/);
  assert.match(blobs, /BLOB_BUCKET = 'sigestec-archivos'/);
  assert.match(syncSrc, /externalizePayload\(step\.payload/); assert.match(syncSrc, /resolveRows\(cfg, fetched\.rows/);
  assert.match(read('src/supabase-auth.js'), /export async function uploadSyncBlob/); assert.match(read('src/supabase-auth.js'), /deleteOwnedSyncBlobs/);
  assert.match(read('sw.js'), /'\.\/src\/sync-blobs\.js'/);
  const sql = read('supabase/migrations/20261209000600_sigestec_sync_files.sql');
  assert.match(sql, /insert into storage\.buckets/); assert.match(sql, /public = false/); assert.match(sql, /is_workspace_member\(public\.sigestec_file_workspace\(name\)\)/);
  assert.match(read('src/trash-ui.js'), /misma en todos tus equipos/);
  assert.doesNotMatch(read('privacidad.html'), /No se sincronizan los colores de la aplicación, los documentos emitidos ni la papelera/);
  console.log('OK: papelera, documentos emitidos y archivos grandes sincronizados (Cambio 125).');
}

// Cambio 126 (v0.6.20): copia automática en la nube.
{
  const cb = read('src/cloud-backup.js');
  assert.match(cb, /CLOUD_BACKUP_KEEP = 5/); assert.match(cb, /CompressionStream\('gzip'\)/); assert.match(cb, /\/copias`/);
  assert.match(cb, /export async function runCloudBackupIfDue/); assert.match(read('src/app.js'), /startCloudBackupSchedule\(\)/);
  assert.match(read('src/backup.js'), /export async function restoreBackupObject/); assert.match(read('src/settings.js'), /renderCloudBackupSection/);
  for (const f of ['src/cloud-backup.js', 'src/cloud-backup-ui.js']) assert.match(read('sw.js'), new RegExp(`'\\./${f.replace(/[./]/g, m => '\\' + m)}'`));
  assert.match(read('privacidad.html'), /copia de seguridad<\/strong> completa y comprimida/);
  console.log('OK: copia automática en la nube (Cambio 126).');
}

// Cambio 127 (v0.6.21): botón «Compartir» en documentos y unifilar.
{
  const eng = read('src/document-engine.js'); const share = read('src/document-share.js');
  assert.match(eng, /id="sp-share"/); assert.match(eng, /src\/document-share\.js/);
  assert.match(share, /navigator\.canShare/); assert.match(share, /export async function shareSvgAsPdf/); assert.match(share, /wa\.me/);
  assert.match(read('src/unifilar.js'), /id="unifilar-share"/);
  for (const f of ['src/vendor/html2canvas.min.js', 'src/vendor/jspdf.umd.min.js', 'src/vendor/LICENSE-jspdf.txt', 'src/vendor/LICENSE-html2canvas.txt']) assert.ok(fs.existsSync(path.join(root, f)), `Falta ${f}`);
  assert.match(read('sw.js'), /'\.\/src\/document-share\.js'/);
  console.log('OK: botón «Compartir» en documentos y unifilar (Cambio 127).');
}

// Cambio 128 (v0.6.22): clientes y contactos.
{
  const c = read('src/contacts.js'); const cl = read('src/clients.js');
  assert.match(c, /export function parseVCards/); assert.match(c, /export function clientToVCard/); assert.match(c, /export function findExistingClient/); assert.match(c, /navigator\.contacts/);
  assert.match(cl, /contactsToolbarHtml\(\)/); assert.match(cl, /id="save-client-contact"/); assert.match(cl, /client-from-contacts/);
  for (const f of ['src/contacts.js', 'src/contacts-ui.js']) assert.ok(read('sw.js').includes(`'./${f}'`), `El Service Worker no precarga ${f}`);
  console.log('OK: clientes y contactos (Cambio 128).');
}

// Cambio 129 (v0.6.23): un equipo nuevo toma el perfil de la cuenta sin conflicto.
{
  assert.match(read('src/sync-entities.js'), /export function accountIdentity/);
  assert.match(read('src/sync.js'), /isIdentity\(type, id\) && !meta && cfg\.reconcileMode !== 'restore'/);
  assert.doesNotMatch(read('src/sync-ui.js'), /es normal que aparezca «Mi perfil»/);
  console.log('OK: el equipo nuevo toma el perfil de la cuenta sin preguntar (Cambio 129).');
}

// Cambio 130 (v0.6.24): espacio propio de Refrigeración y cálculo básico de frigorías.
{
  const ref = await import(new URL('../src/refrigeration.js', import.meta.url));
  const r = ref.basicCooling({ length: '4', width: '3', height: '2,6', factor: 60 });
  assert.equal(Math.round(r.frig), 1872); assert.equal(Math.round(r.watts), 2177); assert.doesNotMatch(read('src/refrigeration.js'), /BTU/); assert.equal(r.suggested.frig, 2250);
  assert.equal(ref.suggestSize(3000).frig, 3000); assert.equal(ref.suggestSize(3001).frig, 4500);
  assert.match(read('src/app.js'), /renderRefrigerationRoot/);
  assert.match(read('sw.js'), /refrigeration\.js/); assert.match(read('sw.js'), /10-refrigeracion\.css/);
  console.log('OK: Refrigeración (Cambio 130).');
}

// Cambio 131 (v0.6.25): cada oficio muestra solo lo suyo (instrumentos, documentación, trabajos en presupuestos y mediciones).
{
  const ins = read('src/instruments.js');
  assert.match(ins, /export function instrumentTrades/); assert.match(ins, /name="trades"/);
  assert.match(read('src/documents-hub.js'), /filter\(x=>entryTrade\(x\)===activeTrade\)/);
  assert.match(read('src/measurements.js'), /instrumentInTrade\(x,'electricity'\)/);
  assert.match(read('src/jobs.js'), /const electricJob=getJobTradeId\(job\)==='electricity'/);
  console.log('OK: cada oficio muestra solo lo suyo (Cambio 131).');
}

// Cambios 132–135 (v0.6.26): Refrigeración completa.
{
  const cat = await import(new URL('../src/refrigeration-catalog.js', import.meta.url));
  const it = cat.REFRIGERATION_LABOR.find(x => x.id === 'rf-3');
  assert.equal(cat.tradeItemPrice(it, { factor: 1 }).value, 210000);
  assert.equal(cat.tradeItemPrice(it, { factor: 1.3 }).value, 273000);
  assert.equal(cat.tradeItemPrice(cat.REFRIGERATION_LABOR.find(x => x.id === 'rf-12'), { factor: 1 }), null);
  assert.ok(!cat.REFRIGERATION_MATERIAL_LIBRARY.some(m => /bomba de vac|manómetro|soldadura|nitrógeno/i.test(m.name)), 'Sin instrumentos ni insumos del técnico');
  const eq = await import(new URL('../src/refrigeration-equipment.js', import.meta.url));
  assert.deepEqual(eq.serviceDerived({ suctionLineTemp: '11', evapSatTemp: '5', condSatTemp: '45', liquidLineTemp: '40', returnAirTemp: '26', supplyAirTemp: '14' }), { superheat: 6, subcooling: 5, airDelta: 12 });
  assert.match(read('src/sync-entities.js'), /'refrigeration_records'/); assert.match(read('src/trash.js'), /refrigeration: \{ store: 'refrigeration_records'/);
  assert.match(read('src/backup.js'), /'refrigeration_records'(?:,'gas_records')?(?:,'construction_records')?(?:,'plumbing_records')?\]/); assert.match(read('src/db.js'), /createObjectStore\('refrigeration_records'/);
  for (const f of ['refrigeration-shared', 'refrigeration-catalog', 'refrigeration-load', 'refrigeration-equipment']) assert.ok(read('sw.js').includes(`'./src/${f}.js'`), f);
  assert.doesNotMatch(read('src/refrigeration-load.js') + read('src/refrigeration-equipment.js') + read('src/refrigeration-catalog.js'), /BTU/);
  console.log('OK: Refrigeración completa (Cambios 132–135).');
}

// Cambio 140: calculadoras de diagnóstico de Refrigeración (tablas PT de Arkema y Chemours).
{
  const pt = await import(new URL('../src/refrigeration-pt.js', import.meta.url));
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b}`);
  near(pt.satPressurePsi('R410A', pt.PT_MIN_C + 0), 26.3, 0.01, 'R410A en el primer punto de la tabla');
  near(pt.satPressurePsi('R410A', (40 - 32) / 1.8), 118.8, 0.01, 'R410A a 40 °F = 118,8 psig (Arkema)');
  near(pt.satPressurePsi('R22', (100 - 32) / 1.8), 195.9, 0.01, 'R22 a 100 °F = 195,9 psig (Arkema)');
  near(pt.satPressurePsi('R32', (70 - 32) / 1.8), 205.8, 0.01, 'R32 a 70 °F = 205,8 psig (Arkema)');
  near(pt.satPressurePsi('R410A', 0), 101.4, 0.5, 'R410A a 0 °C');
  near(pt.satPressurePsi('R22', 0), 57.5, 0.5, 'R22 a 0 °C');
  near(pt.satPressurePsi('AN22 plus', 10, 'dew'), 67.8, 0.01, 'AN22 plus (ref. R417A) vapor a 50 °F');
  near(pt.satPressurePsi('AN22 plus', 10, 'bubble'), 77.9, 0.01, 'AN22 plus (ref. R417A) líquido a 50 °F');
  near(pt.satTempC('R410A', pt.satPressurePsi('R410A', 7.3)), 7.3, 0.01, 'De presión a temperatura y vuelta');
  assert.equal(pt.satPressurePsi('R410A', 80), null); assert.equal(pt.satTempC('R22', 9999), null);
  const t = await import(new URL('../src/refrigeration-tools.js', import.meta.url));
  const st = t.staticPressure({ gas: 'R410A', ambientC: '20', measured: '130', unit: 'psi' });
  assert.equal(st.status, 'low'); near(st.expected, 194.9, 1, 'R410A detenido a 20 °C');
  assert.equal(t.staticPressure({ gas: 'R410A', ambientC: '20', measured: String(pt.satPressurePsi('R410A', 20.5)) }).status, 'ok');
  assert.ok(t.staticPressure({ gas: 'R410A', ambientC: '25', measured: '137' }).otherGases.includes('R22'), 'Avisa si la presión coincide con otro gas');
  // Cambio 144: baja en frío con la regla de campo de Juan (R22 32 + T, R410A 82 + T, R32 (82 + T) × 1,10, ±10 psi; T exterior).
  const w = t.workingPressures({ gas: 'R410A', outdoorC: '30' });
  assert.equal(w.rule.center, 112); assert.deepEqual(w.lowP, [102, 122]); assert.deepEqual(w.cond, [40, 46]);
  assert.equal(t.workingPressures({ gas: 'R22', outdoorC: '30' }).rule.center, 62);
  near(t.workingPressures({ gas: 'R32', outdoorC: '30' }).rule.center, 123.2, 0.01, 'R32 = (82 + T) × 1,10');
  near(t.workingPressures({ gas: 'AN22 plus', outdoorC: '30' }).evap[0], t.workingPressures({ gas: 'R22', outdoorC: '30' }).evap[0], 1.5, 'AN22 plus evapora como el R22');
  assert.equal(t.diagnoseWorking(w, { low: '90', high: '300' }).low, 'low'); assert.equal(t.diagnoseWorking(w, { low: '115' }).low, 'ok');
  const sh = t.superheatSubcooling({ gas: 'R22', lowP: String(pt.satPressurePsi('R22', 5)), suctionC: '12', highP: String(pt.satPressurePsi('R22', 45)), liquidC: '40' });
  near(sh.superheat, 7, 0.11, 'recalentamiento'); near(sh.subcooling, 5, 0.11, 'subenfriamiento'); assert.equal(sh.superheatStatus, 'ok');
  // Cambio 144: salto térmico en frío sin límite arriba (criterio de Juan): <8 bajo, 8–12 aceptable, >12 bueno; aviso suave si sale a menos de 6 °C.
  assert.deepEqual(t.airDelta({ mode: 'cooling', returnC: '26', supplyC: '14' }), { delta: 12, range: [8, 12], status: 'fair', coldSupply: false });
  assert.deepEqual(t.airDelta({ mode: 'cooling', returnC: '30', supplyC: '7' }), { delta: 23, range: [8, 12], status: 'ok', coldSupply: false });
  assert.equal(t.airDelta({ mode: 'cooling', returnC: '28', supplyC: '5' }).coldSupply, true); assert.equal(t.airDelta({ mode: 'cooling', returnC: '26', supplyC: '20' }).status, 'low');
  assert.doesNotMatch(read('src/refrigeration-tools.js'), /ventiladores? al máximo/); assert.match(read('src/refrigeration-tools.js'), /velocidad mínima/);
  assert.deepEqual(t.extraCharge({ lengthM: '8', prechargedM: '5', gramsPerM: '15' }), { extraM: 3, grams: 45 });
  assert.equal(t.extraCharge({ lengthM: '4', gramsPerM: '15' }).grams, 0);
  assert.doesNotMatch(read('src/refrigeration-pt.js') + read('src/refrigeration-tools.js'), /BTU/);
  assert.match(read('src/refrigeration-pt.js'), /forane-wall-chart-americas\.pdf/); assert.match(read('src/refrigeration-pt.js'), /k18311_ISCEON/);
  for (const f of ['refrigeration-pt', 'refrigeration-tools']) assert.ok(read('sw.js').includes(`'./src/${f}.js'`), f);
  console.log('OK: calculadoras de diagnóstico de Refrigeración (Cambio 140).');
}

// Cambio 141 (v0.6.27): materiales directo en el presupuesto y enlaces de presupuestos/listados/biblioteca.
{
  const labor = read('src/labor.js'), ui = read('src/labor-materials-ui.js');
  assert.match(labor, /mountQuoteMaterialPicker/); assert.match(labor, /id="quote-add-material"/);
  assert.match(labor, /\+'<\/section>'\}/, 'el catálogo de los otros oficios cierra su sección (el presupuesto no queda adentro)');
  assert.match(labor, /initialQuote\?recordTrade\(initialQuote\)/, 'abrir un presupuesto desde el cliente respeta su oficio');
  assert.doesNotMatch(labor, /alert\('Presupuesto guardado\.'\)/); assert.doesNotMatch(ui, /showMaterialLists\(\)\};\s*root\.querySelector\('#ml-pdf'\)/);
  assert.doesNotMatch(ui, /Guardá primero el listado/); assert.match(ui, /data-mat-quote/);
  console.log('OK: materiales directo en el presupuesto (Cambio 141).');
}
// Cambio 143: la app pide almacenamiento persistente (que el navegador no borre los datos locales por falta de espacio).
assert.match(read('src/app.js'), /navigator\.storage\?\.persisted\?\.\(\)[\s\S]{0,80}navigator\.storage\.persist\(\)/);
console.log('OK: almacenamiento persistente y sincronización automática (Cambio 143).');

// Cambio 145 (v0.6.28): gas del equipo y códigos de error por marca.
{
  const eq = await import(new URL('../src/refrigeration-equipment.js', import.meta.url));
  assert.equal(eq.factoryChargeKg({ factoryCharge: '850', factoryChargeUnit: 'g' }), 0.85);
  assert.equal(eq.factoryChargeKg({ factoryCharge: '1,2', factoryChargeUnit: 'kg' }), 1.2);
  assert.equal(eq.factoryChargeKg({}), null);
  const g = eq.gasSummary({ refrigerant: 'R32', factoryCharge: '700', factoryChargeUnit: 'g' }, [{ serviceType: 'Puesta en marcha', date: '2026-12-01', readings: { refrigerantAdded: '0,1' } }]);
  assert.ok(Math.abs(g.totalKg - 0.8) < 1e-9); assert.match(g.text, /700 g de fábrica/); assert.match(g.text, /800 g en total/);
  const codes = await import(new URL('../src/refrigeration-error-codes-data.js', import.meta.url));
  assert.equal(codes.findBrand('Samsung Wind-Free')?.id, 'samsung'); assert.equal(codes.findBrand('lg'), codes.ERROR_CODE_BRANDS.find(b => b.id === 'lg'));
  assert.equal(codes.findBrand('BGH')?.id, 'bgh-inverter'); assert.equal(codes.findBrand('BGH Silent Air')?.id, 'bgh-onoff'); assert.equal(codes.findBrand('Carrier')?.id, 'surrey-carrier');
  assert.equal(codes.findBrand('Electra'), null); assert.equal(codes.findPendingBrand('electra inverter')?.name, 'Electra');
  for (const b of codes.ERROR_CODE_BRANDS) assert.ok(codes.TRUST_LEVELS[b.trust], `${b.name} sin nivel de confianza`);
  for (const b of codes.ERROR_CODE_BRANDS.filter(x => x.trust !== 'oficial')) assert.ok(b.sources.length >= 2, `${b.name}: cruzar al menos dos fuentes`);
  for (const b of codes.ERROR_CODE_BRANDS) { assert.ok(b.sources.length && b.sources.every(s => /^https:\/\//.test(s.url)), `${b.name} sin fuente`); assert.ok(b.codes.length >= (b.trust === 'oem' && b.id === 'noblex' ? 3 : 8), b.name); }
  assert.equal(codes.searchCodes(codes.ERROR_CODE_BRANDS.find(b => b.id === 'samsung').codes, 'e 121')[0].code.startsWith('E121'), true);
  assert.doesNotMatch(read('src/refrigeration-error-codes.js') + read('src/refrigeration-error-codes-data.js'), /BTU/);
  for (const f of ['refrigeration-error-codes', 'refrigeration-error-codes-data']) assert.ok(read('sw.js').includes(`'./src/${f}.js'`), f);
  console.log('OK: gas del equipo y códigos de error por marca (Cambio 145).');
}

// Cambio 146 (v0.6.29): sección «Acerca de».
{
  const about = read('src/about.js');
  assert.match(about, /SIGESTEC empezó como una planilla de Excel\./); assert.match(about, /Soy Juan Pablo Roig, de Electroclima\./);
  assert.match(about, /ninguna herramienta reemplaza el criterio del técnico\./); assert.match(about, /privacidad\.html/);
  assert.match(about, /instagram\.com\/electroclimalp\//); assert.match(about, /electroclimalaplata@gmail\.com/);
  assert.match(read('src/app.js'), /id === 'about'/); assert.match(read('src/account.js'), /id="access-about"/); assert.match(read('index.html'), /id="footer-about"/);
  for (const f of ['./src/about.js', './css/11-acerca-de.css', './icons/juan-pablo-roig.webp?v=146']) assert.ok(read('sw.js').includes(`'${f}'`), f);
  assert.match(read('styles.css'), /11-acerca-de\.css/);
  console.log('OK: sección Acerca de (Cambio 146).');
}

// Cambios 147–151 (v0.6.30): oficio Gas con calefacción, apoyado en la NAG-200 (1982).
{
  const n = await import(new URL('../src/gas-norms.js', import.meta.url));
  const c = await import(new URL('../src/gas-calc.js', import.meta.url));
  // Tablas 3 y 4: 7 diámetros × 49 longitudes, caudal que baja con la longitud.
  for (const g of ['natural', 'glp']) { assert.equal(n.FLOW_TABLES[g].length, 7); n.FLOW_TABLES[g].forEach(col => { assert.equal(col.length, n.TABLE_LENGTHS.length); }); }
  assert.equal(n.TABLE_LENGTHS.length, 49); assert.equal(n.FLOW_TABLES.natural[2][24], 2155);
  // Ejemplo del apartado 5.10: calefón 2 m³/h a 41 m → 19 mm; cocina 0,8 m³/h a 11 m → 13 mm; tramo del medidor 2,8 m³/h a 41 m → 25 mm.
  assert.equal(c.pickDiameter(41, 2).size.mm, 19); assert.equal(c.pickDiameter(11, 0.8).size.mm, 13); assert.equal(c.pickDiameter(41, 2.8).size.mm, 25);
  assert.equal(c.pickDiameter(46.57, 2).size.mm, 19); assert.equal(c.pickDiameter(16.08, 0.8).size.mm, 13); assert.equal(c.pickDiameter(46.57, 2.8).size.mm, 25);
  const sized = c.sizeInstallation([
    { id: 'm', name: 'Medidor', parentId: null, length: 6, fittings: { elbow90: 2 }, kcal: 0 },
    { id: 'c', name: 'Calefón', parentId: 'm', length: 35, fittings: { plugValve: 1, elbow90: 2, elbow45: 2 }, kcal: 18600 },
    { id: 'k', name: 'Cocina', parentId: 'm', length: 5, fittings: { plugValve: 1, elbow90: 2 }, kcal: 7440 }]);
  assert.deepEqual(sized.map(s => s.size?.mm), [25, 19, 13]);
  assert.equal(c.flowM3h(9300), 1); assert.ok(Math.abs(c.flowM3h(22380, 'glp') - 1) < 1e-9);
  // Capítulo II: cilindros (−5 °C → 8.000 kcal/h por cilindro) e igual cantidad de reserva.
  const cyl = c.cylinders([{ use: 'instant', kcal: 20000 }, { use: 'cooker', kcal: 7000 }, { use: 'heater', kcal: 3000, qty: 2 }], -5);
  assert.equal(cyl.calcKcal, 8300); assert.equal(cyl.perCylinder, 8000); assert.equal(cyl.inUse, 2); assert.equal(cyl.total, 4);
  assert.equal(c.cylinderOutput(-10), 6000); assert.equal(c.cylinderOutput(5), 11000);
  // 6.7: en dormitorios solo cámara estanca; tablas 7.5.1 y 7.5.2.
  assert.ok(c.locationCheck({ typeId: 'heaterFlue', roomId: 'bedroom' }).some(x => x.level === 'bad'));
  assert.ok(!c.locationCheck({ typeId: 'heaterSealed', roomId: 'bedroom' }).some(x => x.level === 'bad'));
  assert.equal(c.ventInlet([{ typeId: 'cooker', kcal: 9400 }]).cm2, 100); assert.equal(c.ventInlet([{ typeId: 'instantOpen', kcal: 20000 }]).cm2, 80);
  assert.equal(c.ventOutlet('kitchen', [{ typeId: 'cooker' }]).cm2, 100);
  assert.equal(c.maxPowerByVolume(84, 0), 4200); assert.equal(c.maxPowerByVolume(10, -2), 550);
  assert.equal(c.supplyPressureCheck(180).level, 'ok'); assert.equal(c.supplyPressureCheck(60).level, 'bad');
  // Calefacción: radiador EN 442 con ΔT 50 °C de catálogo.
  assert.equal(c.radiatorElements(1500, { q50: 120, tFlow: 70, tReturn: 60, tRoom: 20 }).elements, 15);
  // Guardado, sincronización, papelera, respaldo y documentos.
  const db = read('src/db.js'); assert.match(db, /createObjectStore\('gas_records'/);
  assert.match(read('src/sync-entities.js'), /'gas_records'/); assert.match(read('src/trash.js'), /gas: \{ store: 'gas_records'/);
  assert.match(read('src/backup.js'), /'gas_records'(?:,'construction_records')?(?:,'plumbing_records')?\]/); assert.match(read('src/documents-hub.js'), /gas_records'\)return 'gas'/);
  assert.match(read('src/app.js'), /renderGasRoot/); assert.match(read('src/workspaces.js'), /id:'gas',label:'Gas',state:'En desarrollo'/);
  assert.match(read('src/gas-appliances.js'), /que firma el gasista matriculado/);
  for (const f of ['./src/gas.js', './src/gas-norms.js', './src/gas-calc.js', './src/gas-appliances.js', './css/12-gas.css']) assert.ok(read('sw.js').includes(`'${f}'`), f);
  assert.match(read('styles.css'), /12-gas\.css/);
  console.log('OK: oficio Gas con calefacción según la NAG-200 (1982) (Cambios 147–151).');
}

// Cambios 152–153 (v0.6.30): mano de obra de Gas (CAGP mayo 2026) y regiones por zona UOCRA para todos los oficios.
{
  const g = await import(new URL('../src/gas-catalog.js', import.meta.url));
  const cat = await import(new URL('../src/refrigeration-catalog.js', import.meta.url));
  assert.equal(cat.tradeLaborCatalog('gas').length, g.GAS_LABOR.length); assert.ok(g.GAS_LABOR.every(i => i.tradeId === 'gas' && i.tradeCatalog));
  const boca = g.GAS_LABOR.find(i => i.id === 'gas-03');
  assert.equal(cat.tradeItemPrice(boca, { factor: 1 }).value, 301164); assert.equal(cat.tradeItemPrice(boca, { factor: 1.11, uocraZone: 'B' }).value, 334292);
  assert.match(cat.tradeItemPrice(boca, { factor: 1.11, uocraZone: 'B' }).method, /zona B de la UOCRA/);
  assert.equal(cat.tradeItemPrice(g.GAS_LABOR.find(i => i.id === 'gas-16'), {}).value, Math.round((75186.90 + 94116.55) / 2));
  assert.equal(cat.tradeItemPrice(g.GAS_LABOR.find(i => i.id === 'gas-11'), {}), null, 'Sin referencia: «Poner mi precio».');
  assert.equal(new Set(g.GAS_MATERIAL_LIBRARY.map(m => m.name)).size, g.GAS_MATERIAL_LIBRARY.length, 'Nombres únicos en la biblioteca de Gas.');
  const lp = read('src/labor-pricing.js');
  assert.match(lp, /B:\{factor:1\.11,hourly:8689/); assert.match(lp, /C:\{factor:1\.54,hourly:12018/); assert.match(lp, /CA:\{factor:2,hourly:15657/);
  assert.equal((lp.match(/\['region-[a-z]+','[^']+'\]/g) || []).length + 6, 24, '24 jurisdicciones');
  assert.match(read('src/labor-material-library.js'), /material-library-gas-v1/);
  assert.ok(read('sw.js').includes("'./src/gas-catalog.js'"));
  console.log('OK: mano de obra de Gas y regiones por zona UOCRA (Cambios 152–153).');
}

// Cambios 154–161 (v0.6.31): oficio Construcción (cómputo, presupuesto por rubros, seguimiento e impresión conjunta).
{
  const n = await import(new URL('../src/construction-norms.js', import.meta.url));
  const c = await import(new URL('../src/construction-calc.js', import.meta.url));
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b}`);
  // Normas: juntas, morteros y exposición
  assert.deepEqual([n.JOINT.min, n.JOINT.max], [10, 15], 'Juntas de 10 a 15 mm (CIRSOC 501-E, art. 10.1.2)');
  assert.deepEqual(n.MORTARS.find(m => m.id === 'I').parts, { cement: 1, lime: 0.5, sand: 4 });
  assert.equal(n.EXPOSURE.find(e => e.id === 'C1').minClass, 'H-30', 'Heladas: H-30 (CIRSOC 201-2025, tabla 19.3.5)');
  assert.ok(n.EXPOSURE.find(e => e.id === 'C1').air, 'C1 lleva aire incorporado');
  assert.match(n.seismicNote('2'), /no se aplica/, 'Fuera de zona 0 el 501-E no se aplica');
  // Mampostería: ladrillo hueco 18×18×33 con junta de 12 mm → 1/(0,342 × 0,192) = 15,23 por m²
  const m = c.masonry({ unitId: 'hollow18', area: 10, joint: 12, waste: 0 });
  near(m.perM2, 1 / (0.342 * 0.192), 0.01, 'huecos por m²'); assert.equal(m.units, 153);
  near(m.mortarPerM2, 0.18 - (1 / (0.342 * 0.192)) * 0.33 * 0.18 * 0.18, 0.001, 'mortero por m²');
  assert.ok(c.masonry({ unitId: 'common', area: 1, joint: 20 }).warnings.some(w => /10 a 15 mm/.test(w)), 'Avisa junta fuera de norma');
  assert.equal(c.masonry({ unitId: 'common', bond: 'header', area: 1 }).thicknessMm, 260, 'A tizón el muro tiene el largo del ladrillo');
  // Hormigón: aviso de clase por exposición
  const h = c.concrete({ volume: 2, mode: 'ready', cls: 'H-20', exposureId: 'C1', waste: 5 });
  assert.equal(h.order, 2.1); assert.ok(h.warnings.some(w => /H-30/.test(w)) && h.warnings.some(w => /aire/.test(w)));
  assert.equal(c.concrete({ volume: 1, mode: 'ready', cls: 'H-30', exposureId: 'C1' }).warnings.filter(w => /pide como mínimo/.test(w)).length, 0);
  assert.equal(c.concreteVolume({ shape: 'prism', length: 10, width: 0.2, height: 0.3, count: 2 }), 1.2);
  // Hierro: masa nominal
  near(c.barMass(8), 0.395, 0.001, 'Ø8'); near(c.barMass(12), 0.888, 0.001, 'Ø12'); near(c.barMass(6), 0.222, 0.001, 'Ø6');
  const rb = c.rebar([{ d: 8, length: 6, count: 20 }], { waste: 0 }); assert.equal(rb.lines[0].bars, 10); near(rb.kg, 120 * c.barMass(8), 0.01, 'kg');
  // Mezclas: 1 m³ de mortero 1:3 → 1,30 m³ secos → cemento 0,325 m³ × 1.400 kg = 455 kg = 9,1 bolsas
  const mix = c.mixMaterials(1, { cement: 1, sand: 3 }); assert.equal(mix.find(x => x.key === 'cement').qty, 10); near(mix.find(x => x.key === 'sand').qty, 0.975, 0.01, 'arena');
  assert.equal(c.mergeMaterials([{ name: 'A', unit: 'bolsa', qty: 1, exact: 0.4 }, { name: 'A', unit: 'bolsa', qty: 1, exact: 0.3 }])[0].qty, 1, 'Suma lo exacto y redondea al final');
  // Ambientes
  const rt = c.roomTakeoff([{ id: 'a', name: 'L', length: 4, width: 3, height: 2.6 }], [{ roomId: 'a', type: 'door', width: 0.8, height: 2, count: 1 }, { roomId: 'a', type: 'window', width: 1.5, height: 1.1, count: 1 }]);
  assert.equal(rt.totals.walls, 33.15); assert.equal(rt.totals.skirting, 13.2); assert.equal(rt.totals.floor, 12);
  assert.equal(c.roomTakeoff([{ id: 'a', length: 4, width: 3, height: 2.6 }], [{ roomId: 'a', width: 0.8, height: 2, count: 1 }], { deductOver: 2 }).totals.walls, 36.4, 'No descuenta las aberturas chicas');
  // Pintura, chapas, madera, seco y excavación
  assert.deepEqual(c.paint({ area: 55, coats: 2, yieldM2L: 10, cans: [20, 4, 1] }).cans, [{ size: 4, count: 2 }, { size: 1, count: 3 }]);
  const rs = c.roofSheets({ slopeLength: 5, width: 8, sheetLength: 3, usefulWidth: 1, overlap: 0.2, waste: 0 }); assert.equal(rs.columns, 8); assert.equal(rs.rows, 2); assert.equal(rs.sheets, 16);
  assert.equal(c.boardFeet({ widthIn: 2, thickIn: 6, lengthM: 3.048, count: 1 }), 10, '2" × 6" × 10 pies = 10 pie²');
  assert.equal(c.drywall({ length: 4, height: 2.6, faces: 2, waste: 0 }).boards, 8);
  assert.deepEqual([c.excavation({ length: 10, width: 0.4, depth: 0.6, swell: 25, truck: 4 }).volume, c.excavation({ length: 10, width: 0.4, depth: 0.6, swell: 25, truck: 4 }).trucks], [2.4, 1]);
  // Térmica: ladrillo macizo 0,30 m (λ 0,81) + revoques → K; IRAM 11605 a −5 °C
  const th = c.thermal({ kind: 'wall', ted: -5, layers: [{ thickMm: 20, lambda: 1.16 }, { thickMm: 300, lambda: 0.81 }, { thickMm: 15, lambda: 0.93 }] });
  near(th.K, 1 / (0.13 + 0.04 + 0.02 / 1.16 + 0.3 / 0.81 + 0.015 / 0.93), 0.01, 'K del muro'); assert.deepEqual(th.limits, { A: 0.31, B: 0.83, C: 1.45 }); assert.equal(th.level, 'none', 'Un muro macizo de 30 cm sin aislación no llega al nivel C a −5 °C');
  assert.equal(c.thermal({ kind: 'wall', ted: -5, layers: [{ thickMm: 20, lambda: 1.16 }, { thickMm: 300, lambda: 0.81 }, { thickMm: 50, lambda: 0.035 }, { thickMm: 15, lambda: 0.93 }] }).level, 'B', 'Con 5 cm de EPS llega al nivel B');
  assert.deepEqual(c.thermal({ kind: 'roof', ted: -15, layers: [] }).limits, { A: 0.2, B: 0.52, C: 1 });
  // Presupuesto por rubros
  const b = await import(new URL('../src/construction-budget.js', import.meta.url));
  const work = { items: [{ id: 'i1', rubro: 'masonry', name: 'Muro', unit: 'm²', qty: 10, laborId: 'x', materials: [{ name: 'Ladrillo', unit: 'unidad', qty: 100 }] }, { id: 'l1', type: 'link', quoteId: 'q1', rubro: 'install' }], budget: { gg: 10, profit: 10, tax: 21, materialPrices: { 'Ladrillo|unidad': 100 } } };
  const quotes = [{ id: 'q1', tradeId: 'gas', number: '0001/2026', items: [{ type: 'labor', quantity: 1, unitPrice: 50000 }], taxRate: 0 }];
  const calc = b.computeBudget(work, { laborPrice: () => 2000, quotes });
  assert.equal(calc.materials, 10000); assert.equal(calc.labor, 20000); assert.equal(calc.direct, 30000);
  near(calc.subtotal, 30000 * 1.1 * 1.1, 0.01, 'coeficiente de pase'); near(calc.total, 30000 * 1.21 * 1.21 + 50000, 0.01, 'IVA y vínculo de gas'); assert.equal(calc.links[0].tradeName, 'Gas');
  assert.equal(b.computeBudget({ ...work, budget: { ...work.budget, mode: 'labor' } }, { laborPrice: () => 2000, quotes }).materials, 0, 'Solo mano de obra');
  const q = b.quoteFromWork({ id: 'w', title: 'Obra', ...work }, calc, '0002/2026');
  assert.equal(q.tradeId, 'construction'); assert.equal(q.taxRate, 21); assert.ok(q.items.every(i => !/Gas/.test(i.name)), 'El presupuesto de gas no se copia');
  // Catálogo y biblioteca
  const k = await import(new URL('../src/construction-catalog.js', import.meta.url)), cat = await import(new URL('../src/refrigeration-catalog.js', import.meta.url));
  assert.equal(cat.tradeLaborCatalog('construction').length, k.CONSTRUCTION_LABOR.length);
  assert.equal(cat.tradeItemPrice(k.CONSTRUCTION_LABOR.find(i => i.id === 'con-1201'), {}).value, Math.round(12507.26), 'Revoque fino UTN octubre 2026');
  assert.equal(cat.tradeItemPrice(k.CONSTRUCTION_LABOR.find(i => i.id === 'con-1201'), { factor: 1.11 }).value, Math.round(12507.26 * 1.11), 'Zona B');
  for (const id of Object.values(k.LABOR_FOR)) assert.ok(k.CONSTRUCTION_LABOR.some(i => i.id === id), `LABOR_FOR apunta a ${id}`);
  for (const key of ['cement', 'lime', 'sand', 'fineSand', 'gravel', 'rubble', 'film', 'board', 'stud', 'track']) assert.ok(k.CONSTRUCTION_MATERIAL_LIBRARY.some(x => x.name === c.MAT[key].name), `La biblioteca tiene ${c.MAT[key].name}`);
  assert.equal(new Set(k.CONSTRUCTION_MATERIAL_LIBRARY.map(x => x.name)).size, k.CONSTRUCTION_MATERIAL_LIBRARY.length, 'Sin nombres repetidos');
  // Integración
  assert.match(read('src/db.js'), /createObjectStore\('construction_records'/); assert.match(read('src/sync-entities.js'), /'construction_records'/);
  assert.match(read('src/trash.js'), /construction: \{ store: 'construction_records'/); assert.match(read('src/backup.js'), /'construction_records'(?:,'plumbing_records')?\]/);
  assert.match(read('src/app.js'), /renderConstructionRoot/); assert.match(read('src/workspaces.js'), /id:'construction',label:'Construcción',state:'En desarrollo'/);
  assert.match(read('src/labor-material-library.js'), /material-library-construction-v1/); assert.match(read('src/labor.js'), /print-combined/);
  assert.match(read('src/construction-norms.js'), /firma el profesional matriculado/);
  assert.match(read('styles.css'), /13-construccion\.css/);
  console.log('OK: oficio Construcción: cómputo, presupuesto por rubros, seguimiento e impresión conjunta (Cambios 154–161).');
}
// Cambios 162–169 (v0.6.32): oficio Plomería (normas OSN y guía ERAS, cálculos, planillas, catálogo y biblioteca).
{
  const n = await import(new URL('../src/plumbing-norms.js', import.meta.url));
  const c = await import(new URL('../src/plumbing-calc.js', import.meta.url));
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b}`);
  // Datos con respaldo
  assert.deepEqual([n.HOUSE_RESERVE.direct, n.HOUSE_RESERVE.pumped], [850, 600], 'Reserva de vivienda unifamiliar (OSN)');
  assert.equal(n.fixture('wcValve').q, 1.5); assert.equal(n.fixture('shower').pMin, 0.6); assert.equal(n.fixture('heater').pMin, 1, 'Guía ERAS 2.9.1.4');
  assert.deepEqual(n.SLOPES[110], { steep: 20, flat: 60 }); assert.deepEqual(n.SLOPES[160], { steep: 20, flat: 100 });
  assert.deepEqual([n.SEPTIC.perPerson, n.SEPTIC.min], [250, 1500]); assert.equal(n.MAX_STATIC_M, 45);
  assert.equal(n.PIPES.find(p => p.od === 20).inner, 13.2, 'Termofusión PN 20: 20 × 3,4 mm');
  // Simultaneidad: Kc = 1/√(n−1)
  const f = c.designFlow({ wc: 1, basin: 1, bidet: 1, shower: 1, kitchen: 1 });
  assert.equal(f.n, 5); assert.equal(f.kc, 0.5); near(f.qc, 1.1 * 0.5, 0.001, 'Qc vivienda');
  assert.equal(c.designFlow({ shower: 1 }).qc, 0.3, 'Un solo artefacto: su caudal'); assert.equal(c.designFlow({ wc: 2, basin: 2 }, 'multi').a, 2);
  // Hazen-Williams: 0,5 l/s en 21,2 mm con C = 150
  near(c.hazenJ(0.5, 21.2), 10.67 * 0.0005 ** 1.852 / (150 ** 1.852 * 0.0212 ** 4.87), 1e-9, 'J'); near(c.velocity(0.5, 21.2), 1.416, 0.01, 'V');
  const run = c.sizeWaterRun({ headM: 4, segs: [{ length: 6, rise: -1.5, fittings: { elbow90: 3, valve: 1 }, counts: { wc: 1, basin: 1, bidet: 1, shower: 1, kitchen: 1 } }], last: 'shower' });
  assert.ok(run.rows[0].loss.v <= 3 && run.rows[0].loss.v >= 1, 'Velocidad entre 1 y 3 m/s'); assert.ok(run.staticShort && !run.ok, 'Con tanque domiciliario no llega a 0,6 bar');
  assert.ok(c.sizeWaterRun({ headM: 25, segs: [{ length: 10, counts: { shower: 1, basin: 1 } }], last: 'shower' }).ok, 'Con 25 m llega');
  // Reserva, bombas y agua caliente
  assert.deepEqual(c.reserve({ kind: 'house', pumped: true }).pumpTank, { min: 120, max: 200 });
  assert.equal(c.reserve({ kind: 'other', counts: { wc: 2, basin: 2 } }).total, 1000, '2 × 350 + 2 × 150');
  assert.equal(c.autonomyTank(4, 350, 2).liters, 2800);
  near(c.liftPump({ volume: 1000, hours: 1, lift: 6, length: 0, pipe: 25 }).lpm, 16.7, 0.05, 'Elevadora');
  const p = c.pressurePump({ counts: { shower: 1 }, most: 'shower', staticM: 2, length: 0 }); near(p.headM, 6.12 - 2, 0.1, 'Presurizadora');
  const h = c.electricHeater({ persons: 4 }); assert.equal(h.stored, 154); assert.equal(h.size, 160); near(h.kwh, 160 * 50 / 860, 0.01, 'kWh');
  // Desagües y pluviales
  const d = c.drainRun({ diameter: 110, length: 10, slopeN: 40, startDepth: 0.4 }); assert.equal(d.fall, 0.25); assert.ok(d.slopeOk && d.selfClean); assert.equal(d.chamber, '0,60 × 0,60 m');
  assert.equal(c.drainRun({ diameter: 110, length: 10, slopeN: 100 }).slopeOk, false); assert.equal(c.drainRun({ diameter: 160, length: 10, slopeN: 100 }).slopeOk, true);
  assert.equal(c.drainRun({ diameter: 110, length: 40, slopeN: 20, startDepth: 0.5 }).chamber, '1,00 × 0,60 m');
  assert.deepEqual([c.rainDownpipes(100, 'pitched').n100, c.rainDownpipes(100, 'flat').n100, c.rainDownpipes(400, 'pitched').n150], [2, 2, 2]);
  // Sin cloaca
  assert.equal(c.septicTank(4).volume, 1500); assert.equal(c.septicTank(10).volume, 2500); assert.equal(c.septicTank(20).dims.from, 'ratio');
  assert.equal(c.percolation([3, 3, 3]).rate, 10); assert.ok(c.percolation([20]).fast); assert.ok(c.percolation([1]).slow);
  assert.equal(c.trenchLength(10, 4).total, 48); assert.equal(c.trenchLength(30, 4), null);
  assert.equal(c.distanceChecks({ privateWell: 20 }, 'trench')[0].ok, false); assert.equal(c.distanceChecks({ privateWell: 20 }, 'septic')[0].ok, true);
  // Catálogo y biblioteca
  const k = await import(new URL('../src/plumbing-catalog.js', import.meta.url)), cat = await import(new URL('../src/refrigeration-catalog.js', import.meta.url));
  assert.equal(cat.tradeLaborCatalog('plumbing').length, k.PLUMBING_LABOR.length);
  assert.equal(cat.tradeItemPrice(k.PLUMBING_LABOR.find(i => i.id === 'plb-01'), {}).value, Math.round(3253625.80), 'UTN octubre 2026, rubro 26.1');
  assert.equal(cat.tradeItemPrice(k.PLUMBING_LABOR.find(i => i.id === 'plb-02'), { factor: 1.11 }).value, Math.round(650725.16 * 1.11), 'Por artefacto, zona B');
  assert.equal(cat.tradeItemPrice(k.PLUMBING_LABOR.find(i => i.id === 'plb-13'), {}), null, 'Sin referencia: «Poner mi precio»');
  assert.ok(Object.values(k.PLUMBING_SOURCES).every(s => /^\d{4}-\d{2}$/.test(s.ipcBase)), 'Fuentes con mes base para el ajuste por IPC');
  assert.equal(new Set(k.PLUMBING_MATERIAL_LIBRARY.map(x => x.name)).size, k.PLUMBING_MATERIAL_LIBRARY.length, 'Sin nombres repetidos');
  // Integración
  assert.match(read('src/db.js'), /createObjectStore\('plumbing_records'/); assert.match(read('src/sync-entities.js'), /'plumbing_records'/);
  assert.match(read('src/trash.js'), /plumbing: \{ store: 'plumbing_records'/); assert.match(read('src/backup.js'), /'plumbing_records'\]/);
  assert.match(read('src/app.js'), /renderPlumbingRoot/); assert.match(read('src/workspaces.js'), /id:'plumbing',label:'Plomería',state:'En desarrollo'/);
  assert.match(read('src/labor-material-library.js'), /material-library-plumbing-v1/); assert.match(read('src/documents-hub.js'), /plumbing_records'\)return 'plumbing'/);
  assert.match(read('src/plumbing-norms.js'), /No reemplaza los planos/); assert.match(read('styles.css'), /14-plomeria\.css/);
  console.log('OK: oficio Plomería: reserva, agua, bombas, agua caliente, desagües, pluviales, sin cloaca, planillas y catálogo (Cambios 162–169).');
}

// Cambio 170 (v0.6.33): actualización de la mano de obra por IPC del INDEC en todos los oficios.
{
  const cat = await import(new URL('../src/refrigeration-catalog.js', import.meta.url));
  const lp = await import(new URL('../src/labor-pricing.js', import.meta.url));
  const { catalog } = await import(new URL('../src/labor-catalog-data.js', import.meta.url));
  ipc._setIpcStateForTests({ enabled: true, data: { ...ipc.EMBEDDED_IPC } });
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
  // Serie y factor
  assert.equal(ipc.latestMonth(ipc.EMBEDDED_IPC), '2026-11');
  near(ipc.ipcFactor('2026-10').pct, 1.5, 1e-6, 'IPC noviembre 2026 = 1,5 %');
  assert.equal(ipc.ipcFactor('2026-12').factor, 1, 'Lista más nueva que el último IPC: sin ajuste');
  assert.equal(ipc.ipcFactor('2026-05', ipc.EMBEDDED_IPC, false), null, 'Desactivado');
  assert.equal(ipc.ipcFactor('1990-01'), null, 'Mes desconocido: sin ajuste');
  assert.deepEqual(ipc.parseSeries({ data: [['2026-11-01', 13000.5], ['x', 1], ['2026-12-01', null]] }), { '2026-11': 13000.5 });
  assert.equal(ipc.monthLabel('2026-05'), 'mayo 2026');
  const f = (a, b) => ipc.EMBEDDED_IPC[b] / ipc.EMBEDDED_IPC[a];
  // Todos los oficios tienen el mes de cada lista
  for (const t of ['refrigeration', 'gas', 'construction', 'plumbing']) for (const it of cat.tradeLaborCatalog(t)) for (const k of Object.keys(it.tradePrices)) assert.ok(/^\d{4}-\d{2}$/.test(cat.ALL_TRADE_SOURCES[k]?.ipcBase || ''), `${t}: la fuente ${k} tiene ipcBase`);
  // Gas: CAGP mayo 2026, zona B
  const gas = cat.tradeLaborCatalog('gas').find(i => i.id === 'gas-01');
  const pg = cat.tradeItemPrice(gas, { factor: 1.11, uocraZone: 'B' });
  assert.equal(pg.value, Math.round(56461 * 1.11 * f('2026-05', '2026-11')), 'Gas con zona e IPC');
  assert.match(pg.method, /actualizado por IPC a noviembre 2026 \(\+11,8 %\)/);
  // Construcción: UTN octubre 2026; jornal UOCRA diciembre 2026 queda igual
  const rev = cat.tradeLaborCatalog('construction').find(i => i.id === 'con-1201');
  assert.equal(cat.tradeItemPrice(rev, {}).value, Math.round(12507.26 * f('2026-10', '2026-11')));
  assert.equal(cat.tradeItemPrice(cat.tradeLaborCatalog('construction').find(i => i.id === 'con-j01'), {}).value, 7828 * 8);
  // Electricidad: AAIERIC y EI noviembre 2026; lista regional de Salta (febrero 2025)
  const regions = { caba: { id: 'region-caba', factor: 1, prices: { aa: 1, ei: 1, epac: null } }, salta: { id: 'region-salta', factor: 1, prices: { aa: null, ei: null, epac: null }, overrides: { 'mo-6:ei': 18200 } } };
  const mo6 = catalog.find(i => i.id === 'mo-6');
  const p6 = lp.itemPrice(mo6, regions.caba);
  assert.equal(p6.value, Math.round((59337 + 61000) / 2), 'AAIERIC y EI del último mes: sin ajuste');
  assert.equal(lp.itemPrice(mo6, regions.salta).value, Math.round(18200 * f('2025-02', '2026-11')), 'Salta desde febrero 2025');
  // Lo que carga el usuario no se toca
  assert.equal(lp.itemPrice(mo6, { ...regions.caba, overrides: { 'mo-6:avg': 99999 } }).value, 99999);
  assert.equal(lp.itemPrice({ id: 'c1', custom: true, basePrice: 1234, prices: {} }, regions.caba).value, 1234);
  assert.equal(cat.tradeItemPrice(gas, { factor: 1, overrides: {} }).value > 56461, true);
  // Descarga: usa la API y guarda solo filas válidas
  assert.match(ipc.IPC_API_URL, /apis\.datos\.gob\.ar\/series\/api\/series\/\?ids=148\.3_INIVELNAL_DICI_M_26/);
  // Desactivado: valores originales
  ipc._setIpcStateForTests({ enabled: false });
  assert.equal(cat.tradeItemPrice(rev, {}).value, Math.round(12507.26));
  assert.match(read('sw.js'), /'\.\/src\/ipc\.js'/); assert.match(read('sw.js'), /'\.\/src\/ipc-ui\.js'/);
  assert.match(read('src/labor.js'), /ipcPanelHtml\(\)/); assert.match(read('src/labor-pricing.js'), /await loadIpc\(\)/);
  console.log('OK: mano de obra actualizada por IPC del INDEC en todos los oficios (Cambio 170).');
}

// Cambio 174 (v0.6.36): calculadora eléctrica (motor y pruebas en tests/electric-calc.test.mjs).
await import('./electric-calc.test.mjs');
assert.match(read('src/app.js'), /open-electric-calc/);

// Cambios 176 y 177 (v0.6.38): calculadora por oficio (motor y conversor en tests/calculator-oficio.test.mjs).
await import('./calculator-oficio.test.mjs');
{
  const { entityFor, SETTINGS_SYNC_KEYS } = await import('../src/sync-entities.js');
  assert.deepEqual(entityFor('calc_history', 'h1', { id: 'h1' }), { entityType: 'calc_history', entityId: 'h1' }, 'El historial de la calculadora viaja con la sincronización.');
  assert.ok(SETTINGS_SYNC_KEYS.includes('calc-favorites'), 'Los favoritos de la calculadora viajan con la sincronización.');
  assert.match(read('src/db.js'), /createObjectStore\('calc_history'/);
  assert.match(read('index.html'), /id="calc-shortcut"/);
  assert.match(read('src/app.js'), /if \(id === 'calculator'\) return renderCalculator/);
  assert.match(read('manifest.webmanifest'), /\?abrir=calculadora/);
  for (const f of ['src/calculator.js', 'src/calculator-core.js', 'src/calculator-units.js', 'src/electric-calc-extra.js', 'src/electric-calculator-extra.js', 'css/17-calculadora-oficio.css']) assert.ok(read('sw.js').includes(`'./${f}'`), `El Service Worker no precarga ${f}`);
  console.log('OK: calculadora por oficio (Cambios 176 y 177).');
}

// Cambios 178–181 (v0.6.39): las herramientas de los demás oficios dentro de la calculadora (pruebas con clics en tests/e2e-calculadora-oficios.cjs).
{
  const { CALCULATORS } = await import('../src/calculator.js');
  for (const t of ['refrigeration', 'gas', 'plumbing', 'construction']) {
    const linked = CALCULATORS[t].filter(c => !c.full).map(c => c.id);
    assert.deepEqual(linked, t === 'refrigeration' ? ['load'] : ['norm'], `En ${t} solo quedan como enlace los registros propios y la hoja de la norma.`);
  }
  assert.match(read('src/calculator-core.js'), /export function adoptTool/);
  for (const f of ['src/refrigeration-tools.js', 'src/gas.js', 'src/plumbing.js', 'src/construction-shared.js', 'src/construction.js', 'src/construction-tools.js']) assert.match(read(f), /hook\.report|hook = null/, `${f} avisa a la calculadora`);
  console.log('OK: herramientas de los oficios en la calculadora (Cambios 178 a 181).');
}

// Cambios 183 y 184 (v0.6.41): recibos de cobro (solo recibo, sin firma del cliente) y estado de cobro de los presupuestos.
{
  const r = await import('../src/receipts.js');
  const words = { 1: 'pesos uno', 21: 'pesos veintiuno', 100: 'pesos cien', 101000: 'pesos ciento un mil', 120000: 'pesos ciento veinte mil', 21000: 'pesos veintiún mil', 31500: 'pesos treinta y un mil quinientos', 1000000: 'pesos un millón', 21000000: 'pesos veintiún millones', 2001001: 'pesos dos millones mil uno', 1500.5: 'pesos mil quinientos con 50/100' };
  for (const [n, w] of Object.entries(words)) assert.equal(r.amountInWords(Number(n)), w, `Importe en letras de ${n}`);
  const quote = { id: 'q1', items: [{ type: 'labor', quantity: 2, unitPrice: 50000 }], discountValue: 0, taxRate: 0, finalOverride: null };
  assert.deepEqual(r.quoteBalance(quote, []).status, 'unpaid');
  const rc = [{ id: 'a', quoteId: 'q1', amount: 40000, date: '2026-12-01', createdAt: '1' }, { id: 'b', quoteId: 'q1', amount: 30000, date: '2026-12-05', createdAt: '2' }, { id: 'c', quoteId: 'otro', amount: 999 }];
  const b = r.quoteBalance(quote, rc);
  assert.equal(b.total, 100000); assert.equal(b.paid, 70000); assert.equal(b.balance, 30000); assert.equal(b.status, 'partial');
  assert.equal(r.quoteBalance(quote, [...rc, { id: 'd', quoteId: 'q1', amount: 30000 }]).status, 'paid');
  assert.equal(r.paidBefore(rc[1], rc), 40000, 'Lo cobrado antes de un recibo cuenta solo los recibos anteriores del mismo presupuesto.');
  assert.equal(r.paidBefore(rc[0], rc), 0);
  const fresh = r.newReceipt({ tradeId: 'gas', quote: { ...quote, number: '0003/2026', title: 'Instalación', clientId: 'c1', tradeId: 'gas' }, client: { id: 'c1', firstName: 'Ana', lastName: 'Pérez', document: '30111222' }, receipts: rc });
  assert.equal(fresh.amount, 30000, 'Desde un presupuesto propone cobrar el saldo.'); assert.equal(fresh.payerName, 'Ana Pérez'); assert.equal(fresh.payerDocument, '30111222');
  assert.match(fresh.concept, /Pago a cuenta de Instalación · presupuesto N\.º 0003\/2026/);
  assert.deepEqual([...r.duplicateReceiptNumbers([{ number: 'R-0001/2026' }, { number: 'R-0001/2026' }, { number: 'R-0002/2026' }])], ['R-0001/2026']);
  assert.equal(r.RECEIPT_LEGEND, 'DOCUMENTO NO VÁLIDO COMO FACTURA');
  const { receiptHtml } = await import('../src/receipt-print.js');
  const html = receiptHtml({ ...rc[1], number: 'R-0002/2026', payerName: 'Ana Pérez', concept: 'Saldo', paymentMethod: 'transfer', reference: '123', tradeId: 'gas', quoteSnapshot: { number: '0003/2026', total: 100000, items: [] } }, { identity: { name: 'Juan' }, quote, receipts: rc });
  assert.match(html, /DOCUMENTO NO VÁLIDO COMO FACTURA/); assert.match(html, /pesos treinta mil/); assert.match(html, /Transferencia · Ref\.: 123/);
  assert.match(html, /data-sg-sign="tech"/, 'El recibo usa la firma del técnico.'); assert.doesNotMatch(html, /Conformidad del cliente/, 'Sin firma del cliente (decisión de Juan).');
  assert.match(html, /Saldo pendiente<\/span><b>\$\s?30\.000/, 'Muestra el saldo después de este recibo.');
  const { entityFor } = await import('../src/sync-entities.js');
  assert.deepEqual(entityFor('receipts', 'x', { id: 'x' }), { entityType: 'receipts', entityId: 'x' }, 'Los recibos viajan con la sincronización.');
  assert.match(read('src/db.js'), /createObjectStore\('receipts'/); assert.match(read('src/trash.js'), /receipt: \{ store: 'receipts'/);
  assert.match(read('src/backup.js'), /'receipts','trash'/); assert.match(read('src/documents-hub.js'), /kind:'receipt'/);
  assert.match(read('src/labor.js'), /id="tab-receipts"/); assert.match(read('src/labor.js'), /data-receipt-for/);
  console.log('OK: recibos de cobro y estado de cobro (Cambios 183 y 184).');
}
