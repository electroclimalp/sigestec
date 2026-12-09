// E2E Cambio 130 (v0.6.24): espacio propio de Refrigeración y cálculo básico de frigorías.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-refri-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); }); page.on('dialog', d => d.accept());
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    // Unidad: cálculo básico
    const calc = await page.evaluate(async () => { const m = await import('/src/refrigeration.js'); return [m.basicCooling({ length: '4', width: '3', height: '2,6', factor: 50 }), m.basicCooling({ length: '4', width: '', height: '2.6', factor: 50 }), m.suggestSize(20000)]; });
    check('cálculo: 4 × 3 × 2,6 × 50 = 1.560 frigorías, sugiere 2.250', Math.round(calc[0].frig) === 1560 && calc[0].suggested.frig === 2250, JSON.stringify(calc[0]));
    check('cálculo: falta una medida → sin resultado', calc[1] === null);
    check('cálculo: más de 15.000 frigorías → sin equipo único', calc[2] === null);
    // Activar Refrigeración y entrar por Operaciones técnicas
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration'], currentTrade: 'refrigeration' }); await app.renderHome(); });
    await tourOff(); await page.click('[data-module="field"]'); await page.waitForSelector('#open-basic-cooling');
    check('Refrigeración: ya no muestra el cartel de espacio inicial', !/espacio inicial/i.test(await text('main, #app, body')));
    check('Refrigeración: tarjetas de cálculo, trabajos, presupuestos e instrumentos', !!(await page.$('#open-refrigeration-jobs')) && !!(await page.$('#open-refrigeration-budgets')) && !!(await page.$('#open-refrigeration-instruments')));
    await page.click('#open-basic-cooling'); await page.waitForSelector('#cooling-rooms [data-f="length"]');
    await page.fill('[data-room="0"] [data-f="length"]', '4'); await page.fill('[data-room="0"] [data-f="width"]', '3');
    const r1 = await text('[data-room="0"] [data-result]');
    check('pantalla: 1 ambiente 4×3×2,6 → 1.560 frigorías (1.814 W) y equipo de 2.250 sin BTU', /1\.560 frigorías\/h \(≈ 1\.814 W\)/.test(r1) && !/BTU/.test(r1) && /2\.250 frigorías \(≈ 2\.617 W\)/.test(r1), r1);
    await page.selectOption('[data-room="0"] [data-f="factor"]', '60');
    check('pantalla: con factor 60 → 1.872 frigorías', /1\.872 frigorías/.test(await text('[data-room="0"] [data-result]')));
    await page.click('#add-cooling-room'); await page.fill('[data-room="1"] [data-f="length"]', '6'); await page.fill('[data-room="1"] [data-f="width"]', '5'); await page.selectOption('[data-room="1"] [data-f="factor"]', '60');
    const r2 = await text('[data-room="1"] [data-result]'), tot = await text('#cooling-total');
    check('pantalla: 2.º ambiente 6×5×2,6×60 → 4.680 y equipo de 5.500', /4\.680 frigorías/.test(r2) && /5\.500 frigorías/.test(r2), r2);
    check('pantalla: total de los 2 ambientes = 6.552', /6\.552 frigorías/.test(tot), tot);
    await page.click('[data-remove-room="1"]'); check('pantalla: quitar ambiente', (await page.$$('[data-room]')).length === 1);
    await page.click('[data-nav-back]'); await page.waitForSelector('#open-refrigeration-jobs');
    await page.click('#open-refrigeration-jobs'); await page.waitForSelector('#job-trade-filter');
    check('trabajos: abre filtrado por Refrigeración', (await page.$eval('#job-trade-filter', s => s.value)) === 'refrigeration');
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.navigate('refrigeration'); });
    await page.waitForSelector('#open-refrigeration-budgets'); await page.click('#open-refrigeration-budgets'); await page.waitForTimeout(500);
    check('presupuestos: abre en Refrigeración', /PRESUPUESTOS · Refrigeración/i.test(await text('.page-heading .eyebrow')));
    // Electricidad sigue igual
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ ...app.workspaceConfig, currentTrade: 'electricity' }); await app.navigate('field'); });
    await page.waitForSelector('#open-unifilar'); check('Electricidad: mantiene DPMS, mediciones y unifilar', !!(await page.$('#open-dpms')) && !!(await page.$('#open-measurements')));
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
