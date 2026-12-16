// E2E Cambio 188 (v0.6.45): ingreso directo con Google (id_token) en la dirección propia, sin pasar por supabase.co.
// Uso: node tests/e2e-google-directo.cjs <carpeta raíz>
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os'); const crypto = require('crypto');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-gdir-')), { serviceWorkers: 'block' });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  let tokenBody = null, authorizeHit = false;
  await page.route(/supabase\.co/, async r => { const u = new URL(r.request().url());
    if (u.pathname === '/auth/v1/settings') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ external: { google: true, email: true } }) });
    if (u.pathname === '/auth/v1/authorize') { authorizeHit = true; return r.fulfill({ status: 400, body: '' }); }
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'id_token') { tokenBody = JSON.parse(r.request().postData()); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'at', refresh_token: 'rt', expires_in: 3600, user: { id: 'u1', email: 'ana@example.com', app_metadata: { provider: 'google', providers: ['google'] } } }) }); }
    if (u.pathname === '/auth/v1/user') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'u1', email: 'ana@example.com', app_metadata: { provider: 'google', providers: ['google'] } }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  try {
    await page.goto(url); await page.waitForSelector('#access-guest');
    const nav = await page.evaluate(async () => { const m = await import('/src/supabase-auth.js'); let to = ''; await m.startGoogleSignIn({ clientId: 'cliente-123.apps.googleusercontent.com', direct: true, navigate: u => { to = u; } }); return to; });
    const g = new URL(nav);
    check('Va directo a accounts.google.com (no a supabase.co)', g.origin === 'https://accounts.google.com' && !authorizeHit, nav);
    check('Pide id_token con el ID de cliente y vuelve a esta página', g.searchParams.get('response_type') === 'id_token' && g.searchParams.get('client_id') === 'cliente-123.apps.googleusercontent.com' && g.searchParams.get('redirect_uri') === url);
    const hashedNonce = g.searchParams.get('nonce'), state = g.searchParams.get('state');
    check('Nonce cifrado (64 hex) y state presentes', /^[0-9a-f]{64}$/.test(hashedNonce) && state && state.length > 20);
    // Vuelta de Google con un state equivocado: no ingresa.
    await page.goto('about:blank'); await page.goto(url + '#id_token=falso&state=otro'); await page.waitForTimeout(1200);
    check('State que no coincide: no ingresa ni llama a Supabase', !tokenBody && /otra ventana/.test(await page.textContent('body')));
    // Nuevo intento y vuelta correcta.
    const nav2 = await page.evaluate(async () => { const m = await import('/src/supabase-auth.js'); let to = ''; await m.startGoogleSignIn({ clientId: 'cliente-123.apps.googleusercontent.com', direct: true, navigate: u => { to = u; } }); return to; });
    const g2 = new URL(nav2);
    await page.goto('about:blank'); await page.goto(url + `#id_token=TOKEN.DE.GOOGLE&state=${encodeURIComponent(g2.searchParams.get('state'))}&authuser=0`);
    await page.waitForFunction(() => !location.hash, null, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(1200);
    check('Le pasa el id_token a Supabase con el nonce original', tokenBody?.provider === 'google' && tokenBody?.id_token === 'TOKEN.DE.GOOGLE' && crypto.createHash('sha256').update(tokenBody.nonce).digest('hex') === g2.searchParams.get('nonce'), JSON.stringify(tokenBody));
    check('La dirección queda limpia (sin #id_token)', !/id_token/.test(page.url()), page.url());
    const sess = await page.evaluate(async () => (await (await import('/src/db.js')).get('sync_state', 'auth-session'))?.value?.access_token);
    check('Sesión guardada', sess === 'at');
    // Sin ID de cliente o en otra dirección se usa el ingreso de siempre.
    const legacy = await page.evaluate(async () => { const m = await import('/src/supabase-auth.js'); return [m.useDirectGoogle(location, ''), m.useDirectGoogle({ origin: 'https://electroclimalp.github.io' }, 'x'), m.useDirectGoogle({ origin: 'https://sigestec.electroclima.ar' }, 'x')]; });
    check('Sin ID de cliente o en github.io: flujo de siempre; en sigestec.electroclima.ar: directo', legacy[0] === false && legacy[1] === false && legacy[2] === true, JSON.stringify(legacy));
  } catch (e) { check('sin excepciones', false, e.stack); }
  check('Sin errores de página', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  console.log(`${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
});
