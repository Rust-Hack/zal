/* Сервис-воркер: кладёт файлы приложения в память телефона, чтобы всё работало без интернета.
   Скрипт Telegram (telegram.org) сюда не кладём: он чужой, всегда берётся из сети, а без неё приложение работает как обычный сайт.
   Меняешь файлы приложения - увеличь номер в CACHE. */
var CACHE = 'zal-v7';
var FILES = ['./', 'index.html', 'styles.css', 'data.js', 'logic.js', 'i18n.js', 'tg.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// Сначала из памяти, в фоне обновляем из сети
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(e.request).then(function (r) {
      if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
      return r;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
