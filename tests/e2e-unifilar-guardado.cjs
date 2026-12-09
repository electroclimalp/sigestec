// E2E Cambio 124 (v0.6.18): el unifilar generado queda guardado y se muestra al reabrirlo; el tipo de electrodo
// de PAT elegido no se pierde aunque la medición PAT lo tenga escrito como texto libre.
// Uso: node tests/e2e-unifilar-guardado.cjs <carpeta raíz de SIGESTEC>
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-uni-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', d => d.accept());
  try {
    await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form');
    await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(800);
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
    await page.evaluate(async () => {
      const { put } = await import('/src/db.js'); const { calculateDPMS } = await import('/src/dpms.js');
      const now = new Date().toISOString();
      await put('clients', { id: 'c1', firstName: 'Laura', lastName: 'G', createdAt: now });
      await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa Lago Puelo' });
      await put('jobs', { id: 'j1', code: 'TR-2026-0001', name: 'Obra nueva', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'pending', createdAt: now });
      const input = { circuits: { iugSimpleBocas: 10, iugDerivedBocas: 0, tugBocas: 10, iueBocas: 0, tueBocas: 0 }, scope: { isDwelling: true, applicationArea: 80, variant: 0, scopeLabel: 'Vivienda' }, voltage: 220, supply: 'single', specialLoads: [] };
      await put('dpms_calculations', { id: 'd1', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input, result: calculateDPMS(input) });
      // Medición PAT con el tipo de electrodo escrito a mano (texto libre).
      await put('measurements', { id: 'm1', jobId: 'j1', type: 'pat', status: 'final', date: '2026-12-01', technical: { earthResistance: '12', electrodeType: 'jabalina 1,5 m', electrodeCount: '1', electrodeLength: '1.5' } });
    });
    const openUni = async () => { await page.evaluate(async () => { const { renderUnifilar } = await import('/src/unifilar.js'); await renderUnifilar(document.querySelector('#app'), () => {}); }); await page.selectOption('#unifilar-source', 'd1'); await page.waitForTimeout(600); };
    await openUni();
    check('la medición PAT con texto libre «jabalina 1,5 m» aparece elegida como Jabalina', (await page.inputValue('[data-field="earthElectrodeType"]')) === 'Jabalina');
    check('sin unifilar guardado no se muestra ningún esquema', !(await page.$('#unifilar-output img')));
    await page.selectOption('[data-field="earthElectrodeType"]', 'Anillo');
    await page.click('#unifilar-propose'); await page.waitForTimeout(600);
    await page.evaluate(() => { for (const k of ['supplyProtection','feederSection','feederLength','feederMaterial','feederInstallation','earthSystem','earthConductor','earthElectrodeLength','earthElectrodeCount']) { const el = document.querySelector('[data-field="' + k + '"]'); if (!el || el.value) continue; if (el.tagName === 'SELECT') el.selectedIndex = [...el.options].findIndex(o => o.value); else el.value = k === 'feederLength' ? '15' : '4'; el.dispatchEvent(new Event('input', { bubbles: true })); } });
    await page.waitForTimeout(300);
    if (await page.$eval('#unifilar-generate', b => b.disabled)) console.log('validación:', (await page.textContent('#unifilar-validation')).slice(0, 500));
    await page.click('#unifilar-generate'); await page.waitForTimeout(1000);
    const rec = await page.evaluate(async () => (await import('/src/db.js')).get('unifilar_configs', 'd1'));
    check('«Generar» guarda el unifilar (con el modelo y la fecha de generación)', !!rec?.model && !!rec?.generatedAt && rec.config.earthElectrodeType === 'Anillo', JSON.stringify({ g: rec?.generatedAt, t: rec?.config?.earthElectrodeType }));
    check('«Generar» muestra el esquema con el aviso de que quedó guardado', !!(await page.$('#unifilar-output img')) && /Guardado el/.test(await page.textContent('#unifilar-output')));
    const svg1 = await page.evaluate(async () => { const r = await (await import('/src/db.js')).get('unifilar_configs', 'd1'); const { generateUnifilar } = await import('/src/unifilar-engine.js'); return generateUnifilar(r.model, { watermark: true }).svg.length; });
    // Cambio 127: «Compartir» el unifilar (equipo sin menú de compartir: descarga el PDF).
    const [udl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#unifilar-share')]);
    const updf = path.join(os.tmpdir(), udl.suggestedFilename()); await udl.saveAs(updf);
    check('Cambio 127 · «Compartir» en el unifilar arma un PDF con el esquema (sin cambiar el dibujo)', /^Unifilar-TR-2026-0001-.*\.pdf$/.test(udl.suggestedFilename()) && fs.statSync(updf).size > 20000 && !(await page.$eval('#unifilar-share-panel', n => n.hidden)), `${udl.suggestedFilename()} ${fs.statSync(updf).size}`);
    console.log('PDF unifilar:', updf);
    // Salir y volver a entrar.
    await page.evaluate(async () => { const { renderUnifilar } = await import('/src/unifilar.js'); await renderUnifilar(document.querySelector('#app'), () => {}); });
    await page.selectOption('#unifilar-source', 'd1'); await page.waitForTimeout(800);
    check('al reabrir, el esquema guardado se muestra solo (sin volver a generar)', !!(await page.$('#unifilar-output img')) && /Último esquema guardado/.test(await page.textContent('#unifilar-output')));
    check('al reabrir, el tipo de electrodo elegido (Anillo) sigue guardado aunque la medición diga jabalina', (await page.inputValue('[data-field="earthElectrodeType"]')) === 'Anillo');
    check('el esquema guardado se puede volver a dibujar con el motor', svg1 > 1000);
    // Guardar sin generar conserva la fecha de generación si no cambió nada.
    await page.click('#unifilar-save'); await page.waitForTimeout(800);
    const rec2 = await page.evaluate(async () => (await import('/src/db.js')).get('unifilar_configs', 'd1'));
    check('guardar sin cambios conserva la fecha de generación', rec2.generatedAt === rec.generatedAt);
    check('sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  } catch (e) { check('la prueba terminó sin excepciones', false, e.stack || String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`E2E ${ok}/${results.length}`); process.exit(ok === results.length ? 0 : 1);
});
