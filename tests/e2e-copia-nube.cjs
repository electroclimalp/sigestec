// E2E Cambio 126 (v0.6.20): copia automática en la nube (Storage simulado). Mismo Supabase simulado que e2e-sincronizacion.
// Dos navegadores independientes (A y B) con la misma cuenta. El servidor simulado reproduce las reglas de las RPC
// apply_sync_operation (revisión, idempotencia por operation_id, tombstones) y pull_sync_changes (cursor updated_at).
// Uso: node tests/e2e-sincronizacion.cjs <carpeta raíz de SIGESTEC>
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = process.argv[2];
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + extra)); };

// ---------- Supabase simulado ----------
const user = { id: 'u1', email: 'juan@ejemplo.com', email_confirmed_at: '2026-12-07T10:00:00Z', user_metadata: {}, app_metadata: { provider: 'email', providers: ['email'] } };
const server = { workspaces: [], records: new Map(), receipts: new Map(), blobs: new Map(), blobMeta: new Map(), deletes: 0, bucketReady: true, blobUploads: 0, applyCalls: 0, dropNextApplyResponse: false, clock: Date.parse('2026-12-08T00:00:00Z') };
const now = () => new Date(server.clock += 1000).toISOString();
function apply(b) {
  const opKey = `${b.p_workspace_id}|${b.p_operation_id}`;
  if (server.receipts.has(opKey)) return { ...server.receipts.get(opKey), idempotent: true };
  const k = `${b.p_workspace_id}|${b.p_entity_type}|${b.p_entity_id}`; const cur = server.records.get(k);
  let result;
  if (cur && b.p_base_revision !== cur.revision) result = { status: 'conflict', operationId: b.p_operation_id, entityType: b.p_entity_type, entityId: b.p_entity_id, expectedRevision: b.p_base_revision, currentRevision: cur.revision, currentPayload: cur.payload, currentDeletedAt: cur.deleted_at };
  else if (!cur && b.p_base_revision !== null && b.p_base_revision !== 0) result = { status: 'conflict', operationId: b.p_operation_id, currentRevision: 0, currentPayload: null, currentDeletedAt: null };
  else {
    const rev = cur ? cur.revision + 1 : 1; const at = now(); const deleted = b.p_operation === 'delete' ? at : null;
    server.records.set(k, { workspace_id: b.p_workspace_id, entity_type: b.p_entity_type, entity_id: b.p_entity_id, revision: rev, payload: b.p_operation === 'delete' ? (cur?.payload || {}) : b.p_payload, deleted_at: deleted, updated_by: user.id, updated_at: at });
    result = { status: 'applied', operationId: b.p_operation_id, entityType: b.p_entity_type, entityId: b.p_entity_id, revision: rev, deletedAt: deleted, updatedAt: at };
  }
  server.receipts.set(opKey, result); return result;
}
function pull(b) {
  return [...server.records.values()].filter(r => r.workspace_id === b.p_workspace_id && r.updated_at >= b.p_since).sort((a, c) => a.updated_at.localeCompare(c.updated_at)).slice(0, Math.min(b.p_limit || 500, 1000))
    .map(({ workspace_id, ...r }) => r);
}
const remote = (type, id) => server.records.get(`${server.workspaces[0]?.id}|${type}|${id}`);

