// E2E Cambio 140: calculadoras de diagnóstico de Refrigeración (tabla PT, estática, trabajo, recalentamiento, salto térmico, carga adicional).
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2]; const shots = process.argv[3] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-diag-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); }); page.on('dialog', d => d.accept());
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const out = () => page.$eval('#rf-tool-result', n => n.textContent).catch(() => '');
  const shot = async name => { if (shots) await page.screenshot({ path: path.join(shots, name), fullPage: true }); };
  const open = async id => { if (await page.$('#back-rf-tool')) await page.click('[data-nav-back]'); await page.waitForSelector(`[data-rf-tool="${id}"]`); await page.click(`[data-rf-tool="${id}"]`); await page.waitForSelector('#rf-tool-form'); };
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration'], currentTrade: 'refrigeration' }); await app.renderHome(); });
    await tourOff(); await page.click('[data-module="field"]'); await page.waitForSelector('#open-rf-diagnostic');
    await page.click('#open-rf-diagnostic'); await page.waitForSelector('[data-rf-tool]');
    check('menú: 6 calculadoras', (await page.$$('[data-rf-tool]')).length === 6);
    await shot('diagnostico-menu.png');
    // Tabla PT
    await open('pt'); await page.fill('[name=temp]', '0');
    let t = await out(); check('PT: R410A a 0 °C ≈ 101 psi (7,0 bar)', /101 psi \(7 bar\)/.test(t), t.slice(0, 200));
    await page.selectOption('[name=gas]', 'R22'); await page.fill('[name=temp]', ''); await page.fill('[name=pressure]', '70');
    t = await out(); check('PT: R22 con 70 psi → 5 °C', /saturación es 5 °C/.test(t), t.slice(0, 200));
    await page.selectOption('[name=gas]', 'AN22 plus'); t = await out();
    check('PT: AN22 plus muestra líquido y vapor y aclara la referencia R417A', /vapor/i.test(t) && /R417A/.test(t), t.slice(0, 300));
    await shot('diagnostico-tabla-pt.png');
    // Estática
    await open('static'); await page.fill('[name=ambient]', '20');
    t = await out(); check('Estática: R410A a 20 °C ≈ 195 psi', /195 psi/.test(t), t);
    await page.fill('[name=measured]', '120'); t = await out(); check('Estática: 120 psi → más bajo de lo esperado', /más bajo/.test(t), t);
    await page.selectOption('[name=gas]', 'R410A'); await page.fill('[name=ambient]', '25'); await page.fill('[name=measured]', '137'); t = await out();
    check('Estática: avisa que 137 psi a 25 °C coincide con R22', /coincide con R22/.test(t), t);
    check('Estática: aclara que no indica si la carga es la correcta', /No dice si la carga es la correcta/.test(await page.textContent('main, body')));
    await shot('diagnostico-estatica.png');
    // Trabajo
    await open('working'); await page.fill('[name=returnT]', '27'); await page.fill('[name=outdoorT]', '35');
    t = await out(); check('Trabajo: R410A 27/35 → baja 117 a 139 psi y alta orientativa', /117 psi .* a 139 psi/.test(t) && /Alta \(condensación 45 a 51 °C\)/.test(t), t.slice(0, 300));
    await page.fill('[name=low]', '95'); await page.fill('[name=high]', '320'); t = await out();
    check('Trabajo: baja y alta bajas → sugiere falta de gas', /Falta de gas/.test(t), t);
    check('Trabajo: aclara que es orientativo', /Valores orientativos/.test(t));
    await shot('diagnostico-trabajo.png');
    // Recalentamiento
    await open('superheat'); await page.fill('[name=lowP]', '120'); await page.fill('[name=suction]', '12');
    t = await out(); check('Recalentamiento: R410A 120 psi y 12 °C → ≈ 7,3 °C normal', /Recalentamiento: 7,3 °C · Normal/.test(t), t);
    // Salto térmico
    await open('airdelta'); await page.fill('[name=returnT]', '26'); await page.fill('[name=supplyT]', '20');
    t = await out(); check('Salto térmico: 6 °C en frío → bajo', /6 °C · Bajo/.test(t), t);
    // Carga adicional
    await open('charge'); check('Carga: sugiere 15 g/m para R410A 1/4"', (await page.inputValue('[name=gpm]')) === '15');
    await page.fill('[name=length]', '12'); t = await out(); check('Carga: 12 m − 5 m × 15 g/m = 105 g', /7 m × 15 g\/m = 105 g/.test(t), t);
    await page.selectOption('[name=gas]', 'R32'); check('Carga: con R32 sugiere 12 g/m', (await page.inputValue('[name=gpm]')) === '12');
    await shot('diagnostico-carga.png');
    check('sin BTU en ninguna pantalla', !/BTU/.test(await page.textContent('body')));
    await page.click('[data-nav-back]'); await page.waitForSelector('#back-rf-tools', { state: 'attached' }); await page.click('[data-nav-back]'); await page.waitForSelector('#open-rf-diagnostic');
    check('vuelve a Refrigeración', true);
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ ...app.workspaceConfig, currentTrade: 'electricity' }); await app.navigate('field'); });
    await page.waitForSelector('#open-unifilar'); check('Electricidad: sigue igual y sin calculadoras de Refrigeración', !(await page.$('#open-rf-diagnostic')));
    check('sin errores en consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ejecución sin excepciones', false, String(e)); }
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas correctas`); process.exit(ok === results.length ? 0 : 1);
});
