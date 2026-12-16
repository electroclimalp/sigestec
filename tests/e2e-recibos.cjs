// E2E Cambios 183 y 184 (v0.6.41): recibo de cobro desde un presupuesto y suelto, saldo, estado de cobro,
// PDF con «DOCUMENTO NO VÁLIDO COMO FACTURA», Documentos, ficha del cliente y papelera.
// Uso: node tests/e2e-recibos.cjs <carpeta raíz> [carpeta de capturas]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2], shots = process.argv[3] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const mobile = process.env.MOBILE === '1';
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-recibos-')), mobile ? { serviceWorkers: 'block', viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { serviceWorkers: 'block', viewport: { width: 1180, height: 900 }, deviceScaleFactor: 2 });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = [], dialogs = []; const watch = p => { p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/status of 40[01]|Failed to load resource/.test(m.text())) errors.push(m.text()); }); p.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); };
  watch(page); ctx.on('page', watch);
  await page.route(/supabase\.co/, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"sin sesión"}' }));
  const tourOff = () => page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
  const text = (p, sel) => p.$eval(sel, n => n.textContent).catch(() => '');
  const openLabor = o => page.evaluate(async o => { const { renderLabor } = await import('/src/labor.js'); const { app } = await import('/src/app-context.js'); await renderLabor(document.querySelector('#app'), () => app.renderHome(), o); }, o);
  const dbAll = s => page.evaluate(async s => (await import('/src/db.js')).all(s), s);
  // La ventana del documento: se captura el HTML que escribe la app y se muestra en una pestaña propia (como e2e-compartir).
  const captureDoc = async action => { await page.evaluate(() => { window.__doc = ''; window.open = () => ({ document: { open() {}, write(h) { window.__doc += h; }, close() {}, querySelector: () => null }, focus() {} }); }); await action(); await page.waitForFunction(() => window.__doc, null, { timeout: 8000 }); return page.evaluate(() => window.__doc); };
  const showDoc = async html => { const p = await ctx.newPage(); await p.setViewportSize(mobile ? { width: 412, height: 860 } : { width: 1000, height: 900 }); await p.goto(url); await p.waitForTimeout(400); await p.evaluate(h => { setTimeout(() => { document.open(); document.write(h); document.close(); }, 0); }, html); await p.waitForSelector('#sigestec-print-toolbar'); await p.waitForTimeout(500); return p; };
  const back = async () => { await page.click('[data-nav-back]'); await page.waitForTimeout(350); };
  const shot = async name => { if (shots) await page.screenshot({ path: path.join(shots, name), fullPage: true }); };
  try {
    await page.goto(url); await page.waitForSelector('#access-guest'); await page.click('#access-guest');
    await page.waitForSelector('#setup-form'); await page.fill('#setup-form [name=name]', 'Juan Pablo Roig'); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(700); await tourOff();
    await page.evaluate(async () => {
      const { app } = await import('/src/app-context.js'); await app.saveWorkspaceConfig({ activeTrades: ['electricity', 'refrigeration'], currentTrade: 'refrigeration' });
      const { put } = await import('/src/db.js'); const now = new Date().toISOString();
      await put('clients', { id: 'cli-1', type: 'person', firstName: 'Ana', lastName: 'Pérez', document: '30111222', address: 'Av. Los Notros 123', locality: 'Lago Puelo', createdAt: now });
      await put('labor_quotes', { id: 'q-1', number: '0007/2026', tradeId: 'refrigeration', title: 'Instalación split 3.000 frigorías', clientId: 'cli-1', date: '2026-12-10', items: [{ name: 'Instalación de split', type: 'labor', unit: 'unidad', quantity: 1, unitPrice: 250000 }, { name: 'Ménsulas', type: 'material', unit: 'par', quantity: 1, unitPrice: 50000 }], discountMode: 'percent', discountValue: 0, taxRate: 0, finalOverride: null, createdAt: now, updatedAt: now });
      await put('labor_quotes', { id: 'q-e', number: '0008/2026', tradeId: 'electricity', title: 'Tablero', clientId: 'cli-1', items: [{ name: 'Tablero', quantity: 1, unitPrice: 10 }], updatedAt: now });
    });

    // ---------- Desde un presupuesto guardado ----------
    await openLabor({ tradeId: 'refrigeration' }); await page.waitForSelector('#tab-receipts');
    await page.click('#tab-quotes'); await page.waitForSelector('[data-receipt-for="q-1"]');
    check('Presupuestos guardados: el presupuesto dice «Sin cobrar»', /Sin cobrar/.test(await text(page, '[data-quote-payment]')));
    await page.click('[data-receipt-for="q-1"]'); await page.waitForSelector('#receipt-form');
    const v = n => page.$eval(`#receipt-form [name=${n}]`, x => x.value);
    check('«Recibo» abre el recibo ya cargado: cliente, DNI, domicilio y presupuesto', (await v('quoteId')) === 'q-1' && (await v('payerName')) === 'Ana Pérez' && (await v('payerDocument')) === '30111222' && /Lago Puelo/.test(await v('payerAddress')));
    check('propone cobrar el total (saldo) del presupuesto', (await v('amount')) === '300000', await v('amount'));
    check('importe = saldo: sin botón «Cobrar el saldo», avisa que falta guardar', !(await page.$('#receipt-pay-balance')) && !!(await page.$('[data-receipt-hint="all"]')));
    check('el concepto nombra el presupuesto', /presupuesto N\.º 0007\/2026/.test(await v('concept')), await v('concept'));
    check('solo presupuestos de Refrigeración para elegir', !(await page.$('#receipt-form [name=quoteId] option[value="q-e"]')));
    check('leyenda «DOCUMENTO NO VÁLIDO COMO FACTURA» en pantalla', /DOCUMENTO NO VÁLIDO COMO FACTURA/.test(await text(page, '.receipt-legend')));
    await page.fill('#receipt-form [name=amount]', '120000'); await page.waitForTimeout(150);
    check('importe en letras mientras se escribe', /pesos ciento veinte mil/.test(await text(page, '#receipt-words')), await text(page, '#receipt-words'));
    await page.fill('#receipt-form [name=amount]', '1000'); await page.waitForTimeout(150);
    await page.click('#receipt-pay-balance'); await page.waitForTimeout(200);
    check('«Poner el saldo completo» cambia el importe y dice que hay que guardar', (await v('amount')) === '300000' && /Guardar recibo/.test(await text(page, '#sg-flash')) && !!(await page.$('[data-receipt-hint="all"]')));
    await page.fill('#receipt-form [name=amount]', '120000'); await page.waitForTimeout(150);
    check('saldo después de este recibo: $ 180.000', /180\.000/.test(await text(page, '[data-receipt-after]')), await text(page, '[data-receipt-after]'));
    await page.selectOption('#receipt-form [name=paymentMethod]', 'transfer'); await page.fill('#receipt-form [name=reference]', 'Op. 5521');
    await page.fill('#receipt-form [name=concept]', 'Seña del 40 % de la instalación split');
    await shot(mobile ? 'recibo-editor-celular-v0.6.41.png' : 'recibo-editor-pc-v0.6.41.png');
    dialogs.length = 0;
    await page.click('#receipt-save'); await page.waitForTimeout(500);
    let saved = await dbAll('receipts');
    check('guardar: número propio R-0001/AAAA, sigue en la misma pantalla y sin ventanitas', saved.length === 1 && /^R-0001\/\d{4}$/.test(saved[0].number) && !!(await page.$('#receipt-save')) && dialogs.length === 0, JSON.stringify(saved.map(x => x.number)) + dialogs.join('|'));
    check('guardado como Refrigeración, vinculado al presupuesto y al cliente', saved[0].tradeId === 'refrigeration' && saved[0].quoteId === 'q-1' && saved[0].clientId === 'cli-1' && saved[0].amount === 120000 && saved[0].quoteSnapshot?.number === '0007/2026');

    // PDF
    const w = await showDoc(await captureDoc(() => page.click('#receipt-print')));
    const body = await w.$eval('body', b => b.innerText);
    check('PDF: leyenda, número, «Recibí de», importe en letras y forma de pago', /DOCUMENTO NO VÁLIDO COMO FACTURA/.test(body) && /R-0001\//.test(body) && /Ana Pérez/.test(body) && /pesos ciento veinte mil/.test(body) && /Transferencia · Ref\.: Op\. 5521/.test(body), body.slice(0, 400));
    check('PDF: total, cobrado antes, este recibo y saldo pendiente', /Total del presupuesto/.test(body) && /Saldo pendiente\s*\$\s?180\.000/.test(body), body);
    check('PDF: firma solo del técnico (sin firma del cliente)', (await w.$$('[data-sg-sign="tech"]')).length === 1 && !/Conformidad del cliente/.test(body));
    check('PDF: aclara que no reemplaza a la factura', /No reemplaza a la factura/.test(body));
    if (shots) await w.screenshot({ path: path.join(shots, mobile ? 'recibo-pdf-celular-v0.6.41.png' : 'recibo-pdf-pc-v0.6.41.png'), fullPage: true });
    await w.close();
    const archives = await dbAll('document_archives');
    check('queda la copia histórica del recibo emitido', archives.some(a => a.documentType === 'receipt' && a.sourceStore === 'receipts'));

    // Segundo recibo: cobrar el saldo
    await back(); await page.waitForSelector('#receipt-new');
    check('lista de recibos: muestra el recibo y el presupuesto con saldo pendiente', /R-0001/.test(await text(page, '.receipt-list')) && /0007\/2026/.test(await text(page, '.receipt-pending')));
    await page.click('[data-receipt-quote="q-1"]'); await page.waitForSelector('#receipt-form');
    check('«Cobrar saldo» propone los $ 180.000 que faltan', (await v('amount')) === '180000' && /Pago a cuenta/.test(await v('concept')), await v('amount'));
    await page.click('#receipt-save'); await page.waitForTimeout(500);
    saved = await dbAll('receipts');
    check('segundo recibo R-0002', saved.some(r => /^R-0002\//.test(r.number)));
    check('guardado el saldo completo: dice «ya está guardado»', !!(await page.$('[data-receipt-hint="saved"]')));
    await back(); await page.waitForSelector('#back-receipts', { state: 'attached' });
    check('presupuesto cobrado completo: ya no figura con saldo', !(await page.$('.receipt-pending')));
    await shot(mobile ? 'recibos-lista-celular-v0.6.41.png' : 'recibos-lista-pc-v0.6.41.png');
    await back(); await page.waitForSelector('[data-quote-payment]');
    check('«Atrás» vuelve a Presupuestos guardados, de donde se emitió', !!(await page.$('[data-receipt-for="q-1"]')));
    check('Presupuestos guardados: ahora dice «Cobrado»', (await page.$eval('[data-quote-payment]', n => n.dataset.quotePayment)) === 'paid');

    // ---------- Recibo suelto ----------
    await back(); await page.waitForSelector('#tab-receipts'); await page.click('#tab-receipts'); await page.click('#receipt-new'); await page.waitForSelector('#receipt-form');
    check('recibo suelto: sin presupuesto ni datos', (await v('quoteId')) === '' && (await v('payerName')) === '' && !(await page.$('#receipt-balance .receipt-balance')));
    dialogs.length = 0; await page.click('#receipt-save'); await page.waitForTimeout(200);
    check('no guarda sin nombre ni importe (avisa)', dialogs.length === 1 && (await dbAll('receipts')).length === 2, dialogs.join('|'));
    await page.selectOption('#receipt-form [name=clientId]', 'cli-1'); await page.waitForTimeout(200);
    check('elegir cliente completa sus datos', (await v('payerName')) === 'Ana Pérez');
    await page.fill('#receipt-form [name=concept]', 'Visita técnica'); await page.fill('#receipt-form [name=amount]', '25000.5');
    await page.selectOption('#receipt-form [name=paymentMethod]', 'other'); await page.waitForTimeout(100);
    check('«Otro medio» pide cuál', await page.$eval('#receipt-other-wrap', n => !n.hidden));
    await page.fill('#receipt-form [name=paymentOther]', 'Cheque');
    await page.click('#receipt-save'); await page.waitForTimeout(500);
    const loose = (await dbAll('receipts')).find(r => !r.quoteId);
    check('recibo suelto guardado con centavos y medio de pago', loose && loose.amount === 25000.5 && loose.paymentOther === 'Cheque' && /^R-0003\//.test(loose.number), JSON.stringify(loose));

    // ---------- Ficha del cliente ----------
    await page.evaluate(async () => { const { renderClients } = await import('/src/clients.js'); await renderClients(document.querySelector('#app'), () => {}); });
    await page.waitForTimeout(400); await page.click('.client-row'); await page.waitForSelector('#client-receipts');
    check('ficha del cliente: 3 recibos y el presupuesto «Cobrado»', /3 recibos/.test(await text(page, '#client-receipts')) && /Cobrado/.test(await text(page, '[data-quote-payment="paid"]')));
    await page.click('#client-new-receipt'); await page.waitForSelector('#receipt-form');
    check('«＋ Recibo suelto» desde la ficha viene con el cliente', (await v('payerName')) === 'Ana Pérez');
    await back(); await page.waitForSelector('#back-receipts', { state: 'attached' }); await back(); await page.waitForSelector('#client-receipts');
    check('«Atrás» desde recibos vuelve a la ficha del cliente', !!(await page.$('#client-receipts')));

    // ---------- Documentos ----------
    await page.evaluate(async () => { const { renderDocumentsHub } = await import('/src/documents-hub.js'); await renderDocumentsHub(document.querySelector('#app'), () => {}); });
    await page.waitForSelector('#document-type'); await page.selectOption('#document-type', 'receipt'); await page.waitForTimeout(300);
    check('Documentos (Refrigeración): los 3 recibos con filtro «Recibos»', (await page.$$('[data-document-kind="receipt"]')).length === 3);
    const h2 = await captureDoc(() => page.click('[data-document-kind="receipt"]'));
    check('«Ver recibo» abre el PDF del recibo', /DOCUMENTO NO VÁLIDO COMO FACTURA/.test(h2));

    // ---------- Papelera ----------
    const id = loose.id;
    await page.evaluate(async id => (await import('/src/trash.js')).trashRecord('receipt', id), id);
    check('el recibo va a la papelera', !(await dbAll('receipts')).some(r => r.id === id) && (await dbAll('trash')).some(t => t.recordId === id));
    const blocked = await page.evaluate(async () => (await import('/src/trash.js')).canTrash('client', 'cli-1'));
    check('no se puede borrar un cliente con recibos (avisa)', !blocked.ok && /recibo/.test(blocked.message || JSON.stringify(blocked)), JSON.stringify(blocked));
    const tid = (await dbAll('trash')).find(t => t.recordId === id).id;
    const res = await page.evaluate(async tid => (await import('/src/trash.js')).restoreFromTrash(tid), tid);
    check('y se restaura', res.ok && (await dbAll('receipts')).some(r => r.id === id), JSON.stringify(res));

    check('sin errores en la consola', errors.length === 0, errors.join(' | '));
  } catch (e) { check('sin excepción', false, e.stack); }
  await ctx.close(); srv.close();
  const failed = results.filter(x => !x).length; console.log(`\n${results.length - failed}/${results.length} pruebas correctas`); process.exit(failed ? 1 : 0);
});
