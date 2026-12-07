// E2E Cambio 108 parte 4: editor de tableros del unifilar con clics reales.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2]; const shots = process.argv[3] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e4-'));
  let ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  let page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; let lastDialog = '';
  const hook = pg => { pg.on('pageerror', e => errors.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); pg.on('dialog', d => { lastDialog = d.message(); d.accept(); }); };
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

  /* ── Unifilar nuevo con 3 diferenciales e ID del TP ── */
  await openUni('d1');
  check('sin diferenciales al empezar', (await page.$$('[data-rcd]')).length === 0);
  for (let i = 0; i < 3; i++) { await page.click('#unifilar-add-rcd'); await page.waitForTimeout(300); }
  check('agregar 3 diferenciales con clics (sin límite)', (await page.$$('[data-rcd]')).length === 3);
  const tags = ['ID iluminación', 'ID tomas', 'ID termotanque'];
  for (let i = 0; i < 3; i++) { const card = `[data-rcd="${i}"]`; await page.fill(`${card} [data-rfield="tag"]`, tags[i]); await page.fill(`${card} [data-rfield="rating"]`, i === 2 ? '40' : '25'); await page.selectOption(`${card} [data-rfield="sensitivity"]`, '30'); await page.selectOption(`${card} [data-rfield="poles"]`, '2'); await page.selectOption(`${card} [data-rfield="kind"]`, 'A'); }
  // mover el tercero arriba y quitar/agregar para probar orden y quitar
  await page.click('[data-move-rcd="2"][data-dir="-1"]'); await page.waitForTimeout(300);
  check('ordenar: el ID termotanque sube al 2.º lugar', (await page.inputValue('[data-rcd="1"] [data-rfield="tag"]')) === 'ID termotanque');
  await page.click('[data-move-rcd="1"][data-dir="1"]'); await page.waitForTimeout(300);
  // Protecciones generales y ID del TP
  await page.fill('[data-field="supplyProtection"]', '40'); await page.selectOption('[data-field="generalPoles"]', '2'); await page.selectOption('[data-field="generalCurve"]', 'C'); await page.selectOption('[data-field="generalBreaking"]', '6');
  check('el bloque del ID del TP está oculto hasta elegir Sí', await page.isHidden('[data-group="tp-rcd"]'));
  await page.selectOption('[data-field="tpRcdEnabled"]', 'yes');
  check('al elegir Sí aparece el ID del TP', await page.isVisible('[data-group="tp-rcd"]'));
  await page.fill('[data-field="tpRcdRating"]', '40'); await page.selectOption('[data-field="tpRcdSensitivity"]', '30'); await page.selectOption('[data-field="tpRcdPoles"]', '2'); await page.selectOption('[data-field="tpRcdKind"]', 'A'); await page.selectOption('[data-field="tpRcdDelay"]', 'instant');
  await page.selectOption('[data-field="tsMainEnabled"]', 'yes'); await page.fill('[data-field="tsMainRating"]', '32'); await page.selectOption('[data-field="tsMainPoles"]', '2'); await page.selectOption('[data-field="tsMainCurve"]', 'C'); await page.selectOption('[data-field="tsMainBreaking"]', '6');
  await page.fill('[data-field="feederSection"]', '10'); await page.fill('[data-field="feederLength"]', '25'); await page.selectOption('[data-field="feederInstallation"]', 'Aéreo');
  await page.fill('[data-field="earthConductor"]', '6'); await page.selectOption('[data-field="earthElectrodeType"]', 'Jabalina'); await page.fill('[data-field="earthElectrodeLength"]', '1.5'); await page.fill('[data-field="earthElectrodeCount"]', '1');
  await page.selectOption('[data-field="circuitPoles"]', '2'); await page.selectOption('[data-field="circuitCurve"]', 'C'); await page.selectOption('[data-field="circuitBreaking"]', '4.5');
  // circuitos: datos de Juan y asignación por tipo
  const circuits = await page.$$('[data-circuit]');
  const rcdIds = await page.$$eval('[data-circuit="0"] [data-cfield="rcdId"] option', os => os.map(o => [o.value, o.textContent]));
  const idOf = t => rcdIds.find(x => x[1] === t)[0];
  for (let i = 0; i < circuits.length; i++) {
    const name = await page.textContent(`[data-circuit="${i}"] h3`); const card = `[data-circuit="${i}"]`;
    const [br, sec, rcd] = /IUG/.test(name) ? ['10', '1.5', 'ID iluminación'] : /TUE/.test(name) ? ['20', '4', 'ID termotanque'] : ['16', '2.5', 'ID tomas'];
    await page.fill(`${card} [data-cfield="breaker"]`, br); await page.fill(`${card} [data-cfield="section"]`, sec); await page.selectOption(`${card} [data-cfield="rcdId"]`, idOf(rcd));
  }
  await page.waitForTimeout(300);
  const val = await page.textContent('#unifilar-validation');
  check('advierte coordinación: ID del TP instantáneo de 30 mA sobre IDs de 30 mA', /instantáneo/.test(val) && /3 veces/.test(val) && /no declara/.test(val), val.slice(0, 300));
  await page.selectOption('[data-field="tpRcdSensitivity"]', '300'); await page.selectOption('[data-field="tpRcdDelay"]', 'S'); await page.waitForTimeout(300);
  const val2 = await page.textContent('#unifilar-validation');
  check('con ID del TP selectivo de 300 mA desaparecen esas advertencias (queda la nota orientativa)', !/instantáneo/.test(val2) && !/3 veces/.test(val2) && /orientativa/.test(val2));
  check('validación aprobada y botón Generar habilitado', /Validación aprobada/.test(val2) && !(await page.isDisabled('#unifilar-generate')), val2.slice(0, 400));
  await page.click('#unifilar-save'); await page.waitForTimeout(500);
  const saved = await page.evaluate(async () => (await (await import('/src/db.js')).get('unifilar_configs', 'd1')));
  check('guardado como esquema completo (no borrador), con 3 ID y huella del DPMS', saved.status === 'final' && saved.config.rcds.length === 3 && !!saved.dpmsHash && saved.config.configVersion === 2);
  await page.click('#unifilar-generate'); await page.waitForTimeout(600);
  const svgText = await page.evaluate(async () => { const img = document.querySelector('#unifilar-output img'); return img ? await (await fetch(img.src)).text() : ''; });
  check('el SVG muestra los 3 ID del TS, el ID del TP selectivo y el ITM del TS', ['ID iluminación', 'ID tomas', 'ID termotanque', '300 mA', 'S (selectivo)', 'ITM principal TS'].every(t => svgText.includes(t)), svgText.length + '');
  if (shots) { fs.writeFileSync(path.join(shots, 'unifilar-v0.5.99.svg'), svgText); await page.screenshot({ path: path.join(shots, 'editor-v0.5.99.png'), fullPage: false }); }

  /* ── Reabrir: recupera todo ── */
  await ctx.close(); ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block' }); page = ctx.pages()[0] || await ctx.newPage(); hook(page);
  await page.goto(url); await page.waitForTimeout(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await openUni('d1');
  check('tras cerrar el navegador recupera los 3 ID, el ID del TP y las asignaciones', (await page.$$('[data-rcd]')).length === 3 && (await page.inputValue('[data-field="tpRcdSensitivity"]')) === '300' && (await page.isVisible('[data-group="tp-rcd"]')) && (await page.$eval('[data-circuit="0"] [data-cfield="rcdId"]', s => s.selectedOptions[0].textContent)) !== 'Seleccionar…');
  check('sin aviso de DPMS modificado', !(await page.$('#unifilar-stale')));

  /* ── Quitar un ID con circuitos ── */
  await page.click('[data-remove-rcd="2"]'); await page.waitForTimeout(400);
  check('quitar un ID pide confirmación y deja sus circuitos sin asignar', /protege/.test(lastDialog) && (await page.$$('[data-rcd]')).length === 2 && /falta asignar/.test(await page.textContent('#unifilar-validation')));
  await page.click('#unifilar-discard'); await page.waitForTimeout(300);

  /* ── DPMS modificado ── */
  await page.evaluate(async () => { const { get, put } = await import('/src/db.js'); const { calculateDPMS } = await import('/src/dpms.js'); const d = await get('dpms_calculations', 'd1'); const input = { ...d.input, circuits: { ...d.input.circuits, tugBocas: 40 } }; await put('dpms_calculations', { ...d, input, result: calculateDPMS(input), updatedAt: new Date().toISOString() }); });
  await openUni('d1');
  const staleTxt = (await page.textContent('#unifilar-stale').catch(() => '')) || '';
  check('al cambiar el DPMS avisa que el unifilar puede estar desactualizado', /cambió después de guardar/.test(staleTxt), staleTxt);
  const before = await page.evaluate(async () => (await (await import('/src/db.js')).get('unifilar_configs', 'd1')).config);
  check('no se cambió nada solo', before.rcds.length === 3);
  check('los datos personalizados siguen en los circuitos que ya estaban', (await page.inputValue('[data-circuit="0"] [data-cfield="breaker"]')) !== '');
  await page.click('#unifilar-stale-update'); await page.waitForTimeout(500);
  const after = await page.evaluate(async () => (await (await import('/src/db.js')).get('unifilar_configs', 'd1')));
  check('«Actualizar conservando lo personalizado» guarda con la huella nueva y conserva los 3 ID', !(await page.$('#unifilar-stale')) && after.config.rcds.length === 3 && after.dpmsHash !== saved.dpmsHash);

  /* ── Unifilar viejo (v1) ── */
  await openUni('d2');
  const migrated = await page.$$eval('[data-rcd] [data-rfield="tag"]', els => els.map(e => e.value));
  check('un unifilar de la versión anterior abre con sus ID convertidos (ID 1 e ID 2, 25 A)', JSON.stringify(migrated) === '["ID 1","ID 2"]' && (await page.inputValue('[data-rcd="0"] [data-rfield="rating"]')) === '25' && /versión anterior/.test(await page.textContent('[data-rcd="0"]')));
  const raw = await page.evaluate(async () => (await (await import('/src/db.js')).get('unifilar_configs', 'd2')).config);
  check('abrirlo no reescribe el registro viejo', !raw.rcds && raw.mainIDCurrent === '25');
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
