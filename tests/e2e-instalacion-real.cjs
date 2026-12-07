// E2E Cambio 108 parte 5 (v0.6.0): distribución editable y componentes de instalación real, con clics reales.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2]; const shots = process.argv[3] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e5-'));
  let ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  let page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; let lastDialog = ''; let promptAnswer = '3';
  const hook = pg => { pg.on('pageerror', e => errors.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); pg.on('dialog', d => { lastDialog = d.message(); d.type() === 'prompt' ? d.accept(promptAnswer) : d.accept(); }); };
  hook(page);
  await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form'); // v0.6.10: pantalla de acceso (Cambio 111+)
  await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]');
  await page.waitForTimeout(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await page.evaluate(async () => {
    const { put } = await import('/src/db.js'); const { calculateDPMS } = await import('/src/dpms.js');
    const now = new Date().toISOString();
    await put('clients', { id: 'c1', firstName: 'Laura', lastName: 'Garaycochea', createdAt: now });
    await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa Lago Puelo' });
    await put('jobs', { id: 'j1', code: 'TR-2026-0001', name: 'Obra nueva', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'pending', createdAt: now });
    const input = { circuits: { iugSimpleBocas: 20, iugDerivedBocas: 0, tugBocas: 20, iueBocas: 0, tueBocas: 2 }, scope: { isDwelling: true, applicationArea: 120, variant: 0, scopeLabel: 'Vivienda' }, voltage: 220, supply: 'single', specialLoads: [] };
    await put('dpms_calculations', { id: 'd1', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input, result: calculateDPMS(input) });
    // Unifilar guardado con la versión anterior (v1): un solo dato de ID para todos.
    const input2 = { ...input, circuits: { ...input.circuits, tueBocas: 0 } };
    await put('dpms_calculations', { id: 'd2', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input: input2, result: calculateDPMS(input2) });
    const r2 = calculateDPMS(input2);
    await put('unifilar_configs', { id: 'd2', jobId: 'j1', dpmsId: 'd2', updatedAt: now, config: { supplyProtection: '40', mainIDCurrent: '25', mainIDType: 'A', earthSystem: 'TT', circuits: r2.circuitDetails.map((c, i) => ({ id: `c${i}`, name: c.name, breaker: '16', section: '2.5', protection: i ? 'ID 2' : 'ID 1', symbol: 'generic' })) }, model: { source: { hash: 'x' } } });
  });
  const count = s => page.evaluate(async s => (await (await import('/src/db.js')).all(s)).length, s);
  const openUni = async id => { await page.evaluate(async () => { const { renderUnifilar } = await import('/src/unifilar.js'); await renderUnifilar(document.querySelector('#app'), () => {}); }); await page.selectOption('#unifilar-source', id); await page.waitForTimeout(500); };
  const fillAll = async (sel, v) => { for (const el of await page.$$(sel)) await el.fill(v); };


  await openUni('d1');
  /* ── Propuesta automática desde el DPMS ── */
  await page.click('#unifilar-propose'); await page.waitForTimeout(400);
  const nRcd = (await page.$$('[data-rcd]')).length, nCirc = (await page.$$('[data-circuit]')).length;
  check('«Proponer distribución» crea los ID (máx. 5 térmicas por ID) y completa térmicas', nRcd === Math.ceil(nCirc / 5) && (await page.inputValue('[data-circuit="0"] [data-cfield="breaker"]')) !== '', `${nRcd} ID / ${nCirc} circuitos`);
  /* ── Dividir IUG en 3 (2 interiores + 1 exterior) ── */
  const iugIdx = await page.$$eval('[data-circuit] h3', hs => hs.findIndex(h => /^IUG/.test(h.textContent)));
  promptAnswer = '3'; await page.click(`[data-split="${iugIdx}"]`); await page.waitForTimeout(400);
  check('Dividir pide la cantidad y deja el circuito del DPMS como origen con «Volver a unir»', /cuántos circuitos/.test(lastDialog) && !!(await page.$(`[data-unsplit="${iugIdx}"]`)));
  const parts = await page.$$eval('[data-circuit] h3', hs => hs.map(h => h.textContent).filter(t => /parte|IUG/i.test(t)));
  check('aparecen 3 circuitos nuevos de iluminación', (await page.$$('.unifilar-split-origin')).length === 1 && (await page.$$('[data-circuit]')).length === nCirc + 3, parts.join(','));
  await page.fill(`[data-circuit="${iugIdx + 1}"] [data-cfield="name"]`, 'IUG interior 1'); await page.fill(`[data-circuit="${iugIdx + 2}"] [data-cfield="name"]`, 'IUG interior 2'); await page.fill(`[data-circuit="${iugIdx + 3}"] [data-cfield="name"]`, 'IUG exterior');
  /* ── Renombrar un TUG del DPMS como «TUG cocina» ── */
  const tugIdx = await page.$$eval('[data-circuit]', cs => Number(cs.find(c => /^TUG/.test(c.querySelector('h3')?.textContent || '')).dataset.circuit));
  await page.fill(`[data-circuit="${tugIdx}"] [data-cfield="label"]`, 'TUG cocina');
  /* ── Con 3 térmicas por ID, volver a proponer: 3 ID ── */
  await page.fill('[data-field="maxPerRcd"]', '3'); await page.click('#unifilar-propose'); await page.waitForTimeout(400);
  check('con «Térmicas por ID» = 3 la propuesta reparte en más ID y respeta los nombres', (await page.$$('[data-rcd]')).length === Math.ceil((nCirc + 2) / 3) && (await page.inputValue(`[data-circuit="${tugIdx}"] [data-cfield="label"]`)) === 'TUG cocina' && (await page.inputValue(`[data-circuit="${iugIdx + 3}"] [data-cfield="name"]`)) === 'IUG exterior');
  /* ── Datos generales ── */
  await page.fill('[data-field="supplyProtection"]', '40'); await page.selectOption('[data-field="generalPoles"]', '2'); await page.selectOption('[data-field="generalCurve"]', 'C'); await page.selectOption('[data-field="generalBreaking"]', '6');
  await page.selectOption('[data-field="tsMainEnabled"]', 'yes'); await page.fill('[data-field="tsMainRating"]', '32'); await page.selectOption('[data-field="tsMainPoles"]', '2'); await page.selectOption('[data-field="tsMainCurve"]', 'C'); await page.selectOption('[data-field="tsMainBreaking"]', '4.5');
  await page.fill('[data-field="feederSection"]', '10'); await page.fill('[data-field="feederLength"]', '25'); await page.selectOption('[data-field="feederInstallation"]', 'Aéreo');
  await page.fill('[data-field="earthConductor"]', '6'); await page.selectOption('[data-field="earthElectrodeType"]', 'Jabalina'); await page.fill('[data-field="earthElectrodeLength"]', '1.5'); await page.fill('[data-field="earthElectrodeCount"]', '1');
  await page.selectOption('[data-field="circuitPoles"]', '2'); await page.selectOption('[data-field="circuitCurve"]', 'C'); await page.selectOption('[data-field="circuitBreaking"]', '4.5');
  /* ── Componentes del TS en orden: bornera, protector, transferencia (después se reordena) ── */
  const addComp = async (board, type) => { await page.selectOption(`#unifilar-comp-type-${board}`, type); await page.click(`[data-add-comp="${board}"]`); await page.waitForTimeout(350); };
  await addComp('ts', 'terminal'); await addComp('ts', 'voltageProtector'); await addComp('ts', 'transfer'); await addComp('tp', 'spd');
  check('se agregan componentes al TS y al TP con clics', (await page.$$('[data-chain="ts"]')).length === 3 && (await page.$$('[data-chain="tp"]')).length === 1);
  const C = (b, i) => `[data-chain="${b}"][data-comp="${i}"]`;
  await page.selectOption(`${C('ts', 0)} [data-kfield="poles"]`, '2'); await page.fill(`${C('ts', 0)} [data-kfield="section"]`, '10'); await page.fill(`${C('ts', 0)} [data-kfield="rating"]`, '63');
  await page.fill(`${C('ts', 1)} [data-kfield="rating"]`, '40'); await page.selectOption(`${C('ts', 1)} [data-kfield="poles"]`, '2'); await page.fill(`${C('ts', 1)} [data-kfield="under"]`, '180'); await page.fill(`${C('ts', 1)} [data-kfield="over"]`, '250'); await page.fill(`${C('ts', 1)} [data-kfield="delay"]`, '180');
  const T = C('ts', 2);
  await page.fill(`${T} [data-kfield="rating"]`, '40'); await page.selectOption(`${T} [data-kfield="poles"]`, '2'); await page.selectOption(`${T} [data-kfield="mode"]`, 'manual'); await page.selectOption(`${T} [data-kfield="interlock"]`, 'mecanico');
  await page.fill(`${T} [data-kfield="genKva"]`, '5.5'); await page.fill(`${T} [data-kfield="genVoltage"]`, '220'); await page.selectOption(`${T} [data-kfield="genPhases"]`, '1'); await page.selectOption(`${T} [data-kfield="genFuel"]`, 'Nafta');
  await page.fill(`${T} [data-kfield="genBreaker"]`, '25'); await page.selectOption(`${T} [data-kfield="genPoles"]`, '2'); await page.selectOption(`${T} [data-kfield="genCurve"]`, 'C'); await page.selectOption(`${T} [data-kfield="genBreaking"]`, '4.5'); await page.fill(`${T} [data-kfield="genSection"]`, '4');
  const S = C('tp', 0);
  await page.selectOption(`${S} [data-kfield="spdType"]`, '2'); await page.selectOption(`${S} [data-kfield="poles"]`, '2'); await page.fill(`${S} [data-kfield="inom"]`, '20'); await page.fill(`${S} [data-kfield="up"]`, '1.5');
  // Bornera al final: bajarla dos veces (los datos cargados no se pierden al reordenar)
  await page.click(`[data-move-comp="ts:0"][data-dir="1"]`); await page.waitForTimeout(350); await page.click(`[data-move-comp="ts:1"][data-dir="1"]`); await page.waitForTimeout(350);
  const order = await page.$$eval('[data-chain="ts"] p.muted', ps => ps.map(p => p.textContent));
  check('reordenar: protector → transferencia → bornera, sin perder datos', JSON.stringify(order) === JSON.stringify(['Protector de tensión', 'Transferencia red / grupo electrógeno', 'Bornera']) && (await page.inputValue(`${C('ts', 1)} [data-kfield="genKva"]`)) === '5.5' && (await page.inputValue(`${C('ts', 2)} [data-kfield="section"]`)) === '10', order.join(','));
  await page.fill('[data-field="tsBusLabel"]', 'Barra L+N'); await page.fill('[data-field="tsBusRating"]', '63'); await page.selectOption('[data-field="tsBarN"]', 'yes'); await page.selectOption('[data-field="tsBarPe"]', 'yes');
  // Quitar y volver a agregar un seccionador para probar «Quitar»
  await addComp('tp', 'switch'); await page.click('[data-remove-comp="tp:1"]'); await page.waitForTimeout(350);
  check('quitar componente pide confirmación', /Quitar/.test(lastDialog) && (await page.$$('[data-chain="tp"]')).length === 1);
  await page.waitForTimeout(300);
  const val = await page.textContent('#unifilar-validation');
  check('validación aprobada con todos los componentes', /Validación aprobada/.test(val) && !(await page.isDisabled('#unifilar-generate')), val.slice(0, 500));
  await page.click('#unifilar-save'); await page.waitForTimeout(500);
  const saved = await page.evaluate(async () => (await (await import('/src/db.js')).get('unifilar_configs', 'd1')));
  check('guardado con los componentes, la barra y la división', saved.status === 'final' && saved.config.tsChain.map(k => k.type).join() === 'voltageProtector,transfer,terminal' && saved.config.tpChain[0].type === 'spd' && saved.config.tsBusLabel === 'Barra L+N' && saved.config.circuits.some(c => c.name === 'IUG exterior'));
  await page.click('#unifilar-generate'); await page.waitForTimeout(700);
  const svgText = await page.evaluate(async () => { const img = document.querySelector('#unifilar-output img'); return img ? await (await fetch(img.src)).text() : ''; });
  const want = ['Grupo electrógeno', 'ITM grupo', 'Transferencia red / grupo', 'Protector de tensión', 'Bornera bipolar', 'Barra L+N · 63 A', 'Barra de neutro', 'Barra de tierra (PE)', 'DPS', 'IUG exterior', 'TUG cocina', 'motor 1.1.0'];
  check('«TUG cocina» es el circuito de tomas (símbolo de tomacorriente, 16 A)', /TUG cocina/.test(svgText) && saved.config.circuits.find(c => c.label === 'TUG cocina')?.name.startsWith('TUG') && saved.config.circuits.find(c => c.label === 'TUG cocina')?.breaker === '16');
  check('el SVG muestra grupo, transferencia, protector, bornera, barras, DPS y los nombres del tablero', want.every(t => svgText.includes(t.replace(/&/g, '&amp;'))), want.filter(t => !svgText.includes(t)).join(','));
  check('el encabezado del resultado dice Motor v1.1.0', /Motor v1\.1\.0/.test(await page.textContent('#unifilar-output')));
  if (shots) { fs.writeFileSync(path.join(shots, 'unifilar-v0.6.0.svg'), svgText); await page.screenshot({ path: path.join(shots, 'editor-v0.6.0.png'), fullPage: false }); }

  /* ── Reabrir ── */
  await ctx.close(); ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block' }); page = ctx.pages()[0] || await ctx.newPage(); hook(page);
  await page.goto(url); await page.waitForTimeout(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await openUni('d1');
  check('tras cerrar el navegador recupera componentes, barra, división y nombres', (await page.$$('[data-chain="ts"]')).length === 3 && (await page.inputValue('[data-field="tsBusLabel"]')) === 'Barra L+N' && (await page.$$('.unifilar-split-origin')).length === 1 && (await page.inputValue(`[data-circuit="${tugIdx}"] [data-cfield="label"]`)) === 'TUG cocina');
  /* ── Volver a unir ── */
  await page.click(`[data-unsplit="${iugIdx}"]`); await page.waitForTimeout(400);
  check('«Volver a unir» quita las partes y vuelve el IUG del DPMS', (await page.$$('.unifilar-split-origin')).length === 0 && (await page.$$('[data-circuit]')).length === nCirc && /Volver a unir/.test(lastDialog));
  await page.click('#unifilar-discard'); await page.waitForTimeout(300);
  const still = await page.evaluate(async () => (await (await import('/src/db.js')).get('unifilar_configs', 'd1')).config);
  check('salir sin guardar no toca lo guardado', still.circuits.some(c => c.name === 'IUG exterior'));
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
