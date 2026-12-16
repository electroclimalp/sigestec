// E2E Cambio 186 (v0.6.43): mudanza a sigestec.electroclima.ar. Dos servidores locales simulan la dirección vieja y la nueva.
// Uso: node tests/e2e-mudanza.cjs <carpeta raíz> [carpeta de capturas]   (MOBILE=1 para celular)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2], shots = process.argv[3] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const serve = () => new Promise(res => { const s = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }); s.listen(0, () => res(s)); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
(async () => {
  const oldSrv = await serve(), newSrv = await serve(), plain = await serve();
  const OLD = `http://localhost:${oldSrv.address().port}`, NEW = `http://localhost:${newSrv.address().port}`, PLAIN = `http://localhost:${plain.address().port}/`;
  const mobile = process.env.MOBILE === '1';
  const opts = { serviceWorkers: 'block', viewport: mobile ? { width: 412, height: 860 } : { width: 1180, height: 900 }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 };
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-mudanza-')), opts);
  await ctx.addInitScript(([OLD, NEW]) => { const port = location.port; window.__SIGESTEC_MUDANZA__ = { newUrl: NEW + '/', newHost: 'sigestec.electroclima.ar', oldOrigins: [OLD], oldUrl: OLD + '/', moveDate: '2099-12-31', preview: location.origin === OLD ? 'vieja' : location.origin === NEW ? 'nueva' : '' }; }, [OLD, NEW]);
  await ctx.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const errors = [], dialogs = []; const watch = p => { p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); }); p.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); };
  ctx.on('page', watch);
  const page = ctx.pages()[0] || await ctx.newPage(); watch(page);
  const shot = async (p, name) => { if (shots) await p.screenshot({ path: path.join(shots, name), fullPage: false }); };
  const sfx = mobile ? 'celular' : 'pc';
  try {
    // ---------- Sin pedirlo, en localhost no aparece nada ----------
    await page.goto(PLAIN); await page.waitForSelector('#access-guest');
    check('localhost sin pedirlo: sin franja de mudanza', !(await page.$('.mudanza-gate')));
    await page.waitForTimeout(600); check('localhost sin pedirlo: sin aviso', !(await page.$('.mudanza-overlay')));

    // ---------- Dirección vieja: invitado con datos ----------
    await page.goto(OLD + '/'); await page.waitForSelector('#access-guest');
    check('Vieja, bienvenida: franja «tiene dirección nueva»', /dirección nueva/.test(await page.$eval('.mudanza-gate', n => n.textContent).catch(() => '')));
    await page.waitForSelector('.mudanza-overlay'); await shot(page, `mudanza-bienvenida-vieja-${sfx}.png`);
    await page.click('[data-mudanza-close]');
    await page.click('#access-guest'); await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Ana Técnica'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700);
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); await put('settings', { key: 'help-tour-completed', value: true }); document.querySelectorAll('.help-tour-overlay:not(.mudanza-overlay)').forEach(n => n.remove()); });
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); await put('clients', { id: 'cli-m', type: 'person', firstName: 'Rosa', lastName: 'Mudanza', createdAt: new Date().toISOString() }); });
    await page.reload(); await page.waitForTimeout(1200);
    check('Vieja: cerrado hoy, no vuelve a aparecer', !(await page.$('.mudanza-overlay')));
    await page.evaluate(async () => (await import('/src/mudanza.js')).showMoveNotice({ force: true }));
    await page.waitForSelector('.mudanza-overlay');
    const txt = await page.$eval('.mudanza-overlay', n => n.textContent);
    check('Aviso: dice la dirección nueva', /sigestec\.electroclima\.ar/.test(txt));
    check('Aviso: invitado → «Llevar mis datos»', /Llevar mis datos/.test(txt) && /solo en este navegador/.test(txt));
    check('Aviso: recuerda reinstalar la app', /instalala de nuevo/.test(txt));
    await shot(page, `mudanza-aviso-vieja-${sfx}.png`);
    const movedTxt = await page.evaluate(async () => { const m = await import('/src/mudanza.js'); const keep = m.MUDANZA.moveDate; m.MUDANZA.moveDate = '2000-01-01'; document.querySelector('.mudanza-overlay').remove(); await m.showMoveNotice(); const t = document.querySelector('.mudanza-overlay')?.textContent || ''; document.querySelector('.mudanza-overlay')?.remove(); m.MUDANZA.moveDate = keep; await m.showMoveNotice({ force: true }); return t; });
    check('Pasada la fecha: «se mudó» aunque se haya cerrado hoy', /SIGESTEC se mudó/.test(movedTxt) && /Cerrar/.test(movedTxt), movedTxt);

    // Descargar mi copia
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-mudanza-download]')]);
    const backupPath = path.join(os.tmpdir(), 'sg-mudanza-copia.json'); await dl.saveAs(backupPath);
    check('Descargar mi copia: archivo con el cliente', /Mudanza/.test(fs.readFileSync(backupPath, 'utf8')));

    // Llevar mis datos (pestaña nueva, sin archivos)
    const [newPage] = await Promise.all([ctx.waitForEvent('page'), page.click('[data-mudanza-transfer]')]);
    await page.waitForFunction(() => /Listo: tus datos ya están/.test(document.querySelector('[data-mudanza-status]')?.textContent || ''), null, { timeout: 20000 });
    check('Vieja: confirma «Listo»', true);
    check('Nueva: pidió confirmar la restauración', dialogs.some(d => /Restaurar\?/.test(d)));
    await newPage.waitForSelector('.welcome, #home, .module-grid', { timeout: 15000 }).catch(() => {});
    await newPage.waitForTimeout(800);
    const clients = await newPage.evaluate(async () => (await (await import('/src/db.js')).all('clients')).map(c => c.lastName));
    check('Nueva: llegó el cliente', clients.includes('Mudanza'), JSON.stringify(clients));
    check('Nueva: entra directo al inicio (no pide acceso)', !(await newPage.$('#access-guest')));
    check('Nueva: la dirección quedó limpia', !/traer-datos/.test(newPage.url()));
    await shot(newPage, `mudanza-recibido-nueva-${sfx}.png`);
    await newPage.close();

    // ---------- Dirección nueva, equipo vacío: restaurar desde archivo ----------
    const ctx2 = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-mudanza2-')), opts);
    await ctx2.addInitScript(([OLD, NEW]) => { window.__SIGESTEC_MUDANZA__ = { newUrl: NEW + '/', oldOrigins: [OLD], oldUrl: OLD + '/', preview: location.origin === NEW ? 'nueva' : '' }; }, [OLD, NEW]);
    await ctx2.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
    const p2 = ctx2.pages()[0] || await ctx2.newPage(); watch(p2);
    await p2.goto(NEW + '/'); await p2.waitForSelector('#access-guest');
    check('Nueva: bienvenida pregunta «¿Ya usabas SIGESTEC…?»', /Ya usabas SIGESTEC/.test(await p2.$eval('.mudanza-welcome', n => n.textContent).catch(() => '')));
    check('Nueva: sin franja de la vieja ni aviso', !(await p2.$('.mudanza-overlay')) && (await p2.$$('.mudanza-gate')).length === 1);
    await p2.click('.mudanza-welcome summary'); await shot(p2, `mudanza-bienvenida-nueva-${sfx}.png`);
    await p2.setInputFiles('#mudanza-file', backupPath);
    await p2.waitForSelector('.welcome, .module-grid', { timeout: 15000 }).catch(() => {}); await p2.waitForTimeout(800);
    const c2 = await p2.evaluate(async () => (await (await import('/src/db.js')).all('clients')).map(c => c.lastName));
    check('Nueva desde archivo: llegó el cliente y entra al inicio', c2.includes('Mudanza') && !(await p2.$('#access-guest')), JSON.stringify(c2));
    await ctx2.close();
  } catch (e) { check('sin excepciones', false, e.stack); }
  check('Sin errores de consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); oldSrv.close(); newSrv.close(); plain.close();
  console.log(`${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
})();
