// E2E Cambio 110 (v0.6.3): TSG, 2.º TS y subtableros en el editor del unifilar, con clics reales.
// Ejecutar: NODE_PATH=<módulos globales> node tests/e2e-tableros-multiples.cjs <carpeta raíz> [carpeta capturas]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2]; const shots = process.argv[3] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.svg':'image/svg+xml' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e110-'));
  let ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  let page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; let lastDialog = '';
  const hook = pg => { pg.on('pageerror', e => errors.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); pg.on('dialog', d => { lastDialog = d.message(); d.accept(); }); };
  hook(page);
  await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form'); // v0.6.10: pantalla de acceso (Cambio 111+)
  await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]');
  await page.waitForTimeout(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  // Unifilar completo guardado con la v0.6.2 (un solo TS).
  await page.evaluate(async () => {
    const { put } = await import('/src/db.js'); const { calculateDPMS } = await import('/src/dpms.js'); const { dpmsHashOf } = await import('/src/unifilar.js');
    const now = new Date().toISOString();
    await put('clients', { id: 'c1', firstName: 'Laura', lastName: 'Garaycochea', createdAt: now });
    await put('properties', { id: 'p1', clientId: 'c1', name: 'Lote con casa y quincho' });
    await put('jobs', { id: 'j1', code: 'TR-2026-0002', name: 'Casa y quincho', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', status: 'pending', createdAt: now });
    const input = { circuits: { iugSimpleBocas: 20, iugDerivedBocas: 0, tugBocas: 20, iueBocas: 0, tueBocas: 2 }, scope: { isDwelling: true, applicationArea: 120, variant: 0, scopeLabel: 'Vivienda' }, voltage: 220, supply: 'single', specialLoads: [] };
    const result = calculateDPMS(input); const dpms = { id: 'd1', jobId: 'j1', propertyId: 'p1', createdAt: now, updatedAt: now, input, result };
    await put('dpms_calculations', dpms);
    const rc = (id, tag) => ({ id, tag, rating: '40', sensitivity: '30', poles: '2', kind: 'A', delay: 'instant' });
    const circuits = result.circuitDetails.map((c, i) => ({ id: `c${i}`, name: c.name, description: c.name, dpmsVA: c.dpmsVA, symbol: 'generic', rcdId: i % 2 ? 'r2' : 'r1', breaker: /IUG/.test(c.name) ? '10' : /TUE/.test(c.name) ? '20' : '16', section: /IUG/.test(c.name) ? '1.5' : /TUE/.test(c.name) ? '4' : '2.5' }));
    const config = { configVersion: 2, supplyProtection: '63', generalPoles: '2', generalCurve: 'C', generalBreaking: '6', feederSection: '10', feederLength: '25', feederMaterial: 'Cobre', feederInstallation: 'Subterráneo', mainBoard: 'TP', subBoard: 'TS Casa', earthSystem: 'TT', earthConductor: '6', earthElectrodeType: 'Jabalina', earthElectrodeLength: '1.5', earthElectrodeCount: '1', earthResistance: '12', earthMeasurementDate: '2026-12-01', circuitPoles: '2', circuitCurve: 'C', circuitBreaking: '4.5', tsMainEnabled: 'yes', tsMainRating: '40', tsMainPoles: '2', tsMainCurve: 'C', tsMainBreaking: '6', rcds: [rc('r1', 'ID 1'), rc('r2', 'ID 2')], circuits };
    await put('unifilar_configs', { id: 'd1', jobId: 'j1', dpmsId: 'd1', status: 'final', updatedAt: now, dpmsHash: dpmsHashOf(dpms), config });
  });
  const db = (fn, ...a) => page.evaluate(async ([fn, a]) => { const m = await import('/src/db.js'); return m[fn](...a); }, [fn, a]);
  const openUni = async id => { await page.evaluate(async () => { const { renderUnifilar } = await import('/src/unifilar.js'); await renderUnifilar(document.querySelector('#app'), () => {}); }); await page.selectOption('#unifilar-source', id); await page.waitForSelector('#unifilar-save'); await page.waitForTimeout(300); };
  const sel = (s, v) => page.selectOption(s, v);
  const pause = (ms = 350) => page.waitForTimeout(ms);

  /* ── Abrir un unifilar de un solo TS ── */
  await openUni('d1');
  check('sin tableros agregados se ve el aviso «No hay otros tableros» y ningún selector de tablero', /No hay otros tableros/.test(await page.textContent('#unifilar-editor')) && !(await page.$('[data-field="tsParent"]')) && !(await page.$('[data-rfield="boardId"]')) && !(await page.$('[data-cfield="boardId"]')));
  await pause(2200);
  check('abrirlo no genera cambios: no se escribe copia de respaldo', !(await db('get', 'settings', 'unifilar-autosave:d1')));

  /* ── Agregar TSG y un segundo TS ── */
  await page.click('#unifilar-add-tsg'); await pause();
  check('«Agregar TSG» crea una ficha «TSG · Tablero seccional general»', (await page.$$('[data-board]')).length === 1 && /TSG · Tablero seccional general/.test(await page.textContent('[data-board="0"] h3')));
  check('aparece «De dónde sale el TS Casa principal»', !!(await page.$('[data-field="tsParent"]')));
  const b0 = '[data-board="0"]';
  await page.fill(`${b0} [data-bfield="outRating"]`, '63'); await sel(`${b0} [data-bfield="outPoles"]`, '2'); await sel(`${b0} [data-bfield="outCurve"]`, 'C'); await sel(`${b0} [data-bfield="outBreaking"]`, '6');
  await page.fill(`${b0} [data-bfield="feederSection"]`, '16'); await page.fill(`${b0} [data-bfield="feederLength"]`, '40'); await sel(`${b0} [data-bfield="feederInstallation"]`, 'Subterráneo');
  await sel(`${b0} [data-bfield="mainEnabled"]`, 'switch'); await page.fill(`${b0} [data-bfield="mainRating"]`, '63'); await sel(`${b0} [data-bfield="mainPoles"]`, '2');
  await page.click('#unifilar-add-board'); await pause();
  const b1 = '[data-board="1"]';
  check('«Agregar tablero» con un TSG cargado lo hace salir del TSG', (await page.$$('[data-board]')).length === 2 && /TSG/.test(await page.$eval(`${b1} [data-bfield="parent"]`, s => s.options[s.selectedIndex].textContent)));
  check('lo cargado en el TSG se conservó al agregar el otro tablero', (await page.inputValue(`${b0} [data-bfield="feederSection"]`)) === '16');
  await page.fill(`${b1} [data-bfield="tag"]`, 'TS Quincho'); await page.press(`${b1} [data-bfield="tag"]`, 'Tab'); await pause();
  await page.fill(`${b1} [data-bfield="outRating"]`, '25'); await sel(`${b1} [data-bfield="outPoles"]`, '2'); await sel(`${b1} [data-bfield="outCurve"]`, 'C'); await sel(`${b1} [data-bfield="outBreaking"]`, '6');
  await page.fill(`${b1} [data-bfield="feederSection"]`, '6'); await page.fill(`${b1} [data-bfield="feederLength"]`, '30'); await sel(`${b1} [data-bfield="feederInstallation"]`, 'Subterráneo');
  await sel(`${b1} [data-bfield="mainEnabled"]`, 'yes'); await page.fill(`${b1} [data-bfield="mainRating"]`, '25'); await sel(`${b1} [data-bfield="mainPoles"]`, '2'); await sel(`${b1} [data-bfield="mainCurve"]`, 'C'); await sel(`${b1} [data-bfield="mainBreaking"]`, '6');
  check('el TS que sale del TSG se rotula «Tablero seccional»', /TS Quincho · Tablero seccional/.test(await page.textContent(`${b1} h3`)));
  // El TS principal pasa a salir del TSG, con su ITM de salida.
  const tsgId = await page.$eval(`${b1} [data-bfield="parent"]`, s => s.value);
  await sel('[data-field="tsParent"]', tsgId); await pause();
  check('al elegir el TSG para el TS principal aparece su ITM de salida y el título del alimentador cambia', !!(await page.$('[data-field="tsOutRating"]')) && /Alimentador TSG–TS Casa/.test(await page.textContent('#unifilar-editor')));
  await page.fill('[data-field="tsOutRating"]', '40'); await sel('[data-field="tsOutPoles"]', '2'); await sel('[data-field="tsOutCurve"]', 'C'); await sel('[data-field="tsOutBreaking"]', '6');
  // Un ID nuevo en el TS Quincho con un circuito.
  await page.click('#unifilar-add-rcd'); await pause();
  const rq = '[data-rcd="2"]';
  await page.fill(`${rq} [data-rfield="tag"]`, 'ID Quincho'); await page.fill(`${rq} [data-rfield="rating"]`, '25'); await sel(`${rq} [data-rfield="sensitivity"]`, '30'); await sel(`${rq} [data-rfield="poles"]`, '2'); await sel(`${rq} [data-rfield="kind"]`, 'A');
  const qOpt = await page.$$eval(`${rq} [data-rfield="boardId"] option`, os => os.map(o => [o.value, o.textContent]));
  const qVal = qOpt.find(o => o[1] === 'TS Quincho')?.[0];
  check('cada ID permite elegir el tablero donde está', !!qVal, JSON.stringify(qOpt));
  await sel(`${rq} [data-rfield="boardId"]`, qVal);
  const lastCircuit = (await page.$$('[data-circuit]')).length - 1;
  const rcdOpts = await page.$$eval(`[data-circuit="${lastCircuit}"] [data-cfield="rcdId"] option`, os => os.map(o => [o.value, o.textContent]));
  const rqId = rcdOpts.filter(o => o[0] && o[0] !== 'none').pop()?.[0]; // el ID recién agregado (el rótulo se actualiza al volver a dibujar)
  await sel(`[data-circuit="${lastCircuit}"] [data-cfield="rcdId"]`, rqId); await pause();
  await pause(2200);
  const auto = await db('get', 'settings', 'unifilar-autosave:d1');
  check('la copia de respaldo guarda los tableros agregados antes de guardar', auto?.value?.config?.boards?.length === 2 && auto.value.config.tsParent === tsgId);
  const val = await page.textContent('#unifilar-validation');
  check('validación aprobada con TSG y dos TS', /Validación aprobada/.test(val) && !(await page.isDisabled('#unifilar-generate')), val.slice(0, 500));
  check('la revisión AEA no pide salida propia ni cabecera (están cargadas)', !/770\.20\.7\.2\.1\]/.test(val) && !/no tiene aparamenta de cabecera/.test(val), val.slice(0, 600));
  await page.click('#unifilar-save'); await pause(600);
  const saved = await db('get', 'unifilar_configs', 'd1');
  check('guardado con los dos tableros, el TS principal colgando del TSG y el ID en el TS Quincho', saved.status === 'final' && saved.config.boards.length === 2 && saved.config.tsParent === tsgId && saved.config.rcds.find(r => r.tag === 'ID Quincho')?.boardId === qVal);
  await page.click('#unifilar-generate'); await pause(800);
  const svgText = await page.evaluate(async () => { const img = document.querySelector('#unifilar-output img'); return img ? await (await fetch(img.src)).text() : ''; });
  check('el SVG muestra TSG, los dos TS, sus alimentadores y salidas', ['TSG · Tablero seccional general', 'TS Casa · Tablero seccional', 'TS Quincho · Tablero seccional', 'Alimentador TP–TSG', 'Alimentador TSG–TS Casa', 'Alimentador TSG–TS Quincho', 'Salida TS Quincho', 'ID Quincho', 'Seccionador de cabecera'].every(t => svgText.includes(t)), svgText.length + '');
  if (shots) { fs.writeFileSync(path.join(shots, 'unifilar-tsg-v0.6.3.svg'), svgText); const t = await page.$('#unifilar-boards-title'); if (t) { await t.scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -20)); } await page.screenshot({ path: path.join(shots, 'editor-tableros-v0.6.3.png'), fullPage: false }); }

  /* ── Reabrir el navegador ── */
  await ctx.close(); ctx = await chromium.launchPersistentContext(profile, { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } }); page = ctx.pages()[0] || await ctx.newPage(); hook(page);
  await page.goto(url); await pause(800); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  await openUni('d1');
  check('tras cerrar el navegador recupera los tableros, de dónde sale el TS y el tablero de cada ID', (await page.$$('[data-board]')).length === 2 && (await page.inputValue('[data-field="tsParent"]')) === tsgId && (await page.inputValue('[data-rcd="2"] [data-rfield="boardId"]')) === qVal);

  /* ── Quitar el TSG ── */
  await page.click('[data-remove-board="0"]'); await pause();
  check('quitar el TSG pide confirmación', /Quitar TSG/.test(lastDialog), lastDialog);
  check('lo que salía del TSG pasa a salir del TP', (await page.$$('[data-board]')).length === 1 && (await page.inputValue('[data-board="0"] [data-bfield="parent"]')) === 'TP' && (await page.inputValue('[data-field="tsParent"]')) === 'TP');
  const v2 = await page.textContent('#unifilar-validation');
  check('con dos salidas desde el TP, la revisión no pide salida propia porque cada una tiene su ITM', !/TS Quincho: del TP sale más de un circuito seccional/.test(v2), v2.slice(0, 400));
  await page.click('#unifilar-discard'); await pause();
  check('salir sin guardar deja el guardado como estaba (con TSG)', (await db('get', 'unifilar_configs', 'd1')).config.boards.length === 2);
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
