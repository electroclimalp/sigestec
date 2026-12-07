// E2E Cambio 119 (v0.6.12): ingreso con Google (PKCE) simulado de punta a punta, botón Ingresar/Mi perfil y mostrar contraseña.
// Supabase y Google se reemplazan por respuestas interceptadas: se comprueba lo que la app envía y cómo reacciona.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os'); const crypto = require('crypto');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-google-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]/.test(m.text())) errors.push(m.text()); }); page.on('dialog', d => d.accept());
  const user = { id: 'u1', email: 'juan@ejemplo.com', email_confirmed_at: '2026-12-07T10:00:00Z', user_metadata: { full_name: 'Juan Pablo Roig' }, app_metadata: { provider: 'google', providers: ['google'] } };
  let googleEnabled = false, signedIn = false, authorizeParams = null, tokenBody = null;
  await page.route(/supabase\.co/, async r => { const u = new URL(r.request().url());
    if (u.pathname === '/auth/v1/settings') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ external: { google: googleEnabled, email: true } }) });
    if (u.pathname === '/auth/v1/authorize') { authorizeParams = Object.fromEntries(u.searchParams); return r.fulfill({ status: 302, headers: { location: `${authorizeParams.redirect_to}?code=codigo-123` } }); }
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'pkce') { tokenBody = JSON.parse(r.request().postData() || '{}'); signedIn = true; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'acc', refresh_token: 'ref', expires_in: 3600, token_type: 'bearer', user }) }); }
    if (u.pathname === '/auth/v1/user' && signedIn) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(user) });
    if (u.pathname === '/auth/v1/logout') { signedIn = false; return r.fulfill({ status: 204, body: '' }); }
    if (/get_my_platform_access/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }); });
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));

  await page.goto(url); await page.waitForSelector('#access-guest');
  check('cabecera sin sesión: dice «Ingresar» y ya no usa el símbolo anterior', (await text('#account-shortcut .account-label')) === 'Ingresar' && !(await text('#account-shortcut')).includes('♙') && !!(await page.$('#account-shortcut svg')));
  check('pantalla de acceso: botón «Continuar con Google» junto a las opciones de correo', !!(await page.$('#access-google')) && !!(await page.$('#access-create')) && !!(await page.$('#access-login')));
  await page.click('#access-login');
  check('contraseña oculta al empezar', (await page.getAttribute('#access-auth-form [name=password]', 'type')) === 'password');
  await page.fill('#access-auth-form [name=password]', 'clave-secreta'); await page.click('#access-auth-form .password-toggle');
  check('«Mostrar» deja ver la contraseña escrita', (await page.getAttribute('#access-auth-form [name=password]', 'type')) === 'text' && (await text('#access-auth-form .password-toggle')) === 'Ocultar' && (await page.inputValue('#access-auth-form [name=password]')) === 'clave-secreta');
  await page.click('#access-auth-form .password-toggle');
  check('«Ocultar» la vuelve a tapar', (await page.getAttribute('#access-auth-form [name=password]', 'type')) === 'password');
  await page.click('#access-create');
  check('crear cuenta: también tiene mostrar/ocultar y aviso de 8 caracteres', !!(await page.$('#access-auth-form .password-toggle')) && /Mínimo 8/.test(await text('#access-auth-form')));

  await page.click('#access-google'); await page.waitForTimeout(400);
  check('Google sin habilitar en Supabase: avisa y no sale de la app', /todavía no está habilitado/.test(await text('#access-google-status')) && page.url().startsWith(url) && !authorizeParams);

  googleEnabled = true;
  await Promise.all([page.waitForURL(u => u.toString().startsWith(url), { timeout: 10000 }), page.click('#access-google')]);
  await page.waitForSelector('#setup-form', { timeout: 10000 });
  const pkce = authorizeParams || {};
  check('redirige a Supabase con provider=google y PKCE s256', pkce.provider === 'google' && pkce.code_challenge_method === 's256' && /^[A-Za-z0-9_-]{43}$/.test(pkce.code_challenge || ''));
  check('vuelve a la misma dirección de la app', pkce.redirect_to === url);
  const expected = tokenBody?.code_verifier ? crypto.createHash('sha256').update(tokenBody.code_verifier).digest('base64url') : '';
  check('canjea el código con el verificador correcto (el desafío coincide)', tokenBody?.auth_code === 'codigo-123' && expected === pkce.code_challenge);
  check('limpia ?code= de la barra de direcciones', !page.url().includes('code='));
  check('configuración inicial: propone nombre y correo de la cuenta de Google', (await page.inputValue('#setup-form [name=name]')) === 'Juan Pablo Roig' && (await page.inputValue('#setup-form [name=email]')) === 'juan@ejemplo.com');
  const st = await page.evaluate(async () => { const { get } = await import('/src/db.js'); return { mode: (await get('settings', 'access-mode'))?.value, session: !!(await get('sync_state', 'auth-session'))?.value?.access_token, pkce: !!(await get('sync_state', 'oauth-pkce')) }; });
  check('queda la sesión guardada, en modo cuenta, y se borra el verificador', st.mode === 'account' && st.session && !st.pkce);
  await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
  check('cabecera con sesión: iniciales + «Mi perfil»', (await text('#account-shortcut .account-label')) === 'Mi perfil' && (await text('#account-shortcut .account-initials')) === 'JP' && /juan@ejemplo\.com/.test(await page.getAttribute('#account-shortcut', 'title')));
  await page.click('#account-shortcut'); await page.waitForSelector('#profile-summary');
  check('Mi perfil: muestra la cuenta y que ingresás con Google', /Cuenta conectada/.test(await text('#profile-account')) && /Ingresás con: Google/.test(await text('#profile-account')));
  await page.click('#account-logout'); await page.waitForTimeout(500);
  check('cerrar sesión: el botón vuelve a «Ingresar» y Mi perfil ofrece Google y correo', (await text('#account-shortcut .account-label')) === 'Ingresar' && !!(await page.$('#account-google')) && !!(await page.$('#account-login')));
  await page.click('#account-login');
  await page.fill('#account-auth-form [name=password]', 'otra'); await page.click('#account-auth-form .password-toggle');
  check('Mi perfil › Iniciar sesión: también se puede ver la contraseña', (await page.getAttribute('#account-auth-form [name=password]', 'type')) === 'text');

  await page.goto(url + '?error=access_denied&error_description=El+usuario+cancel%C3%B3+el+acceso'); await page.waitForSelector('#profile-summary', { timeout: 10000 });
  check('si Google devuelve un error: se muestra en Mi perfil y se limpia la dirección', /No se pudo ingresar con Google: El usuario canceló el acceso/.test(await text('[role=alert]')) && !page.url().includes('error='));
  await page.goto(url + '?code=reusado'); await page.waitForSelector('#profile-summary', { timeout: 10000 });
  check('código sin verificador (otra ventana o ya usado): explica y no inicia sesión', /otra ventana o ya fue usado/.test(await text('[role=alert]')) && (await text('#account-shortcut .account-label')) === 'Ingresar');

  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`);
  await ctx.close(); srv.close(); process.exit(results.every(Boolean) ? 0 : 1);
});
