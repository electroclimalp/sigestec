// E2E Cambio 108 cierre (v0.6.1): revisión orientativa según AEA 90364 en el unifilar y en las mediciones, con clics reales.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2]; const shots = process.argv[3] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-aea-'));
  const ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', d => d.accept());
  await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form'); // v0.6.10: pantalla de acceso (Cambio 111+)
  await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]');
  await page.waitForTimeout(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await page.evaluate(async () => {
    const { put } = await import('/src/db.js'); const { calculateDPMS } = await import('/src/dpms.js'); const now = new Date().toISOString();
    await put('clients', { id: 'c1', firstName: 'Laura', lastName: 'Garaycochea', createdAt: now });
    await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa Lago Puelo' });
    await put('jobs', { id: 'j1', code: 'TR-2026-0001', name: 'Obra nueva', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'pending', createdAt: now });
    const input = { circuits: { iugSimpleBocas: 20, iugDerivedBocas: 0, tugBocas: 20, iueBocas: 0, tueBocas: 2 }, scope: { isDwelling: true, applicationArea: 120, variant: 0, scopeLabel: 'Vivienda' }, voltage: 220, supply: 'single', specialLoads: [] };
    await put('dpms_calculations', { id: 'd1', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input, result: calculateDPMS(input) });
  });
  /* ── Unifilar ── */
  await page.evaluate(async () => { const { renderUnifilar } = await import('/src/unifilar.js'); await renderUnifilar(document.querySelector('#app'), () => {}); });
  await page.selectOption('#unifilar-source', 'd1'); await page.waitForTimeout(500);
  await page.click('#unifilar-propose'); await page.waitForTimeout(400);
  await page.fill('[data-field="supplyProtection"]', '40'); await page.fill('[data-field="feederSection"]', '10'); await page.fill('[data-field="feederLength"]', '25'); await page.selectOption('[data-field="feederInstallation"]', 'Aéreo');
  await page.fill('[data-field="earthConductor"]', '6'); await page.selectOption('[data-field="earthElectrodeType"]', 'Jabalina'); await page.fill('[data-field="earthElectrodeLength"]', '1.5'); await page.fill('[data-field="earthElectrodeCount"]', '1');
  for (const el of await page.$$('[data-rcd] [data-rfield="rating"]')) await el.fill('25');
  await page.fill('[data-field="earthResistance"]', '150'); await page.waitForTimeout(300);
  const aea = () => page.$$eval('.unifilar-aea li', ls => ls.map(l => l.textContent));
  let list = await aea();
  check('aparece «Revisión según AEA 90364» con avisos y su cláusula', (await page.$('.unifilar-aea summary')) && list.length > 0 && list.every(x => /\[AEA 90364-/.test(x)), list.join(' | '));
  check('ID de 25 A con ITM general de 40 A → aviso 770.19.2.2.6', list.some(x => /770\.19\.2\.2\.6/.test(x)));
  check('PAT 150 Ω → aviso 770.3.2', list.some(x => /150 Ω/.test(x) && /770\.3\.2/.test(x)));
  check('sin DPS → recordatorio Tabla 770.19.III', list.some(x => /Tabla 770\.19\.III/.test(x)));
  check('la revisión no bloquea: «Generar» sigue habilitado si el formulario está completo', /Validación aprobada/.test(await page.textContent('#unifilar-validation')) && !(await page.isDisabled('#unifilar-generate')), (await page.textContent('#unifilar-validation')).slice(0, 300));
  await page.fill('[data-field="earthResistance"]', '12'); for (const el of await page.$$('[data-rcd] [data-rfield="rating"]')) await el.fill('40'); await page.waitForTimeout(300);
  list = await aea();
  check('corrigiendo PAT e In de los ID desaparecen esos avisos', !list.some(x => /770\.19\.2\.2\.6|150 Ω/.test(x)), list.join(' | '));
  await page.selectOption('[data-field="tpRcdEnabled"]', 'yes'); await page.fill('[data-field="tpRcdRating"]', '40'); await page.selectOption('[data-field="tpRcdSensitivity"]', '30'); await page.selectOption('[data-field="tpRcdDelay"]', 'S'); await page.waitForTimeout(300);
  const warn = await page.$$eval('#unifilar-validation > .warning-list li', ls => ls.map(l => l.textContent));
  check('ID del TP de 30 mA sobre ID de 30 mA → «no llega a 2 veces» (535.5.3.1 a)', warn.some(x => /no llega a 2 veces/.test(x) && /535\.5\.3\.1/.test(x)), warn.join(' | '));
  check('ningún texto afirma que algo «cumple» o «es selectivo con»', !(await page.textContent('#unifilar-validation')).match(/\bcumple\b|es selectiv[oa] con/i));
  if (shots) await page.screenshot({ path: path.join(shots, 'unifilar-revision-aea-v0.6.1.png'), fullPage: false, clip: await page.$eval('#unifilar-validation', el => { el.scrollIntoView(); const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, 900) }; }) });
  const newMeasurement = async type => { await page.click(`[data-new-type="${type}"]`); await page.waitForSelector('#measurement-property-choice'); await page.selectOption('#measurement-property-choice', 'p1'); await page.click('#continue-measurement-context'); await page.waitForSelector('#measurement-form'); };
  /* ── Mediciones: diferencial selectivo ── */
  await page.evaluate(async () => { const { renderMeasurementsHub } = await import('/src/jobs.js'); await renderMeasurementsHub(document.querySelector('#app')); });
  await newMeasurement('rcd');
  check('el diferencial tiene el campo «Retardo (Tabla 770.23.II)»', !!(await page.$('[data-tech="rcdDelay"]')));
  await page.selectOption('[data-tech="rcdType"]', 'A'); await page.waitForTimeout(200);
  const maxOf = mult => page.$$eval('[data-rcd-row]', (rows, m) => { const r = rows.find(x => x.querySelector('[data-rcd-test="testMultiplier"]').value === m && x.querySelector('[data-rcd-test="wave"]').value === 'CA sinusoidal'); return r?.querySelector('[data-rcd-test="maxTime"]').value; }, mult);
  check('general: 1× ≤ 300 ms y 5× ≤ 40 ms', (await maxOf('1×')) === '≤ 300 ms' && (await maxOf('5×')) === '≤ 40 ms', `${await maxOf('1×')} / ${await maxOf('5×')}`);
  await page.fill('[data-rcd-row]:first-child [data-rcd-test="time0"]', '25');
  await page.selectOption('[data-tech="rcdDelay"]', { label: 'S · selectivo, retardo hasta 40 ms' }); await page.waitForTimeout(200);
  check('al elegir S: 1× 130 – 500 ms y 5× 50 – 150 ms, y se conserva lo medido', (await maxOf('1×')) === '130 – 500 ms' && (await maxOf('5×')) === '50 – 150 ms' && (await page.inputValue('[data-rcd-row]:first-child [data-rcd-test="time0"]')) === '25');
  check('aviso de Uc 24 V (770.18.4.2) visible', /24 V CA/.test(await page.textContent('#measurement-form')));
  await page.selectOption('[data-tech="rcdType"]', 'AC'); await page.waitForTimeout(200);
  check('tipo AC → aviso 770.18.3.5', /Tipo AC/.test(await page.textContent('#measurement-aea-hints')));
  await page.selectOption('[data-tech="rcdType"]', 'A'); await page.fill('[data-tech="ratedCurrent"]', '30');
  await page.click('#measurement-form button[type=submit]'); await page.waitForTimeout(600);
  const rec = await page.evaluate(async () => (await (await import('/src/db.js')).all('measurements')).find(m => m.type === 'rcd'));
  check('se guarda con el retardo y los límites de la Tabla 770.23.II', rec?.technical?.rcdDelay?.startsWith('S') && rec.technical.rcdTests.some(t => t.maxTime === '130 – 500 ms'), JSON.stringify(rec?.technical?.rcdDelay));
  /* ── Mediciones: aislación ── */
  await page.evaluate(async () => { document.querySelector('.modal-backdrop')?.remove(); const { renderMeasurementsHub } = await import('/src/jobs.js'); await renderMeasurementsHub(document.querySelector('#app')); });
  await newMeasurement('insulation');
  await page.fill('[data-tech="nominalVoltage"]', '220'); await page.dispatchEvent('[data-tech="nominalVoltage"]', 'change'); await page.waitForTimeout(150);
  check('aislación: con 220 V propone 500 V y 1 MΩ (Tabla 613.I)', (await page.inputValue('[data-tech="testVoltage"]')) === '500 V' && (await page.inputValue('[data-tech="expectedMinimum"]')) === '1' && /Tabla 613\.I/.test(await page.textContent('#measurement-aea-hints')));
  await page.fill('[data-tech="insulationValue"]', '0.4'); await page.selectOption('[data-tech="evaluation"]', 'Conforme'); await page.waitForTimeout(150);
  check('0,4 MΩ con «Conforme» → aviso de incoherencia', /pero la evaluación dice «Conforme»/.test(await page.textContent('#measurement-aea-hints')));
  await page.selectOption('[data-tech="evaluation"]', 'No conforme'); await page.waitForTimeout(150);
  check('con «No conforme» el aviso desaparece', !/pero la evaluación dice/.test(await page.textContent('#measurement-aea-hints')));
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
