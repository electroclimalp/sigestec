const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = process.argv[2]; const page_ = process.argv[3] || 'tests/trash.test.html';
const types = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.svg':'image/svg+xml' };
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p.endsWith('/') ? p + 'index.html' : p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
srv.listen(0, async () => {
  const port = srv.address().port; const b = await chromium.launch(); const pg = await b.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://localhost:${port}/${page_}`);
  await pg.waitForFunction(() => window.__trashTests?.done, null, { timeout: 60000 });
  const res = await pg.evaluate(() => window.__trashTests);
  for (const t of res.results) console.log((t.ok ? 'OK  ' : 'FAIL') + ' ' + t.name + (t.error ? ' :: ' + t.error : ''));
  console.log(`TOTAL ${res.total} FAILED ${res.failed}`); if (errs.length) console.log('ERRORES:', errs);
  await b.close(); srv.close(); process.exit(res.failed ? 1 : 0);
});
