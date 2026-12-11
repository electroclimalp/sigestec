// E2E con clics reales sobre la app servida por HTTP, IndexedDB real de Chromium (perfil persistente para probar cierre/reapertura).
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-'));
  // Cambio 170: la consulta del IPC al INDEC se responde acá (en la máquina de pruebas no hay salida a internet).
  const ipcRoute = c => c.route(/apis\.datos\.gob\.ar/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"data":[["2026-10-01",12785.9321]]}' }));
  let ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block' });
  await ipcRoute(ctx);
  let page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; const hook = pg => { pg.on('pageerror', e => errors.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); pg.on('dialog', d => d.type() === 'prompt' ? d.accept('VACIAR') : d.accept()); };
  hook(page);
  await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form'); // v0.6.10: pantalla de acceso (Cambio 111+)
  await page.fill('#setup-form [name=name]', 'Prueba E2E'); await page.click('#setup-form button[type=submit]');
  await page.waitForTimeout(800); for (let i = 0; i < 12; i++) { const b = await page.$('.tour-overlay button, [data-tour-skip], #tour-skip, .help-tour button.secondary'); if (!b) break; await b.click().catch(() => {}); await page.waitForTimeout(150); }
  await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  // Datos de prueba con las funciones reales de la app
  await page.evaluate(async () => {
    const { put } = await import('/src/db.js'); const { calculateDPMS } = await import('/src/dpms.js');
    const now = new Date().toISOString();
    await put('clients', { id: 'c1', name: 'Laura Garaycochea', createdAt: now });
    await put('properties', { id: 'p1', clientId: 'c1', name: 'Terreno El Hoyo' });
    await put('jobs', { id: 'j1', code: 'TR-2026-0001', name: 'Obra nueva', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'open', createdAt: now });
    const input = { circuits: { iugSimpleBocas: 10, iugDerivedBocas: 0, tugBocas: 8, iueBocas: 0, tueBocas: 0 }, scope: { isDwelling: true, applicationArea: 80, variant: 0, scopeLabel: 'Vivienda' }, voltage: 220, supply: 'single', specialLoads: [] };
    const result = calculateDPMS(input);
    await put('dpms_calculations', { id: 'd1', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input, result });
    await put('settings', { key: 'voltage-drop:j1', value: [{ id: 'v1', createdAt: now, input: { installation: 'aerial', distance: 25, limit: 1 }, result: { dpms: { recordId: 'd1', totalVA: result.totalVA, currentA: result.currentA }, installation: 'aerial', distance: 25, limit: 1, protection: { rating: 32 }, cu: { section: 6, voltageDropV: 2.1, voltageDropPct: 0.95, protection: { minSection: 6 } }, al: { section: 10, voltageDropV: 2.0, voltageDropPct: 0.9, protection: { minSection: 10 } } } }] });
    await put('measurements', { id: 'm1', jobId: 'j1', clientId: 'c1', propertyId: 'p1', title: 'PAT 12,4 Ω', type: 'pat', date: '2026-05-01', status: 'completed', technical: {} });
    await put('srt_protocols', { id: 's1', jobId: 'j1', company: 'Establecimiento X', updatedAt: now });
    await put('instruments', { id: 'i1', name: 'Telurímetro', active: true, updatedAt: now });
    await put('labor_quotes', { id: 'q1', clientId: 'c1', propertyId: 'p1', title: 'Presupuesto 1', number: '0001', items: [], tradeId: 'electricity', updatedAt: now });
    await put('material_lists', { id: 'ml1', clientId: 'c1', title: 'Listado casa', items: [], tradeId: 'electricity', updatedAt: now });
    await put('unifilar_configs', { id: 'd1', jobId: 'j1', clientId: 'c1', propertyId: 'p1', dpmsId: 'd1', updatedAt: now, config: { supplyProtection: '40' } });
  });
  const count = (store) => page.evaluate(async s => (await (await import('/src/db.js')).all(s)).length, store);
  const render = (code) => page.evaluate(code);

  // 1) Menú principal → Papelera
  await page.click('#home-shortcut'); await page.waitForTimeout(300);
  check('el menú principal tiene la tarjeta Papelera', !!(await page.$('[data-module="trash"]')));
  await page.click('[data-module="trash"]'); await page.waitForTimeout(300);
  check('la papelera abre desde el menú y está vacía', /La papelera está vacía/.test(await page.textContent('#app')));

  // 2) Instrumento
  await render(async () => { const { renderInstruments } = await import('/src/instruments.js'); await renderInstruments(document.querySelector('#app'), () => {}); });
  await page.click('[data-delete-instrument="i1"]'); await page.waitForTimeout(400);
  check('instrumento → papelera', (await count('instruments')) === 0 && (await count('trash')) === 1);

  // 3) Medición (pantalla de mediciones del trabajo)
  await render(async () => { const { openJob } = await import('/src/jobs.js'); await openJob(document.querySelector('#app'), 'j1', () => {}); });
  await page.waitForTimeout(300);
  const mBtn = await page.$('#open-job-measurements');
  if (mBtn) { await mBtn.click(); await page.waitForTimeout(300); }
  const delM = await page.$('[data-delete-measurement="m1"]');
  if (delM) { await delM.click(); await page.waitForTimeout(400); }
  check('medición → papelera (clic en Eliminar de la carpeta del trabajo)', !!delM && (await count('measurements')) === 0, delM ? '' : 'no encontré el botón: ' + (await page.textContent('#app')).slice(0, 300));

  // 4) SRT
  await render(async () => { const { renderSRT } = await import('/src/srt.js'); await renderSRT(document.querySelector('#app'), 'j1', () => {}); });
  const delS = await page.$('[data-srt-delete="s1"]'); if (delS) { await delS.click(); await page.waitForTimeout(400); }
  check('protocolo SRT → papelera', !!delS && (await count('srt_protocols')) === 0);

  // 5) Presupuesto y listado de materiales
  await render(async () => { const { renderLabor } = await import('/src/labor.js'); await renderLabor(document.querySelector('#app'), () => {}, { tradeId: 'electricity' }); });
  await page.waitForTimeout(300); await page.click('#tab-quotes'); await page.waitForTimeout(400);
  const delQ = await page.$('[data-del="q1"]'); if (delQ) { await delQ.click(); await page.waitForTimeout(400); }
  check('presupuesto → papelera', !!delQ && (await count('labor_quotes')) === 0);
  await render(async () => { const { renderLabor } = await import('/src/labor.js'); await renderLabor(document.querySelector('#app'), () => {}, { tradeId: 'electricity' }); });
  await page.waitForTimeout(300); await page.click('#tab-material-lists'); await page.waitForTimeout(400);
  const delL = await page.$('[data-delete-list="ml1"]'); if (delL) { await delL.click(); await page.waitForTimeout(400); }
  check('listado de materiales → papelera', !!delL && (await count('material_lists')) === 0);

  // 6) DPMS: primero el dimensionamiento TP–TS, después el cálculo (se lleva el unifilar)
  await render(async () => { const { get } = await import('/src/db.js'); const { renderDPMS } = await import('/src/dpms.js'); await renderDPMS(document.querySelector('#app'), await get('jobs', 'j1'), () => {}); });
  await page.waitForTimeout(500);
  const delV = await page.$('[data-vd-delete="v1"]'); if (delV) { await delV.click(); await page.waitForTimeout(500); }
  const vd = await page.evaluate(async () => (await (await import('/src/db.js')).get('settings', 'voltage-drop:j1'))?.value?.length);
  check('dimensionamiento TP–TS → papelera (la lista queda vacía, el DPMS sigue)', !!delV && vd === 0 && (await count('dpms_calculations')) === 1);
  const delD = await page.$('[data-delete-calculation="d1"]'); if (delD) { await delD.click(); await page.waitForTimeout(500); }
  check('cálculo DPMS → papelera junto con su unifilar', !!delD && (await count('dpms_calculations')) === 0 && (await count('unifilar_configs')) === 0);
  check('en la papelera hay 7 elementos', (await count('trash')) === 7, String(await count('trash')));

  // 7) Cerrar y volver a abrir
  await ctx.close(); ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block' }); await ipcRoute(ctx); page = ctx.pages()[0] || await ctx.newPage(); hook(page);
  await page.goto(url); await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await page.click('[data-module="trash"]'); await page.waitForTimeout(500);
  const text = await page.textContent('#app');
  check('tras cerrar y reabrir siguen los 7 elementos', (await page.$$('[data-trash]')).length === 7);
  check('cada elemento muestra el módulo de origen', /Origen: Instrumentos de medición/.test(text) && /Origen: Mediciones e inspecciones/.test(text) && /Origen: Presupuestos/.test(text) && /Origen: Cálculos eléctricos · Alimentador TP–TS/.test(text));
  check('muestra relaciones (cliente/inmueble/trabajo)', /Relacionado con: Cliente: Laura Garaycochea · Inmueble: Terreno El Hoyo/.test(text) && /Trabajo: TR-2026-0001 · Obra nueva/.test(text));

  // 8) Restaurar todo con clics
  for (let i = 0; i < 10; i++) { const b = await page.$('[data-restore]'); if (!b) break; await b.click(); await page.waitForTimeout(400); }
  check('restaurar todo con clics: papelera vacía', /La papelera está vacía/.test(await page.textContent('#app')));
  const counts = {}; for (const s of ['instruments', 'measurements', 'srt_protocols', 'labor_quotes', 'material_lists', 'dpms_calculations', 'unifilar_configs']) counts[s] = await count(s);
  const vd2 = await page.evaluate(async () => (await (await import('/src/db.js')).get('settings', 'voltage-drop:j1'))?.value?.map(x => x.id));
  check('todos los registros volvieron a su módulo', Object.values(counts).every(n => n === 1) && JSON.stringify(vd2) === '["v1"]', JSON.stringify({ counts, vd2 }));

  // 9) Unifilar desde el generador, eliminar definitivamente y vaciar con confirmación reforzada
  await render(async () => { const { renderUnifilar } = await import('/src/unifilar.js'); await renderUnifilar(document.querySelector('#app'), () => {}); });
  await page.selectOption('#unifilar-source', 'd1'); await page.waitForTimeout(500);
  const delU = await page.$('#unifilar-delete'); if (delU) { await delU.click(); await page.waitForTimeout(500); }
  check('unifilar guardado → papelera desde el generador (DPMS intacto)', !!delU && (await count('unifilar_configs')) === 0 && (await count('dpms_calculations')) === 1);
  check('tras eliminarlo el editor ya no ofrece borrar (no hay datos guardados)', !(await page.$('#unifilar-delete')));
  await page.click('#home-shortcut'); await page.waitForTimeout(200); await page.click('[data-module="trash"]'); await page.waitForTimeout(300);
  await page.click('[data-purge]'); await page.waitForTimeout(400);
  check('eliminar definitivamente', (await count('trash')) === 0 && (await count('unifilar_configs')) === 0);
  await render(async () => { const { renderInstruments } = await import('/src/instruments.js'); await renderInstruments(document.querySelector('#app'), () => {}); });
  await page.click('[data-delete-instrument="i1"]'); await page.waitForTimeout(300);
  await page.click('#home-shortcut'); await page.waitForTimeout(200); await page.click('[data-module="trash"]'); await page.waitForTimeout(300);
  await page.click('#trash-empty'); await page.waitForTimeout(400);
  check('vaciar papelera (escribiendo VACIAR)', (await count('trash')) === 0 && (await count('instruments')) === 0);
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
