// E2E Cambio 171: firma en imagen (Mi perfil › Mi firma) y barra «Firma y fecha» en la ventana de los documentos.
// Uso: node tests/e2e-firma.cjs <carpeta raíz> [carpeta de capturas]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os'); const zlib = require('zlib');
const root = process.argv[2], shots = process.argv[3] || '';
function png(w, h, colorAt) { const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) colorAt(x, y).forEach((v, i) => raw[y * (w * 4 + 1) + 1 + x * 4 + i] = v);
  const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  const crc = b => { let r = 0xffffffff; for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
// «Foto» de una firma: papel blanco opaco con un trazo oscuro en diagonal.
const scan = png(300, 120, (x, y) => Math.abs(y - (20 + x * 0.27)) < 3 && x > 30 && x < 270 ? [20, 25, 40, 255] : [250, 250, 248, 255]);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-firma-')), { serviceWorkers: 'block', viewport: { width: 1180, height: 900 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; const watch = p => { p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); }); p.on('dialog', d => d.accept()); };
  watch(page); ctx.on('page', watch);
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const identity = async () => (await page.evaluate(async () => (await (await import('/src/db.js')).get('settings', 'identity'))))?.value || {};
  const text = (p, sel) => p.$eval(sel, n => n.textContent).catch(() => '');

  await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
  await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
  await page.click('#account-shortcut'); await page.waitForSelector('#profile-signature #signature-pad');
  check('Mi perfil: sección «Mi firma» con índice, recuadro para dibujar e importar', !!(await page.$('.profile-index a[href="#profile-signature"]')) && !!(await page.$('#signature-file')));
  check('Mi perfil: aclara que no es firma digital certificada', /Ley 25\.506/.test(await text(page, '#profile-signature')));
  await page.fill('#settings-form [name=license]', 'MP 1234'); await page.fill('#settings-form [name=locality]', 'Lago Puelo, Chubut'); await page.click('#settings-form button[type=submit]'); await page.waitForTimeout(400);
  let id = await identity();
  check('Mis datos: guarda matrícula y localidad', id.license === 'MP 1234' && id.locality === 'Lago Puelo, Chubut');

  await page.setInputFiles('#signature-file', { name: 'firma.png', mimeType: 'image/png', buffer: scan }); await page.waitForTimeout(600);
  const imported = (await identity()).signature;
  const alpha = await page.evaluate(src => new Promise(ok => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let clear = 0, solid = 0; for (let k = 3; k < d.length; k += 4) d[k] === 0 ? clear++ : solid++; ok({ clear, solid }); }; i.src = src; }), imported);
  check('importar foto con papel blanco: el fondo queda transparente y el trazo se conserva', alpha.clear > alpha.solid && alpha.solid > 100, JSON.stringify(alpha));

  // Documento de prueba con los tres tipos de lugar: bloque común, renglón de formulario (informes) y SRT.
  await page.evaluate(() => localStorage.removeItem('sigestec-document-signature'));
  await page.click('#signature-save'); await page.waitForTimeout(150);
  check('guardar sin dibujar: avisa y no cambia nada', /Primero dibujá/.test(await text(page, '#signature-status')) && (await identity()).signature === imported);
  const box = await (await page.$('#signature-pad')).boundingBox();
  await page.mouse.move(box.x + 40, box.y + box.height * 0.7); await page.mouse.down();
  for (let i = 1; i <= 60; i++) await page.mouse.move(box.x + 40 + i * 8, box.y + box.height * (0.55 - 0.25 * Math.sin(i / 2.2) - 0.08 * Math.cos(i / 0.9)), { steps: 2 });
  await page.mouse.up(); await page.click('#signature-save'); await page.waitForTimeout(300);
  id = await identity();
  check('firma dibujada: se guarda como PNG en Mi perfil y se muestra', /^data:image\/png/.test(id.signature || '') && !(await page.$eval('#signature-current', n => n.hidden)));
  check('firma dibujada: no pisa el resto del perfil', id.name === 'Juan Pablo Roig' && id.license === 'MP 1234');
  const dims = await page.evaluate(src => new Promise(ok => { const i = new Image(); i.onload = () => ok([i.width, i.height]); i.src = src; }), id.signature);
  check('firma dibujada: recortada al trazo (sin todo el recuadro vacío)', dims[0] < 900 && dims[1] < 300, JSON.stringify(dims));
  await page.fill('#settings-form [name=phone]', '2944 000000'); await page.click('#settings-form button[type=submit]'); await page.waitForTimeout(300);
  check('guardar Mis datos después no borra la firma', (await identity()).signature === id.signature);
  if (shots) { await page.$eval('#profile-signature', n => n.scrollIntoView()); await page.waitForTimeout(200); await (await page.$('#profile-signature')).screenshot({ path: path.join(shots, 'mi-firma-perfil.png') }); }

  // La vista del documento es la misma página de la app reescrita (como hace openDocumentPrintWindow + renderDocumentPrint).
  const render = async (html, bar = true) => {
    const p = await ctx.newPage(); await p.goto(url); await p.waitForTimeout(400);
    await p.evaluate(async h => { const { renderDocumentPrint } = await import('/src/document-engine.js'); setTimeout(() => renderDocumentPrint(window, h, { documentType: 'prueba-firma', archive: false }), 0); }, html);
    await p.waitForSelector('#sigestec-print-toolbar'); if (bar) await p.waitForSelector('#sp-sign:not([hidden])'); else await p.waitForTimeout(800); return p;
  };
  const sampleHtml = await page.evaluate(async () => { const m = await import('/src/document-engine.js'); return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Prueba firma</title><style>body{font:13px Arial;margin:30px}.signature{display:flex;gap:20mm;margin-top:16mm}.signature span{flex:1;border-top:1px solid #333;text-align:center}</style></head><body><h1>Constancia de service</h1><p>Equipo split 3000 frigorías. Service completo, limpieza de filtros y control de presiones.</p>${m.signatureBlockMarkup({ otherLabel: 'Firma y aclaración del cliente' })}<h2>Formulario de informe</h2><div class="signature"><span data-sg-sign="tech">Firma y aclaración</span><span data-sg-place-date="line">Lugar y fecha</span></div></body></html>`; });
  const openDoc = () => render(sampleHtml);
  let doc = await openDoc();
  check('documento: aparece la barra «Firma y fecha»', /Firma y fecha/.test(await text(doc, '#sp-sign')));
  check('documento: por defecto SIN firma ni lugar y fecha (para firmar a mano)', (await doc.$$('.sg-sign-img')).length === 0 && /_{10}/.test(await text(doc, '[data-sg-pd]')) && !(await doc.$('.sg-line-fill')));
  check('documento: la aclaración viene con nombre y matrícula de Mi perfil', /Juan Pablo Roig · MP 1234/.test(await text(doc, '.sg-signs [data-sg-name]')));
  check('documento: el lugar viene de la localidad de Mi perfil', (await doc.inputValue('#sp-place')) === 'Lago Puelo, Chubut');
  await doc.check('#sp-sign-on'); await doc.check('#sp-pd-on'); await doc.waitForTimeout(150);
  check('al marcar la firma: se agrega en todos los lugares del técnico (no en el del cliente)', (await doc.$$('.sg-sign-img')).length === 2 && (await doc.$$('.sg-sign-box:not([data-sg-sign]) .sg-sign-img')).length === 0);
  const today = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  check('lugar y fecha: se completan en el renglón y en el formulario', (await text(doc, '[data-sg-pd]')) === `Lago Puelo, Chubut, ${today}` && (await text(doc, '.sg-line-fill')) === `Lago Puelo, Chubut, ${today}`);
  await doc.fill('#sp-name', 'Juan P. Roig'); await doc.fill('#sp-date', '2026-12-15'); await doc.dispatchEvent('#sp-date', 'change'); await doc.waitForTimeout(100);
  check('se pueden editar aclaración y fecha en el documento', /Juan P\. Roig · MP 1234/.test(await text(doc, '.sg-signs [data-sg-name]')) && /15 de diciembre de 2026/.test(await text(doc, '[data-sg-pd]')));
  check('la barra no sale al imprimir', await doc.evaluate(() => /#sigestec-print-toolbar\{display:none!important\}/.test(document.getElementById('sigestec-print-config').textContent) && !!document.querySelector('#sigestec-print-toolbar #sp-sign')));
  if (shots) { await doc.setViewportSize({ width: 900, height: 820 }); await doc.screenshot({ path: path.join(shots, 'documento-con-firma.png') }); }
  await doc.uncheck('#sp-name-on'); await doc.waitForTimeout(100);
  check('sin aclaración: no queda el nombre', (await text(doc, '.sg-signs [data-sg-name]')) === '');
  await doc.close();
  doc = await openDoc();
  check('la elección se recuerda para el próximo documento', (await doc.$$('.sg-sign-img')).length === 2 && (await doc.isChecked('#sp-pd-on')) && !(await doc.isChecked('#sp-name-on')));
  await doc.uncheck('#sp-sign-on'); await doc.uncheck('#sp-pd-on'); await doc.waitForTimeout(100);
  check('desmarcar: vuelve el espacio vacío para firmar a mano', (await doc.$$('.sg-sign-img')).length === 0 && /_{10}/.test(await text(doc, '[data-sg-pd]')) && !(await doc.$('.sg-line-fill')));
  await doc.close();

  // Sin firma guardada: la casilla queda deshabilitada y explica dónde cargarla.
  await page.click('#signature-remove'); await page.waitForTimeout(300);
  check('quitar la firma: se borra de Mi perfil', !(await identity()).signature);
  doc = await openDoc();
  check('sin firma guardada: casilla deshabilitada con aviso de Mi perfil', (await doc.$eval('#sp-sign-on', n => n.disabled)) && /Mi perfil › Mi firma/.test(await text(doc, '#sp-sign-hint')));
  await doc.close();

  // Documento sin lugares de firma (listado de materiales): no aparece la barra.
  const plain = await render('<!doctype html><html><head><title>x</title></head><body><p>Listado</p></body></html>', false);
  check('documento sin firma (listado para proveedor): no muestra la barra', await plain.$eval('#sp-sign', n => n.hidden));
  await plain.close();

  check('sin errores en consola', errors.length === 0, errors.join(' | '));
  await ctx.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} pruebas OK`); process.exit(ok === results.length ? 0 : 1);
});
