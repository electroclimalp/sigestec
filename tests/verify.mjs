import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeStoredValue } from '../src/db.js';
import { TRADE_CATALOG, normalizeWorkspaceConfig, tradeLabel, getJobTradeId, filterJobsByTrade } from '../src/workspaces.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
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
  assert.ok(manifest.icons.some(icon => icon.src === file && icon.sizes === `${size}x${size}`), `El manifiesto no referencia ${file}`);
}

const index = read('index.html');
assert.match(index, /v0\.5\.74/);
assert.match(index, /rel="manifest" href="manifest\.webmanifest"/);
assert.match(index, /icons\/icon-192\.png/);

const sw = read('sw.js');
assert.match(sw, /sigestec-shell-v87/);
for (const file of ['index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'src/app.js', 'src/workspaces.js', 'src/db.js', 'src/clients.js', 'src/properties.js', 'src/jobs.js', 'src/dpms.js', 'src/srt.js', 'src/instruments.js', 'src/labor.js']) {
  assert.ok(sw.includes(`'./${file}'`), `El Service Worker no precarga ${file}`);
}
assert.match(sw, /key\.startsWith\(CACHE_PREFIX\)/, 'El Service Worker solo debe eliminar cachés propias.');
assert.match(sw, /self\.skipWaiting\(\)/);
assert.match(sw, /self\.clients\.claim\(\)/);

const db = read('src/db.js');
assert.match(db, /\.put\(value\)/, 'La persistencia debe guardar el valor sin normalización destructiva.');
assert.doesNotMatch(db, /Math\.round\s*\(/, 'No debe existir redondeo global en la capa de persistencia.');
assert.doesNotMatch(db, /openCursor\s*\(/, 'No debe reescribirse toda la base al abrirla.');
assert.deepEqual(normalizeStoredValue({ powerFactor: 0.95, section: 0.75, voltage: 230.45 }), { powerFactor: 0.95, section: 0.75, voltage: 230.45 });
assert.match(db, /const DB_VERSION = 10;/, 'No se debe incrementar el esquema si no hay cambios estructurales.');

const app = read('src/app.js');
assert.match(app, /updateViaCache:\s*'none'/);
assert.match(index, /id="workspace-switcher"/, 'La cabecera debe incluir el selector persistente de oficio.');
assert.match(app, /key:'workspaces'/, 'Los espacios de trabajo deben persistirse en settings sin migración.');
assert.match(app, /normalizeWorkspaceConfig/, 'La selección de oficios debe normalizarse y garantizar un oficio activo.');
assert.match(app, /data-active-trade/, 'Configuración debe permitir activar y desactivar oficios.');
assert.match(app, /currentTrade/, 'Debe persistirse el oficio actualmente seleccionado.');
assert.match(app, /renderLabor\(root,renderHome,\{tradeId:workspaceConfig\.currentTrade\}\)/, 'La navegación debe pasar el oficio activo al módulo de presupuestos.');
assert.match(app, /area==='papers'.*Presupuestos/s, 'Cambiar el oficio dentro de Presupuestos debe refrescar el módulo.');
assert.match(read('src/jobs.js'), /gas:'Gas', construction:'Construcción', masonry:'Construcción'/, 'Los trabajos deben mostrar Gas y Construcción, conservando el alias histórico.');
assert.match(read('src/labor.js'), /isElectricity\?catalog:\[\]/, 'El catálogo eléctrico no debe filtrarse a otros oficios.');
assert.match(read('src/labor.js'), /tradeId:activeTradeId/, 'Los nuevos presupuestos y conceptos deben conservar su oficio.');
assert.match(app, /registration\.update\(\)/);
assert.match(app, /appVersion:'0\.5\.74'/);
assert.match(app, /extractBrandPalette/);
assert.match(app, /detectedColors/);
assert.match(app, /palette\.logo/);
assert.match(app, /data-color-role/);
assert.match(app, /collision\.value=previous/, 'Al reasignar una función debe intercambiarse con la asignación anterior.');
assert.match(app, /dataset\.previousRole/, 'Cada muestra debe recordar su función previa para permitir intercambios.');
assert.match(app, /--accent-strong/);
const papersCheck = app.indexOf("if (/presupuesto|document|expediente|carpeta de trabajo/.test(allText)) return 'papers';");
const electricityCheck = app.indexOf("if (/medicion|inspeccion|ensayo|protocolo|dpms|cálculo|calculo|electricidad|trabajo ·/.test(allText)) return 'electricity';");
assert.ok(papersCheck >= 0 && papersCheck < electricityCheck, 'La navegación documental debe prevalecer sobre la palabra Electricidad en el subtítulo.');
const jobs = read('src/jobs.js');
assert.match(jobs, /tradeId:data\.specialty/, 'Cada trabajo nuevo debe guardar su oficio real, no forzarse a Electricidad.');
assert.match(jobs, /activeTrade/, 'La documentación debe respetar el oficio activo.');
assert.ok(jobs.indexOf('const activeTrade=workspace.currentTrade') < jobs.indexOf('const entries = ['), 'El oficio activo debe inicializarse antes de filtrar documentación.');
assert.match(jobs, /job-trade-filter/, 'La lista de trabajos debe permitir filtrar por oficio.');
assert.match(jobs, /get\('settings','workspaces'\)/, 'Los formularios de trabajo deben leer los oficios activos.');
assert.match(app, /value\.customPalette\.contrast/, 'Debe adaptar paletas guardadas en versiones anteriores.');
assert.doesNotMatch(app, /normalizeStoredValue/);

// Comprueba que todas las importaciones relativas apunten a archivos existentes.
for (const file of fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js'))) {
  const source = read(`src/${file}`);
  for (const match of source.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)) {
    const target = path.resolve(root, 'src', match[1]);
    assert.ok(fs.existsSync(target), `${file}: importación inexistente ${match[1]}`);
  }
}

assert.deepEqual(normalizeWorkspaceConfig({activeTrades:['electricity','air_conditioning','bad','refrigeration'],currentTrade:'air_conditioning'}),{activeTrades:['electricity','refrigeration'],currentTrade:'refrigeration'});
assert.deepEqual(normalizeWorkspaceConfig({activeTrades:[],currentTrade:'plumbing'}),{activeTrades:['electricity'],currentTrade:'electricity'});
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
assert.match(labor, /<\/section><\/section>`:''}\s*<aside/, 'La sección de referencias debe cerrar su condición antes del panel del presupuesto.');
assert.match(labor, /function printQuote\(q,region,clients,properties,jobs=\[\],tradeId='electricity'\)/, 'La impresión debe recibir el oficio sin depender del ámbito de renderLabor.');
assert.match(labor, /const isElectricity=activeTrade==='electricity'/, 'La impresión debe determinar su oficio dentro de su propio ámbito.');
