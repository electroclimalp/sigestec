import { get, put, remove } from './db.js';
import { DEFAULT_SUPABASE_CONFIG, GOOGLE_CLIENT_ID, GOOGLE_DIRECT_ORIGINS } from './supabase-connection.js';

const SESSION_KEY = 'auth-session';
const ACTIVE_WORKSPACE_KEY = 'active-workspace';

async function config() {
  const row = await get('sync_state', 'connection');
  return row?.value?.supabaseUrl && row?.value?.supabaseAnonKey ? row.value : DEFAULT_SUPABASE_CONFIG;
}
async function session() { return (await get('sync_state', SESSION_KEY))?.value || null; }
async function saveSession(value) {
  if (!value?.access_token || !value?.refresh_token) throw new Error('Supabase no devolvió una sesión completa.');
  await put('sync_state', { key: SESSION_KEY, value: { access_token:value.access_token, refresh_token:value.refresh_token, expires_at: value.expires_at || (Math.floor(Date.now()/1000)+(value.expires_in||3600)), token_type:value.token_type||'bearer', user:value.user||null } });
  return value;
}
async function authFetch(path, options={}) {
  const cfg = await config();
  const current = await session();
  const headers = { apikey:cfg.supabaseAnonKey, 'Content-Type':'application/json', ...(options.headers||{}) };
  if (options.auth !== false && current?.access_token) headers.Authorization = `Bearer ${current.access_token}`;
  const { auth: _authMode, ...fetchOptions } = options;
  const response = await fetch(`${cfg.supabaseUrl}${path}`, { ...fetchOptions, headers });
  const body = await response.json().catch(()=>({}));
  if (!response.ok) {
    const message = body.msg || body.message || body.error_description || body.error || `Supabase respondió HTTP ${response.status}.`;
    const error = new Error(message); error.status = response.status; error.code = body.code || ''; throw error;
  }
  return body;
}
async function refreshSession() {
  const current = await session();
  if (!current?.refresh_token) return null;
  const cfg = await config();
  const response = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, { method:'POST', headers:{ apikey:cfg.supabaseAnonKey, 'Content-Type':'application/json' }, body:JSON.stringify({refresh_token:current.refresh_token}) });
  const body = await response.json().catch(()=>({}));
  if (!response.ok) { await remove('sync_state',SESSION_KEY); return null; }
  await saveSession(body); return body;
}
export async function getAuthSession({refresh=true}={}) {
  let current = await session();
  if (!current) return null;
  if (refresh && current.expires_at <= Math.floor(Date.now()/1000)+60) current = await refreshSession();
  return current;
}
export async function signUp(email,password) {
  const body = await authFetch('/auth/v1/signup',{method:'POST',auth:false,body:JSON.stringify({email,password})});
  if (body.access_token && body.user?.email_confirmed_at) await saveSession(body);
  else if (body.access_token) { await remove('sync_state',SESSION_KEY); }
  return { user:body.user||body, session:Boolean(body.access_token && body.user?.email_confirmed_at), confirmationRequired:!body.user?.email_confirmed_at };
}
export async function signIn(email,password) {
  const body = await authFetch('/auth/v1/token?grant_type=password',{method:'POST',auth:false,body:JSON.stringify({email,password})});
  if (!body.user?.email_confirmed_at) throw new Error('Tu correo todavía no está verificado. Revisá tu bandeja de entrada y confirmá la dirección antes de ingresar.');
  await saveSession(body); return body;
}
export async function requestPasswordReset(email) {
  const clean = String(email||'').trim();
  if (!clean) throw new Error('Ingresá tu correo electrónico.');
  await authFetch('/auth/v1/recover',{method:'POST',auth:false,body:JSON.stringify({email:clean})});
  return true;
}
export async function signOut() {
  const current = await session();
  if (current?.access_token) {
    try { await authFetch('/auth/v1/logout',{method:'POST'}); } finally { await remove('sync_state',SESSION_KEY); }
  } else await remove('sync_state',SESSION_KEY);
  await remove('sync_state',ACTIVE_WORKSPACE_KEY);
  await disableSyncConfig();
}
// Cambio 122: al cerrar sesión o eliminar la cuenta, este equipo deja de sincronizar (los datos locales quedan).
async function disableSyncConfig() {
  const row = await get('sync_state','sync-config');
  if (row?.value?.enabled) await put('sync_state',{key:'sync-config',value:{...row.value,enabled:false,disabledAt:new Date().toISOString()}});
}
// Cambio 122: llamada a una función RPC de Supabase con la sesión actual (la usa sync.js).
export async function callRpc(name, args={}) {
  const current = await getAuthSession(); if (!current?.access_token) { const e = new Error('Iniciá sesión para sincronizar.'); e.code='AUTH_REQUIRED'; throw e; }
  return authFetch(`/rest/v1/rpc/${encodeURIComponent(name)}`, { method:'POST', body:JSON.stringify(args) });
}
export async function getCurrentUser() {
  const current = await getAuthSession();
  if (!current) return null;
  try { const body = await authFetch('/auth/v1/user',{method:'GET'}); return body; }
  catch (error) { if (/401|invalid|expired/i.test(error.message)) { await remove('sync_state',SESSION_KEY); return null; } throw error; }
}
export async function listMyWorkspaces() {
  const current = await getAuthSession(); if (!current) throw new Error('Iniciá sesión primero.');
  return authFetch('/rest/v1/workspace_members?select=workspace_id,role,workspaces(id,name,owner_id,created_at)&order=created_at.asc',{method:'GET'});
}
export async function createWorkspace(name='Mi espacio de trabajo') {
  const current = await getAuthSession(); if (!current?.user?.id) throw new Error('Iniciá sesión primero.');
  // Cambio 122 (v0.6.16): el ID se genera aquí y se pide return=minimal. Con return=representation, PostgreSQL
  // revisa la política de lectura (is_workspace_member) en el mismo INSERT, antes de que la membresía creada por el
  // trigger sea visible, y rechaza con «new row violates row-level security policy for table "workspaces"».
  const id = crypto.randomUUID();
  await authFetch('/rest/v1/workspaces',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id,name,owner_id:current.user.id})});
  const workspace = { id, name, owner_id:current.user.id, role:'owner', created_at:new Date().toISOString() };
  await put('sync_state',{key:ACTIVE_WORKSPACE_KEY,value:{id,name,selectedAt:new Date().toISOString()}});
  return workspace;
}
export async function setActiveWorkspace(workspace) {
  if (!workspace?.id) throw new Error('Espacio de trabajo inválido.');
  await put('sync_state',{key:ACTIVE_WORKSPACE_KEY,value:{id:workspace.id,name:workspace.name||'Workspace',selectedAt:new Date().toISOString()}});
}
export async function getActiveWorkspace() { return (await get('sync_state',ACTIVE_WORKSPACE_KEY))?.value||null; }

