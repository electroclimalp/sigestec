// E2E Cambios 154–161 (v0.6.31): oficio Construcción: herramientas de cómputo, obra con presupuesto por rubros, vínculo con
// otro oficio, seguimiento (parte diario, control, certificado, acta), impresión conjunta, catálogo, biblioteca y papelera.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-cons-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  let lastDialog = ''; page.on('dialog', d => { lastDialog = d.message(); d.accept(); });
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const grab = async click => { const n = await page.evaluate(() => window.__prints.length); await click(); await page.waitForFunction(k => window.__prints.length > k, n, { timeout: 15000 }); return page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__prints.at(-1).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ''); return d.textContent; }); };
  await page.addInitScript(() => { window.__prints = []; window.open = () => { const doc = { _h: '', open() { this._h = ''; }, write(h) { this._h += h; }, close() { window.__prints.push(this._h); }, querySelector() { return null; }, title: '' }; return { document: doc, focus() {}, print() {}, close() {}, addEventListener() {} }; }; });
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  const nav = (fn, trade = 'construction') => page.evaluate(async ([f, t]) => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration', 'gas', 'construction'], currentTrade: t }); await app.navigate(f); }, [fn, trade]);
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); const now = new Date().toISOString();
      await put('settings', { key: 'labor-ipc', value: { enabled: false } });  // Cambio 170: acá se prueban los valores de las listas sin IPC (ver e2e-ipc.cjs)
      await put('clients', { id: 'c1', type: 'person', firstName: 'Ana', lastName: 'Cliente', createdAt: now });
      await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa', address: 'Calle 1', createdAt: now });
      await put('labor_quotes', { id: 'q-gas', number: '0001/2026', tradeId: 'gas', clientId: 'c1', propertyId: 'p1', title: 'Calefactores', date: '2026-12-01', items: [{ type: 'labor', name: 'Instalación de calefactor', unit: 'unidad', quantity: 2, unitPrice: 100000 }], taxRate: 0, createdAt: now, updatedAt: now });
      await put('material_lists', { id: 'ml-gas', tradeId: 'gas', title: 'Materiales de gas', clientId: 'c1', propertyId: 'p1', items: [{ name: 'Llave de paso para gas 1/2"', unit: 'unidad', quantity: 3 }], createdAt: now, updatedAt: now }); });
    await nav('field'); await page.waitForSelector('#open-cn-works');
    check('Construcción: pantalla propia, sin el cartel de espacio inicial', !/espacio inicial/i.test(await text('main, #app, body')));
    // Mampostería → obra nueva
    await page.click('#open-cn-masonry'); await page.waitForSelector('#cn-masonry-fields');
    await page.selectOption('[data-k="unitId"]', 'hollow18'); await page.fill('[data-k="area"]', '10'); await page.fill('[data-k="waste"]', '0');
    let res = await text('#cn-masonry-result');
    check('mampostería: 15,2 huecos por m² y 153 en 10 m², con la referencia del 501-E', /15,2 u/.test(res) && /153 u/.test(res) && /501-E/.test(res), res.slice(0, 300));
    await page.fill('[data-k="joint"]', '20'); res = await text('#cn-masonry-result');
    check('mampostería: avisa junta fuera de los 10 a 15 mm', /fuera de los 10 a 15 mm/.test(res), res.slice(0, 200));
    await page.fill('[data-k="joint"]', '12');
    await page.click('#cn-masonry-add'); await page.waitForSelector('#add-to-work-form'); await page.selectOption('#add-to-work-form [name=workId]', '__new'); await page.click('#add-to-work-form button[type=submit]');
    await page.waitForSelector('#work-form'); await page.fill('#work-form [name=title]', 'Ampliación dormitorio'); await page.selectOption('#work-form [name=clientId]', 'c1'); await page.waitForTimeout(100); await page.selectOption('#work-form [name=propertyId]', 'p1');
    await page.selectOption('#work-form [name=seismicZone]', '2'); await page.click('#work-form button[type=submit]'); await page.waitForTimeout(500);
    check('agregar a obra nueva: confirma', /Agregado a la obra «Ampliación dormitorio»/.test(lastDialog), lastDialog);
    // Hormigón con heladas
    await page.click('[data-nav-back]'); await page.click('#open-cn-concrete'); await page.waitForSelector('#cn-concrete-fields');
    await page.selectOption('[data-k="element"]', 'beam'); await page.fill('[data-k="length"]', '10'); await page.fill('[data-k="width"]', '0.2'); await page.fill('[data-k="height"]', '0.3');
    await page.selectOption('[data-k="cls"]', 'H-20'); await page.selectOption('[data-k="exposureId"]', 'C1');
    res = await text('#cn-concrete-result');
    check('hormigón: 0,6 m³ y aviso de H-30 con aire por heladas (CIRSOC 201-2025)', /0,6 m³/.test(res) && /H-30/.test(res) && /aire intencionalmente incorporado/.test(res), res.slice(0, 400));
    await page.selectOption('[data-k="cls"]', 'H-30'); await page.click('#cn-concrete-add'); await page.waitForSelector('#add-to-work-form'); await page.click('#add-to-work-form button[type=submit]'); await page.waitForTimeout(400);
    // Revoques
    await page.click('[data-nav-back]'); await page.click('#open-cn-finish'); await page.waitForSelector('#cn-finish-fields'); await page.fill('[data-k="area"]', '20');
    res = await text('#cn-finish-result'); check('revoques: materiales con la marca de regla de práctica', /Cal hidratada/.test(res) && /regla de práctica/.test(res), res.slice(0, 300));
    await page.click('#cn-finish-add'); await page.waitForSelector('#add-to-work-form'); await page.click('#add-to-work-form button[type=submit]'); await page.waitForTimeout(400);
    // Ambientes y térmica
    await page.click('[data-nav-back]'); await page.click('#open-cn-rooms'); await page.waitForSelector('#cn-rooms');
    await page.fill('[data-room="0"] [data-f="length"]', '4'); await page.fill('[data-room="0"] [data-f="width"]', '3'); await page.click('#add-opening');
    res = await text('#cn-rooms-result'); check('ambientes: piso 12 m², paredes con la puerta descontada y zócalo', /12 m²/.test(res) && /34,76 m²/.test(res) && /13,2 m/.test(res), res.slice(0, 300));
    await page.click('[data-nav-back]'); await page.click('#open-cn-thermal'); await page.waitForSelector('#th-layers'); await page.fill('#th-ted', '-5');
    res = await text('#th-result'); check('térmica: compara con la IRAM 11605 (0,31 / 0,83 / 1,45 a −5 °C)', /0,31 \/ 0,83 \/ 1,45/.test(res), res.slice(0, 300));
    await page.click('[data-nav-back]'); await page.click('#open-cn-norms'); await page.waitForSelector('#back-cn-norms', { state: 'attached' });
    check('reglamentos: CIRSOC 201-2025 y aviso de zona sísmica', /CIRSOC 201-2025/.test(await text('#app')) && /zona sísmica 0/.test(await text('#app')));
    // Obra: presupuesto por rubros
    await page.click('[data-nav-back]'); await page.click('#open-cn-works'); await page.waitForSelector('[data-open-work]'); await page.click('[data-open-work]'); await page.waitForSelector('#budget-form');
    let items = await text('#work-items');
    check('obra: rubros Mampostería, Estructura y Revoques con su mano de obra del catálogo', /Mampostería/.test(items) && /Estructura de hormigón/.test(items) && /Revoques/.test(items), items.slice(0, 300));
    await page.fill('#budget-form [name=gg]', '10'); await page.locator('#budget-form [name=gg]').dispatchEvent('change'); await page.waitForSelector('#budget-form');
    await page.click('#add-link'); await page.waitForSelector('select[name=quoteId]'); await page.click('.modal button[type=submit]'); await page.waitForTimeout(500);
    items = await text('#work-items'); check('vínculo: toma el total del presupuesto de Gas sin copiar sus ítems', /Presupuesto de Gas N\.º 0001\/2026/.test(items) && /200\.000/.test(items), items.slice(-300));
    const budget = await grab(() => page.click('#print-budget'));
    check('presupuesto impreso: rubros, resumen, vínculo de Gas y leyenda del profesional', /Presupuesto de obra/.test(budget) && /Mampostería/.test(budget) && /Gastos generales \(10 %\)/.test(budget) && /Presupuesto de Gas/.test(budget) && /firma el profesional matriculado/.test(budget), budget.slice(0, 500));
    await page.click('#to-quote'); await page.waitForTimeout(800);
    const cq = await page.evaluate(async () => (await (await import('/src/db.js')).all('labor_quotes')).filter(q => q.tradeId === 'construction'));
    check('pasar a Presupuestos: crea un presupuesto de Construcción sin los ítems de Gas', cq.length === 1 && cq[0].items.length > 0 && !cq[0].items.some(i => /calefactor/i.test(i.name)), JSON.stringify(cq.map(q => q.items.length)));
    await page.click('#to-list'); await page.waitForTimeout(500);
    const cl = await page.evaluate(async () => (await (await import('/src/db.js')).all('material_lists')).filter(l => l.tradeId === 'construction'));
    check('crear listado: materiales de Construcción', cl.length === 1 && cl[0].items.some(i => /hueco 18/.test(i.name)), JSON.stringify(cl.map(l => l.items.length)));
    // Seguimiento
    await page.click('#tab-site'); await page.waitForSelector('#new-daily');
    await page.click('#new-daily'); await page.fill('.cn-modal [name=tasks]', 'Levantamiento de muros'); await page.click('.cn-modal button[type=submit]'); await page.waitForSelector('#print-log:not([disabled])');
    await page.click('[data-new-check="concrete"]'); await page.check('.cn-modal [name="chk-cover"][value="OK"]'); await page.fill('.cn-modal [name=slumpCm]', '10'); await page.click('.cn-modal button[type=submit]'); await page.waitForTimeout(400);
    await page.click('#new-cert'); await page.waitForSelector('.cn-modal'); const firstP = await page.$eval('.cn-modal [name^="p-"]', n => n.name); await page.fill(`.cn-modal [name="${firstP}"]`, '50'); await page.click('.cn-modal button[type=submit]'); await page.waitForTimeout(400);
    await page.click('#new-act'); await page.selectOption('.cn-modal [name=actType]', 'Acta de recepción provisoria'); await page.click('.cn-modal button[type=submit]'); await page.waitForTimeout(400);
    const site = await text('#work-tab');
    check('seguimiento: parte, control, certificado y acta guardados', /Parte del/.test(site) && /Control de hormigonado/.test(site) && /Certificado N\.º 1/.test(site) && /recepción provisoria/.test(site), site.slice(0, 400));
    const certBtn = await page.$$eval('#work-tab [data-print]', bs => bs.map(b => b.dataset.print));
    const certTxt = await grab(() => page.click(`#work-tab .history-row:has-text("Certificado") [data-print]`));
    check('certificado impreso: 50 % del primer ítem y saldo', /Certificado de avance N\.º 1/.test(certTxt) && /50 %/.test(certTxt) && /Saldo de obra/.test(certTxt), certTxt.slice(0, 400));
    const actTxt = await grab(() => page.click(`#work-tab .history-row:has-text("recepción") [data-print]`));
    check('acta impresa con el Código Civil y Comercial', /recepción provisoria/i.test(actTxt) && /Código Civil y Comercial/.test(actTxt) && certBtn.length >= 4, actTxt.slice(0, 300));
    // Imprimir conjunto
    await page.click('#combined-print'); await page.waitForSelector('#combined-form [name=quotes]');
    await page.check('#combined-form [name=matMode][value=merged]');
    const comb = await grab(() => page.click('#combined-form button[type=submit]'));
    check('imprimir conjunto: Gas y Construcción en un documento, materiales sumados', /Documentación conjunta/.test(comb) && /Gas · Presupuesto N\.º 0001\/2026/.test(comb) && /Construcción · Presupuesto de obra/.test(comb) && /Materiales de todos los oficios/.test(comb) && /Llave de paso para gas/.test(comb) && /hueco 18/.test(comb), comb.slice(0, 500));
    // Catálogo y biblioteca
    await nav('labor'); await page.waitForSelector('#labor-region'); await page.waitForTimeout(300);
    const row = await page.$$eval('.labor-price-row', rows => (rows.find(r => /Revoque fino a la cal/.test(r.textContent)) || {}).textContent || '');
    check('catálogo de Construcción: revoque fino UTN octubre 2026 (12.507)', /12\.507/.test(row) && /CECCDU/.test(row), row.replace(/\s+/g, ' ').slice(0, 300));
    check('catálogo: Imprimir conjunto también desde Presupuestos', !!(await page.$('#print-combined')));
    await page.click('#tab-materials'); await page.waitForTimeout(800);
    const mats = await text('#app'); check('biblioteca de Construcción', /Cemento portland \(bolsa de 50 kg\)/.test(mats) && !/Llave de paso para gas/.test(mats), mats.slice(0, 200));
    // Papelera: la obra se va con su seguimiento
    await nav('field'); await page.click('#open-cn-works'); await page.waitForSelector('[data-open-work]'); await page.click('[data-open-work]'); await page.waitForSelector('#tab-site'); await page.click('#tab-site'); await page.waitForSelector('#delete-work');
    await page.click('#delete-work'); await page.waitForSelector('#new-work');
    const left = await page.evaluate(async () => (await (await import('/src/db.js')).all('construction_records')).length);
    check('eliminar obra: va a la papelera con sus registros', left === 0 && /registro\(s\) de la obra/.test(lastDialog), `${left} · ${lastDialog}`);
    const restored = await page.evaluate(async () => { const t = await import('/src/trash.js'); const e = (await t.listTrash()).find(x => x.kind === 'construction'); const r = await t.restoreFromTrash(e.id); return [r.ok, (await (await import('/src/db.js')).all('construction_records')).length]; });
    check('papelera: restaurar la obra devuelve todo', restored[0] === true && restored[1] === 5, JSON.stringify(restored));
    await nav('field', 'gas'); await page.waitForSelector('#open-gas-pipes'); check('Gas sigue con su pantalla', true);
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
