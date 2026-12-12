// Cambio 172 (v0.6.34): contador de visitas y estadísticas de uso.
// Pedido de Juan: ver cuánta gente usa SIGESTEC sin tener que entrar al panel de Supabase, y que lo vea SOLO él.
// · Cada vez que se abre la app (con cuenta o como invitado) se anota una visita en Supabase con un código al azar
//   del equipo (no es el nombre, ni el correo, ni la IP). Una misma apertura no se cuenta dos veces (30 min).
// · El resumen lo entrega get_usage_stats() (SQL 007) y Supabase solo lo da a la cuenta de platform_admins.
//   Por eso el recuadro del inicio y la pantalla de detalle solo aparecen en la cuenta de Juan.
import { safe } from './app-context.js';
import { recordVisitRemote, getUsageStats } from './supabase-auth.js';

const VISITOR_KEY = 'sigestec-visitor-id';
const SESSION_FLAG = 'sigestec-visit-sent';
const CACHE_KEY = 'sigestec-usage-stats-cache';

function visitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) { id = crypto.randomUUID(); localStorage.setItem(VISITOR_KEY, id); }
    return id;
  } catch { return null; }
}

// Se llama una vez al abrir la app, ya resuelta la sesión. Nunca frena ni rompe el arranque.
export function countVisit() {
  try {
    // Las pruebas automáticas (navegador manejado por un programa) no suman visitas.
    if (navigator.webdriver && !window.__SIGESTEC_COUNT_VISITS_IN_TESTS) return Promise.resolve(false);
    if (navigator.onLine === false) return Promise.resolve(false);
    if (sessionStorage.getItem(SESSION_FLAG)) return Promise.resolve(false);
    const id = visitorId(); if (!id) return Promise.resolve(false);
    sessionStorage.setItem(SESSION_FLAG, new Date().toISOString());
    return recordVisitRemote(id).then(r => r === true).catch(error => {
      sessionStorage.removeItem(SESSION_FLAG);  // si falló (sin Internet o falta el SQL 007), se reintenta en la próxima apertura
      console.info('SIGESTEC: no se pudo anotar la visita.', error?.message || error);
      return false;
    });
  } catch { return Promise.resolve(false); }
}

const n = value => Number(value || 0).toLocaleString('es-AR');
function cached() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; } }
function saveCache(stats) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(stats)); } catch { /* sin espacio: no importa */ } }

function friendlyError(error) {
  if (error?.status === 404 || /get_usage_stats|function .* does not exist|PGRST202/i.test(`${error?.code} ${error?.message}`)) {
    return 'Falta aplicar en Supabase el SQL del contador (archivo 007). Seguí la guía que te dejé y volvé a entrar.';
  }
  if (error?.status === 403 || /USAGE_STATS_FORBIDDEN|42501/.test(`${error?.code} ${error?.message}`)) {
    return 'Supabase no reconoce esta cuenta como la del dueño de SIGESTEC.';
  }
  if (error?.code === 'AUTH_REQUIRED') return error.message;
  return 'No se pudieron traer las estadísticas. Revisá la conexión a Internet y probá de nuevo.';
}

// Recuadro del inicio, solo para la cuenta del dueño. Se dibuja con lo último guardado y se actualiza solo.
export function mountHomeUsageCard(container, onOpen) {
  if (!container) return;
  const paint = (stats, note = '') => {
    if (!stats) { container.innerHTML = `<button type="button" class="usage-home-card" data-open-usage><span class="usage-home-title">📊 Estadísticas de uso <small>solo vos lo ves</small></span><span class="usage-home-loading">${safe(note || 'Cargando…')}</span><span class="card-arrow">→</span></button>`; }
    else container.innerHTML = `<button type="button" class="usage-home-card" data-open-usage>
      <span class="usage-home-title">📊 Estadísticas de uso <small>solo vos lo ves</small></span>
      <span class="usage-home-numbers">
        <span><strong>${n(stats.users?.total)}</strong><small>usuarios registrados</small></span>
        <span><strong>${n(stats.users?.active_30)}</strong><small>activos en 30 días</small></span>
        <span><strong>${n(stats.visits?.today)}</strong><small>visitas hoy</small></span>
        <span><strong>${n(stats.visits?.total)}</strong><small>visitas en total</small></span>
      </span>${note ? `<span class="usage-home-loading">${safe(note)}</span>` : ''}<span class="card-arrow">→</span></button>`;
    container.querySelector('[data-open-usage]').onclick = onOpen;
  };
  paint(cached());
  getUsageStats().then(stats => { saveCache(stats); if (container.isConnected) paint(stats); })
    .catch(error => { if (container.isConnected) paint(cached(), friendlyError(error)); });
}

