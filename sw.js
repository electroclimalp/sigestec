const CACHE = 'sigestec-shell-v165';
const CACHE_PREFIX = 'sigestec-';
const ASSETS = [
  './', './index.html', './privacidad.html', './styles.css', './css/01-base-colores.css', './css/02-modulos.css', './css/03-identidad-responsive.css', './css/04-apariencia-temas.css',
  './css/05-cabecera-espacios.css', './css/06-ayuda-unifilar-acceso.css', './css/07-perfil.css', './css/08-sincronizacion.css', './css/09-cabecera-movil.css', './css/10-refrigeracion.css', './css/11-acerca-de.css', './css/12-gas.css', './css/13-construccion.css', './css/14-plomeria.css', './css/15-estadisticas.css', './css/16-calculadora.css', './css/17-calculadora-oficio.css', './css/18-recibos.css', './css/19-mudanza.css', './icons/juan-pablo-roig.webp?v=146', './manifest.webmanifest',
  './icons/icon-192.png?v=136', './icons/icon-512.png?v=136', './icons/icon-maskable-512.png?v=136', './icons/apple-touch-icon.png?v=136', './icons/favicon-32.png?v=136', './icons/logo-sigestec.png?v=136',
  './src/app.js', './src/app-context.js', './src/about.js', './src/account.js', './src/local-wipe.js', './src/profile.js', './src/settings.js', './src/backup.js', './src/appearance.js', './src/sync.js', './src/sync-entities.js', './src/sync-ui.js', './src/sync-describe.js', './src/sync-blobs.js', './src/cloud-backup.js', './src/cloud-backup-ui.js', './src/document-share.js', './src/contacts.js', './src/contacts-ui.js', './src/supabase-connection.js', './src/supabase-auth.js', './src/unifilar.js', './src/trash.js', './src/trash-ui.js', './src/unifilar-engine.js', './src/aea-review.js', './src/unifilar-boards.js', './src/form-autosave.js', './src/help.js', './src/document-engine.js', './src/workspaces.js', './src/brand-colors.js', './src/db.js', './src/clients.js', './src/properties.js',
  './src/jobs.js', './src/jobs-shared.js', './src/measurements.js', './src/measurement-forms.js', './src/measurement-print.js', './src/documents-hub.js',
  './src/dpms.js', './src/srt.js', './src/instruments.js', './src/labor.js', './src/labor-shared.js', './src/labor-catalog-data.js', './src/labor-pricing.js', './src/ipc.js', './src/ipc-ui.js',
  './src/labor-print.js', './src/labor-material-library.js', './src/labor-material-library-data.js', './src/labor-materials-ui.js', './src/refrigeration.js', './src/gas.js', './src/gas-norms.js', './src/gas-calc.js', './src/gas-appliances.js', './src/gas-catalog.js', './src/construction.js', './src/construction-norms.js', './src/construction-calc.js', './src/construction-catalog.js', './src/construction-shared.js', './src/construction-tools.js', './src/construction-works.js', './src/construction-budget.js', './src/construction-site.js', './src/combined-print.js', './src/refrigeration-shared.js', './src/refrigeration-catalog.js', './src/refrigeration-load.js', './src/refrigeration-equipment.js', './src/refrigeration-pt.js', './src/refrigeration-tools.js', './src/refrigeration-steps.js', './src/refrigeration-error-codes.js', './src/refrigeration-error-codes-data.js',
  './src/plumbing.js', './src/plumbing-norms.js', './src/plumbing-calc.js', './src/plumbing-installations.js', './src/plumbing-catalog.js', './src/plumbing-shared.js', './src/plumbing-drains.js',
  // Cambio 171: firma en los documentos
  './src/document-signature.js', './src/profile-signature.js',
  // Cambio 172: estadísticas de uso
  './src/usage-stats.js',
  // Cambio 174: calculadora eléctrica
  './src/electric-calc.js', './src/electric-calculator.js',
  // Cambios 176 y 177: calculadora por oficio
  './src/calculator.js', './src/calculator-core.js', './src/calculator-units.js', './src/electric-calc-extra.js', './src/electric-calculator-extra.js',
  // Cambios 183 y 184: recibos de cobro
  './src/receipts.js', './src/receipts-ui.js', './src/receipt-print.js',
  // Cambio 186: mudanza a sigestec.electroclima.ar
  './src/mudanza.js'
];

// Cambio 138: al instalar una versión nueva se piden los archivos al servidor salteando la caché del navegador,
// así los íconos y el manifest nuevos se toman siempre (antes podían quedar los viejos).
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

const SCOPE_PATH = new URL('./', self.location.href).pathname;

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  // Navegación: prioriza la versión publicada y conserva un fallback offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          // Cambio 121: solo la propia app se guarda como index.html; otras páginas (privacidad.html, verificación
          // de Google) se guardan con su nombre. Antes toda navegación pisaba index.html.
          const cache = await caches.open(CACHE);
          const isApp = url.pathname === SCOPE_PATH || url.pathname === SCOPE_PATH + 'index.html';
          await cache.put(isApp ? './index.html' : request, response.clone());
        }
        return response;
      } catch (_) {
        return (await caches.match(request, { ignoreSearch: true })) || (await caches.match('./index.html')) || (await caches.match('./'));
      }
    })());
    return;
  }

  // Cambio 143: recursos del mismo origen, primero la red (así cada actualización se toma al abrir, sin depender
  // del número de caché) y la copia guardada si no hay conexión o la red tarda más de 4 segundos.
  // Antes era «caché primero»: si una actualización no cambiaba el número de caché, el equipo seguía con los archivos viejos.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(request).then(async response => {
      if (response && response.ok && response.type === 'basic') await cache.put(request, response.clone());
      return response;
    });
    const cached = await caches.match(request);
    if (!cached) return network;
    const timeout = new Promise(resolve => setTimeout(() => resolve(null), 4000));
    try { return (await Promise.race([network, timeout])) || cached; }
    catch (_) { return cached; }
  })());
});
