// E2E Cambio 145 (v0.6.28): tipo y carga de gas en la ficha del equipo (ficha, constancia e historial)
// y biblioteca de códigos de error por marca (desde Refrigeración y desde la ficha, con «Mis códigos»).
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-refri-gas-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  let lastDialog = ''; page.on('dialog', d => { lastDialog = d.message(); d.type() === 'prompt' ? d.accept('35000') : d.accept(); });
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const grab = async click => { const n = await page.evaluate(() => window.__prints.length); await click(); await page.waitForFunction(k => window.__prints.length > k, n, { timeout: 15000 }); return page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__prints.at(-1).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ''); return d.textContent; }); };
  // Igual que tests/comparar-pantallas.cjs: la ventana de impresión se reemplaza por una que guarda el HTML escrito.
  await page.addInitScript(() => { window.__prints = []; window.open = () => { const doc = { _h: '', open() { this._h = ''; }, write(h) { this._h += h; }, close() { window.__prints.push(this._h); }, querySelector() { return null; }, title: '' }; return { document: doc, focus() {}, print() {}, close() {}, addEventListener() {} }; }; });
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  const nav = (fn, trade = 'refrigeration') => page.evaluate(async ([f, t]) => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration'], currentTrade: t }); await app.navigate(f); }, [fn, trade]);
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); const now = new Date().toISOString();
      await put('clients', { id: 'c1', type: 'person', firstName: 'Ana', lastName: 'Cliente', createdAt: now });
      await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa', address: 'Calle 1', createdAt: now }); });
    // Gas en la ficha
    await nav('refrigeration'); await page.waitForSelector('#open-equipment'); await page.click('#open-equipment'); await page.waitForSelector('#new-equipment');
    await page.click('#new-equipment'); await page.waitForSelector('#equipment-form');
    check('ficha nueva: campos de carga de fábrica con unidad g/kg y cañería precargada', !!(await page.$('#equipment-form [name=factoryCharge]')) && (await page.$$eval('#equipment-form [name=factoryChargeUnit] option', o => o.map(x => x.textContent).join(','))) === 'g,kg' && !!(await page.$('#equipment-form [name=prechargedLength]')));
    await page.selectOption('#equipment-form [name=clientId]', 'c1'); await page.waitForTimeout(100);
    await page.fill('#equipment-form [name=location]', 'Living'); await page.fill('#equipment-form [name=brand]', 'Samsung'); await page.fill('#equipment-form [name=model]', 'AR12'); await page.fill('#equipment-form [name=capacityFrig]', '3000');
    await page.selectOption('#equipment-form [name=refrigerant]', 'R410A'); await page.fill('#equipment-form [name=factoryCharge]', '850'); await page.fill('#equipment-form [name=prechargedLength]', '5');
    await page.click('#equipment-form button[type=submit]'); await page.waitForSelector('[data-open-equipment]');
    check('lista de equipos: muestra gas y carga', /R410A · 850 g/.test(await text('#equipment-rows')), await text('#equipment-rows'));
    await page.click('[data-open-equipment]'); await page.waitForSelector('.rf-gas-box');
    let box = await text('.rf-gas-box');
    check('ficha: recuadro de gas bien visible con tipo y carga de fábrica', /R410A/.test(box) && /850 g de fábrica/.test(box) && /precargada 5 m/.test(box), box);
    // Puesta en marcha con gas agregado → total
    await page.click('#new-service'); await page.waitForSelector('#service-form');
    await page.fill('[data-reading=refrigerantAdded]', '0,12'); await page.selectOption('[name=result]', 'Funciona correctamente');
    const cons = await grab(() => page.click('#save-print-service'));
    check('constancia: recuadro «Gas del equipo» con carga de fábrica y total', /Gas del equipo: R410A/.test(cons) && /850 g de fábrica/.test(cons) && /120 g agregados en la instalación/.test(cons) && /970 g en total/.test(cons), cons.replace(/\s+/g, ' ').slice(0, 500));
    await page.waitForSelector('.rf-gas-box'); box = await text('.rf-gas-box');
    check('ficha: suma el gas agregado en la puesta en marcha', /≈ 970 g en total/.test(box), box);
    const hist = await grab(() => page.click('#print-history'));
    check('historial impreso: también muestra el gas', /Gas del equipo: R410A/.test(hist) && /970 g en total/.test(hist));
    // Códigos desde la ficha (marca Samsung)
    check('ficha: botón de códigos con la marca del equipo', /Códigos de error Samsung/.test(await text('#equipment-error-codes')));
    await page.click('#equipment-error-codes'); await page.waitForSelector('#error-code-body');
    check('abre directo en Samsung', /Samsung/.test(await text('.rf-chip.active')) && /E554/.test(await text('#error-code-body')));
    await page.fill('#error-code-search', 'e101'); await page.waitForTimeout(150);
    let body = await text('#error-code-body');
    check('búsqueda por código', /E101/.test(body) && !/E554/.test(body), body.slice(0, 200));
    check('fuentes oficiales y aviso de que manda el manual', /samsung\.com/.test(await page.$eval('.rf-sources', n => n.innerHTML)) && /manda el manual/.test(await text('.rf-codes-warning')));
    // Desde Refrigeración: otras marcas y búsqueda por palabra
    await nav('refrigeration'); await page.waitForSelector('#open-rf-error-codes'); await page.click('#open-rf-error-codes'); await page.waitForSelector('#error-code-body');
    await page.click('[data-brand=daikin]'); await page.fill('#error-code-search', 'U4'); await page.waitForTimeout(150);
    check('Daikin U4 = comunicación interior-exterior', /U4/.test(await text('#error-code-body')) && /interior y exterior/.test(await text('#error-code-body')));
    await page.click('[data-brand=midea]'); await page.fill('#error-code-search', 'EL 0C'); await page.waitForTimeout(150);
    check('Midea: código nuevo y viejo (EC · EL 0C fuga)', /EC · EL 0C/.test(await text('#error-code-body')) && /fuga/.test(await text('#error-code-body')));
    await page.click('[data-brand=lg]'); await page.fill('#error-code-search', 'refrigerante'); await page.waitForTimeout(150);
    check('LG: búsqueda por palabra (CH38 poco refrigerante)', /CH38/.test(await text('#error-code-body')));
    check('marcas que quedaron afuera: solo Electra, con el motivo', /Electra/.test(await text('.rf-pending')) && !/BGH/.test(await text('.rf-pending')));
    await page.fill('#error-code-search', ''); await page.click('[data-brand=bgh-inverter]'); await page.waitForTimeout(150);
    check('BGH Silent Air Inverter: oficial, con modelos y EC', /Oficial/.test(await text('.rf-trust')) && /BSI35WCCR/.test(await text('#error-code-body')) && /EC/.test(await text('#error-code-body')));
    await page.click('[data-brand=surrey-carrier]'); await page.waitForTimeout(150);
    check('Surrey y Carrier: OEM compartido con fuentes abiertas', /OEM compartido/.test(await text('.rf-trust')) && await page.$eval('.rf-sources', d => d.open) && /surrey\.com\.ar/.test(await page.$eval('.rf-sources', n => n.innerHTML)));
    await page.click('[data-brand=hisense]'); await page.fill('#error-code-search', '36'); await page.waitForTimeout(150);
    check('Hisense: servicio técnico / comunidad, código 36 comunicación', /comunidad/.test(await text('.rf-trust')) && /comunicación/.test(await text('#error-code-body')));
    check('leyenda de niveles de confianza', /Oficial/.test(await text('.rf-trust-legend')) && /OEM compartido/.test(await text('.rf-trust-legend')));
    // Mis códigos (marca no verificada)
    await page.fill('#error-code-search', ''); await page.click('[data-brand=own]'); await page.waitForSelector('#own-code-form');
    await page.fill('#own-code-form [name=brand]', 'Electra'); await page.fill('#own-code-form [name=code]', 'E9'); await page.fill('#own-code-form [name=meaning]', 'Prueba desde el manual'); await page.fill('#own-code-form [name=source]', 'Manual Electra de prueba');
    await page.click('#own-code-form button[type=submit]'); await page.waitForTimeout(300);
    body = await text('#error-code-body');
    check('mis códigos: se guarda y muestra con su fuente', /E9/.test(body) && /Prueba desde el manual/.test(body) && /Manual Electra de prueba/.test(body) && /Electra: El manual/.test(body), body.slice(0, 300));
    const saved = await page.evaluate(async () => (await (await import('/src/db.js')).all('refrigeration_records')).filter(r => r.kind === 'error-code'));
    check('mis códigos: guardado en refrigeration_records (se sincroniza y va al respaldo)', saved.length === 1 && saved[0].brand === 'Electra' && saved[0].tradeId === 'refrigeration');
    await page.click('[data-own-delete]'); await page.waitForTimeout(400);
    const left = await page.evaluate(async () => (await (await import('/src/db.js')).all('refrigeration_records')).filter(r => r.kind === 'error-code').length);
    check('mis códigos: quitar manda a la papelera', left === 0 && /código E9 de Electra/.test(lastDialog), lastDialog);
    // Equipo de marca no verificada abre en «mis códigos» con el aviso
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); await put('refrigeration_records', { id: 'eq-bgh', kind: 'equipment', tradeId: 'refrigeration', clientId: 'c1', brand: 'Electra', refrigerant: 'R22', type: 'Split', updatedAt: new Date().toISOString() }); });
    await nav('refrigeration'); await page.click('#open-equipment'); await page.waitForSelector('[data-open-equipment="eq-bgh"]'); await page.click('[data-open-equipment="eq-bgh"]'); await page.waitForSelector('#equipment-error-codes');
    check('equipo viejo sin carga cargada: avisa que falta la carga de fábrica', /Falta la carga de fábrica/.test(await text('.rf-gas-box')) && /R22/.test(await text('.rf-gas-box')));
    await page.click('#equipment-error-codes'); await page.waitForSelector('#own-code-form');
    check('marca Electra desde la ficha: abre «mis códigos» con la marca puesta y el aviso', (await page.$eval('#own-code-form [name=brand]', i => i.value)) === 'Electra' && /Electra: El manual/.test(await text('#error-code-body')));
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); await put('refrigeration_records', { id: 'eq-bgh2', kind: 'equipment', tradeId: 'refrigeration', clientId: 'c1', brand: 'BGH Silent Air', refrigerant: 'R410A', type: 'Split', updatedAt: new Date().toISOString() }); });
    await nav('refrigeration'); await page.click('#open-equipment'); await page.waitForSelector('[data-open-equipment="eq-bgh2"]'); await page.click('[data-open-equipment="eq-bgh2"]'); await page.waitForSelector('#equipment-error-codes');
    await page.click('#equipment-error-codes'); await page.waitForSelector('#error-code-body');
    check('equipo «BGH Silent Air» abre la tabla On/Off', /BGH Silent Air On\/Off/.test(await text('.rf-chip.active')) && /parpadeo/.test(await text('#error-code-body')));
    check('sin BTU en lo nuevo', !/BTU/.test(await text('#app')));
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
