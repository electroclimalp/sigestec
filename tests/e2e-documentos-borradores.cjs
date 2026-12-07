// E2E Cambio 108 parte 3: historial sin copias, eliminar documentos, borradores del unifilar. Clics reales, IndexedDB real.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e3-'));
  let ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block' });
  let page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; let lastDialog = '';
  const hook = pg => { pg.on('pageerror', e => errors.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); pg.on('dialog', d => { lastDialog = d.message(); d.type() === 'prompt' ? d.accept('VACIAR') : d.accept(); }); };
  hook(page); ctx.on('page', p => { if (p !== page) p.on('dialog', d => d.dismiss()); });
  await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form'); // v0.6.10: pantalla de acceso (Cambio 111+)
  await page.fill('#setup-form [name=name]', 'Prueba E2E'); await page.click('#setup-form button[type=submit]');
  await page.waitForTimeout(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await page.evaluate(async () => {
    const { put } = await import('/src/db.js'); const { calculateDPMS } = await import('/src/dpms.js');
    const now = new Date().toISOString();
    await put('clients', { id: 'c1', firstName: 'Laura', lastName: 'Garaycochea', name: 'Laura Garaycochea', createdAt: now });
    await put('properties', { id: 'p1', clientId: 'c1', name: 'Terreno El Hoyo' });
    await put('jobs', { id: 'j1', code: 'TR-2026-0001', name: 'Obra nueva', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'pending', createdAt: now });
    const input = { circuits: { iugSimpleBocas: 10, iugDerivedBocas: 0, tugBocas: 8, iueBocas: 0, tueBocas: 0 }, scope: { isDwelling: true, applicationArea: 80, variant: 0, scopeLabel: 'Vivienda' }, voltage: 220, supply: 'single', specialLoads: [] };
    await put('dpms_calculations', { id: 'd1', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input, result: calculateDPMS(input) });
    await put('labor_quotes', { id: 'q1', clientId: 'c1', propertyId: 'p1', jobId: 'j1', title: 'Presupuesto 1', number: '0001', items: [], tradeId: 'electricity', updatedAt: now });
    await put('measurements', { id: 'm1', jobId: 'j1', clientId: 'c1', propertyId: 'p1', title: 'PAT 12,4 Ω', type: 'pat', date: '2026-05-01', status: 'completed', technical: {} });
    // Copias repetidas como las que generaba la v0.5.97 (una por cada apertura)
    const html = d => `<html><head><title>Informe DPMS</title></head><body>DPMS 8561 VA<footer class="sigestec-document-footer">Emitido por SIGESTEC · ${d}</footer></body></html>`;
    for (let i = 1; i <= 6; i++) await put('document_archives', { id: 'old' + i, schemaVersion: 1, documentType: 'dpms-report', title: 'Informe DPMS', emittedAt: `2026-11-0${i}T10:00:00.000Z`, html: html(i + ' nov'), sourceRecordId: 'd1', jobId: 'j1', clientId: 'c1', propertyId: 'p1' });
  });
  const count = s => page.evaluate(async s => (await (await import('/src/db.js')).all(s)).length, s);
  const hub = () => page.evaluate(async () => { const { renderDocumentsHub } = await import('/src/jobs.js'); await renderDocumentsHub(document.querySelector('#app'), () => {}, () => {}); });

  /* ── Historial: abrir y salir ya no crea copias ── */
  await page.evaluate(async () => { const { get } = await import('/src/db.js'); const { renderDPMS } = await import('/src/dpms.js'); await renderDPMS(document.querySelector('#app'), await get('jobs', 'j1'), () => {}); });
  await page.waitForTimeout(400);
  const before = await count('document_archives');
  for (let i = 0; i < 3; i++) { await page.click('#dpms-print-current'); await page.waitForTimeout(700); }
  const afterDpms = await count('document_archives');
  check('imprimir/abrir el informe DPMS 3 veces crea UNA sola copia histórica', afterDpms === before + 1, `${before} → ${afterDpms}`);
  await hub(); await page.waitForTimeout(400);
  const arch = await page.$('[data-document-kind="archive"]');
  await arch.click(); await page.waitForTimeout(700); await arch.click(); await page.waitForTimeout(700);
  check('reabrir una copia histórica no crea otra', (await count('document_archives')) === afterDpms);

  /* ── Quitar copias repetidas ── */
  const ded = await page.$('#document-dedupe:not([hidden])');
  check('aparece «Quitar copias repetidas (5)»', !!ded && /\(5\)/.test(await ded.textContent()), ded ? await ded.textContent() : 'oculto');
  await ded.click(); await page.waitForTimeout(600);
  check('quedan las copias distintas, las repetidas van a la papelera en UNA entrada', (await count('document_archives')) === afterDpms - 5 && (await count('trash')) === 1);
  check('el botón desaparece cuando no hay repetidas', !(await page.$('#document-dedupe:not([hidden])')));

  /* ── Eliminar cualquier documento ── */
  const rows = await page.$$('[data-document-delete]');
  check('cada documento tiene botón Eliminar', rows.length === (await page.$$('#document-list .history-row')).length && rows.length > 0, String(rows.length));
  await page.click('[data-document-delete="quote:q1"]'); await page.waitForTimeout(500);
  check('eliminar presupuesto desde Documentación', (await count('labor_quotes')) === 0);
  await page.check('[data-document-select="measurement:m1"]'); await page.check('[data-document-select="dpms:d1"]');
  check('botón «Eliminar seleccionados (2)»', /\(2\)/.test(await page.textContent('#document-delete-selected')));
  await page.click('#document-delete-selected'); await page.waitForTimeout(700);
  check('eliminar seleccionados: medición y DPMS a la papelera', (await count('measurements')) === 0 && (await count('dpms_calculations')) === 0, lastDialog);
  const archDel = await page.$('[data-document-delete^="archive:"]'); await archDel.click(); await page.waitForTimeout(500);
  check('eliminar una copia histórica', (await count('document_archives')) === afterDpms - 6);
  // restaurar DPMS para la parte de unifilar
  await page.evaluate(async () => { const T = await import('/src/trash.js'); for (const e of await T.listTrash()) if (e.kind === 'dpms') await T.restoreFromTrash(e.id); });

  /* ── Borradores del unifilar ── */
  const openUni = async () => { await page.evaluate(async () => { const { renderUnifilar } = await import('/src/unifilar.js'); await renderUnifilar(document.querySelector('#app'), () => { document.querySelector('#app').innerHTML = '<p id="salio">fuera</p>'; }); }); await page.selectOption('#unifilar-source', 'd1'); await page.waitForTimeout(500); };
  await openUni();
  check('nuevo: estado «Sin guardar», sin botones de eliminar', /Sin guardar/.test(await page.textContent('#unifilar-draft-bar')) && !(await page.$('#unifilar-delete')));
  await page.fill('[data-field="supplyProtection"]', '40'); await page.waitForTimeout(1100);
  check('mientras edito se guarda una copia de respaldo (no el esquema)', (await count('unifilar_configs')) === 0 && await page.evaluate(async () => !!(await (await import('/src/db.js')).get('settings', 'unifilar-autosave:d1'))));
  await openUni(); // simula cierre accidental y reapertura
  check('al reabrir ofrece continuar o descartar los cambios sin guardar', !!(await page.$('#unifilar-recover')));
  await page.click('#unifilar-recover-continue'); await page.waitForTimeout(400);
  check('continuar recupera lo escrito', (await page.inputValue('[data-field="supplyProtection"]')) === '40');
  await page.click('#unifilar-add-circuit'); await page.waitForTimeout(500);
  check('agregar circuito ya no guarda solo', (await count('unifilar_configs')) === 0);
  await page.click('#unifilar-save'); await page.waitForTimeout(500);
  const saved = await page.evaluate(async () => (await (await import('/src/db.js')).get('unifilar_configs', 'd1')));
  check('Guardar y continuar: queda como BORRADOR (incompleto) y sin copia de respaldo', saved?.status === 'draft' && saved.config.supplyProtection === '40' && saved.config.circuits.some(c => c.custom) && !(await page.evaluate(async () => (await (await import('/src/db.js')).get('settings', 'unifilar-autosave:d1')))));
  check('muestra «Borrador» y aparecen Eliminar / Eliminar definitivamente', /Borrador/.test(await page.textContent('#unifilar-draft-bar')) && !!(await page.$('#unifilar-delete')) && !!(await page.$('#unifilar-purge')));
  await openUni();
  check('reabrir un borrador: ofrece Continuar o Descartar borrador', !!(await page.$('#unifilar-draft-open')));
  await page.click('#unifilar-draft-continue');
  await page.fill('[data-field="supplyProtection"]', '63'); await page.waitForTimeout(200);
  await page.click('#unifilar-discard'); await page.waitForTimeout(500);
  check('Salir sin guardar pide confirmación y sale', /Salir sin guardar/.test(lastDialog) && !!(await page.$('#salio')));
  await openUni();
  check('al volver está el último estado guardado (40, no 63) y no ofrece recuperar', (await page.inputValue('[data-field="supplyProtection"]')) === '40' && !(await page.$('#unifilar-recover')));
  // cerrar y abrir el navegador con el borrador guardado
  await ctx.close(); ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block' }); page = ctx.pages()[0] || await ctx.newPage(); hook(page);
  await page.goto(url); await page.waitForTimeout(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await openUni();
  check('tras cerrar el navegador el borrador sigue (40 y su circuito adicional)', (await page.inputValue('[data-field="supplyProtection"]')) === '40' && /Circuito adicional/.test(await page.content()));
  check('el selector marca el cálculo como «Borrador»', /Borrador/.test(await page.textContent('#unifilar-source')));
  await page.click('#unifilar-draft-discard'); await page.waitForTimeout(600);
  check('Descartar borrador lo manda a la papelera', (await count('unifilar_configs')) === 0 && await page.evaluate(async () => (await (await import('/src/trash.js')).listTrash()).some(e => e.kind === 'unifilar')));
  await page.fill('[data-field="supplyProtection"]', '32'); await page.click('#unifilar-save'); await page.waitForTimeout(500);
  await page.click('#unifilar-purge'); await page.waitForTimeout(600);
  const trashUni = await page.evaluate(async () => (await (await import('/src/trash.js')).listTrash()).filter(e => e.kind === 'unifilar').length);
  check('Eliminar definitivamente: no queda ni en el esquema ni en la papelera (la vieja sigue)', (await count('unifilar_configs')) === 0 && trashUni === 1 && (await count('dpms_calculations')) === 1);
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
