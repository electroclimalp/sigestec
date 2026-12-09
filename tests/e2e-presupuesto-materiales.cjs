// E2E Cambio 141 (v0.6.27): materiales directo en el presupuesto, guardar sin salir, abrir presupuestos guardados
// arriba de todo y listados/biblioteca que pasan al presupuesto. En celular (412 px), Refrigeración y Electricidad.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-pm-')), { serviceWorkers: 'block', viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = [], dialogs = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  const quoteItems = () => page.$$eval('#quote-items .labor-quote-item strong', ns => ns.map(n => n.textContent));
  const openLabor = (opts) => page.evaluate(async o => { const { renderLabor } = await import('/src/labor.js'); const { app } = await import('/src/app-context.js'); await renderLabor(document.querySelector('#app'), () => app.renderHome(), o); }, opts);
  const top = sel => page.$eval(sel, n => n.getBoundingClientRect().top);
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration'], currentTrade: 'refrigeration' }); const { put } = await import('/src/db.js'); await put('clients', { id: 'cli-1', type: 'person', firstName: 'Pablo', lastName: 'Prueba', createdAt: new Date().toISOString() }); });

    // ---------- Refrigeración ----------
    await openLabor({ tradeId: 'refrigeration' }); await page.waitForSelector('#quote-add-material');
    const qTop = await page.$eval('.labor-quote-panel', n => n.getBoundingClientRect().top + scrollY), cTop = await page.$eval('.labor-catalog', n => n.getBoundingClientRect().top + scrollY);
    check('Refrigeración en celular: el presupuesto en edición queda ANTES del catálogo (antes quedaba abajo de todo)', qTop < cTop, `${qTop} / ${cTop}`);
    check('el presupuesto ya no queda adentro del catálogo', !(await page.$('.labor-catalog .labor-quote-panel')));
    await page.selectOption('#quote-meta [name=clientId]', 'cli-1'); await page.waitForTimeout(300);
    await page.fill('#quote-meta [name=title]', 'Instalación split'); await page.waitForTimeout(200);
    await page.click('.labor-catalog [data-add]:not([disabled])'); await page.waitForTimeout(400);
    check('mano de obra: se agrega y avisa sin cambiar de pantalla', (await quoteItems()).length === 1 && /Agregado al presupuesto/.test(await text('#sg-flash')));
    await page.click('#quote-add-material'); await page.waitForSelector('#qmp-search');
    await page.fill('#qmp-search', 'ménsula'); await page.waitForTimeout(200);
    const found = await page.$$eval('#qmp-results [data-qmp-add]', b => b.length);
    check('buscador de materiales dentro del presupuesto encuentra ménsulas', found > 0, String(found));
    await page.fill('#qmp-qty', '2'); await page.click('#qmp-results [data-qmp-add]'); await page.waitForTimeout(400);
    let items = await quoteItems();
    check('material agregado directo al presupuesto (sin listado aparte), cantidad 2', items.length === 2 && /ménsula/i.test(items[1]) && (await page.$eval('[data-qty="1"]', n => n.value)) === '2', items.join(' | '));
    check('el buscador sigue abierto y muestra «Agregado»', !!(await page.$('#qmp-search')) && /Agregado al presupuesto/.test(await text('#qmp-status')));
    check('material sin precio queda «A cotizar»', /A cotizar/.test(await text('#quote-items .labor-quote-item:nth-child(2) small')));
    await page.fill('[data-uprice="1"]', '45000'); await page.dispatchEvent('[data-uprice="1"]', 'change'); await page.waitForTimeout(400);
    check('se le puede poner precio desde el renglón', /90\.000/.test(await text('#quote-items .labor-quote-item:nth-child(2) b')), await text('#quote-items .labor-quote-item:nth-child(2) b'));
    await page.click('#qmp-custom summary'); await page.fill('#qmp-custom-name', 'Juego de ménsulas reforzadas'); await page.click('#qmp-add-custom'); await page.waitForTimeout(400);
    items = await quoteItems();
    check('material que no está en la lista, sin precio, se agrega igual', items.length === 3 && /reforzadas/.test(items[2]) && /A cotizar/.test(await text('#quote-items .labor-quote-item:nth-child(3) b')), items.join(' | '));
    await page.click('#qmp-close'); await page.waitForTimeout(300);
    check('«Listo, cerrar» cierra el buscador', !(await page.$('#qmp-search')));
    dialogs.length = 0;
    await page.click('#save-quote'); await page.waitForTimeout(600);
    const number = await text('.labor-quote-panel .section-title .muted');
    check('guardar presupuesto: queda en la misma pantalla, con número y sin ventanita', !!(await page.$('#save-quote')) && /N\.º/.test(number) && dialogs.length === 0, number + ' ' + dialogs.join('|'));
    const saved = await page.evaluate(async () => (await (await import('/src/db.js')).all('labor_quotes'))[0]);
    check('guardado como Refrigeración con 3 renglones', saved.tradeId === 'refrigeration' && saved.items.length === 3);
    check('pestaña «Presupuestos guardados» cuenta solo los del oficio', /\(1\)/.test(await text('#tab-quotes')));

    // Abrir guardado → directo al presupuesto
    await page.click('#new-quote'); await page.waitForTimeout(300);
    await page.click('#tab-quotes'); await page.waitForSelector('[data-open]');
    check('lista de guardados: botón para volver dice «presupuesto en edición»', /presupuesto en edición/.test(await text('#back-labor')));
    await page.click('[data-open]'); await page.waitForTimeout(500);
    const t = await top('.labor-quote-panel');
    check('Abrir un guardado lleva directo al presupuesto (arriba de la pantalla)', t >= -5 && t < 120 && (await quoteItems()).length === 3, String(t));

    // Listado: guardar sin salir y pasarlo al presupuesto en edición
    await page.click('#tab-material-lists'); await page.click('#new-material-list'); await page.waitForSelector('#ml-search');
    await page.fill('#ml-title', 'Materiales split'); await page.fill('#ml-search', 'cañería'); await page.waitForTimeout(200);
    await page.click('#ml-results [data-pick-material]'); await page.waitForTimeout(200);
    dialogs.length = 0; await page.click('#ml-save'); await page.waitForTimeout(500);
    check('guardar listado: NO sale de la pantalla del listado', !!(await page.$('#ml-save')) && /Editar listado/.test(await text('h1')) && dialogs.length === 0, await text('h1'));
    check('el selector ofrece el presupuesto que estoy armando', /estoy armando/.test(await text('#ml-quote option:first-child')));
    await page.click('#ml-link-quote'); await page.waitForTimeout(600);
    items = await quoteItems();
    check('«Pasar al presupuesto» copia y abre el presupuesto en edición', !!(await page.$('#save-quote')) && items.length === 4, items.join(' | '));
    // Biblioteca → «Al presupuesto»
    await page.click('#tab-materials'); await page.waitForSelector('[data-mat-quote]');
    await page.click('[data-mat-quote]'); await page.waitForTimeout(300);
    check('biblioteca: «Al presupuesto» agrega sin cambiar de pantalla', !!(await page.$('[data-mat-quote]')) && /Agregado al presupuesto/.test(await text('#sg-flash')));
    await page.click('[data-nav-back]'); await page.waitForTimeout(400);
    items = await quoteItems(); check('«Atrás» desde la biblioteca vuelve al presupuesto con el material nuevo', !!(await page.$('#save-quote')) && (items.length === 5 || (items.length === 4 && (await page.$eval('[data-qty="3"]', n => n.value)) === '2')), items.join(' | '));
    await page.click('#save-quote'); await page.waitForTimeout(500);

    // Abrir desde la ficha del cliente (sin oficio) → respeta Refrigeración
    await openLabor({ quoteId: saved.id }); await page.waitForSelector('#save-quote');
    check('abrir el presupuesto desde la ficha del cliente lo abre en Refrigeración', /Refrigeración/.test(await text('.eyebrow')), await text('.eyebrow'));

    // ---------- Electricidad ----------
    await openLabor({ tradeId: 'electricity' }); await page.waitForSelector('#quote-add-material');
    check('Electricidad: el presupuesto también queda antes del catálogo', (await page.$eval('.labor-quote-panel', n => n.getBoundingClientRect().top)) < (await page.$eval('.labor-catalog', n => n.getBoundingClientRect().top)));
    await page.click('#quote-add-material'); await page.waitForSelector('#qmp-search'); await page.fill('#qmp-search', 'diferencial'); await page.waitForTimeout(200);
    await page.click('#qmp-results [data-qmp-add]'); await page.waitForTimeout(400);
    check('Electricidad: material directo al presupuesto', (await quoteItems()).length === 1);
    await page.fill('#qmp-search', 'unipolar'); await page.waitForTimeout(200);
    await page.click('#qmp-results [data-qmp-add]'); await page.waitForTimeout(200);
    check('Electricidad: cable unipolar pide el color', dialogs.some(d => /color/.test(d)) && (await quoteItems()).length === 1);
    await page.selectOption('#qmp-results [data-qmp-color]', 'Marrón'); await page.click('#qmp-results [data-qmp-add]'); await page.waitForTimeout(400);
    check('Electricidad: con color elegido se agrega', (await quoteItems()).length === 2 && /Marrón/.test((await quoteItems())[1]));
    await page.click('#save-quote'); await page.waitForTimeout(500);
    const all = await page.evaluate(async () => (await (await import('/src/db.js')).all('labor_quotes')).map(q => q.tradeId));
    check('Electricidad: guardado aparte del de Refrigeración', all.filter(x => x === 'electricity').length === 1 && all.filter(x => x === 'refrigeration').length === 1, all.join(','));
    await page.click('#tab-quotes'); await page.waitForSelector('[data-open]');
    check('Electricidad: la lista de guardados muestra solo el de Electricidad', (await page.$$('[data-open]')).length === 1);
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