// Acceso de plataforma: la autorización efectiva siempre se resuelve en PostgreSQL.
export async function getPlatformAccess() {
  const current = await getAuthSession();
  if (!current?.access_token) return null;
  return authFetch('/rest/v1/rpc/get_my_platform_access', { method:'POST', body:'{}' });
}
// Cambio 172: contador de visitas y estadísticas de uso (SQL 007).
// record_visit lo puede llamar cualquier equipo, con o sin cuenta; solo manda un código al azar del equipo.
export async function recordVisitRemote(visitorId) {
  await getAuthSession().catch(() => null);  // si hay sesión vencida, se renueva para anotar la actividad de la cuenta
  return authFetch('/rest/v1/rpc/record_visit', { method:'POST', body:JSON.stringify({ p_visitor: visitorId }) });
}
// get_usage_stats solo responde a la cuenta registrada en platform_admins (la de Juan).
export async function getUsageStats() {
  const current = await getAuthSession();
  if (!current?.access_token) { const e = new Error('Iniciá sesión para ver las estadísticas.'); e.code = 'AUTH_REQUIRED'; throw e; }
  return authFetch('/rest/v1/rpc/get_usage_stats', { method:'POST', body:'{}' });
}
export async function listMfaFactors() {
  const body = await authFetch('/auth/v1/factors', { method:'GET' });
  return body || {all:[],totp:[],phone:[]};
}
export async function enrollPlatformTotp() {
  return authFetch('/auth/v1/factors', { method:'POST', body:JSON.stringify({factor_type:'totp',friendly_name:'SIGESTEC · Administrador de plataforma'}) });
}
export async function verifyPlatformTotp(factorId, code) {
  if (!factorId || !/^\d{6}$/.test(String(code||'').trim())) throw new Error('Ingresá el código de seis dígitos de tu aplicación autenticadora.');
  const challenge = await authFetch(`/auth/v1/factors/${encodeURIComponent(factorId)}/challenge`, { method:'POST', body:'{}' });
  const verified = await authFetch(`/auth/v1/factors/${encodeURIComponent(factorId)}/verify`, { method:'POST', body:JSON.stringify({challenge_id:challenge.id,code:String(code).trim()}) });
  if (verified.access_token && verified.refresh_token) await saveSession(verified);
  return verified;
}

