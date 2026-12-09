// E2E Cambio 131 (v0.6.25): cada oficio muestra solo lo suyo. Clientes e inmuebles siguen compartidos.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-oficios-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); }); page.on('dialog', d => d.accept());
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  const go = (trade, fn) => page.evaluate(async ([t, f]) => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration'], currentTrade: t }); await app.navigate(f); }, [trade, fn]);
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); const now = new Date().toISOString();
      await put('instruments', { id: 'i-tel', name: 'Telurímetro viejo', categories: ['pat'], active: true, updatedAt: now });
      await put('instruments', { id: 'i-man', name: 'Manifold viejo', categories: ['hvac'], active: true, updatedAt: now });
      await put('instruments', { id: 'i-pinza', name: 'Pinza compartida', categories: ['clamp'], trades: ['electricity', 'refrigeration'], active: true, updatedAt: now });
      await put('clients', { id: 'c1', type: 'person', firstName: 'Ana', lastName: 'Cliente', createdAt: now });
      await put('properties', { id: 'p1', clientId: 'c1', name: 'Casa', address: 'Calle 1', createdAt: now });
      await put('jobs', { id: 'j-elec', code: 'T-1', name: 'Instalación eléctrica', clientId: 'c1', propertyId: 'p1', specialty: 'electricity', tradeId: 'electricity', status: 'pending', createdAt: now });
      await put('jobs', { id: 'j-ref', code: 'T-2', name: 'Instalación split', clientId: 'c1', propertyId: 'p1', specialty: 'refrigeration', tradeId: 'refrigeration', status: 'pending', createdAt: now });
      await put('measurements', { id: 'm1', type: 'pat', title: 'PAT casa', clientId: 'c1', propertyId: 'p1', jobId: '', status: 'completed', date: '2026-12-01', createdAt: now });
      await put('labor_quotes', { id: 'q-ref', number: '0001', title: 'Presupuesto split', tradeId: 'refrigeration', clientId: 'c1', items: [], createdAt: now });
      await put('labor_quotes', { id: 'q-elec', number: '0002', title: 'Presupuesto tablero', tradeId: 'electricity', clientId: 'c1', items: [], createdAt: now });
    });
    // Instrumentos
    await go('refrigeration', 'instruments'); await page.waitForSelector('.instrument-list');
    let inst = await text('.instrument-list');
    check('Refrigeración: ve el manifold y la pinza compartida, no el telurímetro', /Manifold viejo/.test(inst) && /Pinza compartida/.test(inst) && !/Telurímetro/.test(inst), inst);
    check('Refrigeración: avisa que hay instrumentos de otros oficios', /1 instrumento de otros oficios/.test(await text('.section-title')));
    await page.click('#new-instrument'); await page.waitForSelector('#instrument-form');
    const cats = await text('.instrument-category-grid');
    check('formulario en Refrigeración: categorías del oficio, sin las eléctricas', /Bomba de vacío/.test(cats) && /Pinza/.test(cats) && !/Megóhmetro|Telurímetro/.test(cats), cats);
    await page.fill('#instrument-form [name=name]', 'Bomba Value'); await page.check('#instrument-form input[name=categories][value="vacuum-pump"]');
    check('formulario: Refrigeración viene marcado como oficio', await page.isChecked('#instrument-form input[name=trades][value=refrigeration]') && !(await page.isChecked('#instrument-form input[name=trades][value=electricity]')));
    await page.click('#instrument-form button[type=submit]'); await page.waitForTimeout(300);
    const saved = await page.evaluate(async () => (await (await import('/src/db.js')).all('instruments')).find(x => x.name === 'Bomba Value'));
    check('instrumento nuevo queda solo en Refrigeración', JSON.stringify(saved?.trades) === '["refrigeration"]', JSON.stringify(saved));
    await go('electricity', 'instruments'); await page.waitForSelector('.instrument-list'); inst = await text('.instrument-list');
    check('Electricidad: ve telurímetro y pinza, no manifold ni bomba', /Telurímetro viejo/.test(inst) && /Pinza compartida/.test(inst) && !/Manifold|Bomba Value/.test(inst), inst);
    // Carpeta de trabajo
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); const m = await import('/src/jobs.js'); await m.openJob(app.root, 'j-ref', () => app.renderHome(), () => app.renderHome()); });
    await page.waitForSelector('#open-job-documents');
    check('trabajo de Refrigeración: sin DPMS, mediciones ni SRT', !(await page.$('#open-job-dpms')) && !(await page.$('#open-job-measurements')) && !(await page.$('#open-job-srt-card')) && !(await page.$('[data-job-new-measurement]')));
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); const m = await import('/src/jobs.js'); await m.openJob(app.root, 'j-elec', () => app.renderHome(), () => app.renderHome()); });
    await page.waitForSelector('#open-job-documents');
    check('trabajo de Electricidad: mantiene DPMS, mediciones y SRT', !!(await page.$('#open-job-dpms')) && !!(await page.$('#open-job-measurements')) && !!(await page.$('#open-job-srt-card')));
    // Documentación
    const docs = async trade => { await page.evaluate(async t => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration'], currentTrade: t }); const m = await import('/src/jobs.js'); await m.renderDocumentsHub(app.root, () => app.renderHome(), () => {}); }, trade); await page.waitForSelector('#document-list'); return text('#document-list'); };
    let d = await docs('refrigeration');
    check('documentación de Refrigeración: solo su presupuesto (sin la medición PAT ni el presupuesto eléctrico)', /Presupuesto split/.test(d) && !/PAT casa/.test(d) && !/Presupuesto tablero/.test(d), d);
    check('documentación de Refrigeración: sin filtros de DPMS/mediciones/SRT', !(await page.$('#document-type option[value=dpms]')));
    d = await docs('electricity');
    check('documentación de Electricidad: medición y su presupuesto, sin el de split', /PAT casa/.test(d) && /Presupuesto tablero/.test(d) && !/Presupuesto split/.test(d), d);
    // Presupuesto: solo trabajos del oficio
    await go('refrigeration', 'labor'); await page.waitForSelector('#quote-meta');
    await page.selectOption('#quote-meta [name=clientId]', 'c1').catch(() => {}); await page.waitForTimeout(300);
    const jobOpts = await page.$$eval('#quote-meta [name=jobId] option', o => o.map(x => x.value));
    check('presupuesto de Refrigeración: solo ofrece el trabajo de Refrigeración', jobOpts.includes('j-ref') && !jobOpts.includes('j-elec'), JSON.stringify(jobOpts));
    // Clientes compartidos
    await go('refrigeration', 'clients'); await page.waitForTimeout(400);
    check('clientes: siguen compartidos entre oficios', /Ana/.test(await text('#app')));
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
