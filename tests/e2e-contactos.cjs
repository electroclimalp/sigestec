// E2E Cambio 128 (v0.6.22): clientes y contactos.
// Importar un archivo .vcf (con un repetido, una empresa y un vCard 2.1 con acentos), traer contactos del teléfono
// (selector de Android simulado), «Guardar en contactos» un cliente y todos.
// Uso: node tests/e2e-contactos.cjs <carpeta raíz de SIGESTEC>
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };

const vcf = [
  'BEGIN:VCARD', 'VERSION:3.0', 'FN:Carlos Méndez', 'N:Méndez;Carlos;;;', 'TEL;TYPE=CELL:+54 9 294 4222222', 'EMAIL;TYPE=INTERNET:carlos@ejemplo.com', 'ADR;TYPE=HOME:;;Av. Los Notros 123;Lago Puelo;Chubut;9211;Argentina', 'NOTE:Cliente de Facebook', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:3.0', 'FN:Cooperativa Eléctrica', 'ORG:Cooperativa Eléctrica de El Bolsón', 'TEL;TYPE=WORK:0294 4333333', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:3.0', 'FN:Laura (otra vez)', 'TEL:+54 9 294 411-1111', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:2.1', 'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:P=C3=A9rez;Jos=C3=A9;;;', 'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 P=C3=A9rez', 'TEL;CELL:2944555666', 'END:VCARD'
].join('\r\n');

srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', d => d.accept());
  const all = store => page.evaluate(async s => (await import('/src/db.js')).all(s), store);
  const openClients = async () => { await page.evaluate(async () => (await import('/src/app-context.js')).app.navigate('clients')); await page.waitForSelector('#contacts-toolbar'); };
  try {
    await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form');
    await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(800);
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); await put('clients', { id: 'c1', type: 'person', firstName: 'Laura', lastName: 'Gómez', phone: '294 4111111', email: 'laura@ejemplo.com', createdAt: '2026-12-01T10:00:00Z' }); });
    await openClients();
    check('Clientes muestra los botones de contactos (sin el del teléfono en una PC)', !!(await page.$('#contacts-import-file')) && !!(await page.$('#contacts-export-all')) && !(await page.$('#contacts-pick')));

    // 1) Archivo .vcf
    await page.setInputFiles('#contacts-file', { name: 'contactos.vcf', mimeType: 'text/vcard', buffer: Buffer.from(vcf) });
    await page.waitForSelector('#contacts-import-form');
    const rows = await page.$$eval('.contacts-import-row', rs => rs.map(r => ({ text: r.textContent.replace(/\s+/g, ' ').trim(), checked: r.querySelector('input').checked })));
    check('el archivo trae 4 contactos; el que ya es cliente (mismo teléfono) viene sin marcar', rows.length === 4 && rows.filter(r => r.checked).length === 3 && rows.some(r => !r.checked && /ya está como Laura Gómez/.test(r.text)), JSON.stringify(rows));
    check('lee acentos del formato viejo (vCard 2.1)', rows.some(r => /José Pérez/.test(r.text)));
    await page.click('#contacts-import-confirm'); await page.waitForTimeout(600);
    const after = await all('clients');
    const carlos = after.find(c => c.firstName === 'Carlos'); const coop = after.find(c => c.type === 'company'); const jose = after.find(c => c.firstName === 'José');
    check('agrega 3 clientes y no duplica a Laura', after.length === 4 && after.filter(c => c.firstName === 'Laura').length === 1, JSON.stringify(after.map(c => c.firstName || c.legalName)));
    check('persona: nombre, apellido, celular, correo, domicilio, localidad y provincia', carlos?.lastName === 'Méndez' && carlos.phone === '+54 9 294 4222222' && carlos.email === 'carlos@ejemplo.com' && carlos.address === 'Av. Los Notros 123' && carlos.locality === 'Lago Puelo' && carlos.province === 'Chubut', JSON.stringify(carlos));
    check('un contacto que es solo una empresa entra como empresa', coop?.legalName === 'Cooperativa Eléctrica de El Bolsón' && coop.tradeName === 'Cooperativa Eléctrica' && coop.phone === '0294 4333333', JSON.stringify(coop));
    check('José Pérez (vCard 2.1) entra con nombre y apellido', jose?.lastName === 'Pérez' && jose.phone === '2944555666', JSON.stringify(jose));
    check('la lista se actualiza y avisa cuántos se agregaron', /agregaron 3 clientes/.test(await page.textContent('#contacts-status')) && (await page.$$('#client-list [data-id]')).length === 4);

    // 2) Selector de contactos del teléfono (Android, simulado)
    await page.evaluate(() => { navigator.contacts = { select: async (props, opts) => opts?.multiple ? [{ name: ['Mario Ruiz'], tel: ['+5492944777777'], email: ['mario@ejemplo.com'], address: [] }, { name: ['Carlos Méndez'], tel: ['2944222222'], email: [], address: [] }] : [{ name: ['Ana María Sosa'], tel: ['2944888888'], email: ['ana@ejemplo.com'], address: [{ addressLine: ['Calle 1 45'], city: 'El Hoyo', region: 'Chubut' }] }], getProperties: async () => ['name', 'tel', 'email', 'address'] }; window.ContactsManager = function () {}; });
    await openClients();
    check('en el teléfono aparece «Traer de los contactos del teléfono»', !!(await page.$('#contacts-pick')));
    await page.click('#contacts-pick'); await page.waitForSelector('#contacts-import-form');
    const pickRows = await page.$$eval('.contacts-import-row input', is => is.map(i => i.checked));
    check('del teléfono: Mario se marca, Carlos (ya cargado) no', JSON.stringify(pickRows) === '[true,false]', JSON.stringify(pickRows));
    await page.click('#contacts-import-confirm'); await page.waitForTimeout(500);
    check('Mario Ruiz queda como cliente con su WhatsApp', (await all('clients')).some(c => c.firstName === 'Mario' && c.lastName === 'Ruiz' && c.phone === '+5492944777777'));
    await page.click('#new-client'); await page.waitForSelector('#client-from-contacts');
    await page.click('#client-from-contacts'); await page.waitForTimeout(300);
    const form = await page.evaluate(() => { const f = document.querySelector('#client-form'); return { first: f.elements.firstName.value, last: f.elements.lastName.value, phone: f.elements.phone.value, loc: f.elements.locality.value }; });
    check('«Completar desde los contactos del teléfono» llena el formulario de cliente nuevo', form.first === 'Ana María' && form.last === 'Sosa' && form.phone === '2944888888' && form.loc === 'El Hoyo', JSON.stringify(form));
    await page.click('#cancel-modal');

    // 3) Guardar en contactos
    await page.click('#client-list [data-id="c1"]'); await page.waitForSelector('#save-client-contact');
    const [d1] = await Promise.all([page.waitForEvent('download'), page.click('#save-client-contact')]);
    const one = fs.readFileSync(await d1.path(), 'utf8');
    check('«Guardar en contactos» descarga la ficha .vcf del cliente', d1.suggestedFilename() === 'Laura-Gomez.vcf' && /FN:Laura Gómez/.test(one) && /N:Gómez;Laura;;;/.test(one) && /TEL;TYPE=CELL:294 4111111/.test(one) && /EMAIL;TYPE=INTERNET:laura@ejemplo.com/.test(one), one);
    await openClients();
    const [d2] = await Promise.all([page.waitForEvent('download'), page.click('#contacts-export-all')]);
    const many = fs.readFileSync(await d2.path(), 'utf8');
    const back = await page.evaluate(async t => (await import('/src/contacts.js')).parseVCards(t).map(c => c.name), many);
    check('«Guardar todos en contactos» exporta los 5 clientes y el archivo se vuelve a leer igual', (many.match(/BEGIN:VCARD/g) || []).length === 5 && back.length === 5 && back.includes('Cooperativa Eléctrica') && back.includes('José Pérez'), JSON.stringify(back));
    check('sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  } catch (e) { check('la prueba terminó sin excepciones', false, e.stack || String(e)); }
  await browser.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`E2E ${ok}/${results.length}`); process.exit(ok === results.length ? 0 : 1);
});
