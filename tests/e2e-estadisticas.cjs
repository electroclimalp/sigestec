// E2E Cambio 172 (v0.6.34): contador de visitas y estadísticas de uso, con Supabase simulado.
// Comprueba: las pruebas automáticas no suman visitas; un invitado suma una visita anónima (sin sesión) y no se
// cuenta dos veces en la misma pestaña; el recuadro y la pantalla de estadísticas aparecen solo en la cuenta del
// dueño; con sesión la visita viaja con la sesión; aviso claro si falta el SQL 007.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2] || path.join(__dirname, '..');
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
const day = n => { const d = new Date(Date.now() - n * 86400000); return d.toISOString().slice(0, 10); };
const STATS = { generated_at: new Date().toISOString(), today: day(0),
  users: { total: 1234, confirmed: 1100, new_7: 12, new_30: 80, active_7: 150, active_30: 420, with_cloud_data: 300 },
  visits: { today: 37, last_7: 210, last_30: 900, total: 5000, since: day(29) },
  devices: { total: 2000, active_7: 180, active_30: 600 },
  daily: Array.from({ length: 30 }, (_, i) => ({ day: day(29 - i), opens: (i * 7) % 40, new_devices: i % 3 })),
  signups_daily: Array.from({ length: 30 }, (_, i) => ({ day: day(29 - i), count: i % 4 })) };

srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-est-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const errors = [];
  const user = { id: 'u1', email: 'juan@ejemplo.com', email_confirmed_at: '2026-12-07T10:00:00Z', user_metadata: {}, app_metadata: { provider: 'email', providers: ['email'] } };
  let signedIn = false, isOwner = false, statsMode = 'ok'; const visits = []; let statsCalls = 0;
  await ctx.route(/supabase\.co/, async r => { const u = new URL(r.request().url()); const req = r.request();
    const json = (status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (u.pathname === '/auth/v1/settings') return json(200, { external: { google: false, email: true } });
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') { signedIn = true; return json(200, { access_token: 'acc-' + Date.now(), refresh_token: 'ref', expires_in: 3600, token_type: 'bearer', user }); }
    if (u.pathname === '/auth/v1/user' && signedIn) return json(200, user);
    if (u.pathname === '/rest/v1/rpc/get_my_platform_access') return json(200, isOwner ? { role: 'platform_owner', user_id: 'u1', aal: 'aal1', mfa_required: true } : null);
    if (u.pathname === '/rest/v1/rpc/record_visit') { visits.push({ body: JSON.parse(req.postData() || '{}'), auth: req.headers()['authorization'] || '' }); return json(200, true); }
    if (u.pathname === '/rest/v1/rpc/get_usage_stats') { statsCalls++;
      if (statsMode === 'missing') return json(404, { code: 'PGRST202', message: 'Could not find the function public.get_usage_stats without parameters in the schema cache' });
      if (!isOwner) return json(403, { code: '42501', message: 'USAGE_STATS_FORBIDDEN' });
      return json(200, STATS); }
    if (/\/rest\/v1\//.test(u.pathname)) return json(200, []);
    return json(401, { msg: 'sin sesión' }); });
  const newPage = async (countInTests = true) => { const p = await ctx.newPage(); if (countInTests) await p.addInitScript(() => { window.__SIGESTEC_COUNT_VISITS_IN_TESTS = true; });
    p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/status of 40[0-4]/.test(m.text())) errors.push(m.text()); }); return p; };
  const tourOff = p => p.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"],.modal-backdrop').forEach(n => n.remove()));

  // 1) Prueba automática sin permiso explícito: no suma.
  let page = await newPage(false); await page.goto(url); await page.waitForSelector('#access-guest'); await page.waitForTimeout(500);
  check('las pruebas automáticas no suman visitas', visits.length === 0, JSON.stringify(visits)); await page.close();

  // 2) Invitado: una visita anónima, una sola vez por pestaña.
  page = await newPage(); await page.goto(url); await page.waitForSelector('#access-guest'); await page.waitForTimeout(600);
  const v0 = visits[0];
  check('al abrir como invitado se anota una visita con un código al azar y sin sesión', visits.length === 1 && /^[0-9a-f-]{36}$/.test(v0?.body?.p_visitor || '') && !v0.auth, JSON.stringify(visits));
  await page.reload(); await page.waitForSelector('#access-guest'); await page.waitForTimeout(500);
  check('recargar en la misma pestaña no vuelve a contar', visits.length === 1, String(visits.length));
  await page.click('#access-guest'); await page.waitForSelector('#setup-form', { timeout: 10000 });
  await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff(page);
  check('invitado: no ve el recuadro de estadísticas', !(await page.$('#usage-home')) && !(await page.$('.usage-home-card')));
  await page.close();

  // 3) Otra pestaña: se cuenta de nuevo, con el mismo código del equipo.
  page = await newPage(); await page.goto(url); await page.waitForSelector('.welcome'); await page.waitForTimeout(600); await tourOff(page);
  check('otra apertura (pestaña nueva) suma, con el mismo código del equipo', visits.length === 2 && visits[1].body.p_visitor === v0.body.p_visitor, JSON.stringify(visits));
  check('pidió estadísticas sin ser dueño: nunca', statsCalls === 0, String(statsCalls));

  // 4) Cuenta común (no dueño): no ve nada.
  await page.click('#account-shortcut'); await page.waitForTimeout(400);
  await page.click('#account-login').catch(() => {}); await page.fill('#account-auth-form [name=email]', 'juan@ejemplo.com'); await page.fill('#account-auth-form [name=password]', 'clave-segura'); await page.click('#account-auth-form [type=submit]'); await page.waitForTimeout(1200);
  await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.renderHome(); }); await page.waitForTimeout(300);
  check('cuenta que no es del dueño: no ve el recuadro', !(await page.$('#usage-home')));
  await page.close();

  // 5) Cuenta del dueño en una pestaña nueva: la visita viaja con la sesión y aparece el recuadro.
  isOwner = true;
  page = await newPage(); await page.goto(url); await page.waitForSelector('.welcome'); await page.waitForSelector('.usage-home-numbers', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(300); await tourOff(page);
  const last = visits[visits.length - 1];
  check('con sesión, la visita viaja con la sesión (para contar personas activas)', visits.length === 3 && /^Bearer acc-/.test(last.auth), JSON.stringify(last));
  const cardText = await page.$eval('#usage-home', n => n.textContent).catch(() => '');
  check('dueño: el inicio muestra el recuadro con usuarios, activos y visitas', /1\.234/.test(cardText) && /420/.test(cardText) && /37/.test(cardText) && /5\.000/.test(cardText) && /solo vos lo ves/.test(cardText), cardText);
  check('no aparece la vieja tarjeta «Administración de plataforma» (pedía código TOTP)', !(await page.$('[data-module="platform-admin"]')) && !/Administración de plataforma/.test(await page.textContent('main, #app, body')));
  check('el recuadro va arriba de las áreas de trabajo', await page.evaluate(() => { const c = document.querySelector('#usage-home'); const g = document.querySelector('.module-grid'); return !!(c && g && (c.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
  await page.click('.usage-home-card'); await page.waitForSelector('.usage-tiles', { timeout: 8000 }).catch(() => {});
  const detail = await page.$eval('#app, main, body', n => n.innerText).catch(() => '');
  check('pantalla de detalle: título, totales y explicación', /Estadísticas de uso/.test(detail) && /Usuarios registrados/.test(detail) && /1\.234/.test(detail) && /Equipos distintos/.test(detail) && /Cómo se cuenta/.test(detail), detail.slice(0, 300));
  check('dos gráficos de 30 barras cada uno', await page.$$eval('svg.usage-bars', s => s.length === 2 && s.every(x => x.querySelectorAll('rect').length === 30)));
  await page.screenshot({ path: path.join(os.tmpdir(), 'sg-estadisticas.png'), fullPage: true });
  await page.click('.sigestec-section-nav [data-nav-back], #back-home'); await page.waitForSelector('.welcome');
  check('«Atrás» vuelve al inicio', !!(await page.$('#usage-home')));

  // 6) Falta el SQL 007.
  statsMode = 'missing'; await page.evaluate(() => localStorage.removeItem('sigestec-usage-stats-cache'));
  await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.navigate('usage-stats'); }); await page.waitForTimeout(700);
  const miss = await page.$eval('#usage-body', n => n.textContent).catch(() => '');
  check('si falta el SQL 007, lo dice en palabras simples', /Falta aplicar en Supabase el SQL del contador \(archivo 007\)/.test(miss), miss);
  await page.setViewportSize({ width: 390, height: 844 });
  statsMode = 'ok'; await page.evaluate(async () => { const { app } = await import('/src/app-context.js'); await app.navigate('home'); }); await page.waitForSelector('.usage-home-numbers', { timeout: 8000 }).catch(() => {});
  await page.screenshot({ path: path.join(os.tmpdir(), 'sg-estadisticas-movil.png') });
  check('celular: el recuadro entra en dos columnas sin desbordar', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`);
  await ctx.close(); srv.close(); process.exit(results.every(Boolean) ? 0 : 1);
});
