// E2E Cambio 121 (v0.6.14): con el service worker ACTIVO, abrir privacidad.html muestra la política (no la app)
// y la app sigue abriendo bien después; también sin conexión.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-sw-')), { viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
  await page.goto(url); await page.waitForSelector('#access-guest');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload(); await page.waitForSelector('#access-guest');
  check('el service worker controla la página', await page.evaluate(() => !!navigator.serviceWorker.controller));
  await page.goto(url + 'privacidad.html'); await page.waitForLoadState('domcontentloaded');
  check('privacidad.html abre la política, no SIGESTEC', /Política de privacidad/.test(await page.title() + await page.textContent('body')) && !(await page.$('#access-guest')));
  await page.goto(url); await page.waitForSelector('#access-guest', { timeout: 10000 });
  check('después, la app sigue abriendo normal (index.html no quedó pisado)', true);
  await page.goto(url + 'google10df0681af15f53b.html');
  check('el archivo de verificación de Google se sirve tal cual', (await page.textContent('body')).trim() === 'google-site-verification: google10df0681af15f53b.html');
  await page.goto(url); await page.waitForSelector('#access-guest');
  await ctx.setOffline(true);
  await page.goto(url + 'privacidad.html').catch(() => {});
  check('sin conexión: privacidad.html sale de la caché', /Política de privacidad/.test(await page.textContent('body').catch(() => '')));
  await page.goto(url).catch(() => {}); 
  check('sin conexión: la app abre desde la caché', !!(await page.waitForSelector('#access-guest', { timeout: 10000 }).catch(() => null)));
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`);
  await ctx.close(); srv.close(); process.exit(results.every(Boolean) ? 0 : 1);
});
