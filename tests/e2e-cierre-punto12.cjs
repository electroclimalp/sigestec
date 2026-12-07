// E2E Cambio 108 cierre (v0.6.1): puntos del 12 que antes se cubrían solo con pruebas unitarias, ahora con clics reales.
// Papelera: eliminar trabajo (expediente) con su DPMS y medición y restaurarlo; cliente con registros (bloqueado) y sin registros
// (va y vuelve); cerrar y abrir con elementos en la papelera. Unifilar: instalación trifásica generada desde el editor.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-p12-'));
  let ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  let page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; let lastDialog = '';
  const hook = pg => { pg.on('pageerror', e => errors.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); pg.on('dialog', d => { lastDialog = d.message(); d.accept(); }); };
  hook(page);
  await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form'); // v0.6.10: pantalla de acceso (Cambio 111+)
  await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]');
  await page.waitForTimeout(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await page.evaluate(async () => {
    const { put } = await import('/src/db.js'); const { calculateDPMS } = await import('/src/dpms.js'); const now = new Date().toISOString();
    await put('clients', { id: 'c1', firstName: 'Laura', lastName: 'Garaycochea', createdAt: now });
    await put('clients', { id: 'c2', firstName: 'Sin', lastName: 'Registros', createdAt: now });
    await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa Lago Puelo' });
    await put('jobs', { id: 'j1', code: 'TR-2026-0001', name: 'Obra nueva', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'pending', createdAt: now });
    const input = { circuits: { iugSimpleBocas: 20, iugDerivedBocas: 0, tugBocas: 20, iueBocas: 0, tueBocas: 2 }, scope: { isDwelling: true, applicationArea: 120, variant: 0, scopeLabel: 'Vivienda' }, voltage: 220, supply: 'single', specialLoads: [] };
    await put('dpms_calculations', { id: 'd1', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input, result: calculateDPMS(input) });
    const i3 = { ...input, voltage: 380, supply: 'three' };
    await put('dpms_calculations', { id: 'd3', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input: i3, result: calculateDPMS(i3) });
    await put('measurements', { id: 'm1', jobId: 'j1', clientId: 'c1', propertyId: 'p1', type: 'pat', title: 'PAT', status: 'final', date: '2026-12-01', technical: { earthResistance: '12' }, createdAt: now });
  });
  const snapshot = () => page.evaluate(async () => { const { all } = await import('/src/db.js'); const out = {}; for (const s of ['clients', 'properties', 'jobs', 'dpms_calculations', 'measurements', 'trash']) out[s] = (await all(s)).map(x => x.id).sort().join(','); return out; });
  const before = await snapshot();

  /* ── Unifilar trifásico generado desde el editor ── */
  await page.evaluate(async () => { const { renderUnifilar } = await import('/src/unifilar.js'); await renderUnifilar(document.querySelector('#app'), () => {}); });
  await page.selectOption('#unifilar-source', 'd3'); await page.waitForTimeout(500);
  await page.click('#unifilar-propose'); await page.waitForTimeout(400);
  await page.fill('[data-field="supplyProtection"]', '32'); await page.fill('[data-field="feederSection"]', '6'); await page.fill('[data-field="feederLength"]', '20'); await page.selectOption('[data-field="feederInstallation"]', 'Aéreo');
  await page.fill('[data-field="earthConductor"]', '4'); await page.selectOption('[data-field="earthElectrodeType"]', 'Jabalina'); await page.fill('[data-field="earthElectrodeLength"]', '1.5'); await page.fill('[data-field="earthElectrodeCount"]', '1');
  for (const el of await page.$$('[data-rcd] [data-rfield="rating"]')) await el.fill('40');
  await page.waitForTimeout(300);
  check('trifásico: validación aprobada desde el editor', /Validación aprobada/.test(await page.textContent('#unifilar-validation')), (await page.textContent('#unifilar-validation')).slice(0, 300));
  await page.click('#unifilar-save'); await page.waitForTimeout(400); await page.click('#unifilar-generate'); await page.waitForTimeout(700);
  const svg3 = await page.evaluate(async () => { const img = document.querySelector('#unifilar-output img'); return img ? await (await fetch(img.src)).text() : ''; });
  check('trifásico: el esquema se genera y muestra 380 V y fases', svg3.length > 1000 && /380/.test(svg3) && /(L1|L2|L3|Trifásic|3F|3 ×)/.test(svg3), svg3.slice(0, 200));

  /* ── Cliente con registros: bloqueado ── */
  await page.evaluate(async () => { const { renderClients } = await import('/src/clients.js'); await renderClients(document.querySelector('#app'), () => {}); });
  await page.click('[data-id="c1"]'); await page.waitForSelector('#delete-client'); lastDialog = ''; await page.click('#delete-client'); await page.waitForTimeout(400);
  const afterBlocked = await snapshot();
  check('cliente con registros asociados: no se elimina, avisa por qué y no cambia nada', lastDialog.length > 0 && !/papelera y podés restaurarlo/.test(lastDialog) && JSON.stringify(afterBlocked) === JSON.stringify(before), lastDialog);
  /* ── Trabajo (expediente) con DPMS y medición → papelera ── */
  await page.evaluate(async () => { const { renderJobs } = await import('/src/jobs.js'); await renderJobs(document.querySelector('#app'), () => {}); });
  await page.waitForSelector('[data-delete-job="j1"]'); await page.click('[data-delete-job="j1"]'); await page.waitForTimeout(600);
  const gone = await snapshot();
  check('eliminar trabajo: se va con sus DPMS y su medición; cliente e inmueble quedan', gone.jobs === '' && gone.dpms_calculations === '' && gone.measurements === '' && gone.clients === before.clients && gone.properties === before.properties, JSON.stringify(gone));
  /* ── Cliente sin registros → papelera ── */
  await page.evaluate(async () => { const { renderClients } = await import('/src/clients.js'); await renderClients(document.querySelector('#app'), () => {}); });
  await page.click('[data-id="c2"]'); await page.waitForSelector('#delete-client'); await page.click('#delete-client'); await page.waitForTimeout(500);
  check('cliente sin registros: va a la papelera', !(await snapshot()).clients.includes('c2'));
  /* ── Cerrar y abrir con elementos en la papelera ── */
  await ctx.close(); ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block' }); page = ctx.pages()[0] || await ctx.newPage(); hook(page);
  await page.goto(url); await page.waitForTimeout(900); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await page.evaluate(async () => { const { renderTrash } = await import('/src/trash-ui.js'); await renderTrash(document.querySelector('#app'), () => {}); });
  const entries = await page.$$('[data-trash]');
  check('tras cerrar y abrir SIGESTEC la papelera conserva el trabajo y el cliente', entries.length === 2, String(entries.length));
  /* ── Restaurar todo con clics ── */
  for (let i = 0; i < 5 && (await page.$$('[data-restore]')).length; i++) { await page.click('[data-restore]'); await page.waitForTimeout(500); }
  const after = await snapshot();
  check('restaurar: vuelven el trabajo, sus DPMS, su medición y el cliente; la papelera queda vacía', after.jobs === before.jobs && after.dpms_calculations === before.dpms_calculations && after.measurements === before.measurements && after.clients === before.clients && after.trash === '', JSON.stringify(after));
  const uni = await page.evaluate(async () => (await (await import('/src/db.js')).get('unifilar_configs', 'd3')));
  check('el unifilar trifásico guardado vuelve intacto con su DPMS', !!uni && uni.config?.rcds?.length > 0);
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
