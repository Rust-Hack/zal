/* Сервис-воркер «Зала»: кладёт собранные файлы в память телефона, чтобы всё открывалось без интернета.
   Лежит по тому же адресу, что у старой версии (/zal/sw.js): когда сайт переключат на новую версию, браузер сам заменит старый воркер,
   а при активации удалятся старые кэши zal-v*.
   Сборка (vite.config.ts) подставляет сюда имя кэша и список файлов; имя кэша зависит от содержимого файлов, так что при любой
   правке кэш новый. Скрипт Telegram (чужой адрес) сюда не кладём: он всегда берётся из сети. */
var CACHE = 'zal-v8-25ef9a190e';
var FILES = ["./","assets/index-CQ0Y6OHe.js","assets/index-DtxQl2lg.css","assets/oswald-cyrillic-600-normal-OIkAk3Qq.woff2","assets/oswald-latin-600-normal-plFmSr5g.woff2","bot/welcome.jpg","coach/avatar.webp","coach/hero.webp","icons/apple-touch-icon.png","icons/favicon.svg","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","manifest.webmanifest","muscles/front.webp","muscles/m-abs.webp","muscles/m-arms.webp","muscles/m-back.webp","muscles/m-chest.webp","muscles/m-legs.webp","muscles/m-shoulders.webp","share/story.jpg"];
var SCOPE = self.registration.scope;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(new URL(f, SCOPE).href, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});
// старые кэши zal-v*: при активации и при каждом открытии страницы (старый воркер мог дописать свой кэш уже после чистки)
function sweep() {
  return caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE && /^zal-v/.test(k); }).map(function (k) { return caches.delete(k); }));
  });
}
self.addEventListener('activate', function (e) {
  e.waitUntil(sweep().then(function () { return self.clients.claim(); }));
});
function fromCache(req) {
  return caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: true, ignoreVary: true }).then(function (hit) { return hit || (req.mode === 'navigate' ? c.match(SCOPE) : undefined); });
  });
}
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.waitUntil(sweep());
    // страница: сначала сеть (свежая версия), но не дольше 4 секунд и не без интернета: тогда из памяти
    e.respondWith(new Promise(function (resolve) {
      var done = false;
      function useCache() { fromCache(req).then(function (hit) { if (!done) { done = true; resolve(hit || fetch(req)); } }); }
      var timer = setTimeout(useCache, 4000);
      fetch(req).then(function (r) {
        clearTimeout(timer);
        if (done) return;
        done = true; resolve(r);
        if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(SCOPE, copy); }); }
      }).catch(function () { clearTimeout(timer); useCache(); });
    }));
    return;
  }
  // файлы с хешем в имени, значки и картинки тренера (coach/, в список не входят):  сначала память, чего нет, берём из сети и запоминаем
  e.respondWith(fromCache(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (r) {
      if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return r;
    });
  }));
});
