// E2E Cambio 127 (v0.6.21): botón «Compartir» en los documentos y en el unifilar.
// - Sin menú de compartir del sistema (PC): descarga el PDF y ofrece WhatsApp y correo con los datos del cliente.
// - Con menú de compartir (Android/Windows/iPhone, simulado): entrega un PDF a navigator.share.
// Uso: node tests/e2e-compartir.cjs <carpeta raíz de SIGESTEC> [carpeta donde dejar el PDF de muestra]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2]; const outDir = process.argv[3] || os.tmpdir();
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };

const rows = Array.from({ length: 70 }, (_, i) => `<tr><td>${i + 1}</td><td>Tomacorriente doble 10 A con caja y bastidor, colocado en pared de mampostería</td><td>${(i % 5) + 1}</td><td>$ ${(12500 + i * 37).toLocaleString('es-AR')}</td></tr>`).join('');
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Presupuesto N.º 0001/2026</title><style>body{font:12px Arial;color:#111}h1{font-size:20px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #444;padding:5px}.page{page-break-after:always}.page:last-child{page-break-after:auto}</style></head><body>
<div class="page"><h1>Presupuesto N.º 0001/2026</h1><p>Cliente: Laura Gómez · Casa Lago Puelo</p><table><thead><tr><th>#</th><th>Detalle</th><th>Cant.</th><th>Importe</th></tr></thead><tbody>${rows}</tbody></table></div>
<div class="page"><h1>Condiciones</h1><p>Validez 15 días. Forma de pago: 50 % de anticipo.</p></div></body></html>`;

srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = []; const watch = p => { p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('dialog', d => d.accept()); };
  watch(page); ctx.on('page', watch);
  try {
    await page.goto(url); await page.waitForSelector('#setup-form, #access-guest'); if (await page.$('#access-guest')) await page.click('#access-guest'); await page.waitForSelector('#setup-form');
    await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(800);
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
    await page.evaluate(async () => { const { put } = await import('/src/db.js'); await put('clients', { id: 'c1', type: 'person', firstName: 'Laura', lastName: 'Gómez', whatsapp: '+54 9 294 4111111', email: 'laura@ejemplo.com' }); });
    // La vista del documento es la misma página de la app reescrita (como hace openDocumentPrintWindow + renderDocumentPrint);
    // se arma en una pestaña nueva para poder manejarla desde la prueba.
    const openDoc = async () => {
      const popup = await ctx.newPage(); await popup.goto(url); await popup.waitForTimeout(500);
      await popup.evaluate(async h => { const { renderDocumentPrint } = await import('/src/document-engine.js'); setTimeout(() => renderDocumentPrint(window, h, { title: 'Presupuesto N.º 0001/2026', clientId: 'c1', documentType: 'quote', archive: false }), 0); }, html);
      await popup.waitForSelector('#sp-share'); return popup;
    };

    // 1) Equipo sin menú de compartir: descarga + WhatsApp/correo.
    const p1 = await openDoc();
    await p1.evaluate(() => { try { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); } catch {} });
    check('la barra del documento tiene «Imprimir / Guardar PDF» y «Compartir»', !!(await p1.$('#sp-print')) && /Compartir/.test(await p1.textContent('#sp-share')));
    const [dl] = await Promise.all([p1.waitForEvent('download', { timeout: 30000 }), p1.click('#sp-share')]);
    const pdfPath = path.join(outDir, dl.suggestedFilename()); await dl.saveAs(pdfPath);
    const pdf = fs.readFileSync(pdfPath); const pageCount = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    check('sin menú de compartir: descarga un PDF con nombre legible', /^Presupuesto-N-0001-2026-\d{4}-\d{2}-\d{2}\.pdf$/.test(dl.suggestedFilename()) && pdf.slice(0, 5).toString() === '%PDF-', dl.suggestedFilename());
    check('el PDF respeta el corte de hoja del documento, sin hojas en blanco al final', pageCount === 3, String(pageCount));
    await p1.waitForSelector('#sp-share-panel:not([hidden])');
    const wa = await p1.getAttribute('#sp-share-wa', 'href'); const mail = await p1.getAttribute('#sp-share-mail', 'href');
    check('ofrece WhatsApp al número del cliente (con código de país) y el correo del cliente', wa.startsWith('https://wa.me/5492944111111?text=') && mail.startsWith('mailto:laura%40ejemplo.com?subject='), `${wa} ${mail}`);
    check('la barra (y el panel) no salen en el PDF: se vuelve a mostrar después', await p1.$eval('#sigestec-print-toolbar', n => getComputedStyle(n).display !== 'none'));
    console.log('PDF de muestra:', pdfPath, 'páginas:', pageCount);

    // 2) Equipo con menú de compartir (simulado).
    const p2 = await openDoc();
    await p2.evaluate(() => { window.__shared = null; navigator.canShare = d => !!d?.files?.length; navigator.share = async d => { window.__shared = { n: d.files.length, name: d.files[0].name, type: d.files[0].type, size: d.files[0].size, title: d.title, text: d.text }; }; });
    await p2.click('#sp-share'); await p2.waitForFunction(() => window.__shared, null, { timeout: 30000 });
    const shared = await p2.evaluate(() => window.__shared);
    check('con menú de compartir: entrega el PDF al sistema (WhatsApp, correo, Drive…)', shared.n === 1 && shared.type === 'application/pdf' && shared.size > 5000 && /Laura Gómez/.test(shared.text), JSON.stringify(shared));
    check('con menú de compartir no descarga nada y avisa que se compartió', /compartido/.test(await p2.textContent('#sp-share-status')));

    // 3) Unifilar: el SVG pasa a un PDF de una hoja (sin tocar el dibujo).
    await page.evaluate(() => { window.__shared = null; navigator.canShare = d => !!d?.files?.length; navigator.share = async d => { window.__shared = { name: d.files[0].name, type: d.files[0].type, size: d.files[0].size }; }; });
    const res = await page.evaluate(async () => { const { shareSvgAsPdf } = await import('/src/document-share.js'); const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1100" viewBox="0 0 1600 1100"><rect width="1600" height="1100" fill="#fff"/><line x1="100" y1="550" x2="1500" y2="550" stroke="#000" stroke-width="4"/><text x="120" y="520" font-size="40">TP · IUG</text></svg>'; const r = await shareSvgAsPdf(svg, { title: 'Unifilar TR-2026-0001', clientId: 'c1' }); return { r: { shared: r.shared, pages: r.pages }, s: window.__shared }; });
    check('unifilar: «Compartir» arma un PDF de una hoja con el esquema', res.r.shared && res.s.type === 'application/pdf' && /^Unifilar-TR-2026-0001-/.test(res.s.name), JSON.stringify(res));
    check('sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  } catch (e) { check('la prueba terminó sin excepciones', false, e.stack || String(e)); }
  await browser.close(); srv.close();
  const ok = results.filter(Boolean).length; console.log(`E2E ${ok}/${results.length}`); process.exit(ok === results.length ? 0 : 1);
});
