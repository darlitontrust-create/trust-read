// Abre o app sem internet. O código busca a versão nova primeiro; bibliotecas e fontes ficam guardadas.
const C = 'trust-read-1', APP = ['./', 'index.html', 'app.js', 'firebase-config.js', 'manifest.webmanifest', 'icon-192.png'];
const LIB = /^https:\/\/(www\.gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com)\//;
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(APP))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('trust-read-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
const keep = (q, r) => { if (r.ok || r.type === 'opaque') { const k = r.clone(); caches.open(C).then(c => c.put(q, k)); } return r; };
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return;
  if (LIB.test(q.url)) e.respondWith(caches.match(q).then(r => r || fetch(q).then(n => keep(q, n))));
  else if (new URL(q.url).origin === location.origin) e.respondWith(fetch(q).then(n => keep(q, n)).catch(() => caches.match(q, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
