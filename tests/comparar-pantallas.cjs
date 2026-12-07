// Recorre pantallas de presupuestos, materiales, trabajos, mediciones y documentación y guarda el HTML de cada paso
// y de cada documento de impresión. Sirve para comparar dos versiones (deben dar idéntico).
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2], outFile = process.argv[3];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-snap-'));
  const ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; const out = [];
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', d => d.accept(d.type() === 'prompt' ? '' : undefined));
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
  await page.addInitScript(() => { let s = 42; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    window.__prints = []; window.open = () => { const doc = { _h: '', open() { this._h = ''; }, write(h) { this._h += h; }, close() { window.__prints.push(this._h); }, querySelector() { return null; }, title: '' }; return { document: doc, focus() {}, print() {}, close() {}, addEventListener() {} }; }; });
  await page.goto(url);
  await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest');
  await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await page.evaluate(async () => { const { put } = await import('/src/db.js'); const now = '2026-12-01T10:00:00.000Z';
    await put('clients', { id: 'c1', firstName: 'Laura', lastName: 'Garay', document: '20-1', createdAt: now });
    await put('clients', { id: 'c2', type: 'company', legalName: 'Frío Sur SRL', createdAt: now });
    await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa Lago Puelo', address: 'Ruta 16', createdAt: now });
    await put('jobs', { id: 'j1', code: 'TR-2026-0001', name: 'Obra nueva', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'in_progress', createdAt: now });
    await put('jobs', { id: 'j2', code: 'TR-2026-0002', name: 'Split 3000', clientId: 'c2', specialty: 'refrigeration', status: 'pending', createdAt: now });
    const T = { pat: { earthResistance: '12', patCriterion: 'AEA 90364-7-770/2026', soilResistivity: '100' }, rcd: { rcdType: 'A', ratedCurrent: '40', sensitivity: '30', rcdTests: [{ wave: 'CA sinusoidal', polarity: 'Alterna', testMultiplier: '1×', testMode: '1 × IΔn', time0: '25', time180: '27', evaluation: 'Conforme' }] }, insulation: { nominalVoltage: '230', testVoltage: '500', insulationResistance: '200' }, continuity: { continuityResistance: '0.3' }, voltage: { voltageLN: '228' }, visual: {}, polarity: {}, other: { method: 'X' } };
    let i = 0; for (const [type, technical] of Object.entries(T)) { i++; await put('measurements', { id: 'm' + i, type, title: 'Med ' + type, jobId: 'j1', clientId: 'c1', propertyId: 'p1', status: i % 3 ? 'completed' : 'observed', date: '2026-12-0' + i, technical, result: 'ok', notes: 'nota ' + i, createdAt: now, updatedAt: now }); }
    await put('labor_quotes', { id: 'q1', number: '0001/2026', clientId: 'c1', propertyId: 'p1', jobId: 'j1', title: 'Presupuesto 1', tradeId: 'electricity', regionId: 'region-chubut', date: '2026-12-01', items: [{ id: 'mo-5', name: 'Boca completa', category: 'Instalaciones y bocas', unit: 'boca', quantity: 10, unitPrice: 112590 }, { type: 'material', name: 'Cable 2,5', unit: 'metro', quantity: 100, unitPrice: 900 }], discountMode: 'percent', discountValue: 5, taxRate: 21, notes: 'Validez 15 días', createdAt: now, updatedAt: now });
    await put('material_lists', { id: 'ml1', title: 'Materiales obra', clientId: 'c1', propertyId: 'p1', jobId: 'j1', tradeId: 'electricity', items: [{ materialId: 'x', name: 'Cable unipolar 2,5', category: 'Conductores y cables', unit: 'metro', quantity: 3, color: 'Marrón' }], notes: 'n', createdAt: now, updatedAt: now });
    await put('labor_custom_items', { id: 'ci1', name: 'Carga de gas R410', category: 'Servicios', unit: 'servicio', basePrice: 50000, custom: true, tradeId: 'refrigeration', createdAt: now });
  });
  const app = '#app';
  const snap = async name => { await page.waitForTimeout(350); const html = await page.evaluate(() => document.body.innerHTML.replace(/\s+/g, ' ')); const prints = await page.evaluate(() => window.__prints.splice(0)); out.push({ name, html, prints }); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { out.push({ name, error: String(e).split('\n')[0] }); return; } await snap(name); };
  const ev = (mod, fn, ...args) => page.evaluate(async ([m, f, a]) => { const x = await import(m); await x[f](document.querySelector('#app'), ...a.map(v => v === '__noop' ? () => {} : v)); }, [mod, fn, args]);
  const click = sel => page.click(sel, { timeout: 4000 });
  // Presupuestos y materiales
  await step('labor electricidad', () => ev('/src/labor.js', 'renderLabor', '__noop', { tradeId: 'electricity' }));
  await step('labor region chubut', () => page.selectOption('#labor-region', 'region-chubut'));
  await step('labor buscar', () => page.fill('#labor-search', 'tablero'));
  await step('labor agregar item', () => click('[data-add]'));
  await step('labor imprimir', () => click('#print-quote'));
  await step('labor tab presupuestos', () => click('#tab-quotes'));
  await step('labor biblioteca', async () => { await ev('/src/labor.js', 'renderLabor', '__noop', { tradeId: 'electricity' }); await click('#tab-materials'); await page.waitForSelector('#mat-search', { timeout: 15000 }); });
  await step('biblioteca buscar', () => page.fill('#mat-search', 'diferencial'));
  await step('biblioteca agregar', () => click('[data-mat-add]'));
  await step('listados', async () => { await ev('/src/labor.js', 'renderLabor', '__noop', { tradeId: 'electricity' }); await click('#tab-material-lists'); });
  await step('listado abrir', () => click('[data-open-list="ml1"]'));
  await step('listado buscar', () => page.fill('#ml-search', 'jabalina'));
  await step('listado pdf', () => click('#ml-pdf'));
  await step('labor quoteId', () => ev('/src/labor.js', 'renderLabor', '__noop', { tradeId: 'electricity', quoteId: 'q1' }));
  await step('labor quoteId imprimir', () => click('#print-quote'));
  await step('labor materialListId', () => ev('/src/labor.js', 'renderLabor', '__noop', { tradeId: 'electricity', materialListId: 'ml1' }));
  await step('labor refrigeracion', () => ev('/src/labor.js', 'renderLabor', '__noop', { tradeId: 'refrigeration' }));
  // Trabajos
  await step('trabajos', () => ev('/src/jobs.js', 'renderJobs', '__noop'));
  await step('trabajo nuevo', () => click('#new-job'));
  await step('trabajo ficha', () => ev('/src/jobs.js', 'openJob', 'j1', '__noop'));
  await step('trabajo mediciones', () => click('#open-job-measurements'));
  await step('trabajo editar', async () => { await ev('/src/jobs.js', 'openJob', 'j1', '__noop'); await click('#edit-job'); });
  // Mediciones
  await step('mediciones hub', () => ev('/src/jobs.js', 'renderMeasurementsHub', '__noop', '__noop'));
  for (let i = 1; i <= 8; i++) { await step('medicion ficha m' + i, async () => { await ev('/src/jobs.js', 'openJob', 'j1', '__noop'); await click('#open-job-measurements'); await click(`[data-view-measurement="m${i}"]`); }); await step('medicion imprimir m' + i, () => click('#print-record')); await step('medicion editar m' + i, () => click('#edit-record')); }
  for (const t of ['pat', 'rcd', 'insulation', 'continuity', 'voltage', 'visual']) { await step('medicion nueva ' + t, async () => { await page.evaluate(() => document.querySelectorAll('.modal-backdrop,.modal-overlay').forEach(n => n.remove())); await ev('/src/jobs.js', 'renderMeasurementsHub', '__noop', '__noop'); await click(`[data-new-type="${t}"]`); }); await step('medicion nueva form ' + t, () => click('#continue-measurement-context')); }
  await step('mediciones pdf', async () => { await page.evaluate(() => document.querySelectorAll('.modal-backdrop,.modal-overlay').forEach(n => n.remove())); await ev('/src/jobs.js', 'renderMeasurementsHub', '__noop', '__noop'); await click('#select-all-measurements'); await click('#export-selected-measurements'); });
  // Documentación
  await step('documentos', () => ev('/src/jobs.js', 'renderDocumentsHub', '__noop', '__noop'));
  await step('documentos tipo medicion', () => page.selectOption('#document-type', 'measurement'));
  await step('documentos exportar', async () => { await page.selectOption('#document-type', 'all').catch(() => {}); await click('#document-select-visible'); await click('#document-export-selected'); });
  await step('exportar expediente', () => page.evaluate(async () => { const { exportRelatedDocuments } = await import('/src/jobs.js'); await exportRelatedDocuments({ jobId: 'j1' }); }));
  out.push({ name: 'errores de consola', errors });
  fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
  console.log('pasos', out.length, 'con error', out.filter(o => o.error).map(o => o.name + ': ' + o.error).join(' | '), 'consola', errors.length);
  await ctx.close(); srv.close();
});
