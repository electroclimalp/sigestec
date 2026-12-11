// E2E Cambios 132–135 (v0.6.26): catálogo y materiales de Refrigeración, cálculo completo de frigorías,
// equipos con planilla de puesta en marcha / mantenimiento, constancia e historial.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-refri2-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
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
      await put('settings', { key: 'labor-ipc', value: { enabled: false } });  // Cambio 170: acá se prueban los valores de las listas sin IPC (ver e2e-ipc.cjs)
      await put('clients', { id: 'c1', type: 'person', firstName: 'Ana', lastName: 'Cliente', createdAt: now });
      await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa', address: 'Calle 1', createdAt: now });
      await put('jobs', { id: 'j-ref', code: 'T-2', name: 'Instalación split', clientId: 'c1', propertyId: 'p1', specialty: 'refrigeration', tradeId: 'refrigeration', status: 'pending', createdAt: now });
      await put('instruments', { id: 'i-man', name: 'Manifold digital', categories: ['manifold'], trades: ['refrigeration'], active: true, updatedAt: now });
      await put('materials', { id: 'library-ref-0040', tradeId: 'refrigeration', name: 'Manguera de desagote para aire acondicionado 16 mm', category: 'Desagote', unit: 'metro', standard: '', brand: '', supplier: '', price: null, isLibrary: true, createdAt: now, updatedAt: now });
      await put('instruments', { id: 'i-tel', name: 'Telurímetro', categories: ['pat'], active: true, updatedAt: now }); });
    // 132 · catálogo
    await nav('labor'); await page.waitForSelector('#labor-region');
    const row3000 = async () => page.$$eval('.labor-price-row', rows => (rows.find(r => /split de 3\.000 frigorías/.test(r.textContent)) || {}).textContent || '');
    let r = await row3000();
    check('catálogo de Refrigeración con región y precio de referencia (CABA: promedio CAR 160.000 y CAIM 260.000)', /210\.000/.test(r) && /CAR/.test(r) && /CAIM/.test(r), r.replace(/\s+/g, ' ').slice(0, 300));
    await page.selectOption('#labor-region', 'region-chubut'); await page.waitForTimeout(400);
    r = await row3000(); check('Chubut: zona B de la UOCRA (×1,11 = 233.100)', /233\.100/.test(r), r.replace(/\s+/g, ' ').slice(0, 200));
    check('catálogo: muestra la fuente en las referencias del pie', /Cámara Argentina de Refrigeración/.test(await text('#app')));
    const metro = await page.$$eval('.labor-price-row', rows => (rows.find(x => /Metro adicional/.test(x.textContent)) || {}).innerHTML || '');
    check('tarea sin referencia: botón «Poner mi precio»', /Poner mi precio/.test(metro));
    await page.click('.labor-price-row:has-text("Metro adicional") [data-editavg]'); await page.waitForTimeout(400);
    r = await page.$$eval('.labor-price-row', rows => (rows.find(x => /Metro adicional/.test(x.textContent)) || {}).textContent || '');
    check('«Poner mi precio» guarda el valor y habilita la tarea', /35\.000/.test(r), r.replace(/\s+/g, ' ').slice(0, 200));
    check('catálogo de Refrigeración no muestra tareas eléctricas', !/Boca completa/.test(await text('.labor-price-list')));
    await page.click('#tab-materials'); await page.waitForTimeout(800);
    const mats = await text('#app');
    check('materiales de Refrigeración: caño de cobre, gas y ménsulas', /Caño de cobre para refrigeración 1\/4/.test(mats) && /Gas refrigerante R32 envase de 9,5 kg/.test(mats) && /Gas refrigerante R22 envase de 13,6 kg/.test(mats) && /AN22 plus \(reemplazo del R22\) envase de 2,7 kg/.test(mats) && /R410A envase de 650 g/.test(mats) && /Ménsula para unidad exterior 42 cm/.test(mats) && /Ménsula para unidad exterior 80 cm/.test(mats) && !/hasta 3\.000 frigorías/.test(mats));
    check('materiales: correcciones de Juan (manguera cristal 5/8", cinta de PVC aislante con y sin adhesivo, cables TPR y subterráneo)', /Manguera cristal para desagote 5\/8/.test(mats) && /Cinta de PVC aislante sin adhesivo gris/.test(mats) && /Cinta de PVC aislante con adhesivo roja/.test(mats) && /Cable TPR tipo taller 3 × 1,5/.test(mats) && /Cable subterráneo 3 × 2,5/.test(mats) && /Cable TPR tipo taller 7 × 2,5/.test(mats) && /Cable subterráneo 5 × 4/.test(mats) && /IRAM 2178/.test(mats));
    check('materiales: se quita el artículo viejo de la versión anterior que no se había tocado', !/Manguera de desagote para aire acondicionado 16 mm/.test(mats));
    check('materiales de Refrigeración: sin materiales eléctricos ni instrumentos', !/Cable unipolar/.test(mats) && !/Bomba de vacío|Manómetro/.test(mats));
    // 133 · cálculo completo
    await nav('refrigeration'); await page.waitForSelector('#open-cooling-load');
    check('Refrigeración: tarjetas de cálculo completo y de equipos', !!(await page.$('#open-equipment')));
    await page.click('#open-cooling-load'); await page.waitForSelector('#new-load'); await page.click('#new-load'); await page.waitForSelector('#load-form');
    await page.fill('#load-form [name=title]', 'Local de prueba'); await page.selectOption('#load-form [name=clientId]', 'c1'); await page.waitForTimeout(100); await page.selectOption('#load-form [name=jobId]', 'j-ref');
    await page.fill('[name=length]', '10'); await page.fill('[name=width]', '8'); await page.fill('[name=height]', '3');
    await page.selectOption('[data-window="0"] [data-k=orientation]', 'O'); await page.fill('[data-window="0"] [data-k=area]', '6');
    await page.click('#add-window'); await page.fill('[data-window="1"] [data-k=area]', '4'); await page.selectOption('[data-window="1"] [data-k=shade]', 'inside');
    await page.selectOption('[data-wall="0"] [data-k=orientation]', 'O'); await page.fill('[data-wall="0"] [data-k=area]', '18');
    await page.click('#add-wall'); await page.fill('[data-wall="1"] [data-k=area]', '20');
    await page.fill('[name=people]', '10'); await page.fill('[name=lightsW]', '800'); await page.fill('[name=equipmentW]', '1500');
    const tot = await text('#load-total');
    check('cálculo completo: total 14.152 frigorías/h (≈ 16.459 W)', /14\.152 frigorías\/h/.test(tot) && /16\.459 W/.test(tot), tot);
    check('cálculo completo: sugiere equipo de 15.000 frigorías', /15\.000 frigorías/.test(await text('#load-suggestion')));
    await page.click('#load-form button[type=submit]'); await page.waitForSelector('[data-load-edit]');
    check('cálculo completo: queda guardado en la lista', /Local de prueba/.test(await text('#app')) && /14\.152/.test(await text('#app')));
    const prText = await grab(() => page.click('[data-load-print]'));
    check('cálculo completo: informe imprimible con el total', /Cálculo de carga térmica/.test(prText) && /14\.152/.test(prText), prText.slice(0, 200));
    // 134/135 · equipos y planillas
    await nav('refrigeration'); await page.waitForSelector('#open-equipment'); await page.click('#open-equipment'); await page.waitForSelector('#new-equipment');
    await page.click('#new-equipment'); await page.waitForSelector('#equipment-form');
    await page.selectOption('#equipment-form [name=clientId]', 'c1'); await page.waitForTimeout(100); await page.selectOption('#equipment-form [name=propertyId]', 'p1');
    await page.fill('#equipment-form [name=location]', 'Dormitorio'); await page.fill('#equipment-form [name=brand]', 'Marca X'); await page.fill('#equipment-form [name=model]', 'MX-3000'); await page.fill('#equipment-form [name=capacityFrig]', '3000');
    await page.selectOption('#equipment-form [name=refrigerant]', 'R32'); await page.click('#equipment-form button[type=submit]'); await page.waitForSelector('[data-open-equipment]');
    await page.click('[data-open-equipment]'); await page.waitForSelector('#new-service'); await page.click('#new-service'); await page.waitForSelector('#service-form');
    check('planilla nueva de un equipo sin service: arranca como «Puesta en marcha»', (await page.$eval('[name=serviceType]', s => s.value)) === 'Puesta en marcha');
    check('puesta en marcha: chequeos antes y después', /Antes de la puesta en marcha/.test(await text('#check-groups')) && /Después de la puesta en marcha/.test(await text('#check-groups')));
    await page.check('[name="chk-pre-vacuum"][value="OK"]'); await page.check('[name="chk-post-cooling"][value="OK"]');
    await page.fill('[data-reading=vacuumMicrons]', '400'); await page.fill('[data-reading=evapSatTemp]', '5'); await page.fill('[data-reading=suctionLineTemp]', '11');
    await page.fill('[data-reading=condSatTemp]', '45'); await page.fill('[data-reading=liquidLineTemp]', '40'); await page.fill('[data-reading=returnAirTemp]', '26'); await page.fill('[data-reading=supplyAirTemp]', '14');
    const der = await text('#service-derived');
    check('planilla: calcula recalentamiento 6, subenfriamiento 5 y salto térmico 12', /Recalentamiento: 6 °C/.test(der) && /Subenfriamiento: 5 °C/.test(der) && /Salto térmico del aire: 12 °C/.test(der), der);
    const instr = await text('#service-form');
    check('planilla: ofrece solo instrumentos de Refrigeración', /Manifold digital/.test(instr) && !/Telurímetro/.test(instr));
    await page.check('[name=instrumentIds][value="i-man"]'); await page.selectOption('[name=result]', 'Funciona correctamente');
    const consText = await grab(() => page.click('#save-print-service'));
    check('constancia de puesta en marcha con equipo, chequeos, mediciones y firmas', /Constancia de puesta en marcha/.test(consText) && /MX-3000/.test(consText) && /Vacío realizado/.test(consText) && /Recalentamiento/.test(consText) && /Firma y aclaración del cliente/.test(consText), consText.slice(0, 300));
    await page.waitForSelector('#new-service'); await page.click('#new-service'); await page.waitForSelector('#service-form');
    check('segunda planilla: arranca como «Mantenimiento» con sus tareas', (await page.$eval('[name=serviceType]', s => s.value)) === 'Mantenimiento' && /Limpieza de filtros/.test(await text('#check-groups')));
    await page.selectOption('[name=serviceType]', 'Reparación'); check('reparación: pide falla y trabajo realizado', !!(await page.$('[name=fault]')) && !!(await page.$('[name=workDone]')));
    await page.fill('[name=fault]', 'No enfría'); await page.fill('[name=workDone]', 'Cambio de capacitor'); await page.fill('[data-reading=refrigerantAdded]', '0.3');
    await page.click('#service-form button[type=submit]'); await page.waitForSelector('#print-history');
    check('historial del equipo: dos planillas', (await page.$$('[data-service-edit]')).length === 2);
    const histText = await grab(() => page.click('#print-history'));
    check('historial imprimible con puesta en marcha y reparación', /Historial del equipo/.test(histText) && /Puesta en marcha/.test(histText) && /Cambio de capacitor/.test(histText), histText.slice(0, 200));
    // Trabajo y documentación
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); const m = await import('/src/jobs.js'); await m.openJob(app.root, 'j-ref', () => app.renderHome(), () => app.renderHome()); });
    await page.waitForSelector('#open-job-documents');
    check('carpeta del trabajo de Refrigeración: muestra el cálculo de carga térmica', /Cálculo de carga térmica · Local de prueba/.test(await text('.job-content-grid')));
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); const m = await import('/src/jobs.js'); await m.renderDocumentsHub(app.root, () => app.renderHome(), () => {}); });
    await page.waitForSelector('#document-list'); await page.waitForTimeout(400);
    const docs = await text('#document-list');
    check('documentación de Refrigeración: constancias e informes emitidos', /Constancia de puesta en marcha/.test(docs) && /Cálculo de carga térmica/.test(docs), docs.slice(0, 300));
    // Papelera: el equipo se va con sus planillas
    await nav('refrigeration'); await page.click('#open-equipment'); await page.waitForSelector('[data-open-equipment]'); await page.click('[data-open-equipment]'); await page.waitForSelector('#delete-equipment');
    await page.click('#delete-equipment'); await page.waitForSelector('#new-equipment');
    const left = await page.evaluate(async () => (await (await import('/src/db.js')).all('refrigeration_records')).filter(r => r.kind !== 'cooling-load').length);
    check('eliminar equipo: se va a la papelera con sus planillas', left === 0 && /planilla/.test(lastDialog), `${left} · ${lastDialog}`);
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
