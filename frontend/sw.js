/* sw.js — Service worker: aset statis cache-dulu + segarkan di latar; navigasi jaringan-dulu.
 * API Apps Script TIDAK pernah di-cache. Naikkan VERSI setiap rilis. */
const VERSI = 'rab-1.0.1';
const ASET = [
  './',
  './css/app.css',
  './font/inter-latin-400-normal.woff2',
  './font/inter-latin-500-normal.woff2',
  './font/inter-latin-600-normal.woff2',
  './font/inter-latin-700-normal.woff2',
  './index.html',
  './js/app.js',
  './js/ekspor.js',
  './js/grafik.js',
  './js/halaman/akun.js',
  './js/halaman/dashboard.js',
  './js/halaman/desain.js',
  './js/halaman/harga.js',
  './js/halaman/lapangan.js',
  './js/halaman/laporan.js',
  './js/halaman/pengaturan.js',
  './js/halaman/proyek.js',
  './js/halaman/rab.js',
  './js/halaman/ruang3d.js',
  './js/halaman/tender.js',
  './js/ikon.js',
  './js/inti.js',
  './manifest.json',
  './vendor/qrcode.js'
,
  './ikon/ikon-192.png',
  './ikon/ikon-512.png',
  './ikon/ikon-maskable-512.png'
];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSI).then(c => c.addAll(ASET)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSI).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;            // GAS & domain lain: langsung ke jaringan
  if (u.pathname.endsWith('/js/config.js')) return;                                  // config selalu terbaru
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSI).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.open(VERSI).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => {
    const jaringan = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || jaringan;
  })));
});
