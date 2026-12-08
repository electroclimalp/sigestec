// E2E Cambio 120 (v0.6.13): eliminar la cuenta desde Mi perfil › Cuenta y acceso, con Supabase simulado.
// Comprueba: confirmación escrita, aviso si el servidor no tiene la función, eliminación conservando los datos
// locales (sigue como invitado) y eliminación borrando también los datos del dispositivo. Enlace a la política de privacidad.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-del-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[0-4]/.test(m.text())) errors.push(m.text()); });
  const dialogs = []; let acceptDialogs = true; page.on('dialog', d => { dialogs.push(d.message()); acceptDialogs ? d.accept() : d.dismiss(); });
  const user = { id: 'u1', email: 'juan@ejemplo.com', email_confirmed_at: '2026-12-07T10:00:00Z', user_metadata: {}, app_metadata: { provider: 'email', providers: ['email'] } };
  let signedIn = false, rpcMode = 'missing', rpcCalls = [];
  await page.route(/supabase\.co/, async r => { const u = new URL(r.request().url()); const req = r.request();
    if (u.pathname === '/auth/v1/settings') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ external: { google: false, email: true } }) });
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') { signedIn = true; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'acc-' + Date.now(), refresh_token: 'ref', expires_in: 3600, token_type: 'bearer', user }) }); }
    if (u.pathname === '/auth/v1/user' && signedIn) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(user) });
    if (u.pathname === '/auth/v1/logout') { signedIn = false; return r.fulfill({ status: 204, body: '' }); }
    if (/get_my_platform_access/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    if (u.pathname === '/rest/v1/rpc/delete_my_account') { rpcCalls.push({ body: JSON.parse(req.postData() || '{}'), auth: req.headers()['authorization'] || '' });
      if (rpcMode === 'missing') return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.delete_my_account(confirmation) in the schema cache' }) });
      if (rpcMode === 'denied') return r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: '42501', message: 'permission denied for function delete_my_account' }) });
      signedIn = false; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ deleted: true, workspaces_deleted: 0 }) }); }
    return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }); });
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const dbState = () => page.evaluate(async () => { const { get, all } = await import('/src/db.js'); return { mode: (await get('settings', 'access-mode'))?.value ?? null, session: !!(await get('sync_state', 'auth-session'))?.value?.access_token, identity: (await get('settings', 'identity'))?.value?.name ?? null, clients: (await all('clients')).length }; });
  const login = async (prefix) => { await page.click(`#${prefix}-login`); await page.fill(`#${prefix}-auth-form [name=email]`, 'juan@ejemplo.com'); await page.fill(`#${prefix}-auth-form [name=password]`, 'clave-segura'); await page.click(`#${prefix}-auth-form [type=submit]`); };

  await page.goto(url); await page.waitForSelector('#access-guest');
  const href = await page.getAttribute('.access-footnote a', 'href');
  const priv = href ? await page.evaluate(async h => { const r = await fetch(h); const t = await r.text(); return r.ok && /Política de privacidad/.test(t) && /Eliminar mi cuenta/.test(t); }, href) : false;
  check('pantalla de acceso: enlace a la política de privacidad que existe y explica la eliminación', href === 'privacidad.html' && priv);
  await login('access'); await page.waitForSelector('#setup-form', { timeout: 10000 });
  await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
  await page.evaluate(async () => { const { put } = await import('/src/db.js'); await put('clients', { id: 'cli-prueba', name: 'Cliente de prueba', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); });
  await page.click('#account-shortcut'); await page.waitForSelector('#profile-summary');
  check('Mi perfil con sesión: zona «Eliminar mi cuenta» plegada y enlace de privacidad', !!(await page.$('#account-delete')) && !(await page.$eval('#account-delete', n => n.open)) && !!(await page.$('#profile-account .privacy-link a[href="privacidad.html"]')));
  await page.click('#account-delete summary');
  check('el botón arranca deshabilitado', await page.$eval('#account-delete-button', n => n.disabled));
  await page.fill('#account-delete-confirm', 'eliminar ya');
  check('con un texto distinto de ELIMINAR sigue deshabilitado', await page.$eval('#account-delete-button', n => n.disabled));
  await page.fill('#account-delete-confirm', 'eliminar');
  check('escribir eliminar (sin importar mayúsculas) lo habilita', !(await page.$eval('#account-delete-button', n => n.disabled)));

  await page.click('#account-delete-button'); await page.waitForTimeout(600);
  check('servidor sin la función SQL: mensaje claro con el correo de contacto, la sesión sigue', /todavía no está habilitada en el servidor/.test(await text('#account-delete-status')) && /electroclimalaplata@gmail\.com/.test(await text('#account-delete-status')) && (await dbState()).session && (await text('#account-shortcut .account-label')) === 'Mi perfil');
  check('envía confirmation=ELIMINAR con el token de la sesión', rpcCalls[0]?.body?.confirmation === 'ELIMINAR' && /^Bearer acc-/.test(rpcCalls[0]?.auth || ''), JSON.stringify(rpcCalls[0]));

  rpcMode = 'denied';
  await page.click('#account-delete-button'); await page.waitForTimeout(600);
  check('otro error del servidor (permiso): muestra el error real, no «no habilitada»', /permission denied for function delete_my_account/.test(await text('#account-delete-status')) && !/todavía no está habilitada/.test(await text('#account-delete-status')));
  rpcMode = 'ok';
  await page.click('#account-delete-button'); await page.waitForTimeout(900);
  const s1 = await dbState();
  check('eliminación conservando datos: aviso, cabecera «Ingresar», modo invitado y sin sesión', /Tu cuenta fue eliminada/.test(await text('[role=alert], .local-note, #profile-summary')) && (await text('#account-shortcut .account-label')) === 'Ingresar' && s1.mode === 'guest' && !s1.session, JSON.stringify(s1));
  check('los datos del dispositivo siguen (perfil y clientes)', s1.identity === 'Juan Prueba' && s1.clients === 1, JSON.stringify(s1));
  check('sin sesión, Mi perfil ya no muestra la zona de eliminar', !(await page.$('#account-delete')) && !!(await page.$('#account-login')));

  await login('account'); await page.waitForTimeout(900);
  await tourOff(); if (!(await page.$('#account-delete'))) { await page.click('#account-shortcut'); await page.waitForSelector('#account-delete', { timeout: 5000 }).catch(() => {}); }
  await page.click('#account-delete summary'); await page.check('#account-delete-local'); await page.fill('#account-delete-confirm', 'ELIMINAR');
  acceptDialogs = false; const before = rpcCalls.length; await page.click('#account-delete-button'); await page.waitForTimeout(400);
  check('con «borrar datos» marcado pide confirmación; si se cancela no hace nada', dialogs.some(d => /TODOS los datos/.test(d)) && rpcCalls.length === before && (await dbState()).session);
  acceptDialogs = true;
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('#account-delete-button')]);
  await page.waitForSelector('#access-guest', { timeout: 10000 });
  const s2 = await dbState();
  check('eliminación borrando el dispositivo: recarga en la pantalla de acceso con la base vacía', s2.mode === null && !s2.session && s2.identity === null && s2.clients === 0, JSON.stringify(s2));
  check('también limpia las preferencias sigestec* de localStorage', await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('sigestec')).length === 0));

  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`);
  await ctx.close(); srv.close(); process.exit(results.every(Boolean) ? 0 : 1);
});