// Cambio 119 (v0.6.12): ingreso con Google por Supabase Auth con flujo PKCE (sin secretos en el navegador).
// 1) startGoogleSignIn guarda un verificador aleatorio y redirige a /auth/v1/authorize.
// 2) Google → Supabase → vuelve a esta misma página con ?code=…; completeOAuthRedirect lo canjea en /auth/v1/token?grant_type=pkce.
// Si una cuenta por correo y Google comparten el mismo correo verificado, Supabase las vincula a la misma persona.
const PKCE_KEY = 'oauth-pkce';
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export async function isGoogleEnabled() {
  const cfg = await config();
  const response = await fetch(`${cfg.supabaseUrl}/auth/v1/settings`, { headers:{ apikey:cfg.supabaseAnonKey } });
  if (!response.ok) throw new Error(`Supabase respondió HTTP ${response.status}.`);
  const body = await response.json().catch(()=>({}));
  return body?.external?.google === true;
}
export function oauthRedirectUrl(loc = window.location) { return `${loc.origin}${loc.pathname}`; }
// Cambio 188: ingreso directo con Google (OpenID Connect, respuesta id_token) en la dirección propia.
// Google vuelve a ESTA página (no a supabase.co) con #id_token=…; la app se lo pasa a Supabase
// (/auth/v1/token?grant_type=id_token). A Google va el nonce cifrado (SHA-256) y a Supabase el original.
const GOOGLE_DIRECT_KEY = 'oauth-google-direct';
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export function useDirectGoogle(loc = window.location, clientId = GOOGLE_CLIENT_ID) { return !!clientId && GOOGLE_DIRECT_ORIGINS.includes(loc.origin); }
async function startDirectGoogleSignIn({ redirectTo, navigate, clientId = GOOGLE_CLIENT_ID }) {
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const hashedNonce = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
  await put('sync_state', { key:GOOGLE_DIRECT_KEY, value:{ nonce, state, redirectTo, createdAt:new Date().toISOString() } });
  const params = new URLSearchParams({ client_id:clientId, redirect_uri:redirectTo, response_type:'id_token', scope:'openid email profile', nonce:hashedNonce, state, prompt:'select_account' });
  navigate(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}
async function completeDirectGoogle(hash) {
  const pending = (await get('sync_state', GOOGLE_DIRECT_KEY))?.value;
  await remove('sync_state', GOOGLE_DIRECT_KEY);
  if (!pending?.nonce || pending.state !== hash.get('state')) return { error: 'El ingreso con Google no se pudo completar porque se inició en otra ventana o ya fue usado. Probá de nuevo.' };
  try {
    const body = await authFetch('/auth/v1/token?grant_type=id_token', { method:'POST', auth:false, body:JSON.stringify({ provider:'google', id_token:hash.get('id_token'), nonce:pending.nonce }) });
    await saveSession(body);
    return { signedIn:true, user:body.user || null };
  } catch (err) { return { error: `No se pudo ingresar con Google: ${err.message}` }; }
}
export async function startGoogleSignIn({ redirectTo = oauthRedirectUrl(), navigate = url => window.location.assign(url), clientId = GOOGLE_CLIENT_ID, direct = useDirectGoogle(window.location, clientId) } = {}) {
  if (!(await isGoogleEnabled().catch(()=>false))) throw new Error('El ingreso con Google todavía no está habilitado en el servidor de SIGESTEC. Mientras tanto podés usar tu correo.');
  if (direct) return startDirectGoogleSignIn({ redirectTo, navigate, clientId });
  const cfg = await config();
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  await put('sync_state', { key:PKCE_KEY, value:{ verifier, redirectTo, createdAt:new Date().toISOString() } });
  const params = new URLSearchParams({ provider:'google', redirect_to:redirectTo, code_challenge:challenge, code_challenge_method:'s256' });
  navigate(`${cfg.supabaseUrl}/auth/v1/authorize?${params}`);
}
// Devuelve null si la URL no trae una respuesta de inicio de sesión; si la trae, {signedIn:true,user} o {error}.
export async function completeOAuthRedirect(href = window.location.href) {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const error = url.searchParams.get('error_description') || url.searchParams.get('error') || hash.get('error_description') || hash.get('error');
  const code = url.searchParams.get('code');
  if (!error && hash.get('id_token')) return completeDirectGoogle(hash);   // Cambio 188
  if (!error && !code) return null;
  if (error) { await remove('sync_state', PKCE_KEY); await remove('sync_state', GOOGLE_DIRECT_KEY); return { error: `No se pudo ingresar con Google: ${error.replace(/\+/g, ' ')}` }; }
  const pending = (await get('sync_state', PKCE_KEY))?.value;
  if (!pending?.verifier) return { error: 'El ingreso con Google no se pudo completar porque se inició en otra ventana o ya fue usado. Probá de nuevo.' };
  try {
    const body = await authFetch('/auth/v1/token?grant_type=pkce', { method:'POST', auth:false, body:JSON.stringify({ auth_code:code, code_verifier:pending.verifier }) });
    await saveSession(body);
    return { signedIn:true, user:body.user || null };
  } catch (err) { return { error: `No se pudo ingresar con Google: ${err.message}` }; }
  finally { await remove('sync_state', PKCE_KEY); }
}
// Limpia ?code=… / #error=… de la barra de direcciones sin recargar la página.
export function cleanOAuthParams(loc = window.location, hist = window.history) {
  const url = new URL(loc.href);
  for (const k of ['code', 'error', 'error_code', 'error_description', 'state']) url.searchParams.delete(k);
  if (/(^|&)(error|access_token|id_token)=/.test(url.hash.replace(/^#/, ''))) url.hash = '';
  hist.replaceState(hist.state, '', url.pathname + url.search + url.hash);
}
export function authProviders(user) { return Array.isArray(user?.app_metadata?.providers) ? user.app_metadata.providers : (user?.app_metadata?.provider ? [user.app_metadata.provider] : []); }

// Cambio 120 (v0.6.13): eliminar la propia cuenta. La función delete_my_account (migración 005) borra solo la cuenta
// de quien llama y sus espacios de trabajo propios. Al terminar se borra la sesión local.
// Cambio 125: archivos de la sincronización en Supabase Storage (documentos emitidos, logotipos, adjuntos).
// Se guardan en la carpeta del espacio de trabajo; solo sus miembros pueden leerlos (SQL 006).
async function storageFetch(path, options = {}) {
  const current = await getAuthSession();
  if (!current?.access_token) { const e = new Error('Iniciá sesión para sincronizar.'); e.code = 'AUTH_REQUIRED'; throw e; }
  const cfg = await config();
  return fetch(`${cfg.supabaseUrl}/storage/v1${path}`, { ...options, headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${current.access_token}`, ...(options.headers || {}) } });
}
async function storageError(response) {
  const body = await response.json().catch(() => ({}));
  const raw = body.message || body.error || `HTTP ${response.status}`;
  const error = new Error(/bucket not found/i.test(raw)
    ? 'Falta preparar el lugar para archivos en Supabase (SQL 006 del Cambio 125). Los documentos y archivos grandes esperan hasta que esté.'
    : `No se pudo guardar o leer un archivo en la nube: ${raw}`);
  error.status = response.status; error.code = body.error || body.statusCode || ''; error.storage = true;
  return error;
}
const encodePath = path => path.split('/').map(encodeURIComponent).join('/');
// Sube un archivo de texto. Si ya existe (mismo contenido: el nombre es su huella SHA-256) no hace nada.
export async function uploadSyncBlob(bucket, path, text) {
  const response = await storageFetch(`/object/${bucket}/${encodePath(path)}`, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'x-upsert': 'false' }, body: text });
  if (response.ok) return true;
  if (response.status === 409) return true;
  const error = await storageError(response);
  if (/duplicate|already exists/i.test(error.message)) return true;
  throw error;
}
export async function downloadSyncBlob(bucket, path) {
  const response = await storageFetch(`/object/${bucket}/${encodePath(path)}`, { method: 'GET' });
  if (!response.ok) throw await storageError(response);
  return response.text();
}
// Cambio 126: copias en la nube (archivos binarios comprimidos, listado y borrado de copias viejas).
export async function uploadStorageFile(bucket, path, body, contentType) {
  const response = await storageFetch(`/object/${bucket}/${encodePath(path)}`, { method: 'POST', headers: { 'Content-Type': contentType, 'x-upsert': 'false' }, body });
  if (!response.ok) throw await storageError(response);
  return true;
}
export async function downloadStorageFile(bucket, path) {
  const response = await storageFetch(`/object/${bucket}/${encodePath(path)}`, { method: 'GET' });
  if (!response.ok) throw await storageError(response);
  return response.arrayBuffer();
}
export async function listStorageFolder(bucket, prefix) {
  const response = await storageFetch(`/object/list/${bucket}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix, limit: 100, offset: 0, sortBy: { column: 'name', order: 'desc' } }) });
  if (!response.ok) throw await storageError(response);
  const rows = await response.json().catch(() => []);
  return (Array.isArray(rows) ? rows : []).filter(r => r?.name && r.id);
}
export async function deleteStorageFiles(bucket, paths) {
  if (!paths.length) return true;
  const response = await storageFetch(`/object/${bucket}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: paths }) });
  if (!response.ok) throw await storageError(response);
  return true;
}
// Borra todos los archivos de los espacios propios (al eliminar la cuenta). Storage no permite borrarlos desde SQL.
async function deleteOwnedSyncBlobs(bucket, userId) {
  const owned = await authFetch(`/rest/v1/workspaces?select=id&owner_id=eq.${encodeURIComponent(userId)}`, { method: 'GET' }).catch(() => []);
  // Carpetas: la del espacio (archivos de la sincronización) y su subcarpeta «copias» (Cambio 126).
  for (const ws of Array.isArray(owned) ? owned : []) for (const folder of [ws.id, `${ws.id}/copias`]) {
    for (let guard = 0; guard < 100; guard++) {
      const list = await storageFetch(`/object/list/${bucket}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: folder, limit: 1000, offset: 0 }) });
      if (!list.ok) break;
      const rows = (await list.json().catch(() => [])).filter(r => r?.name && r.id);
      if (!rows.length) break;
      const del = await storageFetch(`/object/${bucket}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: rows.map(r => `${folder}/${r.name}`) }) });
      if (!del.ok) break;
    }
  }
}

export async function deleteMyAccount(confirmation, { blobBucket = 'sigestec-archivos' } = {}) {
  const current = await getAuthSession();
  if (!current?.access_token) throw new Error('Iniciá sesión para eliminar tu cuenta.');
  if (confirmation === 'ELIMINAR' && current.user?.id) { try { await deleteOwnedSyncBlobs(blobBucket, current.user.id); } catch { /* sin archivos o sin SQL 006: se sigue */ } }
  try {
    const result = await authFetch('/rest/v1/rpc/delete_my_account', { method:'POST', body:JSON.stringify({ confirmation }) });
    await remove('sync_state', SESSION_KEY); await remove('sync_state', ACTIVE_WORKSPACE_KEY); await disableSyncConfig();
    return result || { deleted:true };
  } catch (error) {
    // Cambio 121: solo «función inexistente» (PGRST202 / 404) muestra el aviso; cualquier otro error se muestra tal cual.
    if (error.code === 'PGRST202' || error.status === 404) throw new Error('La eliminación de cuentas todavía no está habilitada en el servidor. Escribinos a electroclimalaplata@gmail.com y la hacemos manualmente.');
    throw error;
  }
}
