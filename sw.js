// Service worker: guarda la app para abrir rápido y sin conexión. Los datos los maneja Firestore.
const V = 'nido-v9'; // mantener igual a VERSION_APP de respaldo.js
const ASSETS = ['./', 'index.html', 'app.css', 'app.js', 'data.js', 'calc.js', 'ui.js', 'respaldo.js', 'firebase-config.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'maskable-512.png',
  // Tipografía de la app, guardada para funcionar sin conexión
  'fonts/barlow-400-latin.woff2', 'fonts/barlow-500-latin.woff2', 'fonts/barlow-600-latin.woff2', 'fonts/barlow-700-latin.woff2',
  'fonts/barlow-condensed-700-latin.woff2', 'fonts/barlow-condensed-800-latin.woff2'];
// SDK de Firebase (otro origen). Sin él la app no arranca sin conexión. La versión es fija y no cambia:
// se sirve desde la caché. Si cambia la versión en data.js, hay que cambiarla aquí y subir V.
const FB_SDK = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map((f) => `https://www.gstatic.com/firebasejs/10.12.2/${f}`);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => Promise.all([
    c.addAll(ASSETS),
    // Si gstatic no responde al instalar, la app igual se instala; el SDK se guarda la primera vez que se use.
    c.addAll(FB_SDK).catch(() => {}),
  ])));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (FB_SDK.includes(req.url)) {
    // Caché primero: el archivo de una versión fija nunca cambia
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(req, cp)); } return res; })));
    return;
  }
  if (new URL(req.url).origin !== location.origin) return;
  // Red primero (para recibir actualizaciones), caché si no hay conexión. La página solo se devuelve
  // cuando se abre la app (navegación); un script o imagen que falte falla como tal, sin recibir HTML.
  e.respondWith(fetch(req).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(req, cp)); return r; })
    .catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