function bars(series, key, label) {
  const values = series.map(d => Number(d[key] || 0));
  const max = Math.max(1, ...values);
  const w = 900, h = 170, gap = 4, bw = (w - gap * (values.length - 1)) / values.length;
  const rects = series.map((d, i) => {
    const v = values[i]; const bh = v ? Math.max(3, (v / max) * (h - 22)) : 0;
    const date = new Date(`${d.day}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
    return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(h - 18 - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2"><title>${safe(date)}: ${n(v)} ${safe(label)}</title></rect>`;
  }).join('');
  const first = series[0] ? new Date(`${series[0].day}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '';
  return `<svg class="usage-bars" viewBox="0 0 ${w} ${h}" role="img" aria-label="${safe(label)} por día, últimos 30 días">${rects}
    <line x1="0" y1="${h - 17}" x2="${w}" y2="${h - 17}" class="usage-axis"/>
    <text x="0" y="${h - 2}">${safe(first)}</text><text x="${w}" y="${h - 2}" text-anchor="end">hoy</text>
    <text x="${w}" y="11" text-anchor="end">máx. ${n(max)}</text></svg>`;
}

export async function renderUsageStats(root, onBack) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">SOLO PARA VOS</p><h1>Estadísticas de uso</h1><p class="muted">Cuánta gente usa SIGESTEC. Estos números solo los ve tu cuenta.</p></div><div class="heading-actions"><button class="secondary" id="usage-refresh">Actualizar</button><button class="secondary" id="back-home">← Inicio</button></div></div><div id="usage-body"><section class="panel"><p class="muted">Cargando…</p></section></div>`;
  root.querySelector('#back-home').onclick = onBack;
  root.querySelector('#usage-refresh').onclick = () => renderUsageStats(root, onBack);
  const body = root.querySelector('#usage-body');
  let stats;
  try { stats = await getUsageStats(); saveCache(stats); }
  catch (error) {
    if (!body.isConnected) return;
    body.innerHTML = `<section class="panel"><p class="local-note error">${safe(friendlyError(error))}</p></section>`;
    return;
  }
  if (!body.isConnected) return;
  const u = stats.users || {}, v = stats.visits || {}, d = stats.devices || {};
  const since = v.since ? new Date(`${v.since}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const tile = (value, text) => `<div class="stat"><span>${safe(text)}</span><strong>${n(value)}</strong></div>`;
  body.innerHTML = `
    <h2 class="usage-section-title">Personas con cuenta</h2>
    <section class="usage-tiles">${tile(u.total, 'Usuarios registrados')}${tile(u.confirmed, 'Con el correo confirmado')}${tile(u.active_7, 'Usaron la app esta semana')}${tile(u.active_30, 'Usaron la app en 30 días')}${tile(u.new_7, 'Nuevos esta semana')}${tile(u.new_30, 'Nuevos en 30 días')}${tile(u.with_cloud_data, 'Guardan datos en la nube')}</section>
    <h2 class="usage-section-title">Visitas (con cuenta y sin cuenta)</h2>
    <section class="usage-tiles">${tile(v.today, 'Visitas hoy')}${tile(v.last_7, 'Visitas en 7 días')}${tile(v.last_30, 'Visitas en 30 días')}${tile(v.total, 'Visitas en total')}${tile(d.total, 'Equipos distintos')}${tile(d.active_30, 'Equipos activos en 30 días')}</section>
    <section class="panel usage-chart"><h2>Visitas por día · últimos 30 días</h2>${bars(stats.daily || [], 'opens', 'visitas')}</section>
    <section class="panel usage-chart"><h2>Cuentas nuevas por día · últimos 30 días</h2>${bars(stats.signups_daily || [], 'count', 'cuentas nuevas')}</section>
    <section class="panel usage-help"><h2>Cómo se cuenta</h2>
      <p class="muted"><strong>Visita</strong> es cada vez que alguien abre SIGESTEC, con cuenta o como invitado. Si la misma persona la vuelve a abrir en menos de media hora en el mismo equipo, cuenta una sola vez. Las visitas se empezaron a contar ${since ? `el ${safe(since)}` : 'cuando se instaló el contador'}; lo anterior no quedó registrado.</p>
      <p class="muted"><strong>Equipo distinto</strong> es cada celular o computadora (en realidad cada navegador). Una misma persona con el celular y la PC cuenta como dos equipos.</p>
      <p class="muted"><strong>Activo</strong> es quien entró con su cuenta en ese período. <strong>Guardan datos en la nube</strong> son las cuentas que ya tienen algo sincronizado.</p>
      <p class="muted">No se guardan nombres, correos ni direcciones IP para el contador: solo números y un código al azar por equipo.</p>
      <p class="local-note">Actualizado: ${safe(new Date(stats.generated_at || Date.now()).toLocaleString('es-AR'))}</p></section>`;
}
