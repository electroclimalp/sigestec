// E2E Cambio 122 (v0.6.15): sincronización entre dos dispositivos con Supabase simulado.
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
const server = { workspaces: [], records: new Map(), receipts: new Map(), blobs: new Map(), bucketReady: true, blobUploads: 0, applyCalls: 0, dropNextApplyResponse: false, clock: Date.parse('2026-12-08T00:00:00Z') };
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
    if (u.pathname === '/rest/v1/workspace_members') return json(200, (server.hideWorkspaces ? [] : server.workspaces).map(w => ({ workspace_id: w.id, role: 'owner', workspaces: w })));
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
    const sm = u.pathname.match(/^\/storage\/v1\/object\/([^/]+)\/(.+)$/);
    if (sm) {
      const [, bucket, objPath] = sm; const key = decodeURIComponent(objPath);
      if (!server.bucketReady || bucket !== 'sigestec-archivos') return json(400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
      if (!server.workspaces.some(w => key.startsWith(w.id + '/'))) return json(400, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      if (req.method() === 'POST') { if (server.blobs.has(key)) return json(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }); server.blobUploads++; server.blobs.set(key, req.postData() || ''); return json(200, { Key: `${bucket}/${key}` }); }
      if (req.method() === 'GET') return server.blobs.has(key) ? r.fulfill({ status: 200, contentType: 'text/plain', body: server.blobs.get(key) }) : json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    }
    return json(404, { message: 'no simulado: ' + u.pathname });
  });
}

srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  async function device(name, { expectSetup = true, guest = false } = {}) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
    const dev = { name, ctx, offline: false };
    await routeSupabase(ctx, dev);
    const page = await ctx.newPage(); dev.page = page;
    page.on('pageerror', e => errors.push(`${name}: ${e}`));
    page.on('console', m => { if (m.type() === 'error' && !/status of 40[0-4]|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_RESET|Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
    page.on('dialog', d => d.accept());
    await page.goto(url); await page.waitForSelector('#access-login');
    if (guest) { await page.click('#access-guest'); await page.waitForSelector('#setup-form', { timeout: 10000 }); await page.fill('#setup-form [name=name]', `Juan ${name}`); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove())); return dev; }
    await page.click('#access-login'); await page.fill('#access-auth-form [name=email]', user.email); await page.fill('#access-auth-form [name=password]', 'clave-segura'); await page.click('#access-auth-form [type=submit]');
    if (!expectSetup) { await page.waitForFunction(() => !/Trayendo tus datos/.test(document.querySelector('#app')?.textContent || '') && (document.querySelector('#setup-form') || document.querySelector('.module-grid,.home-grid,[data-module]')), null, { timeout: 15000 }); await page.waitForTimeout(800); dev.sawSetup = !!(await page.$('#setup-form')); }
    else { await page.waitForSelector('#setup-form', { timeout: 10000 }); await page.fill('#setup-form [name=name]', `Juan ${name}`); await page.click('#setup-form button[type=submit]'); await page.waitForTimeout(600); }
    await page.evaluate(() => document.querySelectorAll('.modal-overlay,.overlay,[class*="tour"]').forEach(n => n.remove()));
    return dev;
  }
  const ev = (dev, fn, arg) => dev.page.evaluate(fn, arg);
  const put = (dev, store, value) => ev(dev, async ([s, v]) => { const { put } = await import('/src/db.js'); await put(s, v); }, [store, value]);
  const get = (dev, store, key) => ev(dev, async ([s, k]) => { const { get } = await import('/src/db.js'); return get(s, k); }, [store, key]);
  const allOf = (dev, store) => ev(dev, async s => { const { all } = await import('/src/db.js'); return all(s); }, store);
  const sync = dev => ev(dev, async () => { const { syncNow } = await import('/src/sync.js'); return syncNow({ reason: 'test' }); });
  const status = dev => ev(dev, async () => { const { getSyncStatus } = await import('/src/sync.js'); const s = await getSyncStatus(); return { ...s, errors: s.errors.length }; });
  const until = async (fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true; } catch (_) {} await new Promise(r => setTimeout(r, 250)); } return false; };
  const client = (id, name, extra = {}) => ({ id, type: 'person', firstName: name, lastName: 'Prueba', createdAt: '2026-12-01T10:00:00Z', updatedAt: new Date().toISOString(), ...extra });

  try {
    const A = await device('A');
    await put(A, 'clients', client('c1', 'Ana'));
    await put(A, 'settings', { key: 'voltage-drop:job1', value: [{ id: 'vd1', length: 25 }] });
    await put(A, 'settings', { key: 'identity-test-local', value: 'no viaja' });
    check('sin sincronización activa no se anota nada en la cola', (await allOf(A, 'sync_outbox')).length === 0);

    // Activar desde la pantalla (click en el indicador de la cabecera).
    await A.page.click('#connection-state'); await A.page.waitForSelector('#sync-enable');
    await A.page.click('#sync-enable'); await A.page.waitForSelector('#sync-now', { timeout: 10000 });
    const sA = await status(A);
    check('A: activar crea el espacio y sube lo que ya tenía (cliente y dimensionamiento TP–TS)', server.workspaces.length === 1 && remote('clients', 'c1')?.revision === 1 && !!remote('settings', 'voltage-drop:job1') && sA.pending === 0 && sA.enabled, JSON.stringify(sA));
    check('A: las demás claves de configuración no viajan', !remote('settings', 'identity-test-local'));
    check('A: la cabecera dice «Sincronizado»', /Sincronizado/.test(await A.page.textContent('#connection-state')));

    // B se instala antes de ver el espacio de la cuenta (como invitado): completa su propio perfil (escenario del Cambio 129).
    server.hideWorkspaces = true; const B = await device('B'); server.hideWorkspaces = false;
    await put(B, 'clients', client('c2', 'Beto'));
    await put(B, 'settings', { key: 'identity', value: { ...(await get(B, 'settings', 'identity')).value, phone: '2944-B' } });
    await ev(B, async () => { const { syncProfileCardHtml } = await import('/src/sync-ui.js'); return syncProfileCardHtml(); });
    await B.page.click('#account-shortcut'); await B.page.waitForSelector('#open-sync');
    check('Mi perfil (con sesión) muestra la tarjeta de sincronización desactivada', /Desactivada en este equipo/.test(await B.page.textContent('#profile-sync')));
    await B.page.click('#open-sync'); await B.page.click('#sync-enable'); await B.page.waitForSelector('#sync-now', { timeout: 10000 });
    check('B: al activar recibe lo de A y sube lo suyo', !!(await get(B, 'clients', 'c1')) && !!(await get(B, 'settings', 'voltage-drop:job1')) && remote('clients', 'c2')?.revision === 1);
    // Cambio 129: B completó su propio perfil al instalar. Al sumarse a la cuenta toma el de la cuenta, sin preguntar,
    // y conserva lo que la cuenta tenía vacío (el teléfono que cargó B).
    const idConf = await ev(B, async () => (await (await import('/src/sync.js')).listConflicts()).filter(c => c.entityId === 'identity').map(c => c.id));
    const idB0 = (await get(B, 'settings', 'identity'))?.value;
    check('Cambio 129 · B: al sumarse toma el perfil de la cuenta, sin conflicto «Mi perfil»', idConf.length === 0 && idB0?.name === 'Juan A' && !/Mi perfil/.test(await B.page.textContent('#app')), JSON.stringify({ idConf, name: idB0?.name }));
    check('Cambio 129 · B: conserva el dato que la cuenta tenía vacío y lo pasa a la cuenta', idB0?.phone === '2944-B' && remote('settings', 'identity')?.payload?.value?.phone === '2944-B' && remote('settings', 'identity')?.payload?.value?.name === 'Juan A', JSON.stringify(remote('settings', 'identity')?.payload?.value));
    await sync(A);
    check('A: recibe el cliente creado en B', (await get(A, 'clients', 'c2'))?.firstName === 'Beto');

    // Edición normal y sincronización automática (unos segundos después del cambio).
    await put(A, 'clients', { ...(await get(A, 'clients', 'c1')), phone: '2944-111111' });
    check('A: el cambio queda en la cola en la misma escritura', (await allOf(A, 'sync_outbox')).length === 1);
    await A.page.waitForTimeout(5500);
    check('A: se subió solo (sincronización automática)', remote('clients', 'c1')?.revision === 2 && (await allOf(A, 'sync_outbox')).length === 0, JSON.stringify(remote('clients', 'c1')));
    await sync(B);
    check('B: recibe la edición de A', (await get(B, 'clients', 'c1'))?.phone === '2944-111111');

    // Cambio 176: el historial y los favoritos de la calculadora viajan entre equipos.
    await ev(A, async () => { const m = await import('/src/calculator-core.js'); await m.saveHistory({ id: 'h-calc-1', tradeId: 'electricity', calcId: 'protection', title: 'Interruptor', summary: 'Va un interruptor de 20 A', lines: [], input: { power: '3500' }, createdAt: '2026-12-13T20:00:00.000Z', updatedAt: '2026-12-13T20:00:00.000Z' }); await m.toggleFavorite('electricity', 'pat'); });
    await sync(A); await sync(B);
    const hB = await ev(B, async () => (await import('/src/calculator-core.js')).listHistory('electricity'));
    const favB = await ev(B, async () => (await import('/src/calculator-core.js')).getFavorites('electricity'));
    check('Cambio 176 · B: recibe el historial y los favoritos de la calculadora de A', hB.length === 1 && hB[0].input?.power === '3500' && favB.join() === 'pat', JSON.stringify({ hB, favB }));

    // Conflicto: los dos editan el mismo cliente.
    await put(A, 'clients', { ...(await get(A, 'clients', 'c2')), firstName: 'Beto A' });
    await put(B, 'clients', { ...(await get(B, 'clients', 'c2')), firstName: 'Beto B' });
    await sync(A); const rB = await sync(B);
    check('B: el mismo registro editado en dos equipos genera un conflicto y no pisa nada', rB.conflicts === 1 && (await get(B, 'clients', 'c2')).firstName === 'Beto B' && remote('clients', 'c2').payload.firstName === 'Beto A', JSON.stringify(rB));
    await B.page.click('#connection-state'); await B.page.waitForSelector('.sync-conflict');
    const cardText = await B.page.textContent('.sync-conflict');
    check('B: la pantalla muestra el conflicto en palabras (Cliente, su nombre, el campo «Nombre») y las dos opciones', /Cliente/.test(cardText) && /Nombre/.test(cardText) && !/firstName|clientId|updatedAt/.test(cardText) && /Beto B/.test(cardText) && /Beto A/.test(cardText) && /Quedarme con la de este equipo/.test(cardText) && /Usar la del otro equipo/.test(cardText));
    check('B: la cabecera avisa el conflicto', /conflicto/.test(await B.page.textContent('#connection-state')));
    await B.page.click('.sync-conflict [data-keep="local"]'); await B.page.waitForTimeout(1500);
    check('B: «quedarme con la mía» la sube con la revisión correcta', remote('clients', 'c2').payload.firstName === 'Beto B' && (await status(B)).conflicts === 0, JSON.stringify(remote('clients', 'c2')));
    await sync(A);
    check('A: recibe la versión elegida en B', (await get(A, 'clients', 'c2')).firstName === 'Beto B');

    // Conflicto inverso: elegir la del otro equipo.
    await put(A, 'clients', { ...(await get(A, 'clients', 'c2')), email: 'a@a.com' });
    await put(B, 'clients', { ...(await get(B, 'clients', 'c2')), email: 'b@b.com' });
    await sync(A); await sync(B);
    await B.page.click('[data-nav-back]'); await B.page.click('#connection-state'); await B.page.waitForSelector('.sync-conflict');
    await B.page.click('.sync-conflict [data-keep="remote"]'); await B.page.waitForTimeout(1200);
    check('B: «usar la del otro equipo» aplica la versión remota', (await get(B, 'clients', 'c2')).email === 'a@a.com' && (await status(B)).conflicts === 0);

    // Baja con la papelera: no revive en el otro equipo.
    await ev(A, async () => { const t = await import('/src/trash.js'); const fn = t.moveToTrash || t.trashRecord || t.deleteToTrash; if (!fn) throw new Error('sin función de papelera: ' + Object.keys(t).join(',')); await fn('client', 'c1'); });
    await sync(A);
    check('A: mandar a la papelera sube una baja (tombstone)', !!remote('clients', 'c1')?.deleted_at);
    await sync(B);
    check('B: el registro borrado en A desaparece y no revive', !(await get(B, 'clients', 'c1')) && !remote('clients', 'c1')?.payload?.__revived);
    // Cambio 125: la papelera es la misma en los dos equipos.
    const trashB = await ev(B, async () => (await (await import('/src/trash.js')).listTrash()).map(x => ({ id: x.id, recordId: x.recordId, label: x.label })));
    check('Cambio 125 · B: lo que se borró en A aparece en la papelera de B', trashB.some(x => x.recordId === 'c1'), JSON.stringify(trashB));
    await B.page.click('[data-nav-back]').catch(() => {});
    await ev(B, async () => (await import('/src/app-context.js')).app.navigate('trash')); await B.page.waitForTimeout(600);
    check('Cambio 125 · la pantalla de la papelera dice que es la misma en todos los equipos', /misma en todos tus equipos/.test(await B.page.textContent('#app')));
    await ev(B, async () => { const t = await import('/src/trash.js'); const e = (await t.listTrash()).find(x => x.recordId === 'c1'); const r = await t.restoreFromTrash(e.id); if (!r.ok) throw new Error(r.message); });
    await sync(B); await sync(A);
    const trashA = await ev(A, async () => (await (await import('/src/trash.js')).listTrash()).length);
    check('Cambio 125 · restaurar en B lo vuelve a crear en A y lo saca de la papelera de A', !remote('clients', 'c1')?.deleted_at && !!(await get(A, 'clients', 'c1')) && trashA === 0, JSON.stringify({ trashA }));

    // Sin conexión: se sigue trabajando y queda en espera.
    A.offline = true; await A.ctx.setOffline(true);
    await put(A, 'clients', client('c3', 'Ceci'));
    const off = await sync(A); const sOff = await status(A);
    check('A sin conexión: guarda local, avisa y deja el cambio en espera', off.offline === true && sOff.pending === 1 && !!(await get(A, 'clients', 'c3')) && /Sin conexión/.test(await A.page.textContent('#connection-state')), JSON.stringify({ off, sOff }));
    A.offline = false; await A.ctx.setOffline(false); await A.page.waitForTimeout(1500);
    check('A: al volver la conexión se sube solo', !!remote('clients', 'c3') && (await status(A)).pending === 0);

    // Respuesta perdida: el servidor aplicó pero el equipo no se enteró; después se edita de nuevo.
    server.dropNextApplyResponse = true;
    await put(A, 'clients', { ...(await get(A, 'clients', 'c3')), phone: '1' }); await sync(A);
    const revAfterDrop = remote('clients', 'c3').revision;
    await put(A, 'clients', { ...(await get(A, 'clients', 'c3')), phone: '2' }); const rDrop = await sync(A);
    check('Respuesta perdida: no inventa un conflicto contra sí mismo y sube la última versión', rDrop.conflicts === 0 && remote('clients', 'c3').payload.phone === '2' && remote('clients', 'c3').revision === revAfterDrop + 1 && (await status(A)).conflicts === 0, JSON.stringify({ rDrop, revAfterDrop, now: remote('clients', 'c3').revision }));
    server.dropNextApplyResponse = true;
    await put(A, 'clients', { ...(await get(A, 'clients', 'c3')), phone: '3' }); await sync(A); const rSame = await sync(A);
    check('Respuesta perdida sin nueva edición: el reintento usa el mismo operation_id (idempotente, sin duplicar)', remote('clients', 'c3').payload.phone === '3' && rSame.conflicts === 0 && (await status(A)).pending === 0);

    // Borrado en un equipo y edición en otro: conflicto, aceptar la eliminación.
    await sync(B);
    await ev(A, async () => { const { remove } = await import('/src/db.js'); await remove('clients', 'c3'); });
    await put(B, 'clients', { ...(await get(B, 'clients', 'c3')), notes: 'editado en B' });
    await sync(A); await sync(B);
    const conf = await ev(B, async () => (await (await import('/src/sync.js')).listConflicts()).map(c => ({ id: c.id, remoteDeleted: c.remoteDeleted })));
    check('Borrado en A y editado en B: conflicto marcado como eliminación', conf.length === 1 && conf[0].remoteDeleted, JSON.stringify(conf));
    await ev(B, async id => (await import('/src/sync.js')).resolveConflict(id, 'remote'), conf[0].id); await B.page.waitForTimeout(800);
    check('B: aceptar la eliminación lo borra en B', !(await get(B, 'clients', 'c3')));

    // Unifilares y biblioteca de materiales con IDs distintos en cada equipo.
    await put(A, 'unifilar_configs', { id: 'u-1', jobId: 'job1', circuits: [{ id: 'k1', name: 'IUG' }], updatedAt: new Date().toISOString() });
    await ev(B, async () => { const { put } = await import('/src/db.js'); const { MATERIAL_LIBRARY } = await import('/src/labor-material-library-data.js'); await put('materials', { id: 'mat-viejo', name: MATERIAL_LIBRARY[3].name, isLibrary: true, category: 'x', unit: 'u', price: null }); });
    for (const d of [A, B]) await ev(d, async () => { const { ensureMaterialLibrary } = await import('/src/labor-material-library.js'); await ensureMaterialLibrary(); });
    check('la biblioteca de materiales sin cambios no se sube (es la semilla de cada equipo)', ![...server.records.keys()].some(k => k.includes('|materials|')));
    const target = await ev(A, async () => { const { all, put } = await import('/src/db.js'); const { MATERIAL_LIBRARY } = await import('/src/labor-material-library-data.js'); const m = (await all('materials')).find(x => x.name === MATERIAL_LIBRARY[10].name); await put('materials', { ...m, price: 1234 }); return m; });
    await sync(A); await sync(B);
    const bMats = await allOf(B, 'materials');
    const bTarget = bMats.find(m => m.name === target.name); const bSameId = bMats.find(m => m.id === target.id);
    check('B: recibe el unifilar', (await get(B, 'unifilar_configs', 'u-1'))?.circuits?.[0]?.name === 'IUG');
    check('Material de biblioteca editado en A: llega a B por nombre aunque los IDs locales difieran, sin pisar otro', bTarget?.price === 1234 && bMats.filter(m => m.name === target.name).length === 1 && (bSameId?.name === target.name || bSameId?.price !== 1234), JSON.stringify({ target: target.id, bTarget: bTarget?.id, bSameId: bSameId?.name }));

    // Cambio 123: logotipo, oficios activos (sin pisar el oficio elegido en cada equipo) y logotipo demasiado pesado.
    const smallLogo = 'data:image/png;base64,' + 'A'.repeat(2000);
    await put(A, 'settings', { key: 'identity', value: { ...(await get(A, 'settings', 'identity')).value, logo: smallLogo, phone: '2944-000' } });
    await sync(A); await sync(B);
    check('B: recibe el logotipo y los datos del perfil', (await get(B, 'settings', 'identity'))?.value?.logo === smallLogo && (await get(B, 'settings', 'identity'))?.value?.phone === '2944-000');
    await put(B, 'settings', { key: 'workspaces', value: { activeTrades: ['electricity'], currentTrade: 'electricity' } });
    await put(A, 'settings', { key: 'workspaces', value: { activeTrades: ['electricity', 'refrigeration'], currentTrade: 'refrigeration' } });
    await sync(A); await sync(B);
    const wsB = (await get(B, 'settings', 'workspaces'))?.value;
    check('B: recibe los oficios activos de A pero conserva su oficio elegido', JSON.stringify(wsB?.activeTrades) === '["electricity","refrigeration"]' && wsB?.currentTrade === 'electricity', JSON.stringify(wsB));
    check('B: el selector de oficio de la cabecera se actualiza solo', (await B.page.$$eval('#workspace-switcher option', o => o.length)) === 2);
    await put(B, 'settings', { key: 'workspaces', value: { ...wsB, currentTrade: 'refrigeration' } });
    const before = remote('settings', 'workspaces').revision; await sync(B);
    check('cambiar de oficio en un equipo no sube nada (es preferencia local)', remote('settings', 'workspaces').revision === before);
    const bigLogo = 'data:image/png;base64,' + 'B'.repeat(800000);
    await put(A, 'settings', { key: 'identity', value: { ...(await get(A, 'settings', 'identity')).value, logo: bigLogo, phone: '2944-999' } });
    await sync(A); await sync(B);
    const idB = (await get(B, 'settings', 'identity'))?.value;
    const refLogo = remote('settings', 'identity').payload.value.logo;
    check('Cambio 125 · logotipo de más de 700 KB: viaja como archivo aparte y B lo recibe completo', refLogo && typeof refLogo === 'object' && typeof refLogo.$sigestecBlob === 'string' && idB?.phone === '2944-999' && idB?.logo === bigLogo && (await status(A)).errors === 0, JSON.stringify({ phone: idB?.phone, logoLen: idB?.logo?.length, refLogo }));
    const uploadsBefore = server.blobUploads; await put(A, 'settings', { key: 'identity', value: { ...(await get(A, 'settings', 'identity')).value, phone: '2944-998' } }); await sync(A);
    check('Cambio 125 · cambiar otro dato del perfil no vuelve a subir el logotipo', server.blobUploads === uploadsBefore && remote('settings', 'identity').payload.value.phone === '2944-998');

    // Cambio 125: documentos emitidos (con su HTML grande) y registros muy grandes.
    const html = '<!doctype html><html><body>' + '<p>Informe de prueba con logotipo embebido</p>'.repeat(4000) + '</body></html>';
    await ev(A, async h => { const { archiveDocument } = await import('/src/document-engine.js'); await archiveDocument({ id: 'arch-1', documentType: 'measurement', title: 'Informe de medición', html: h, emittedAt: '2026-12-09T10:00:00Z', jobId: null }); }, html);
    await sync(A); await sync(B);
    const archB = await get(B, 'document_archives', 'arch-1');
    check('Cambio 125 · un documento emitido en A aparece en B con el mismo contenido', archB?.html === html && archB?.title === 'Informe de medición', String(archB?.html?.length));
    check('Cambio 125 · el HTML del documento viaja como archivo (el registro queda chico)', typeof remote('document_archives', 'arch-1')?.payload?.html?.$sigestecBlob === 'string');
    const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`adj${i}`, 'data:application/pdf;base64,' + String(i).repeat(90000)]));
    await put(A, 'srt_protocols', { id: 'srt-grande', company: 'Empresa con adjuntos', files: many, updatedAt: new Date().toISOString() });
    await sync(A); await sync(B);
    const srtB = await get(B, 'srt_protocols', 'srt-grande');
    check('Cambio 125 · un registro de más de 1 MB viaja completo como archivo y llega igual', typeof remote('srt_protocols', 'srt-grande')?.payload?.$sigestecPayload === 'string' && srtB?.files?.adj11 === many.adj11 && srtB?.company === 'Empresa con adjuntos' && (await status(A)).errors === 0);
    await sync(A); await sync(B);
    check('Cambio 125 · volver a sincronizar no cambia nada (sin subidas repetidas)', (await allOf(A, 'sync_outbox')).length === 0 && (await allOf(B, 'sync_outbox')).length === 0);
    server.bucketReady = false;
    await ev(A, async h => { const { archiveDocument } = await import('/src/document-engine.js'); await archiveDocument({ id: 'arch-2', documentType: 'quote', title: 'Presupuesto emitido', html: h + 'x', emittedAt: '2026-12-09T11:00:00Z' }); }, html);
    await sync(A); const sNoBucket = await status(A);
    const errText = await ev(A, async () => (await (await import('/src/db.js')).all('sync_outbox')).map(e => e.lastError).join(' '));
    check('Cambio 125 · sin el SQL 006 avisa claro y el documento queda esperando (no se pierde)', sNoBucket.errors === 1 && /SQL 006/.test(errText) && !remote('document_archives', 'arch-2'), errText);
    server.bucketReady = true;
    await ev(A, async () => (await import('/src/sync.js')).retryErrors()); await sync(B);
    check('Cambio 125 · con el SQL aplicado, «Reintentar» lo sube y llega a B', !!remote('document_archives', 'arch-2') && (await get(B, 'document_archives', 'arch-2'))?.title === 'Presupuesto emitido');

    // Cambio 123: numeración de presupuestos.
    const num = (dev, date) => ev(dev, async d => (await import('/src/labor-pricing.js')).nextQuoteNumber(d), date);
    const nA = await num(A, '2026-12-08'); await put(A, 'labor_quotes', { id: 'qa1', number: nA, title: 'A1', date: '2026-12-08', items: [], updatedAt: new Date().toISOString() }); await sync(A);
    const nB = await num(B, '2026-12-08');
    check('con conexión, B trae los presupuestos de A antes de numerar y no repite', nA === '0001/2026' && nB === '0002/2026', `${nA} ${nB}`);
    await put(B, 'labor_quotes', { id: 'qb1', number: nB, title: 'B1', date: '2026-12-08', items: [], updatedAt: new Date().toISOString() }); await sync(B); await sync(A);
    A.offline = true; await A.ctx.setOffline(true); B.offline = true; await B.ctx.setOffline(true);
    const oA = await num(A, '2026-12-08'), oB = await num(B, '2026-12-08');
    await put(A, 'labor_quotes', { id: 'qa2', number: oA, title: 'A2', date: '2026-12-08', items: [], updatedAt: new Date().toISOString() });
    await put(B, 'labor_quotes', { id: 'qb2', number: oB, title: 'B2', date: '2026-12-08', items: [], updatedAt: new Date().toISOString() });
    A.offline = false; await A.ctx.setOffline(false); B.offline = false; await B.ctx.setOffline(false); await A.page.waitForTimeout(800);
    await sync(A); await sync(B); await sync(A);
    const dups = await ev(A, async () => { const { all } = await import('/src/db.js'); const { duplicateQuoteNumbers } = await import('/src/labor-pricing.js'); return [...duplicateQuoteNumbers(await all('labor_quotes'))]; });
    check('sin conexión los dos equipos numeran igual y al sincronizar se detecta el número repetido', oA === oB && dups.length === 1 && dups[0] === oA, JSON.stringify({ oA, oB, dups }));
    await ev(A, async () => { const m = await import('/src/labor.js'); await m.renderLabor(document.querySelector('#app'), () => {}, { tradeId: 'electricity' }); });
    await A.page.click('#tab-quotes'); await A.page.waitForTimeout(500);
    const hasBtn = await A.page.$('[data-renumber]');
    if (hasBtn) { await A.page.click('[data-renumber="qb2"]'); await A.page.waitForTimeout(1500); }
    else await ev(A, async () => (await import('/src/labor-pricing.js')).renumberQuote('qb2'));
    await sync(A); await sync(B);
    const qb2 = await get(B, 'labor_quotes', 'qb2');
    check('«Darle un número nuevo» lo renumera, guarda el número anterior y llega al otro equipo', qb2.number === '0004/2026' && qb2.previousNumbers?.[0] === oA, JSON.stringify(qb2));
    check('la pantalla de presupuestos guardados muestra el aviso y el botón', !!hasBtn);

    // Cambio 124: copia de respaldo. Restaurar una copia igual no descarga otra; restaurar una copia vieja con la
    // sincronización activa no pisa la cuenta: pregunta.
    await ev(A, async () => (await import('/src/app-context.js')).app.navigate('settings'));
    await A.page.waitForSelector('#export-backup');
    const [dl] = await Promise.all([A.page.waitForEvent('download'), A.page.click('#export-backup')]);
    const backupPath = await dl.path(); const backupBuf = fs.readFileSync(backupPath);
    let extraDownloads = 0; const onDl = () => extraDownloads++; A.page.on('download', onDl);
    await A.page.setInputFiles('#backup-file', { name: 'copia.json', mimeType: 'application/json', buffer: backupBuf }); await A.page.waitForTimeout(1500);
    check('restaurar una copia igual a lo actual NO descarga otra copia', extraDownloads === 0 && /0 reemplazados/.test(await A.page.textContent('#backup-status')), await A.page.textContent('#backup-status'));
    await sync(A); await sync(B);
    await put(B, 'clients', { ...(await get(B, 'clients', 'c2')), phone: 'NUEVO-B' }); await sync(B); await sync(A);
    check('A recibió el teléfono nuevo de B', (await get(A, 'clients', 'c2')).phone === 'NUEVO-B');
    await ev(A, async () => (await import('/src/app-context.js')).app.navigate('settings')); await A.page.waitForSelector('#backup-file');
    await A.page.setInputFiles('#backup-file', { name: 'copia.json', mimeType: 'application/json', buffer: backupBuf }); await A.page.waitForTimeout(1500);
    check('restaurar una copia vieja que reemplaza datos SÍ descarga antes una copia del estado actual', extraDownloads === 1, String(extraDownloads));
    A.page.off('download', onDl);
    const rRestore = await sync(A);
    const restoreConf = await ev(A, async () => (await (await import('/src/sync.js')).listConflicts()).map(c => ({ id: c.entityId, fromRestore: !!c.fromRestore })));
    check('con la sincronización activa, la copia vieja NO se sube sola: queda para elegir', remote('clients', 'c2').payload.phone === 'NUEVO-B' && restoreConf.some(c => c.id === 'c2' && c.fromRestore), JSON.stringify({ rRestore, restoreConf }));
    await A.page.click('#connection-state'); await A.page.waitForSelector('.sync-conflict');
    check('la pantalla explica que viene de la copia restaurada', /copia de respaldo que restauraste/.test(await A.page.textContent('#sync-conflicts')) && /Mantener la de la cuenta/.test(await A.page.textContent('#sync-conflicts')));
    for (const c of restoreConf) await ev(A, async id => (await import('/src/sync.js')).resolveConflict(id, 'remote'), (await ev(A, async () => (await (await import('/src/sync.js')).listConflicts()).map(x => x.id)))[0]);
    await A.page.waitForTimeout(800);
    check('«Mantener la de la cuenta» deja el dato nuevo', (await get(A, 'clients', 'c2')).phone === 'NUEVO-B');

    // Cambio 142: equipo vacío (instalación nueva o navegador sin datos) que inicia sesión: se vincula solo y trae todo,
    // sin pedir «Mi perfil» de nuevo y sin conflictos.
    const C = await device('C', { expectSetup: false });
    await C.page.waitForTimeout(1500);
    const sC = await status(C); const idC = (await get(C, 'settings', 'identity'))?.value; const cC = await allOf(C, 'clients');
    check('Cambio 142 · C (equipo vacío): al iniciar sesión NO pide «Mi perfil» y queda sincronizado solo', !C.sawSetup && sC.enabled && sC.conflicts === 0, JSON.stringify({ saw: C.sawSetup, sC }));
    check('Cambio 142 · C: trae el perfil y los clientes de la cuenta', idC?.completed === true && idC?.name === 'Juan A' && cC.some(c => c.id === 'c1') && cC.some(c => c.id === 'c2'), JSON.stringify({ idC, n: cC.length }));
    check('Cambio 142 · C: la pantalla de inicio muestra el nombre de la cuenta', /Juan A/.test(await C.page.textContent('body')));
    await put(C, 'clients', client('c42', 'Desde C')); await sync(C); await sync(A);
    check('Cambio 142 · lo que se carga en C llega a A', !!(await get(A, 'clients', 'c42')));
    await C.ctx.close();

    // Cambio 143: el caso real de Juan. Un equipo con una copia VIEJA restaurada (sin sincronización activa) inicia sesión:
    // la sincronización se activa sola y, en cada registro distinto, queda el más nuevo. Sin conflictos y sin pisar la cuenta.
    await put(A, 'clients', client('cdel', 'Borrado en la cuenta', { updatedAt: '2026-11-01T10:00:00Z' }));
    await put(A, 'clients', client('cnew', 'Viejo en la cuenta', { updatedAt: '2026-06-01T10:00:00Z' }));
    await sync(A);
    await ev(A, async () => { const { remove } = await import('/src/db.js'); await remove('clients', 'cdel'); }); await sync(A);
    await put(A, 'clients', { ...(await get(A, 'clients', 'c1')), phone: 'TEL-CUENTA', updatedAt: new Date().toISOString() }); await sync(A);
    const D = await device('D', { guest: true });
    const old = '2026-01-01T10:00:00Z';
    await put(D, 'clients', client('c1', 'Ana', { phone: 'TEL-VIEJO', updatedAt: old }));
    await put(D, 'clients', client('cdel', 'Borrado en la cuenta', { updatedAt: old }));
    await put(D, 'clients', client('cnew', 'Nuevo en D', { updatedAt: new Date(Date.now() + 60000).toISOString() }));
    await put(D, 'clients', client('cD', 'Solo en D'));
    check('Cambio 143 · D: con la copia restaurada y sin sesión, no sincroniza', !(await status(D)).enabled);
    await ev(D, async email => { const { signIn } = await import('/src/supabase-auth.js'); await signIn(email, 'clave-segura'); const { put } = await import('/src/db.js'); await put('settings', { key: 'access-mode', value: 'account' }); const { afterAccess } = await import('/src/account.js'); await afterAccess(); }, user.email);
    await until(async () => { const x = await status(D); return x.enabled && x.lastSyncAt && !x.running && !x.pending; });
    const sD = await status(D);
    check('Cambio 143 · D: al iniciar sesión la sincronización se activa sola y sin conflictos', sD.enabled && sD.conflicts === 0, JSON.stringify(sD));
    check('Cambio 143 · D: la copia vieja NO pisa la cuenta (queda el teléfono más nuevo)', (await get(D, 'clients', 'c1')).phone === 'TEL-CUENTA' && remote('clients', 'c1').payload.phone === 'TEL-CUENTA', JSON.stringify({ d: (await get(D, 'clients', 'c1')).phone, r: remote('clients', 'c1').payload.phone }));
    check('Cambio 143 · D: lo borrado en la cuenta después de la copia se borra también en D', !(await get(D, 'clients', 'cdel')) && !!remote('clients', 'cdel').deleted_at);
    check('Cambio 143 · D: lo que D tiene más nuevo sube a la cuenta', remote('clients', 'cnew').payload.firstName === 'Nuevo en D');
    check('Cambio 143 · D: lo que solo estaba en D sube a la cuenta', !!remote('clients', 'cD'));
    await sync(A);
    check('Cambio 143 · A recibe lo de D sin conflictos', (await get(A, 'clients', 'cnew')).firstName === 'Nuevo en D' && !!(await get(A, 'clients', 'cD')) && (await status(A)).conflicts === 0);
    await D.ctx.close();

    // Cambio 143: equipo con datos y la sesión ya iniciada (abrir la app de nuevo): se activa sola al abrir.
    const E = await device('E', { guest: true });
    await ev(E, async email => { const { signIn } = await import('/src/supabase-auth.js'); await signIn(email, 'clave-segura'); }, user.email);
    check('Cambio 143 · E: antes de volver a abrir, sin sincronizar', !(await status(E)).enabled);
    await E.page.reload(); await until(async () => { const x = await status(E); return x.enabled && x.lastSyncAt && !x.running && !x.pending; });
    check('Cambio 143 · E: al abrir la app con la sesión iniciada se activa sola y trae los clientes', !!(await get(E, 'clients', 'c1')) && !!(await get(E, 'clients', 'cD')));
    await ev(E, async () => { const { disableSync } = await import('/src/sync.js'); await disableSync(); });
    await E.page.reload(); await E.page.waitForTimeout(2500);
    check('Cambio 143 · E: si la desactivás a mano, al abrir no se vuelve a activar sola', !(await status(E)).enabled);
    await E.ctx.close();

    // Cambio 124: oficios activos distintos al vincular → se juntan, sin conflicto.
    const wsUnion = await ev(A, async () => { const { unionWorkspaces } = await import('/src/sync-entities.js'); return unionWorkspaces({ key: 'workspaces', value: { activeTrades: ['electricity', 'gas'], currentTrade: 'gas' } }, { key: 'workspaces', value: { activeTrades: ['electricity', 'refrigeration'] } }); });
    check('oficios activos distintos se juntan (sin conflicto) y se conserva el oficio elegido', JSON.stringify(wsUnion.value.activeTrades) === '["electricity","refrigeration","gas"]' && wsUnion.value.currentTrade === 'gas', JSON.stringify(wsUnion));

    // Cierre de sesión: deja de sincronizar.
    await ev(A, async () => { const { signOut } = await import('/src/supabase-auth.js'); await signOut(); });
    await put(A, 'clients', client('c9', 'Después del cierre'));
    check('Al cerrar sesión se desactiva: los cambios ya no se anotan', (await allOf(A, 'sync_outbox')).length === 0 && !(await status(A)).enabled);
    check('sin errores de JavaScript en los dos equipos', errors.length === 0, errors.join(' | '));
  } catch (e) { check('la prueba terminó sin excepciones', false, e.stack || String(e)); }
  await browser.close(); srv.close();
  const failed = results.filter(x => !x).length;
  console.log(failed ? `\n${failed} de ${results.length} comprobaciones fallaron.` : `\nOK: ${results.length} comprobaciones de sincronización.`);
  process.exit(failed ? 1 : 0);
});
