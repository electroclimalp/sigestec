// E2E Cambio 143: con la app ya instalada (Service Worker activo), una actualización se toma al abrir aunque no cambie
// el número de caché, y sin conexión la app sigue abriendo con lo guardado.
// Antes los archivos se servían «caché primero»: el Cambio 142 no llegó a la PC de Juan porque no cambió ese número.
// Uso: node tests/e2e-actualizacion.cjs <carpeta raíz de SIGESTEC>
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
let marker = 'version-uno';
const TARGET = '/css/10-refrigeracion.css';
const srv = http.createServer((q, r) => {
  const urlPath = decodeURIComponent(q.url.split('?')[0]);
  let p = path.join(root, urlPath); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    if (urlPath === TARGET) d = Buffer.concat([d, Buffer.from(`\n/* ${marker} */\n`)]);
    r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d);
  });
});
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };

srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.goto(url); await page.waitForSelector('#access-guest');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); await page.waitForSelector('#access-guest');
    const target = () => page.evaluate(async t => (await fetch(t)).text(), '.' + TARGET);
    const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
    check('la app queda instalada (Service Worker activo)', controlled && /version-uno/.test(await target()));
    marker = 'version-dos';                       // se publica un cambio SIN tocar sw.js
    await page.reload(); await page.waitForSelector('#access-guest');
    check('al abrir de nuevo toma el archivo nuevo aunque sw.js no cambió', /version-dos/.test(await target()), await target());
    await ctx.setOffline(true);
    await page.reload(); await page.waitForSelector('#access-guest', { timeout: 10000 });
    check('sin conexión la app abre igual, con lo último que se guardó', /version-dos/.test(await target()));
    await ctx.setOffline(false);
    check('sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  } catch (e) { check('la prueba terminó sin excepciones', false, e.stack || String(e)); }
  await browser.close(); srv.close();
  const failed = results.filter(x => !x).length;
  console.log(failed ? `\n${failed} de ${results.length} comprobaciones fallaron.` : `\nE2E ${results.length}/${results.length}`);
  process.exit(failed ? 1 : 0);
});
