// E2E Cambio 118 (v0.6.11): Mi perfil reúne cuenta y acceso, datos, logotipo y colores propios; Configuración conserva
// las paletas predefinidas. Invitado y cuenta (simulada con respuestas de Supabase interceptadas, sin red real).
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os'); const zlib = require('zlib');
const root = process.argv[2];
function png(w, h, colorAt) { const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) colorAt(x, y).forEach((v, i) => raw[y * (w * 4 + 1) + 1 + x * 4 + i] = v);
  const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  const crc = b => { let r = 0xffffffff; for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
const logo = png(60, 40, x => x < 20 ? [200, 30, 40, 255] : x < 40 ? [20, 60, 160, 255] : [240, 200, 20, 255]);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-perfil-')), { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/status of 40[01]/.test(m.text())) errors.push(m.text()); }); page.on('dialog', d => d.accept());
  let signedIn = false;
  await page.route(/supabase\.co/, r => { const u = r.request().url();
    if (signedIn && /\/auth\/v1\/user/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'u1', email: 'tecnico@ejemplo.com' }) });
    if (/\/auth\/v1\/logout/.test(u)) { signedIn = false; return r.fulfill({ status: 204, body: '' }); }
    if (/get_my_platform_access/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }); });
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const db = (store, key) => page.evaluate(async ([s, k]) => (await (await import('/src/db.js')).get(s, k)), [store, key]);
  const text = sel => page.$eval(sel, n => n.textContent).catch(() => '');

  await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
  await page.waitForSelector('#setup-form'); check('configuración inicial avisa que los datos se cambian en Mi perfil', /desde Mi perfil/.test(await text('.setup-card')));
  await page.fill('#setup-form [name=name]', 'Juan Prueba'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
  check('inicio: tarjeta «Mi perfil»', !!(await page.$('[data-module="profile"]')));
  check('cabecera: el botón de cuenta abre Mi perfil (sin sesión dice «Ingresar», v0.6.12)', (await page.$eval('#account-shortcut .account-label', n => n.textContent)) === 'Ingresar');

  await page.click('#account-shortcut'); await page.waitForSelector('#profile-summary');
  check('perfil: una sola pantalla con cuenta, datos, logotipo y colores', !!(await page.$('#profile-account #account-panel')) && !!(await page.$('#profile-data #settings-form')) && !!(await page.$('#profile-logo #identity-logo-file')) && !!(await page.$('#profile-colors #generate-brand-theme')));
  check('perfil invitado: muestra modo invitado y permite crear cuenta o iniciar sesión', /invitado/i.test(await text('#profile-account')) && !!(await page.$('#account-create')) && !!(await page.$('#account-login')));
  check('perfil invitado: resumen con iniciales y aviso de datos locales', (await text('.profile-avatar-initials')) === 'JP' && /solo en este dispositivo/.test(await text('#profile-summary')));
  check('perfil: datos cargados en la configuración inicial', (await page.inputValue('#settings-form [name=name]')) === 'Juan Prueba');
  await page.fill('#settings-form [name=tradeName]', 'Electro Puelo'); await page.fill('#settings-form [name=phone]', '2944 111111'); await page.click('#settings-form button[type=submit]'); await page.waitForTimeout(400);
  const id1 = (await db('settings', 'identity')).value;
  check('perfil invitado: guarda los datos', id1.tradeName === 'Electro Puelo' && id1.phone === '2944 111111' && id1.completed === true);
  check('perfil: el resumen se actualiza al guardar', /Electro Puelo/.test(await text('#profile-summary')));
  check('perfil sin logotipo: no se pueden generar colores y lo explica', (await page.$eval('#generate-brand-theme', b => b.disabled)) && /Cargá tu logotipo/.test(await text('#brand-theme-status')));

  await page.setInputFiles('#identity-logo-file', { name: 'logo.png', mimeType: 'image/png', buffer: logo }); await page.waitForTimeout(600);
  const id2 = (await db('settings', 'identity')).value;
  check('logotipo: se guarda en la identidad y aparece en el resumen', /^data:image\/png/.test(id2.logo || '') && !!(await page.$('.profile-avatar-logo')));
  check('logotipo: habilita generar colores', !(await page.$eval('#generate-brand-theme', b => b.disabled)));
  await page.click('#generate-brand-theme'); await page.waitForTimeout(500);
  check('colores: muestra los colores detectados para asignar función', (await page.$$('#brand-palette-swatches select[data-color-role]')).length >= 3);
  check('colores: vista previa sin guardar', (await page.getAttribute('html', 'data-theme')) === 'custom' && !(await db('settings', 'appearance'))?.value?.customPalette);
  await page.click('#cancel-brand-theme'); await page.waitForTimeout(200);
  check('colores: Descartar vuelve a la paleta guardada', (await page.getAttribute('html', 'data-theme')) === 'corporate');
  await page.click('#generate-brand-theme'); await page.waitForTimeout(400); await page.click('#use-brand-theme'); await page.waitForTimeout(400);
  const ap1 = (await db('settings', 'appearance')).value;
  check('colores: «Usar mis colores» guarda el tema propio con el logotipo de la identidad', ap1.theme === 'custom' && ap1.customPalette?.main && ap1.customPalette.logo === id2.logo);

  await page.click('#settings-shortcut'); await page.waitForSelector('#open-profile');
  check('configuración: ya no tiene los datos, el logotipo ni el generador de colores', !(await page.$('#settings-form')) && !(await page.$('#identity-logo-file')) && !(await page.$('#brand-logo-file')));
  check('configuración: tarjeta con acceso a «Editar perfil»', /Electro Puelo|Juan Prueba/.test(await text('.profile-link-panel')));
  check('configuración: «Mi marca» visible y seleccionada', !(await page.$eval('#custom-theme-choice', n => n.hidden)) && (await page.$eval('input[name=theme][value=custom]', n => n.checked)));
  await page.check('input[name=theme][value=natural]'); await page.click('#apply-appearance'); await page.waitForTimeout(300);
  const ap2 = (await db('settings', 'appearance')).value;
  check('configuración: elegir una paleta predefinida conserva mis colores para volver a usarlos', ap2.theme === 'natural' && ap2.customPalette?.main === ap1.customPalette.main);
  await page.click('#edit-brand-colors'); await page.waitForSelector('#profile-summary');
  check('configuración → «Editar mis colores» abre Mi perfil', /SIGESTEC está usando una paleta predefinida/.test(await text('#brand-theme-current')));
  await page.click('#open-appearance'); await page.waitForSelector('#open-profile'); await page.click('#open-profile'); await page.waitForSelector('#profile-summary');
  check('Mi perfil ↔ Configuración en un clic en ambos sentidos', true);

  await page.click('#identity-logo-remove'); await page.waitForTimeout(300);
  check('quitar logotipo: vuelven las iniciales y se deshabilita generar colores', !!(await page.$('.profile-avatar-initials')) && (await page.$eval('#generate-brand-theme', b => b.disabled)));

  // Cuenta conectada (simulada): sesión guardada + /auth/v1/user responde.
  await page.evaluate(async () => { const { put } = await import('/src/db.js'); const id = (await (await import('/src/db.js')).get('settings', 'identity')).value; delete id.email; await put('settings', { key: 'identity', value: id }); await put('sync_state', { key: 'auth-session', value: { access_token: 'a', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: 'u1', email: 'tecnico@ejemplo.com' } } }); });
  signedIn = true; await page.click('#home-shortcut'); await tourOff(); await page.click('[data-module="profile"]'); await page.waitForSelector('#profile-summary');
  check('perfil con cuenta: muestra la cuenta conectada en el resumen y en la sección', /tecnico@ejemplo\.com/.test(await text('#profile-summary')) && /Cuenta conectada/.test(await text('#profile-account')) && !!(await page.$('#account-logout')));
  check('perfil con cuenta: si no hay email cargado, propone el de la cuenta', (await page.inputValue('#settings-form [name=email]')) === 'tecnico@ejemplo.com');
  await page.click('#account-logout'); await page.waitForTimeout(500);
  check('cerrar sesión desde Mi perfil: vuelve a invitado sin borrar los datos', /Sesión cerrada/.test(await text('.page-heading + .local-note, [role=alert]')) && /invitado/i.test(await text('#profile-account')) && (await db('settings', 'identity')).value.tradeName === 'Electro Puelo' && (await db('settings', 'access-mode')).value === 'guest');

  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  console.log(`E2E ${results.filter(Boolean).length}/${results.length}`);
  await ctx.close(); srv.close(); process.exit(results.every(Boolean) ? 0 : 1);
});
