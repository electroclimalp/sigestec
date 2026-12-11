// E2E Cambios 147–151 (v0.6.30): oficio Gas con calefacción (NAG-200 1982): herramientas, artefactos, planilla, constancia, historial y papelera.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-gas-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  let lastDialog = ''; page.on('dialog', d => { lastDialog = d.message(); d.accept(); });
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const grab = async click => { const n = await page.evaluate(() => window.__prints.length); await click(); await page.waitForFunction(k => window.__prints.length > k, n, { timeout: 15000 }); return page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__prints.at(-1).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ''); return d.textContent; }); };
  await page.addInitScript(() => { window.__prints = []; window.open = () => { const doc = { _h: '', open() { this._h = ''; }, write(h) { this._h += h; }, close() { window.__prints.push(this._h); }, querySelector() { return null; }, title: '' }; return { document: doc, focus() {}, print() {}, close() {}, addEventListener() {} }; }; });
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  const nav = (fn, trade = 'gas') => page.evaluate(async ([f, t]) => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration', 'gas'], currentTrade: t }); await app.navigate(f); }, [fn, trade]);
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); const now = new Date().toISOString();
      await put('settings', { key: 'labor-ipc', value: { enabled: false } });  // Cambio 170: acá se prueban los valores de las listas sin IPC (ver e2e-ipc.cjs)
      await put('clients', { id: 'c1', type: 'person', firstName: 'Ana', lastName: 'Cliente', createdAt: now });
      await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa', address: 'Calle 1', createdAt: now });
      await put('jobs', { id: 'j-gas', code: 'T-3', name: 'Instalación de calefactores', clientId: 'c1', propertyId: 'p1', tradeId: 'gas', status: 'pending', createdAt: now });
      await put('jobs', { id: 'j-ref', code: 'T-2', name: 'Instalación split', clientId: 'c1', propertyId: 'p1', tradeId: 'refrigeration', status: 'pending', createdAt: now });
      await put('instruments', { id: 'i-co', name: 'Analizador de CO', categories: ['co-analyzer'], trades: ['gas'], active: true, updatedAt: now });
      // Regiones como las tenía un equipo antes del Cambio 153 (Chubut sin tocar con un valor propio; Río Negro con factor cambiado por el usuario).
      await put('labor_regions', { id: 'region-caba', name: 'CABA y GBA', type: 'base', factor: 1, prices: { aa: 1, ei: 1, epac: null } });
      await put('labor_regions', { id: 'region-chubut', name: 'Chubut', type: 'regional', factor: 1.3, prices: { aa: 1.3, ei: 1.3, epac: null }, overrides: { 'mo-5:avg': 99999 } });
      await put('labor_regions', { id: 'region-rionegro', name: 'Río Negro', type: 'regional', factor: 1.4, prices: { aa: 1.4, ei: 1.4, epac: null } });
      await put('instruments', { id: 'i-man', name: 'Manifold digital', categories: ['manifold'], trades: ['refrigeration'], active: true, updatedAt: now }); });
    await nav('field'); await page.waitForSelector('#open-gas-pipes');
    check('Gas: pantalla propia, sin el cartel de espacio inicial', !/espacio inicial/i.test(await text('main, #app, body')));
    // Cañerías: ejemplo del apartado 5.10
    await page.click('#open-gas-pipes'); await page.waitForSelector('[data-seg="0"]');
    await page.fill('[data-seg="0"] [data-f="length"]', '6');
    await page.click('#add-gas-seg'); await page.fill('[data-seg="1"] [data-f="length"]', '35'); await page.selectOption('[data-seg="1"] [data-f="appliance"]', 'custom');
    await page.fill('[data-seg="1"] [data-f="kcal"]', '18600');
    await page.click('#add-gas-seg'); await page.fill('[data-seg="2"] [data-f="length"]', '5'); await page.selectOption('[data-seg="2"] [data-f="appliance"]', 'custom'); await page.fill('[data-seg="2"] [data-f="kcal"]', '7440');
    const pipes = await text('#gas-pipe-result');
    check('cañerías: ejemplo 5.10 → medidor 25 mm, calefón 19 mm, cocina 13 mm', /25 mm \(1"\)[\s\S]*19 mm \(3\/4"\)[\s\S]*13 mm \(1\/2"\)/.test(pipes), pipes.slice(0, 400));
    check('cañerías: caudal 2,8 m³/h en el tramo del medidor', /2,8 m³\/h/.test(pipes), pipes.slice(0, 300));
    await page.click('[data-nav-back]'); await page.waitForSelector('#open-gas-location');
    // Ubicación y ventilación
    await page.click('#open-gas-location'); await page.waitForSelector('#loc-items');
    await page.selectOption('[name=roomId]', 'bedroom'); await page.selectOption('[data-item="0"] [data-f="typeId"]', 'heaterFlue');
    let loc = await text('#loc-result');
    check('ubicación: calefactor de tiro natural en dormitorio → no permitido', /gas-bad|cámara estanca/i.test(await page.$eval('#loc-result', n => n.innerHTML)) && /6\.7/.test(loc), loc.slice(0, 300));
    await page.selectOption('[name=roomId]', 'kitchen'); await page.selectOption('[data-item="0"] [data-f="typeId"]', 'cooker');
    loc = await text('#loc-result');
    check('ventilación: cocina con horno → entrada 100 cm² y salida 100 cm²', /Entrada de aire para la combustión: 100 cm²/.test(loc) && /Salida de aire viciado: 100 cm²/.test(loc), loc.slice(0, 400));
    await page.click('[data-nav-back]');
    // Cilindros
    await page.click('#open-gas-cylinders'); await page.waitForSelector('#cyl-items'); await page.fill('[name=tMin]', '-5');
    const cyl = await text('#cyl-result');
    check('cilindros: cocina 7.000 + calefón 20.000 a −5 °C → 1 en uso y 1 de reserva', /5\.300 kcal\/h/.test(cyl) && /1 cilindro en uso y 1 de reserva/.test(cyl), cyl.slice(0, 300));
    await page.click('[data-nav-back]');
    // Calefacción
    await page.click('#open-gas-heating'); await page.waitForSelector('#heat-rooms'); await page.fill('[name=tOut]', '0');
    await page.fill('[data-room="0"] [data-f="volume"]', '50'); await page.fill('[data-room="0"] [data-surf="0"] [data-s="area"]', '20'); await page.fill('[data-room="0"] [data-surf="0"] [data-s="kW"]', '1.163');
    await page.fill('[name=q50]', '139.56');
    const heat = await text('#heat-result');
    // 20 m² × 1 kcal/h·m²·°C × 20 °C = 400; aire 1 × 50 × 0,29 × 20 = 290 → 690 kcal/h. Radiador 120 kcal/h a ΔT 50 → ΔT 45: 120 × 0,9^1,3 ≈ 105 → 7 elementos.
    check('calefacción: 690 kcal/h y 7 elementos', /690 kcal\/h/.test(heat) && /7 elementos/.test(heat), heat.slice(0, 400));
    await page.click('[data-nav-back]');
    await page.click('#open-gas-norm'); await page.waitForSelector('#back-gas-norm', { state: 'attached' });
    check('datos de la norma: hermeticidad 0,2 kg/cm² 15 minutos', /0,2 kg\/cm²/.test(await text('main, #app, body')));
    await page.click('[data-nav-back]');
    // Artefacto, planilla, constancia e historial
    await page.click('#open-gas-appliances'); await page.waitForSelector('#new-appliance'); await page.click('#new-appliance'); await page.waitForSelector('#appliance-form');
    const jobsOffered = await page.evaluate(async () => { await new Promise(r => setTimeout(r, 100)); return true; });
    await page.selectOption('#appliance-form [name=clientId]', 'c1'); await page.waitForTimeout(100); await page.selectOption('#appliance-form [name=propertyId]', 'p1');
    const jobOpts = await page.$$eval('#appliance-form [name=jobId] option', o => o.map(x => x.textContent).join('|'));
    check('artefacto: solo ofrece trabajos de Gas', jobsOffered && /T-3/.test(jobOpts) && !/T-2/.test(jobOpts), jobOpts);
    await page.selectOption('#appliance-form [name=typeId]', 'heaterSealed'); await page.selectOption('#appliance-form [name=roomId]', 'bedroom');
    await page.fill('#appliance-form [name=kcal]', '3000'); await page.fill('#appliance-form [name=brand]', 'Marca G'); await page.fill('#appliance-form [name=model]', 'TB-3000');
    await page.click('#appliance-form button[type=submit]'); await page.waitForSelector('#new-gas-service');
    check('ficha: calefactor de tiro balanceado en dormitorio, sin observaciones de ubicación', !/gas-bad/.test(await page.$eval('.detail-panel', n => n.innerHTML)));
    await page.click('#new-gas-service'); await page.waitForSelector('#gas-service-form');
    check('planilla: arranca como puesta en marcha con los controles de la norma', (await page.$eval('[name=serviceType]', n => n.value)) === 'Puesta en marcha' && /8\.6\.5/.test(await text('#gas-check-groups')));
    check('planilla: solo instrumentos de Gas', /Analizador de CO/.test(await text('#gas-service-form')) && !/Manifold digital/.test(await text('#gas-service-form')));
    await page.check('[name="chk-installation-tightness"][value="OK"]'); await page.check('[name="chk-appliance-safety"][value="OK"]');
    await page.fill('[data-reading="testPressure"]', '0.2'); await page.fill('[data-reading="testMinutes"]', '15'); await page.fill('[data-reading="testDrop"]', '0'); await page.fill('[data-reading="supplyPressure"]', '60');
    const finds = await text('#gas-service-findings');
    check('planilla: avisa presión de suministro baja (60 mm c.a.)', /menor a la normal/.test(finds) && /hermética/.test(finds), finds);
    await page.fill('[data-reading="supplyPressure"]', '180'); await page.check('[name=instrumentIds][value=i-co]'); await page.selectOption('[name=result]', 'Funciona correctamente');
    const cons = await grab(() => page.click('#save-print-gas-service'));
    check('constancia: artefacto, controles, mediciones, firmas y leyenda del matriculado', /Constancia de puesta en marcha/.test(cons) && /TB-3000/.test(cons) && /Prueba de hermeticidad/.test(cons) && /180 mm c\.a\./.test(cons) && /firma el gasista matriculado/.test(cons) && /Firma y aclaración del cliente/.test(cons), cons.slice(0, 400));
    await page.waitForSelector('#print-gas-history');
    const hist = await grab(() => page.click('#print-gas-history'));
    check('historial del artefacto', /Historial del artefacto/.test(hist) && /Puesta en marcha/.test(hist), hist.slice(0, 300));
    // Documentación: las constancias quedan en Gas
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); const m = await import('/src/jobs.js'); await m.renderDocumentsHub(app.root, () => app.renderHome(), () => {}); });
    await page.waitForSelector('#document-list'); await page.waitForTimeout(400);
    check('documentación de Gas: muestra la constancia', /Constancia de puesta en marcha/.test(await text('#document-list')), (await text('#document-list')).slice(0, 300));
    // Papelera: el artefacto se va con sus planillas
    await nav('field'); await page.click('#open-gas-appliances'); await page.waitForSelector('[data-open-appliance]'); await page.click('[data-open-appliance]'); await page.waitForSelector('#delete-appliance');
    await page.click('#delete-appliance'); await page.waitForSelector('#new-appliance');
    const left = await page.evaluate(async () => (await (await import('/src/db.js')).all('gas_records')).length);
    check('eliminar artefacto: se va a la papelera con su planilla', left === 0 && /planilla/.test(lastDialog), `${left} · ${lastDialog}`);
    const trashed = await page.evaluate(async () => (await (await import('/src/db.js')).all('trash')).map(t => t.kind).join(','));
    check('papelera: registro de gas', /gas/.test(trashed), trashed);
    // 152–153 · mano de obra (CAGP) y regiones por zona UOCRA
    await nav('labor'); await page.waitForSelector('#labor-region');
    const boca = async () => page.$$eval('.labor-price-row', rows => (rows.find(r => /Conexión básica por boca/.test(r.textContent)) || {}).textContent || '');
    let b = await boca(); check('catálogo de Gas: boca básica CAGP mayo 2026 (CABA 301.164)', /301\.164/.test(b) && /CAGP/.test(b), b.replace(/\s+/g, ' ').slice(0, 300));
    check('catálogo de Gas: no muestra tareas eléctricas ni de refrigeración', !/Boca completa|frigorías/.test(await text('.labor-price-list')));
    const regionsN = await page.$$eval('#labor-region option', o => o.length);
    const mig = await page.evaluate(async () => { const { get } = await import('/src/db.js'); const c = await get('labor_regions', 'region-chubut'), r = await get('labor_regions', 'region-rionegro'); return [c.factor, c.prices.aa, c.overrides['mo-5:avg'], r.factor]; });
    check('migración: Chubut pasa de 1,30 a 1,11 y conserva el valor propio; Río Negro tocado por el usuario no cambia', JSON.stringify(mig) === '[1.11,1.11,99999,1.4]', JSON.stringify(mig));
    check('regiones: las 24 jurisdicciones', regionsN === 24, String(regionsN));
    await page.selectOption('#labor-region', 'region-chubut'); await page.waitForTimeout(400);
    b = await boca(); check('Chubut: zona B de la UOCRA (×1,11 = 334.292)', /334\.292/.test(b) && /zona B de la UOCRA/i.test(b + await text('#app')), b.replace(/\s+/g, ' ').slice(0, 300));
    await page.selectOption('#labor-region', 'region-tierradelfuego'); await page.waitForTimeout(400);
    b = await boca(); check('Tierra del Fuego: zona C Austral (×2 = 602.328)', /602\.328/.test(b), b.replace(/\s+/g, ' ').slice(0, 200));
    await page.click('#tab-materials'); await page.waitForTimeout(800);
    const mats = await text('#app');
    check('materiales de Gas: biblioteca propia', /Llave de paso para gas 1\/2"/.test(mats) && !/Caño de cobre para refrigeración/.test(mats), mats.slice(0, 200));
    // Refrigeración sigue igual
    await nav('field', 'refrigeration'); await page.waitForSelector('#open-basic-cooling'); check('Refrigeración: sigue con su pantalla', true);
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
