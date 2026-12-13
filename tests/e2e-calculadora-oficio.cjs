// E2E Cambios 176 y 177 (v0.6.38): Calculadora por oficio.
// Comprueba: botón de la barra y primera tarjeta del inicio; índice del oficio con buscador y favoritos; un cálculo nuevo
// (interruptor) con modo clase, historial y reapertura con los mismos datos; Compartir (texto); modo proyector; caños con
// secciones distintas guardados en el historial; al cambiar de oficio la calculadora cambia (Refrigeración sin BTU);
// acceso directo ?abrir=calculadora; PC y celular sin desborde ni errores.
// Uso: node tests/e2e-calculadora-oficio.cjs <carpeta raíz> [carpeta de capturas]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = process.argv[2] || path.join(__dirname, '..'); const shots = process.argv[3];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  for (const vp of [{ name: 'pc', viewport: { width: 1280, height: 900 } }, { name: 'celular', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 }]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor || 1 });
    const page = await ctx.newPage(); const errors = []; const tag = `[${vp.name}]`;
    page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|supabase/.test(m.text())) errors.push(m.text()); });
    await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
    await page.addInitScript(() => { try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (_) {} });
    const text = s => page.textContent(s);
    const shot = async name => { if (shots) await page.screenshot({ path: path.join(shots, `${name}-${vp.name}.png`), fullPage: true }); };
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest'); await page.waitForSelector('#setup-form');
    await page.fill('#setup-form [name=name]', 'Técnico Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"],.modal-backdrop').forEach(n => n.remove()));
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ ...app.workspaceConfig, activeTrades: ['electricity', 'refrigeration'], currentTrade: 'electricity' }); await app.navigate('home'); });
    await page.waitForSelector('.welcome');
    const first = await page.$eval('.module-grid .module-card', b => b.textContent);
    check(`${tag} la primera tarjeta del inicio es «Calculadora · Electricidad»`, /Calculadora · Electricidad/.test(first), first);
    check(`${tag} hay botón de calculadora en la barra`, await page.isVisible('#calc-shortcut'));
    await page.click('#calc-shortcut'); await page.waitForSelector('.calc-index');
    check(`${tag} índice de Electricidad`, (await text('h1')) === 'Calculadora · Electricidad' && !!(await page.$('[data-calc=cable]')) && !!(await page.$('[data-calc=conduit]')) && !(await page.$('[data-calc=pt]')));
    await shot('calculadora-indice');
    await page.fill('#calc-search', 'caño');
    const visible = await page.$$eval('[data-calc-card]', cs => cs.filter(c => !c.hidden && !c.closest('[hidden]')).map(c => c.dataset.calcCard));
    check(`${tag} buscador: «caño» deja solo cables por caño`, visible.join() === 'conduit', visible.join());
    await page.fill('#calc-search', 'zzz'); check(`${tag} buscador sin resultados avisa`, await page.isVisible('#calc-no-match'));
    await page.fill('#calc-search', '');
    await page.click('[data-star=protection]'); await page.waitForSelector('[data-calc-group=fav]');
    check(`${tag} favorito aparece arriba`, (await page.$$eval('[data-calc-group=fav] [data-calc-card]', cs => cs.map(c => c.dataset.calcCard))).join() === 'protection');
    // Interruptor del circuito
    await page.click('[data-calc-group=fav] [data-calc=protection]'); await page.waitForSelector('#ec-form');
    await page.fill('[name=power]', '3500');
    let out = await text('#ec-result');
    check(`${tag} 3500 W a 220 V: interruptor de 20 A y 2,5 mm² cumple`, /Va un interruptor de 20 A/.test(out) && /18,72 A ≤ 20 A ≤ 21 A/.test(out), out.slice(0, 200));
    await page.selectOption('[name=section]', '1.5'); out = await text('#ec-result');
    check(`${tag} con 1,5 mm² no cumple IB ≤ In ≤ IZ`, /no cumple IB ≤ In ≤ IZ/.test(out), out.slice(0, 200));
    await page.selectOption('[name=section]', '2.5');
    await page.check('#ec-class'); await page.waitForSelector('.ec-steps');
    check(`${tag} modo clase cita 770.19.2.1`, /770\.19\.2\.1/.test(await text('.ec-steps')));
    await page.click('[data-projector]'); check(`${tag} modo proyector agranda la letra`, await page.evaluate(() => document.body.classList.contains('calc-projector')));
    await shot('interruptor-proyector');
    await page.click('[data-projector]'); check(`${tag} modo proyector se apaga`, !(await page.evaluate(() => document.body.classList.contains('calc-projector'))));
    await page.click('#calc-share'); await page.waitForSelector('#calc-share-panel:not([hidden])');
    const share = await text('.calc-share-text');
    check(`${tag} Compartir arma el texto con datos y resultado`, /Interruptor termomagnético del circuito/.test(share) && /Potencia \(W\): 3500/.test(share) && /Va un interruptor de 20 A/.test(share) && /Calculado con SIGESTEC/.test(share), share);
    check(`${tag} enlace de WhatsApp`, /^https:\/\/wa\.me\/\?text=/.test(await page.getAttribute('.calc-share-wa', 'href')));
    await page.waitForTimeout(1800);
    check(`${tag} queda guardado en el historial`, /Guardado en el historial/.test(await text('#calc-saved')));
    await shot('interruptor');
    await page.click('[data-nav-back]'); await page.waitForSelector('.calc-history-row');
    check(`${tag} el historial muestra el cálculo`, /Interruptor termomagnético/.test(await text('.calc-history')) && /20 A/.test(await text('.calc-history')));
    await page.click('[data-hist-open]'); await page.waitForSelector('#ec-form');
    check(`${tag} abrir del historial trae los mismos datos`, (await page.inputValue('[name=power]')) === '3500' && /Va un interruptor de 20 A/.test(await text('#ec-result')));
    await page.click('[data-nav-back]'); await page.waitForSelector('.calc-index');
    check(`${tag} reabrir sin cambios no duplica el historial`, (await page.$$('.calc-history-row')).length === 1);
    // Caños con secciones distintas
    await page.click('[data-calc=conduit]'); await page.waitForSelector('#ec-form');
    out = await text('#ec-result'); check(`${tag} 3 × 2,5 mm² + PE en rígido → Ø20`, /Va Rígido Ø20 mm/.test(out), out.slice(0, 150));
    await page.check('[name=mode][value=mixed]'); await page.selectOption('[name=type]', 'corrugated');
    out = await text('#ec-result'); check(`${tag} secciones distintas en corrugado: 35 % → Ø22`, /Va Corrugado Ø22 mm/.test(out) && /ocupa el 31 %/.test(out), out.slice(0, 150));
    await page.click('#cd-add'); await page.waitForTimeout(1800);
    await page.click('[data-nav-back]'); await page.waitForSelector('.calc-index');
    await page.click('.calc-history-row [data-hist-open]');
    await page.waitForSelector('#cd-rows');
    check(`${tag} el historial guarda las filas de secciones distintas`, (await page.$$('.cd-row')).length === 3 && (await page.isChecked('[name=mode][value=mixed]')));
    check(`${tag} sin desborde horizontal (caños)`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
    await page.click('[data-nav-back]'); await page.waitForSelector('.calc-index');
    // Conversor
    await page.click('[data-calc=units]'); await page.waitForSelector('#ec-form');
    await page.selectOption('[name=quantity]', 'power'); await page.fill('[name=value]', '1'); await page.selectOption('[name=from]', 'HP');
    check(`${tag} conversor: 1 HP = 745,7 W`, /745,7/.test(await text('#ec-result')));
    // Cambio de oficio con la calculadora abierta
    await page.click('[data-nav-back]'); await page.waitForSelector('.calc-index');
    await page.selectOption('#workspace-switcher', 'refrigeration'); await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Calculadora · Refrigeración');
    check(`${tag} al cambiar de oficio, la calculadora pasa a Refrigeración`, !!(await page.$('[data-calc=pt]')) && !(await page.$('[data-calc=cable]')));
    check(`${tag} el historial de Electricidad no se mezcla`, !(await page.$('.calc-history-row')));
    await shot('calculadora-refrigeracion');
    await page.click('[data-calc=units]'); await page.waitForSelector('#ec-form');
    const units = await page.$$eval('[name=quantity] option, [name=from] option', o => o.map(x => x.textContent).join(' '));
    check(`${tag} conversor de Refrigeración en frigorías y W, sin BTU`, /frigorías/.test(units) && !/btu/i.test(units), units);
    await page.fill('[name=value]', '3000'); check(`${tag} 3000 frigorías/h = 3.489 W`, /3\.489/.test(await text('#ec-result')));
    await page.click('[data-nav-back]'); await page.waitForSelector('.calc-index');
    await page.click('[data-calc=pt]'); await page.waitForSelector('#back-rf-tools, [data-nav-back]'); await page.click('[data-nav-back]');
    await page.waitForSelector('.calc-index'); check(`${tag} una herramienta del oficio vuelve a la calculadora`, (await text('h1')) === 'Calculadora · Refrigeración');
    // Acceso directo del ícono de la app
    await page.goto(url + '?abrir=calculadora'); await page.waitForSelector('.calc-index');
    check(`${tag} ?abrir=calculadora abre la calculadora y limpia la dirección`, (await text('h1')) === 'Calculadora · Refrigeración' && !page.url().includes('abrir'));
    check(`${tag} sin desborde horizontal (índice)`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
    check(`${tag} sin errores en la consola`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  const failed = results.filter(x => !x).length; console.log(failed ? `${failed} de ${results.length} FALLARON` : `Todo OK (${results.length} comprobaciones)`); process.exit(failed ? 1 : 0);
});
