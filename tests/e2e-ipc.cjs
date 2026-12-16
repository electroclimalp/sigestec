// E2E Cambio 170 (v0.6.33): mano de obra de todos los oficios actualizada por IPC del INDEC (API de datos.gob.ar simulada).
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-ipc-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  let lastDialog = '', promptValue = null; page.on('dialog', d => { lastDialog = d.message(); promptValue != null ? d.accept(String(promptValue)) : d.accept(); });
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const grab = async click => { const n = await page.evaluate(() => window.__prints.length); await click(); await page.waitForFunction(k => window.__prints.length > k, n, { timeout: 15000 }); return page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__prints.at(-1).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ''); return d.textContent; }); };
  await page.addInitScript(() => { window.__prints = []; window.open = () => { const doc = { _h: '', open() { this._h = ''; }, write(h) { this._h += h; }, close() { window.__prints.push(this._h); }, querySelector() { return null; }, title: '' }; return { document: doc, focus() {}, print() {}, close() {}, addEventListener() {} }; }; });
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  // API de series de tiempo simulada: caída al principio (se usa la tabla incluida) y después con noviembre 2026.
  let apiMode = 'down', apiCalls = 0;
  const SERIES = [['2026-05-01', 11607.3937], ['2026-09-01', 12514.1508], ['2026-10-01', 12785.9321], ['2026-11-01', 12977.7211], ['2026-12-01', 13300]];
  await page.route(/apis\.datos\.gob\.ar/, r => { apiCalls++; if (apiMode === 'down') return r.abort(); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ data: SERIES, meta: [{}, { field: { id: '148.3_INIVELNAL_DICI_M_26' } }] }) }); });
  const nav = (fn, trade = 'gas') => page.evaluate(async ([f, t]) => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration', 'gas', 'construction', 'plumbing'], currentTrade: t }); await app.navigate(f); }, [fn, trade]);
  const row = name => page.$$eval('.labor-price-row', (rows, n) => (rows.find(r => r.textContent.includes(n)) || {}).textContent || '', name);
  const ar = n => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(n);
  const has = (txt, n) => txt.replace(/\s+/g, ' ').includes('$ ' + ar(n)) || txt.includes(ar(n));
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await nav('labor'); await page.waitForSelector('[data-ipc-panel]'); await page.waitForTimeout(600);
    let panel = await text('[data-ipc-panel]');
    check('recuadro IPC: activo por defecto, hasta noviembre 2026 con la tabla incluida (sin conexión con el INDEC)', /noviembre 2026/.test(panel) && /tabla incluida/.test(panel) && await page.isChecked('#ipc-enabled'), panel);
    const boca = Math.round(301164.10 * 12977.7211 / 11607.3937);
    let b = await row('Conexión básica por boca');
    check(`Gas (CAGP mayo 2026) actualizado a noviembre: ${ar(boca)} (+11,8 %)`, has(b, boca) && /actualizado por IPC a noviembre 2026 \(\+11,8 %\)/.test(b) && /CAGP/.test(b), b.replace(/\s+/g, ' ').slice(0, 300));
    const region = await text('.labor-region-meta');
    check('recuadro de la región: dice hasta qué mes se actualizó', /Actualizado por IPC del INDEC a noviembre 2026/.test(region), region);
    // Precio propio: no se ajusta
    promptValue = 400000; await page.click('.labor-price-row:has-text("Instalación de calefactor de tiro balanceado horizontal") [data-editavg]'); promptValue = null; await page.waitForTimeout(400);
    let mine = await row('tiro balanceado horizontal');
    check('precio cargado por el usuario: queda igual, sin IPC', has(mine, 400000) && /Valor personalizado/.test(mine) && !/IPC/.test(mine), mine.replace(/\s+/g, ' ').slice(0, 200));
    // Se agrega al presupuesto con el valor del momento
    await page.click('.labor-price-row:has-text("Conexión básica por boca") [data-add]'); await page.waitForTimeout(400);
    // Llega el IPC de diciembre
    apiMode = 'ok'; await page.click('#ipc-refresh'); await page.waitForFunction(() => /diciembre 2026/.test(document.querySelector('[data-ipc-panel]')?.textContent || ''), null, { timeout: 10000 });
    panel = await text('[data-ipc-panel]');
    check('Buscar IPC nuevo: trae diciembre 2026 de datos.gob.ar y lo guarda', /diciembre 2026/.test(panel) && /consultado el/.test(panel) && apiCalls >= 2, panel);
    const cache = await page.evaluate(async () => (await (await import('/src/db.js')).get('settings', 'labor-ipc-cache'))?.value?.data?.['2026-12']);
    check('caché local del IPC', cache === 13300, String(cache));
    const cano = Math.round(37646.62 * 13300 / 11607.3937);
    let c = await row('Cañería a la vista');
    check(`catálogo con diciembre: ${ar(cano)}`, has(c, cano) && /diciembre 2026/.test(c), c.replace(/\s+/g, ' ').slice(0, 300));
    const quoteLine = await text('.labor-quote-panel');
    check('el ítem ya agregado al presupuesto conserva su precio', has(quoteLine, boca), quoteLine.replace(/\s+/g, ' ').slice(0, 300));
    // Desactivar
    await page.click('#ipc-enabled'); await page.waitForTimeout(500);
    c = await row('Cañería a la vista');
    check('desactivado: valor original de la lista (37.647)', has(c, 37647) && !/IPC/.test(c), c.replace(/\s+/g, ' ').slice(0, 200));
    await page.reload(); await page.waitForTimeout(800); await tourOff(); await nav('labor'); await page.waitForSelector('[data-ipc-panel]');
    check('la preferencia queda guardada', !(await page.isChecked('#ipc-enabled')) && /Desactivado/.test(await text('[data-ipc-panel]')));
    await page.click('#ipc-enabled'); await page.waitForTimeout(500);
    // Los demás oficios
    await nav('labor', 'electricity'); await page.waitForSelector('[data-ipc-panel]'); await page.waitForTimeout(400);
    const e = await row('Canalización metálica embutida por boca');
    check('Electricidad: AAIERIC/Electro Instalador actualizados por IPC', /actualizado por IPC a diciembre 2026/.test(e), e.replace(/\s+/g, ' ').slice(0, 300));
    await page.selectOption('#labor-region', 'region-salta'); await page.waitForTimeout(400);
    const s = await row('Canalización metálica embutida por boca');
    const salta = Math.round(18200 * 13300 / 8052.9927);
    check(`Electricidad Salta (lista febrero 2025): ${ar(salta)}`, has(s, salta), s.replace(/\s+/g, ' ').slice(0, 300));
    await nav('labor', 'refrigeration'); await page.waitForSelector('[data-ipc-panel]'); await page.waitForTimeout(400);
    const rf = await row('Instalación de split de 3.000 frigorías');
    check('Refrigeración: CAR y CAIM actualizados por IPC', /actualizado por IPC a diciembre 2026/.test(rf), rf.replace(/\s+/g, ' ').slice(0, 300));
    await nav('labor', 'construction'); await page.waitForSelector('[data-ipc-panel]'); await page.waitForTimeout(400);
    const cn = await row('Revoque fino');
    check('Construcción: UTN octubre 2026 actualizado por IPC', has(cn, Math.round(12507.26 * 13300 / 12785.9321)), cn.replace(/\s+/g, ' ').slice(0, 300));
    await nav('labor', 'plumbing'); await page.waitForSelector('[data-ipc-panel]'); await page.waitForTimeout(400);
    const pl = await page.$$eval('.labor-price-row', rows => rows.map(r => r.textContent).join(' | '));
    check('Plomería: UTN rubro 26 actualizado por IPC', /actualizado por IPC a diciembre 2026/.test(pl), pl.replace(/\s+/g, ' ').slice(0, 300));
    if (process.env.SHOT) { await page.setViewportSize({ width: 1180, height: 900 }); await nav('labor', 'gas'); await page.waitForSelector('[data-ipc-panel]'); await page.waitForTimeout(500); const el = await page.$('.labor-toolbar'); const box = await el.boundingBox(); await page.screenshot({ path: process.env.SHOT, clip: { x: box.x - 10, y: box.y - 10, width: box.width + 20, height: Math.min(780, box.height + 380) } }); }
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (err) { check('ejecución sin excepciones', false, String(err)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