async function routeSupabase(ctx, dev) {
  await ctx.route(/supabase\.co|mock-supabase/, async r => {
    if (dev.offline) return r.abort('internetdisconnected');
    const u = new URL(r.request().url()); const req = r.request(); let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { body = {}; }
    const json = (status, data) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (u.pathname === '/auth/v1/settings') return json(200, { external: { google: false, email: true } });
    if (u.pathname === '/auth/v1/token') return json(200, { access_token: 'acc-' + dev.name, refresh_token: 'ref', expires_in: 3600, token_type: 'bearer', user });
    if (u.pathname === '/auth/v1/user') return json(200, user);
    if (u.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, body: '' });
    if (/get_my_platform_access/.test(u.pathname)) return json(200, null);
    if (u.pathname === '/rest/v1/workspace_members') return json(200, server.workspaces.map(w => ({ workspace_id: w.id, role: 'owner', workspaces: w })));
    if (u.pathname === '/rest/v1/workspaces' && req.method() === 'POST') {
      // Como el Supabase real: con return=representation la política de lectura rechaza la fila recién creada.
      if (/return=representation/.test(req.headers()['prefer'] || '')) return json(403, { code: '42501', message: 'new row violates row-level security policy for table "workspaces"' });
      if (!body.id || body.owner_id !== user.id) return json(403, { code: '42501', message: 'new row violates row-level security policy for table "workspaces"' });
      const w = { id: body.id, name: body.name, owner_id: body.owner_id, created_at: now() }; server.workspaces.push(w); return r.fulfill({ status: 201, body: '' }); }
    if (u.pathname === '/rest/v1/rpc/apply_sync_operation') {
      server.applyCalls++; const res = apply(body);
      if (server.dropNextApplyResponse) { server.dropNextApplyResponse = false; return r.abort('connectionreset'); }  // se aplicó, pero la respuesta se pierde
      return json(200, res);
    }
    if (u.pathname === '/rest/v1/rpc/pull_sync_changes') return json(200, pull(body));
    // Cambio 125: Storage (bucket sigestec-archivos). Como el real: sin el SQL 006 responde «Bucket not found»;
    // un archivo repetido responde «Duplicate»; solo se puede usar la carpeta de un espacio propio.
    if (u.pathname === '/storage/v1/object/list/sigestec-archivos') {
      if (!server.bucketReady) return json(400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
      const prefix = String(body.prefix || '').replace(/\/$/, '') + '/';
      const out = [...server.blobs.entries()].filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/')).map(([k, v]) => ({ name: k.slice(prefix.length), id: 'obj-' + k, created_at: server.blobMeta.get(k)?.created_at, metadata: { size: v.length } }));
      return json(200, out);
    }
    if (u.pathname === '/storage/v1/object/sigestec-archivos' && req.method() === 'DELETE') { for (const p of body.prefixes || []) { server.blobs.delete(p); server.blobMeta.delete(p); } server.deletes++; return json(200, []); }
    const sm = u.pathname.match(/^\/storage\/v1\/object\/([^/]+)\/(.+)$/);
    if (sm) {
      const [, bucket, objPath] = sm; const key = decodeURIComponent(objPath);
      if (!server.bucketReady || bucket !== 'sigestec-archivos') return json(400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
      if (!server.workspaces.some(w => key.startsWith(w.id + '/'))) return json(400, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      if (req.method() === 'POST') { if (server.blobs.has(key)) return json(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }); server.blobUploads++; server.blobs.set(key, req.postDataBuffer() || Buffer.alloc(0)); server.blobMeta.set(key, { created_at: now(), type: req.headers()['content-type'] }); return json(200, { Key: `${bucket}/${key}` }); }
      if (req.method() === 'GET') return server.blobs.has(key) ? r.fulfill({ status: 200, contentType: 'application/octet-stream', body: server.blobs.get(key) }) : json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    }
    return json(404, { message: 'no simulado: ' + u.pathname });
  });
}

srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  async function device(name) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
    const dev = { name, ctx, offline: false };
    await routeSupabase(ctx, dev);
    const page = await ctx.newPage(); dev.page = page;
    page.on('pageerror', e => errors.push(`${name}: ${e}`));
    page.on('console', m => { if (m.type() === 'error' && !/status of 40[0-4]|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_RESET|Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
    page.on('dialog', d => d.accept());
    await page.goto(url); await page.waitForSelector('#access-login');
    await page.click('#access-login'); await page.fill('#access-auth-form [name=email]', user.email); await page.fill('#access-auth-form [name=password]', 'clave-segura'); await page.click('#access-auth-form [type=submit]');
    // Cambio 142: si la cuenta ya tiene datos, el equipo vacío se vincula solo y no pide «Mi perfil».
    await page.waitForFunction(() => !/Trayendo tus datos/.test(document.querySelector('#app')?.textContent || '') && (document.querySelector('#setup-form') || document.querySelector('[data-module]')), null, { timeout: 15000 });
    if (await page.$('#setup-form')) { await page.fill('#setup-form [name=name]', `Juan ${name}`); await page.click('#setup-form button[type=submit]'); }
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
    return dev;
  }
  const ev = (dev, fn, arg) => dev.page.evaluate(fn, arg);
  const put = (dev, store, value) => ev(dev, async ([s, v]) => { const { put } = await import('/src/db.js'); await put(s, v); }, [store, value]);
  const get = (dev, store, key) => ev(dev, async ([s, k]) => { const { get } = await import('/src/db.js'); return get(s, k); }, [store, key]);
  const allOf = (dev, store) => ev(dev, async s => { const { all } = await import('/src/db.js'); return all(s); }, store);
  const sync = dev => ev(dev, async () => { const { syncNow } = await import('/src/sync.js'); return syncNow({ reason: 'test' }); });
  const status = dev => ev(dev, async () => { const { getSyncStatus } = await import('/src/sync.js'); const s = await getSyncStatus(); return { ...s, errors: s.errors.length }; });
  const client = (id, name, extra = {}) => ({ id, type: 'person', firstName: name, lastName: 'Prueba', createdAt: '2026-12-01T10:00:00Z', updatedAt: new Date().toISOString(), ...extra });

  const listCopies = dev => ev(dev, async () => (await import('/src/cloud-backup.js')).listCloudBackups());
  const due = dev => ev(dev, async () => (await import('/src/cloud-backup.js')).runCloudBackupIfDue());
  async function enable(dev) { await dev.page.click('#connection-state'); await dev.page.waitForSelector('#sync-enable'); await dev.page.click('#sync-enable'); await dev.page.waitForSelector('#sync-now', { timeout: 10000 }); }
  try {
    const A = await device('A');
    await put(A, 'clients', client('c1', 'Ana'));
    await ev(A, async () => (await import('/src/app-context.js')).app.navigate('settings')); await A.page.waitForSelector('#cloud-backup');
    check('sin sincronización: la sección explica qué falta y no hace copias', /Activá la sincronización/.test(await A.page.textContent('#cloud-backup')) && (await due(A)).skipped === 'no corresponde');
    await enable(A);
    const r1 = await due(A); const l1 = await listCopies(A);
    check('con la sincronización activa, la primera copia se hace sola', r1.ok === true && l1.length === 1 && /\.json\.gz$/.test(l1[0].name), JSON.stringify({ r1, l1 }));
    const stored = [...server.blobMeta.entries()].find(([k]) => k.includes('/copias/'));
    check('la copia va comprimida a la carpeta privada del espacio (<espacio>/copias/)', stored && stored[1].type === 'application/gzip' && stored[0].startsWith(server.workspaces[0].id + '/copias/'), JSON.stringify(stored));
    check('volver a abrir no hace otra copia hasta que corresponda', (await due(A)).skipped === 'no corresponde' && (await listCopies(A)).length === 1);
    const B = await device('B');  // Cambio 142: se vincula solo al iniciar sesión (la cuenta ya tiene su espacio)
    check('el segundo equipo queda sincronizado solo al iniciar sesión', (await ev(B, async () => (await (await import('/src/sync.js')).getSyncStatus()).enabled)));
    check('otro equipo de la misma cuenta no duplica la copia del período', (await due(B)).skipped === 'no corresponde' && (await listCopies(B)).length === 1);
    for (let i = 0; i < 6; i++) await ev(A, async () => (await import('/src/cloud-backup.js')).makeCloudBackup());
    check('se conservan solo las últimas 5 copias', (await listCopies(A)).length === 5 && server.deletes > 0);
    // Restaurar: A cambia un dato y vuelve a la copia más nueva (tomada antes del cambio).
    await put(A, 'clients', { ...(await get(A, 'clients', 'c1')), firstName: 'Ana CAMBIADA' }); await sync(A);
    await ev(A, async () => (await import('/src/app-context.js')).app.navigate('settings')); await A.page.waitForSelector('[data-cloud-restore]');
    const text = await A.page.textContent('#cloud-backup');
    check('Configuración muestra la copia en la nube, la última fecha y la lista para restaurar', /Copia en la nube/.test(text) && /Última copia/.test(text) && (await A.page.$$('[data-cloud-restore]')).length === 5, text.slice(0, 300));
    await A.page.click('[data-cloud-restore]'); await A.page.waitForTimeout(2000);
    check('restaurar la copia de la nube devuelve el dato anterior', (await get(A, 'clients', 'c1')).firstName === 'Ana', JSON.stringify(await get(A, 'clients', 'c1')));
    await sync(A);
    const conf = await ev(A, async () => (await (await import('/src/sync.js')).listConflicts()).map(c => ({ id: c.entityId, fromRestore: !!c.fromRestore })));
    check('con la sincronización activa, la copia restaurada no pisa la cuenta sola: pregunta', conf.some(c => c.id === 'c1' && c.fromRestore) && remote('clients', 'c1').payload.firstName === 'Ana CAMBIADA', JSON.stringify(conf));
    await ev(A, async () => (await import('/src/cloud-backup.js')).saveCloudBackupConfig({ enabled: false, lastAt: '2020-01-01T00:00:00Z' }));
    for (const k of [...server.blobs.keys()]) if (k.includes('/copias/')) { server.blobs.delete(k); server.blobMeta.delete(k); }
    check('desactivada en este equipo: no hace copias automáticas', (await due(A)).skipped === 'no corresponde');
    server.bucketReady = false; await ev(A, async () => (await import('/src/cloud-backup.js')).saveCloudBackupConfig({ enabled: true }));
    const rNo = await due(A); server.bucketReady = true;
    check('sin el SQL 006 avisa qué falta', /SQL 006/.test(rNo.error || ''), JSON.stringify(rNo));
    check('sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  } catch (e) { check('la prueba terminó sin excepciones', false, e.stack || String(e)); }
  await browser.close(); srv.close();
  const failed = results.filter(x => !x).length;
  console.log(failed ? `\n${failed} de ${results.length} comprobaciones fallaron.` : `\nE2E ${results.length}/${results.length}`);
  process.exit(failed ? 1 : 0);
});
