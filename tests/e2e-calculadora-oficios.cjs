// E2E Cambios 178 a 181 (v0.6.39): las herramientas de Refrigeración, Gas, Plomería y Construcción dentro de la Calculadora.
// En cada oficio: el cálculo se abre en la calculadora, el modo clase muestra los pasos con su respaldo, se guarda en el
// historial y vuelve con los mismos datos; Compartir y PDF; PC y celular sin desborde ni errores.
// Uso: node tests/e2e-calculadora-oficios.cjs <carpeta raíz> [carpeta de capturas]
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
    const noOverflow = async what => check(`${tag} sin desborde horizontal (${what})`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest'); await page.waitForSelector('#setup-form');
    await page.fill('#setup-form [name=name]', 'Técnico Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"],.modal-backdrop').forEach(n => n.remove()));
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ ...app.workspaceConfig, activeTrades: ['electricity', 'refrigeration', 'gas', 'plumbing', 'construction'], currentTrade: 'refrigeration' }); await app.navigate('home'); });
    await page.waitForSelector('.welcome');
    await page.click('#calc-shortcut'); await page.waitForSelector('.calc-index');
    check(`${tag} índice de Refrigeración`, (await text('h1')) === 'Calculadora · Refrigeración');
    check(`${tag} solo el cálculo completo queda como herramienta del oficio`, /«Cálculo completo de frigorías» se abre como en el oficio/.test(await text('.calc-index')));
    const back = async () => { await page.click('[data-nav-back]'); await page.waitForSelector('.calc-index'); };
    const histOpen = async title => { const rows = await page.$$('.calc-history-row'); for (const r of rows) if ((await r.textContent()).includes(title)) { await (await r.$('[data-hist-open]')).click(); return true; } return false; };

    // ── Cambio 178: Refrigeración ──
    await page.click('[data-calc=working]'); await page.waitForSelector('#rf-tool-form');
    check(`${tag} la herramienta se abre dentro de la calculadora`, (await text('.page-heading .eyebrow')) === 'CALCULADORA · REFRIGERACIÓN' && !!(await page.$('.calc-screen .calc-toolbar #ec-class')));
    await page.selectOption('[name=gas]', 'R410A'); await page.fill('[name=outdoorT]', '30');
    let out = await text('#rf-tool-result');
    check(`${tag} R410A con 30 °C: baja 82 + 30 = 112 psi`, /112 psi/.test(out), out.slice(0, 160));
    await page.check('#ec-class'); await page.waitForSelector('.calc-adopt .ec-steps');
    check(`${tag} modo clase: muestra la regla de campo de la baja`, /82 \+ T/.test(await text('.calc-adopt .ec-steps')) && /Tabla presión-temperatura/.test(await text('.calc-adopt .ec-steps')));
    await shot('calc-refrigeracion-presiones');
    await page.click('[data-calc-share]'); await page.waitForSelector('.calc-share-panel:not([hidden]), #calc-share-panel:not([hidden])');
    const share = await page.$eval('.calc-share-text', el => el.value || el.textContent);
    check(`${tag} Compartir arma el texto con el resultado`, /Presiones de trabajo en frío/.test(share) && /112 psi/.test(share) && /Calculado con SIGESTEC/.test(share), share.slice(0, 200));
    await page.waitForTimeout(1800);
    check(`${tag} queda guardado en el historial`, /Guardado en el historial/.test(await text('.calc-adopt [data-calc-saved]')));
    await back();
    check(`${tag} el historial muestra el cálculo de presiones`, /Presiones de trabajo en frío/.test(await text('.calc-history')));
    await histOpen('Presiones de trabajo'); await page.waitForSelector('#rf-tool-form');
    check(`${tag} abrir del historial trae la temperatura y el gas`, (await page.inputValue('[name=outdoorT]')) === '30' && (await page.inputValue('[name=gas]')) === 'R410A' && /112 psi/.test(await text('#rf-tool-result')));
    await back();
    await page.click('[data-calc=basic]'); await page.waitForSelector('#cooling-rooms');
    await page.fill('[data-room="0"] [data-f=length]', '4'); await page.fill('[data-room="0"] [data-f=width]', '3'); await page.fill('[data-room="0"] [data-f=height]', '2.5');
    out = await text('#cooling-total');
    check(`${tag} básico: 4 × 3 × 2,5 × 50 = 1.500 frigorías`, /1\.500 frigorías\/h/.test(out), out);
    check(`${tag} básico en modo clase: volumen × factor`, /30 m³ × 50 = 1\.500/.test(await text('.calc-adopt .ec-steps')));
    await page.waitForTimeout(1800); await page.click('[data-calc-pdf]'); await page.waitForTimeout(600);
    check(`${tag} PDF del cálculo básico`, /Cálculo básico de frigorías/.test(await page.evaluate(() => document.body.textContent)));
    await page.goto(url + '?abrir=calculadora'); await page.waitForSelector('.calc-index');
    await page.waitForTimeout(300);
    await histOpen('Cálculo básico'); await page.waitForSelector('#cooling-rooms');
    check(`${tag} el cálculo básico vuelve del historial con sus medidas`, (await page.inputValue('[data-room="0"] [data-f=length]')) === '4' && /1\.500 frigorías/.test(await text('#cooling-total')));
    await noOverflow('refrigeración');
    await back();

    // ── Cambio 179: Gas ──
    await page.selectOption('#workspace-switcher', 'gas'); await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Calculadora · Gas');
    await page.click('[data-calc=cylinders]'); await page.waitForSelector('#cyl-result');
    await page.fill('[name=tMin]', '0'); out = await text('#cyl-result');
    check(`${tag} gas envasado: da cilindros en uso y de reserva`, /cilindros? en uso/.test(out), out.slice(0, 200));
    check(`${tag} gas en modo clase: factor de uso y tabla 3 de la NAG-200`, /factor de uso/.test(await text('.calc-adopt .ec-steps')) && /tabla 3/.test(await text('.calc-adopt .ec-steps')));
    await shot('calc-gas-cilindros');
    await page.waitForTimeout(1800); await back();
    await histOpen('cilindros'); await page.waitForSelector('#cyl-result');
    check(`${tag} gas: vuelve del historial con la temperatura y los artefactos`, (await page.inputValue('[name=tMin]')) === '0' && (await page.$$('#cyl-items [data-item]')).length === 2);
    await back();
    await page.click('[data-calc=pipes]'); await page.waitForSelector('#gas-segs');
    await page.fill('[data-seg="0"] [data-f=length]', '10'); await page.selectOption('[data-seg="0"] [data-f=appliance]', { index: 1 });
    out = await text('#gas-pipe-result');
    check(`${tag} cañería: da un diámetro`, /mm \(/.test(out), out.slice(0, 200));
    check(`${tag} cañería en modo clase: Q = consumo ÷ poder calorífico`, /poder calorífico/.test(await text('.calc-adopt .ec-steps')) && /5\.10/.test(await text('.calc-adopt .ec-steps')));
    await noOverflow('gas'); await back();

    // ── Cambio 180: Plomería ──
    await page.selectOption('#workspace-switcher', 'plumbing'); await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Calculadora · Plomería');
    await page.click('[data-calc=rain]'); await page.waitForSelector('#plb-rain-result');
    await page.fill('[name=area]', '150'); out = await text('#plb-rain-result');
    check(`${tag} pluviales con 150 m²: caños de 100 mm`, /caños? de lluvia de 100 mm/.test(out), out.slice(0, 150));
    check(`${tag} pluviales en modo clase: 150 × 0,033`, /150 × 0,033 = 4,95 l\/s/.test(await text('.calc-adopt .ec-steps')));
    await shot('calc-plomeria-pluviales');
    await page.waitForTimeout(1800); await back();
    await histOpen('Pluviales'); await page.waitForSelector('#plb-rain-result');
    check(`${tag} pluviales: vuelve del historial con 150 m²`, (await page.inputValue('[name=area]')) === '150');
    await back();
    await page.click('[data-calc=septic]'); await page.waitForSelector('#plb-septic-result');
    await page.fill('[name=persons]', '8');
    check(`${tag} cámara séptica de 8 personas: 2.000 l`, /2\.000 litros/.test(await text('#plb-septic-result')));
    const drops = await page.$$('[data-drop]'); await drops[0].fill('5'); await drops[1].fill('6');
    check(`${tag} séptica en modo clase con la infiltración`, /min\/cm/.test(await text('.calc-adopt .ec-steps')));
    await page.waitForTimeout(1800); await back();
    await histOpen('Sin cloaca'); await page.waitForSelector('#plb-septic-result');
    check(`${tag} séptica: vuelve del historial con los pozos`, (await page.inputValue('[name=persons]')) === '8' && (await (await page.$$('[data-drop]'))[1].inputValue()) === '6');
    await noOverflow('plomería'); await back();

    // ── Cambio 181: Construcción ──
    await page.selectOption('#workspace-switcher', 'construction'); await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Calculadora · Construcción');
    await page.click('[data-calc=paint]'); await page.waitForSelector('#cn-paint-result');
    await page.fill('[data-k=area]', '60'); await page.fill('[data-k=yieldM2L]', '10');
    out = await text('#cn-paint-result');
    check(`${tag} pintura: 60 m² × 2 manos ÷ 10 = 12 l`, /Hacen falta 12 litros/.test(out), out.slice(0, 120));
    check(`${tag} pintura en modo clase`, /60 × 2 ÷ 10 = 12 l/.test(await text('.calc-adopt .ec-steps')));
    await page.waitForTimeout(1800); await back();
    await histOpen('Pintura'); await page.waitForSelector('#cn-paint-result');
    check(`${tag} pintura: vuelve del historial`, (await page.inputValue('[data-k=area]')) === '60' && /12 litros/.test(await text('#cn-paint-result')));
    await back();
    await page.click('[data-calc=masonry]'); await page.waitForSelector('#cn-masonry-result');
    await page.fill('[data-k=area]', '10');
    check(`${tag} mampostería en modo clase: mampuestos por m²`, /u\/m²/.test(await text('.calc-adopt .ec-steps')) && /CIRSOC 501-E/.test(await text('.calc-adopt .ec-steps')));
    await shot('calc-construccion-mamposteria');
    await page.waitForTimeout(1800); await back();
    check(`${tag} el historial de construcción tiene título y resumen`, /Mampostería/.test(await text('.calc-history')) && /Mampuestos|Por m²/.test(await text('.calc-history')));
    await page.click('[data-calc=thermal]'); await page.waitForSelector('#th-result');
    check(`${tag} aislación térmica en modo clase: K = 1 ÷ R`, /K = 1 ÷ R total/.test(await text('.calc-adopt .ec-steps')));
    await noOverflow('construcción'); await back();
    check(`${tag} sin errores en la consola`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  const failed = results.filter(x => !x).length; console.log(failed ? `${failed} de ${results.length} FALLARON` : `Todo OK (${results.length} comprobaciones)`); process.exit(failed ? 1 : 0);
});
