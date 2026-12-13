// E2E Cambio 109 (v0.6.2): copia de respaldo automática en mediciones, SRT, presupuestos y listados, con clics reales.
// Para cada módulo: escribir → «cierre accidental» (recargar la página sin guardar) → reabrir → Continuar recupera lo escrito →
// Guardar borra la copia. También: Descartar vuelve al último estado guardado y «Salir sin guardar» pide confirmación.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-auto-'));
  let ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  // Cambio 170: la consulta del IPC al INDEC se responde acá (en la máquina de pruebas no hay salida a internet).
  const ipcRoute = c => c.route(/apis\.datos\.gob\.ar/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"data":[["2026-10-01",12785.9321]]}' }));
  await ipcRoute(ctx);
  let page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; let dialogs = [];
  const hook = pg => { pg.on('pageerror', e => errors.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); pg.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); };
  hook(page);
  await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form'); // v0.6.10: pantalla de acceso (Cambio 111+)
  await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]');
  await page.waitForTimeout(800);
  const clean = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await clean();
  await page.evaluate(async () => {
    const { put } = await import('/src/db.js'); const now = new Date().toISOString();
    await put('clients', { id: 'c1', firstName: 'Laura', lastName: 'Garaycochea', createdAt: now });
    await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa Lago Puelo' });
    await put('jobs', { id: 'j1', code: 'TR-2026-0001', name: 'Obra nueva', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'pending', createdAt: now });
  });
  const keys = prefix => page.evaluate(async p => (await (await import('/src/db.js')).all('settings')).filter(s => s.key.startsWith(p)).map(s => s.key), prefix);
  const crash = async () => { await page.waitForTimeout(1000); await page.reload(); await page.waitForTimeout(900); await clean(); }; // cierre accidental: se recarga sin guardar
  const db = (store, id) => page.evaluate(async ([s, i]) => (await (await import('/src/db.js')).get(s, i)), [store, id]);
  const allOf = store => page.evaluate(async s => (await (await import('/src/db.js')).all(s)), store);

  /* ── Mediciones ── */
  const newMeasurement = async type => { await page.evaluate(async () => { const { renderMeasurementsHub } = await import('/src/jobs.js'); await renderMeasurementsHub(document.querySelector('#app')); }); await page.click(`[data-new-type="${type}"]`); await page.waitForSelector('#measurement-property-choice'); await page.selectOption('#measurement-property-choice', 'p1'); await page.selectOption('#measurement-job-choice', 'j1'); await page.click('#continue-measurement-context'); await page.waitForSelector('#measurement-form'); await page.waitForTimeout(300); };
  await newMeasurement('pat');
  check('medición nueva: sin barra de recuperación', !(await page.$('[data-autosave-bar]')));
  await page.fill('[data-tech="earthResistance"]', '15'); await page.fill('[name="title"]', 'PAT tablero principal');
  await crash();
  check('medición: mientras escribo se guarda una copia de respaldo (no el registro)', (await keys('form-autosave:measurement:')).length === 1 && (await allOf('measurements')).length === 0);
  await newMeasurement('pat');
  check('medición: al reabrir ofrece continuar o descartar', !!(await page.$('[data-autosave-bar]')));
  await page.click('[data-autosave="continue"]'); await page.waitForTimeout(200);
  check('medición: Continuar recupera lo escrito', (await page.inputValue('[data-tech="earthResistance"]')) === '15' && (await page.inputValue('[name="title"]')) === 'PAT tablero principal');
  await page.click('#measurement-form button[type=submit]'); await page.waitForTimeout(700);
  const savedM = (await allOf('measurements'))[0];
  check('medición: Guardar guarda el registro y borra la copia', savedM?.technical?.earthResistance === '15' && (await keys('form-autosave:measurement:')).length === 0);
  // Editar un registro guardado: cambio, cierre accidental, Descartar → vuelve lo guardado
  const editSaved = async () => { await page.evaluate(async () => { const { openJob } = await import('/src/jobs.js'); await openJob(document.querySelector('#app'), 'j1', () => {}); }); await page.click('#open-job-measurements'); await page.click('[data-edit-measurement]'); await page.waitForSelector('#measurement-form'); await page.waitForTimeout(300); };
  await editSaved(); await page.fill('[data-tech="earthResistance"]', '20'); await crash(); await editSaved();
  check('medición guardada: la copia ofrece los cambios (20) sin tocar el registro (15)', !!(await page.$('[data-autosave-bar]')) && (await page.inputValue('[data-tech="earthResistance"]')) === '15' && (await db('measurements', savedM.id)).technical.earthResistance === '15');
  await page.click('[data-autosave="discard"]'); await page.waitForTimeout(300);
  check('medición: Descartar deja el último estado guardado y borra la copia', (await page.inputValue('[data-tech="earthResistance"]')) === '15' && (await keys('form-autosave:measurement:')).length === 0);
  await page.fill('[data-tech="earthResistance"]', '33'); dialogs = []; await page.click('#cancel-measurement'); await page.waitForTimeout(300);
  check('medición: Salir sin guardar pide confirmación, no guarda y no deja copia', dialogs.some(d => /Salir sin guardar/.test(d)) && (await db('measurements', savedM.id)).technical.earthResistance === '15' && (await keys('form-autosave:measurement:')).length === 0 && !(await page.$('#measurement-form')));
  // Diferencial: la matriz de ensayos también se recupera
  await newMeasurement('rcd'); await page.selectOption('[data-tech="rcdType"]', 'A'); await page.waitForTimeout(150);
  await page.fill('[data-rcd-row]:nth-child(2) [data-rcd-test="time0"]', '27'); await page.click('#add-rcd-test'); const nRows = (await page.$$('[data-rcd-row]')).length;
  await crash(); await newMeasurement('rcd'); await page.click('[data-autosave="continue"]'); await page.waitForTimeout(200);
  check('diferencial: se recuperan el tipo, las filas agregadas y los tiempos cargados', (await page.inputValue('[data-tech="rcdType"]')) === 'A' && (await page.$$('[data-rcd-row]')).length === nRows && (await page.inputValue('[data-rcd-row]:nth-child(2) [data-rcd-test="time0"]')) === '27');
  await page.click('#cancel-measurement'); await page.waitForTimeout(300);

  /* ── Protocolo SRT ── */
  const openSRT = async () => { await page.evaluate(async () => { const { renderSRT } = await import('/src/srt.js'); await renderSRT(document.querySelector('#app'), 'j1', () => {}); }); };
  await openSRT(); await page.click('#srt-new'); await page.waitForSelector('#srt-form'); await page.waitForTimeout(300);
  await page.fill('[name="company"]', 'Aserradero El Bolsón'); await page.click('#srt-add-row'); await page.fill('.srt-measurement-row:nth-child(2) [data-key="number"]', '2');
  await crash(); await openSRT(); await page.click('#srt-new'); await page.waitForSelector('#srt-form'); await page.waitForTimeout(300);
  check('SRT: al reabrir ofrece recuperar y avisa que los adjuntos no entran en la copia', !!(await page.$('[data-autosave-bar]')) && /no incluye los archivos adjuntos/.test(await page.textContent('#srt-form')));
  await page.click('[data-autosave="continue"]'); await page.waitForTimeout(200);
  check('SRT: Continuar recupera los datos y los puntos de medición', (await page.inputValue('[name="company"]')) === 'Aserradero El Bolsón' && (await page.$$('.srt-measurement-row')).length === 2 && (await page.inputValue('.srt-measurement-row:nth-child(2) [data-key="number"]')) === '2');
  await page.click('#srt-form button[type=submit]'); await page.waitForTimeout(600);
  check('SRT: Guardar guarda el protocolo y borra la copia', (await allOf('srt_protocols')).length === 1 && (await keys('form-autosave:srt:')).length === 0);

  /* ── Presupuesto ── */
  const openLabor = async (opts = {}) => { await page.evaluate(async o => { const { renderLabor } = await import('/src/labor.js'); await renderLabor(document.querySelector('#app'), () => {}, o); }, opts); await page.waitForTimeout(500); };
  await openLabor();
  check('presupuesto nuevo: sin barra de recuperación', !(await page.$('[data-autosave-bar]')));
  await page.click('[data-add]:not([data-add="mo-5"])'); await page.waitForTimeout(400);
  await page.fill('#quote-meta [name="title"]', 'Tablero seccional nuevo'); await page.dispatchEvent('#quote-meta [name="title"]', 'input');
  await crash(); await openLabor();
  check('presupuesto: al volver ofrece recuperar el que estaba en edición', !!(await page.$('.labor-quote-panel [data-autosave-bar]')) && (await keys('form-autosave:quote:')).length === 1 && (await allOf('labor_quotes')).length === 0);
  await page.click('[data-autosave="continue"]'); await page.waitForTimeout(400);
  check('presupuesto: Continuar recupera el concepto y la descripción', (await page.$$('[data-remove]')).length === 1 && (await page.inputValue('#quote-meta [name="title"]')) === 'Tablero seccional nuevo');
  await page.click('#save-quote'); await page.waitForTimeout(700);
  const q = (await allOf('labor_quotes'))[0];
  check('presupuesto: Guardar lo guarda y borra la copia', q?.title === 'Tablero seccional nuevo' && (await keys('form-autosave:quote:')).length === 0);
  await page.fill('#quote-meta [name="title"]', 'Cambio sin guardar'); await page.dispatchEvent('#quote-meta [name="title"]', 'input'); await page.waitForTimeout(900);
  dialogs = []; await page.click('#new-quote'); await page.waitForTimeout(400);
  check('presupuesto: «Nuevo presupuesto» con cambios sin guardar pide confirmación y no toca lo guardado', dialogs.some(d => /cambios sin guardar/.test(d)) && (await db('labor_quotes', q.id)).title === 'Tablero seccional nuevo' && (await keys('form-autosave:quote:')).length === 0);

  /* ── Listado de materiales ── */
  await page.click('#tab-material-lists'); await page.waitForSelector('#new-material-list'); await page.click('#new-material-list'); await page.waitForSelector('#ml-title');
  await page.fill('#ml-title', 'Materiales TS cocina'); await page.click('.material-custom-details summary'); await page.fill('#ml-custom-name', 'Riel DIN 35 mm'); await page.click('#ml-add-custom'); await page.waitForTimeout(300);
  await crash(); await openLabor(); await page.click('#tab-material-lists'); await page.click('#new-material-list'); await page.waitForSelector('#ml-title'); await page.waitForTimeout(300);
  check('listado: al reabrir ofrece recuperar', !!(await page.$('[data-autosave-bar]')) && (await allOf('material_lists')).length === 0);
  await page.click('[data-autosave="continue"]'); await page.waitForTimeout(300);
  check('listado: Continuar recupera el nombre y los renglones', (await page.inputValue('#ml-title')) === 'Materiales TS cocina' && (await page.$$('[data-ml-remove]')).length === 1);
  await page.click('#ml-save'); await page.waitForTimeout(600);
  const ml = (await allOf('material_lists'))[0];
  check('listado: Guardar lo guarda y borra la copia', ml?.title === 'Materiales TS cocina' && ml.items.length === 1 && (await keys('form-autosave:material-list:')).length === 0);
  // Cambio 141: guardar ya no saca del listado; se vuelve a «Mis listados» con Atrás.
  await page.click("[data-nav-back]"); await page.waitForSelector("[data-open-list]");
  await page.click(`[data-open-list="${ml.id}"]`); await page.waitForSelector('#ml-title'); await page.fill('#ml-title', 'Otro nombre'); await page.waitForTimeout(900);
  dialogs = []; await page.evaluate(() => document.querySelector('#back-lists').click()); await page.waitForTimeout(400); // el botón está oculto por la navegación general; se prueba su acción
  check('listado: volver con cambios pide confirmación (salir sin guardar) y no toca lo guardado', dialogs.some(d => /Salir sin guardar/.test(d)) && (await db('material_lists', ml.id)).title === 'Materiales TS cocina' && (await keys('form-autosave:material-list:')).length === 0, JSON.stringify({ dialogs, t: (await db('material_lists', ml.id)).title, k: await keys('form-autosave:material-list:') }));

  /* ── Compatibilidad ── */
  const ver = await page.evaluate(() => new Promise(r => { const q = indexedDB.open('gestion-tecnica'); q.onsuccess = () => { const v = q.result.version; q.result.close(); r(v); }; q.onerror = () => r(-1); }));
  check('IndexedDB en la versión 19 (Cambio 176 agrega el historial de la calculadora; el autoguardado no migra nada)', ver === 19, String(ver));
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
