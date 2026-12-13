// E2E Cambio 174 (v0.6.36): Calculadora eléctrica, sin cliente ni trabajo. Cambio 176: ahora se abre en la Calculadora por oficio.
// Comprueba: tarjeta en Electricidad; caída de tensión en «Elegir cable» y «Verificar un cable»; la forma de instalación
// carga sola temperatura y conductor; modo clase con paso a paso (recordado); jabalinas: resistencia, cantidad necesaria,
// Wenner; Atrás vuelve; PC y celular sin desborde ni errores.
// Uso: node tests/e2e-calculadora.cjs <carpeta raíz> [carpeta de capturas]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = process.argv[2] || path.join(__dirname, '..'); const shots = process.argv[3];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  for (const vp of [{ name: 'pc', viewport: { width: 1280, height: 900 } }, { name: 'celular', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 }]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor || 1 });
    const page = await ctx.newPage(); const errors = []; const tag = `[${vp.name}]`;
    page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|supabase/.test(m.text())) errors.push(m.text()); });
    await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
    const text = s => page.textContent(s);
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest'); await page.waitForSelector('#setup-form');
    await page.fill('#setup-form [name=name]', 'Técnico Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"],.modal-backdrop').forEach(n => n.remove()));
    await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ ...app.workspaceConfig, currentTrade: 'electricity' }); await app.navigate('field'); });
    await page.waitForSelector('#open-electric-calc'); check(`${tag} Electricidad muestra la Calculadora eléctrica junto a DPMS, mediciones y unifilar`, !!(await page.$('#open-dpms')) && !!(await page.$('#open-unifilar')));
    if (shots && vp.name === 'pc') await page.screenshot({ path: path.join(shots, 'electricidad-con-calculadora.png') });
    await page.click('#open-electric-calc'); await page.waitForSelector('[data-calc=cable]');
    // Caída de tensión: elegir cable
    await page.click('[data-calc=cable]'); await page.waitForSelector('#ec-form');
    await page.fill('[name=power]', '3000'); await page.fill('[name=cosphi]', '0.9'); await page.fill('[name=length]', '40');
    let out = await text('#ec-result');
    check(`${tag} TUG 3000 W a 40 m embutido → 4 mm² por caída, ITM 16 A`, /Va cable de 4 mm²/.test(out) && /caída de tensión/.test(out) && /16 A/.test(out), out);
    check(`${tag} sin modo clase no se ve el paso a paso`, !(await page.$('.ec-steps')));
    await page.selectOption('[name=installation]', 'enterrado');
    check(`${tag} subterráneo enterrado carga 25 °C de suelo y conductor rígido`, (await page.inputValue('[name=ambient]')) === '25' && (await page.inputValue('[name=conductor]')) === 'rigid' && /Temperatura del suelo/.test(await text('#ec-amb-label')));
    await page.selectOption('[name=installation]', 'embutido');
    check(`${tag} embutido vuelve a 40 °C de aire`, (await page.inputValue('[name=ambient]')) === '40');
    await page.selectOption('[name=circuitType]', 'tue'); check(`${tag} TUE pone 5 % de caída`, (await page.inputValue('[name=limit]')) === '5');
    await page.selectOption('[name=circuitType]', 'tug');
    await page.check('#ec-class'); await page.waitForSelector('.ec-steps');
    const steps = await text('.ec-steps');
    check(`${tag} modo clase: fórmula de caída y cláusulas`, /ΔU = 2 · I · l · \(R · cos φ \+ X · sen φ\)/.test(steps) && /770\.19\.6/.test(steps) && /Tabla 770\.16\.I/.test(steps), steps.slice(0, 300));
    if (shots) await page.screenshot({ path: path.join(shots, `caida-elegir-${vp.name}.png`), fullPage: true });
    // Verificar cable
    await page.check('[name=mode][value=verify]'); await page.selectOption('[name=section]', '2.5');
    out = await text('#ec-result');
    check(`${tag} verificar 2,5 mm² a 40 m: pasa el 3 % y avisa`, /pasa el 3 %/.test(out) && /Largo máximo/.test(out), out);
    if (shots) await page.screenshot({ path: path.join(shots, `caida-verificar-${vp.name}.png`), fullPage: true });
    check(`${tag} sin desborde horizontal (cable)`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
    await page.click('[data-nav-back]'); await page.waitForSelector('[data-calc=pat]');
    check(`${tag} modo clase queda recordado`, await page.isChecked('#ec-class'));
    // Jabalinas
    await page.click('[data-calc=pat]'); await page.waitForSelector('#ec-form');
    out = await text('#ec-result');
    check(`${tag} 1 jabalina 14,6 × 1,5 m en suelo árido ≈ 303 Ω, no llega a 100 Ω, 10 R = 3,2 m`, /303,1 Ω/.test(out) && /no alcanza 100 Ω/.test(out) && /3,2 m/.test(out), out);
    await page.check('[name=mode][value=count]'); await page.fill('[name=length]', '2'); await page.fill('[name=spacing]', '4'); await page.selectOption('[name=target]', '40');
    out = await text('#ec-result');
    check(`${tag} ¿cuántas? 2 m separadas 4 m para 40 Ω → 8 jabalinas`, /Hacen falta 8 jabalinas/.test(out), out);
    check(`${tag} modo clase PAT: Dwight y mutuas`, /R1 = ρ \/ \(2π · L\)/.test(await text('.ec-steps')) && /R = \(n · R1 \+ Σ Rm\) \/ n²/.test(await text('.ec-steps')));
    if (shots) await page.screenshot({ path: path.join(shots, `jabalinas-${vp.name}.png`), fullPage: true });
    await page.selectOption('[name=soil]', 'medida'); await page.fill('[name=wennerA]', '3'); await page.fill('[name=wennerR]', '10');
    check(`${tag} Wenner: ρ = 2π·a·R = 188,5 Ω·m`, /188,5 Ω·m/.test(await text('#ec-result')));
    check(`${tag} sin desborde horizontal (PAT)`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
    await page.click('[data-nav-back]'); await page.waitForSelector('[data-calc=cable]'); await page.click('[data-nav-back]'); await page.waitForSelector('.welcome');
    check(`${tag} Atrás vuelve al índice de la calculadora y de ahí al inicio`, true);
    check(`${tag} sin errores en la consola`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  const failed = results.filter(x => !x).length; console.log(failed ? `${failed} de ${results.length} FALLARON` : `Todo OK (${results.length} comprobaciones)`); process.exit(failed ? 1 : 0);
});
