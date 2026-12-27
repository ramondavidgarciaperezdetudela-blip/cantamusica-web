// Guarda la app en caché para que abra sin conexión
const CACHE = 'cantamusica-v36';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'js/app.js', 'js/sources.js', 'js/lrc.js',
  'js/importers.js', 'js/db.js', 'js/karaoke.js', 'js/battle.js', 'js/ytplayer.js', 'js/library.js', 'js/games.js', 'js/mp3.js', 'js/books.js', 'js/patryck.js', 'js/i18n.js', 'js/mixer.js', 'js/home.js', 'js/party.js', 'js/online.js', 'js/vendor/qrcode.js', 'js/vendor/lame.min.js', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
    const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
  })).catch(() => caches.match('index.html')));
});
