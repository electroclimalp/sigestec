// E2E Cambios 162–169 (v0.6.32): oficio Plomería: herramientas, instalación, planilla de prueba hidráulica, constancia, historial, catálogo, biblioteca y papelera.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-plb-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  let lastDialog = ''; page.on('dialog', d => { lastDialog = d.message(); d.accept(); });
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const grab = async click => { const n = await page.evaluate(() => window.__prints.length); await click(); await page.waitForFunction(k => window.__prints.length > k, n, { timeout: 15000 }); return page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__prints.at(-1).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ''); return d.textContent; }); };
  await page.addInitScript(() => { window.__prints = []; window.open = () => { const doc = { _h: '', open() { this._h = ''; }, write(h) { this._h += h; }, close() { window.__prints.push(this._h); }, querySelector() { return null; }, title: '' }; return { document: doc, focus() {}, print() {}, close() {}, addEventListener() {} }; }; });
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  const nav = (fn, trade = 'plumbing') => page.evaluate(async ([f, t]) => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'gas', 'plumbing'], currentTrade: t }); await app.navigate(f); }, [fn, trade]);
  const back = () => page.evaluate(() => { const b = [...document.querySelectorAll('button[id^="back-plb-"]')][0]; b && b.click(); });
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); const now = new Date().toISOString();
      await put('settings', { key: 'labor-ipc', value: { enabled: false } });  // Cambio 170: acá se prueban los valores de las listas sin IPC (ver e2e-ipc.cjs)
      await put('clients', { id: 'c1', type: 'person', firstName: 'Ana', lastName: 'Cliente', createdAt: now });
      await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa', address: 'Calle 1', createdAt: now });
      await put('instruments', { id: 'i-man', name: 'Manómetro de prueba', categories: ['water-manometer'], trades: ['plumbing'], active: true, updatedAt: now });
      await put('instruments', { id: 'i-co', name: 'Analizador de CO', categories: ['co-analyzer'], trades: ['gas'], active: true, updatedAt: now }); });
    await nav('field'); await page.waitForSelector('#open-plb-reserve');
    check('Plomería: pantalla propia, sin el cartel de espacio inicial', !/espacio inicial/i.test(await text('#app')));
    // Reserva
    await page.click('#open-plb-reserve'); await page.waitForSelector('#plb-res-result');
    let res = await text('#plb-res-result'); check('reserva: vivienda con provisión directa 850 l (OSN)', /850 litros/.test(res) && /2,5 m/.test(res), res.slice(0, 200));
    await page.selectOption('[name=pumped]', '1'); res = await text('#plb-res-result');
    check('reserva: con bombeo 600 l y tanque de bombeo de 120 a 200 l', /600 litros/.test(res) && /120 y 200 litros/.test(res), res.slice(0, 300));
    await page.fill('[name=days]', '2'); res = await text('#plb-res-result'); check('reserva: autonomía de 2 días (4 × 350 × 2 = 2.800 l)', /2\.800 litros/.test(res), res.slice(0, 400));
    // Agua
    await back(); await page.click('#open-plb-water'); await page.waitForSelector('#plb-segs');
    await page.fill('[name=head]', '4'); await page.fill('[data-seg="0"] [data-f="length"]', '6'); await page.fill('[data-seg="0"] [data-f="rise"]', '-1.5');
    for (const [k, v] of [['wc', 1], ['basin', 1], ['bidet', 1], ['shower', 1], ['kitchen', 1]]) await page.fill(`[data-seg="0"] [data-c0="${k}"]`, String(v));
    res = await text('#plb-water-result');
    check('agua: caudal con simultaneidad (5 artefactos, Kc 0,5 → 0,55 l/s) y caño de termofusión', /0,55 l\/s/.test(res) && /mm \(/.test(res) && /Presión que llega/.test(res), res.slice(0, 400));
    check('agua: con tanque domiciliario avisa que no llega a la presión de la guía y sugiere presurizadora', /presurizadora/.test(res), res.slice(-300));
    // Bomba
    await back(); await page.click('#open-plb-pump'); await page.waitForSelector('#plb-pump-result'); res = await text('#plb-pump-result');
    check('bomba presurizadora: caudal y altura manométrica', /l\/min/.test(res) && /altura manométrica/.test(res), res.slice(0, 300));
    await page.selectOption('[name=type]', 'lift'); res = await text('#plb-pump-result'); check('bomba elevadora: 1.000 l en 1 h = 16,7 l/min', /16,7 l\/min/.test(res), res.slice(0, 200));
    // Agua caliente
    await back(); await page.click('#open-plb-hot'); await page.waitForSelector('#plb-hot-result'); res = await text('#plb-hot-result');
    check('agua caliente: 4 duchas → 154 l a 60 °C, termotanque de 160 l', /154 litros/.test(res) && /160 l/.test(res), res.slice(0, 300));
    // Desagües
    await back(); await page.click('#open-plb-drain'); await page.waitForSelector('#plb-drain-result'); res = await text('#plb-drain-result');
    check('desagüe 110 mm a 1:40: dentro de norma, 25 cm de desnivel en 10 m, cámara 0,60 × 0,60', /dentro de 1:20 a 1:60/.test(res) && /25 cm/.test(res) && /0,60 × 0,60/.test(res), res.slice(0, 400));
    await page.fill('[name=slopeN]', '100'); res = await text('#plb-drain-result'); check('desagüe 110 mm a 1:100: avisa pendiente insuficiente', /menor que 1:60/.test(res), res.slice(0, 300));
    // Pluviales
    await back(); await page.click('#open-plb-rain'); await page.waitForSelector('#plb-rain-result'); res = await text('#plb-rain-result');
    check('pluviales: 100 m² inclinado → 2 caños de 100 mm', /2 caños de lluvia de 100 mm/.test(res), res);
    // Sin cloaca
    await back(); await page.click('#open-plb-septic'); await page.waitForSelector('#plb-septic-result'); res = await text('#plb-septic-result');
    check('cámara séptica: 4 personas → 1.500 l (mínimo OSN)', /1\.500 litros/.test(res), res);
    for (const el of await page.$$('[data-drop]')) await el.fill('3');
    res = await text('#plb-perc-result'); check('infiltración: 10 min/cm → 48 m de zanja para 4 personas', /10 min\/cm/.test(res) && /48 m de zanja/.test(res), res);
    await page.fill('[data-dist="privateWell"]', '20'); res = await text('#plb-dist-result'); check('distancias: pozo de agua a 20 m de las zanjas no alcanza (30 m)', /20 m < 30 m/.test(res), res);
    await back(); await page.click('#open-plb-norm'); await page.waitForSelector('#back-plb-norm', { state: 'attached' });
    check('datos de la norma: OSN, guía ERAS y pruebas', /Obras Sanitarias de la Nación/.test(await text('#app')) && /2 m de columna de agua/.test(await text('#app')));
    // Instalación, planilla, constancia, historial
    await back(); await page.click('#open-plb-installations'); await page.waitForSelector('#new-plb-installation'); await page.click('#new-plb-installation');
    await page.waitForSelector('#plb-installation-form'); await page.selectOption('#plb-installation-form [name=clientId]', 'c1'); await page.waitForTimeout(100);
    await page.selectOption('#plb-installation-form [name=propertyId]', 'p1'); await page.fill('#plb-installation-form [name=name]', 'Casa principal'); await page.fill('#plb-installation-form [name=tankLiters]', '850');
    await page.selectOption('#plb-installation-form [name=drainage]', 'septicTrench'); await page.click('#plb-installation-form button[type=submit]');
    await page.waitForSelector('#new-plb-service'); check('instalación: ficha con tanque y desagüe', /850 l/.test(await text('#app')) && /zanjas de infiltración/.test(await text('#app')));
    await page.click('#new-plb-service'); await page.waitForSelector('#plb-service-form');
    check('planilla: arranca como prueba hidráulica con los controles y su respaldo', (await page.$eval('[name=serviceType]', n => n.value)) === 'Prueba hidráulica' && /6\.1\.23/.test(await text('#plb-check-groups')));
    check('planilla: solo instrumentos de Plomería', /Manómetro de prueba/.test(await text('#plb-service-form')) && !/Analizador de CO/.test(await text('#plb-service-form')));
    await page.check('[name="chk-test-waterTest"][value="OK"]'); await page.check('[name="chk-test-drainTest"][value="OK"]');
    await page.fill('[data-reading="testPressure"]', '6'); await page.fill('[data-reading="testMinutes"]', '30'); await page.fill('[data-reading="testDrop"]', '0');
    await page.fill('[data-reading="drainColumn"]', '2'); await page.fill('[data-reading="drainMinutes"]', '20');
    res = await text('#plb-service-findings'); check('planilla: avisa prueba de agua con menos de 10 kg/cm² y desagüe con menos de 1 hora', /menos de 10 kg/.test(res) && /1 hora como mínimo/.test(res) && /no pierde/.test(res), res);
    await page.fill('[data-reading="testPressure"]', '10'); await page.fill('[data-reading="drainMinutes"]', '60'); await page.check('[name=instrumentIds][value=i-man]'); await page.selectOption('[name=result]', 'Aprobada: sin pérdidas ni obstrucciones');
    const cons = await grab(() => page.click('#save-print-plb-service'));
    check('constancia: instalación, controles, mediciones, firmas y leyenda', /Constancia de prueba hidráulica/.test(cons) && /Casa principal/.test(cons) && /10 kg\/cm²/.test(cons) && /Manómetro de prueba/.test(cons) && /no reemplaza los planos/i.test(cons) && /Firma y aclaración del cliente/.test(cons), cons.slice(0, 500));
    await page.waitForSelector('#print-plb-history'); const hist = await grab(() => page.click('#print-plb-history'));
    check('historial de la instalación', /Historial de la instalación sanitaria/.test(hist) && /Prueba hidráulica/.test(hist), hist.slice(0, 300));
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); const m = await import('/src/jobs.js'); await m.renderDocumentsHub(app.root, () => app.renderHome(), () => {}); });
    await page.waitForSelector('#document-list'); await page.waitForTimeout(400);
    check('documentación de Plomería: muestra la constancia', /Constancia de prueba hidráulica/.test(await text('#document-list')), (await text('#document-list')).slice(0, 300));
    // Catálogo y biblioteca
    await nav('labor'); await page.waitForSelector('#labor-region'); await page.waitForTimeout(400);
    const row = async re => page.$$eval('.labor-price-row', (rows, s) => (rows.find(r => new RegExp(s).test(r.textContent)) || {}).textContent || '', re);
    let r = await row('Instalación sanitaria completa'); check('catálogo: instalación sanitaria completa UTN octubre 2026 (3.253.626)', /3\.253\.626/.test(r) && /UTN/.test(r), r.replace(/\s+/g, ' ').slice(0, 300));
    r = await row('Artefacto completo'); check('catálogo: artefacto completo derivado (650.725)', /650\.725/.test(r), r.replace(/\s+/g, ' ').slice(0, 300));
    check('catálogo de Plomería: no muestra tareas de gas', !/Calefón de tiro|calefactor/i.test(await text('.labor-price-list')));
    await page.click('#tab-materials'); await page.waitForTimeout(800); const mats = await text('#app');
    check('materiales de Plomería: biblioteca propia', /Caño de agua por termofusión PN 20 20 mm/.test(mats) && !/Llave de paso para gas/.test(mats), mats.slice(0, 200));
    // Papelera
    await nav('field'); await page.click('#open-plb-installations'); await page.waitForSelector('[data-open-installation]'); await page.click('[data-open-installation]'); await page.waitForSelector('#delete-plb-installation');
    await page.click('#delete-plb-installation'); await page.waitForSelector('#new-plb-installation');
    const left = await page.evaluate(async () => (await (await import('/src/db.js')).all('plumbing_records')).length);
    check('eliminar instalación: se va a la papelera con su planilla', left === 0 && /planilla/.test(lastDialog), `${left} · ${lastDialog}`);
    const trashed = await page.evaluate(async () => (await (await import('/src/db.js')).all('trash')).map(t => t.kind).join(','));
    check('papelera: registro de plomería', /plumbing/.test(trashed), trashed);
    await nav('field', 'gas'); await page.waitForSelector('#open-gas-pipes'); check('Gas: sigue con su pantalla', true);
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
