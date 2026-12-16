// E2E Cambio 146 (v0.6.29): sección «Acerca de» desde la pantalla de acceso, el inicio y el pie; foto, texto y enlaces.
// Uso: node tests/e2e-acerca-de.cjs <carpeta raíz> [carpeta de capturas]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2]; const shots = process.argv[3];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  for (const vp of [{ name: 'pc', viewport: { width: 1280, height: 900 } }, { name: 'celular', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 }]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor || 1 });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|supabase/.test(m.text())) errors.push(m.text()); });
    await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
    const tag = `[${vp.name}]`;
    await page.goto(url); await page.waitForSelector('#access-about');
    await page.click('#access-about'); await page.waitForSelector('.about-panel');
    check(`${tag} acceso → Acerca de`, (await page.textContent('h1')).trim() === 'Acerca de SIGESTEC');
    await page.waitForFunction(() => { const i = document.querySelector('.about-photo'); return i && i.complete; }, null, { timeout: 10000 }).catch(() => {});   // la foto puede tardar en cargar
    const img = await page.$eval('.about-photo', i => ({ ok: i.complete && i.naturalWidth > 0, w: i.getBoundingClientRect().width, h: i.getBoundingClientRect().height, nw: i.naturalWidth, nh: i.naturalHeight, r: getComputedStyle(i).borderRadius }));
    check(`${tag} foto cargada, cuadrada y redonda`, img.ok && Math.abs(img.w - img.h) < 0.5 && img.nw === img.nh && img.r === '50%', JSON.stringify(img));
    const paras = await page.$$eval('.about-text p', ps => ps.map(p => p.textContent));
    check(`${tag} cinco párrafos del texto aprobado`, paras.length === 5 && paras[0].startsWith('SIGESTEC empezó como una planilla de Excel.') && paras[4] === 'Si algo no anda o se te ocurre una mejora, escribime.', JSON.stringify(paras));
    const meta = await page.textContent('.about-meta');
    check(`${tag} versión, contacto, Instagram y privacidad`, /SIGESTEC v\d+\.\d+\.\d+/.test(meta) && /electroclimalaplata@gmail\.com/.test(meta) && /@electroclimalp/.test(meta) && /Política de privacidad/.test(meta), meta);
    check(`${tag} enlace a Instagram`, (await page.getAttribute('.about-meta a[href*="instagram"]', 'href')) === 'https://www.instagram.com/electroclimalp/');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${tag} sin desborde horizontal`, overflow <= 0, String(overflow));
    if (shots) { await page.screenshot({ path: path.join(shots, `acerca-de-${vp.name}-v0.6.29.png`), fullPage: true }); }
    await page.click('[data-nav-back]'); await page.waitForSelector('#access-guest');
    check(`${tag} Atrás regresa a la pantalla de acceso`, true);
    if (vp.name === 'pc' && shots) { await page.locator('.access-footnote').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(shots, `acceso-enlace-acerca-de-v0.6.29.png`) }); }
    await page.click('#access-guest'); await page.waitForSelector('#setup-form');
    await page.fill('#setup-form [name=name]', 'Técnico Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
    await page.waitForSelector('[data-module="about"]'); await page.click('[data-module="about"]'); await page.waitForSelector('.about-panel');
    check(`${tag} tarjeta del inicio abre Acerca de`, true);
    await page.click('[data-nav-back]'); await page.waitForSelector('.welcome');
    check(`${tag} Atrás regresa al inicio`, true);
    await page.click('#footer-about'); await page.waitForSelector('.about-panel');
    check(`${tag} enlace del pie abre Acerca de`, true);
    check(`${tag} sin errores en la consola`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  const failed = results.filter(x => !x).length; console.log(failed ? `${failed} de ${results.length} FALLARON` : `Todo OK (${results.length} comprobaciones)`); process.exit(failed ? 1 : 0);
});
