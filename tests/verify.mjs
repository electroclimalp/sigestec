import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeStoredValue } from '../src/db.js';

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
assert.match(index, /v0\.5\.67/);
assert.match(index, /rel="manifest" href="manifest\.webmanifest"/);
assert.match(index, /icons\/icon-192\.png/);

const sw = read('sw.js');
assert.match(sw, /sigestec-shell-v80/);
for (const file of ['index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'src/app.js', 'src/db.js', 'src/clients.js', 'src/properties.js', 'src/jobs.js', 'src/dpms.js', 'src/srt.js', 'src/instruments.js', 'src/labor.js']) {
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
assert.match(app, /registration\.update\(\)/);
assert.match(app, /appVersion:'0\.5\.67'/);
assert.doesNotMatch(app, /normalizeStoredValue/);

// Comprueba que todas las importaciones relativas apunten a archivos existentes.
for (const file of fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js'))) {
  const source = read(`src/${file}`);
  for (const match of source.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)) {
    const target = path.resolve(root, 'src', match[1]);
    assert.ok(fs.existsSync(target), `${file}: importación inexistente ${match[1]}`);
  }
}

console.log('OK: manifiesto, iconos PNG, rutas, Service Worker, versión, imports y persistencia.');
