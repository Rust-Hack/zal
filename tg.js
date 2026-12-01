/* Мост к Telegram (мини-приложение). Вне Telegram ничего не делает и ничего не грузит.
   Скрипт Telegram подключаем сами и не блокируя страницу: без интернета или при недоступном telegram.org приложение работает как обычный сайт.
   Хранилища: DeviceStorage (копия целиком) и CloudStorage (куски по 4000 символов + zal_meta). Токенов и серверов нет. */
(function (root) {
  'use strict';
  var L = root.Logic;
  var CHUNK = 4000, MAX_KEYS = 1000, TIMEOUT = 12000, POOL = 4;
  var app = null, cbs = [], started = false;
  var cache = { chunks: [], sum: null };   // что, по нашим данным, лежит в облаке сейчас: пишем только изменившиеся куски

  function marker() { return /tgWebApp(Data|Platform|Version)=/.test((root.location.hash || '') + (root.location.search || '')); }
  function stubbed() { return !!(root.Telegram && root.Telegram.WebApp && root.Telegram.WebApp.initData); }
  // Похоже ли, что нас открыли из Telegram (до того, как скрипт загрузился)
  function expected() { return !!app || marker() || stubbed(); }
  function ver(v) { try { return !!(app && app.isVersionAtLeast && app.isVersionAtLeast(v)); } catch (e) { return false; } }

  // Один раз вызывает cb(app), когда Telegram готов. Вне Telegram cb не вызывается вообще.
  function start(cb) {
    cbs.push(cb);
    if (app) { cb(app); return; }
    if (started) return;
    started = true;
    if (stubbed()) { found(root.Telegram.WebApp); return; }
    if (!marker()) return;
    // подключаем после загрузки страницы: если telegram.org висит, индикатор загрузки не крутится вечно
    function inject() {
      try {
        var sc = document.createElement('script');
        sc.src = 'https://telegram.org/js/telegram-web-app.js'; sc.async = true;
        sc.onload = function () { if (stubbed()) found(root.Telegram.WebApp); };
        sc.onerror = function () {};
        document.head.appendChild(sc);
      } catch (e) {}
    }
    if (document.readyState === 'complete') inject(); else root.addEventListener('load', inject);
  }
  function found(a) { if (app) return; app = a; cbs.forEach(function (f) { try { f(app); } catch (e) {} }); }

  // ----- обёртка: колбэк вызывается ровно один раз, зависание = ошибка 'timeout' -----
  function call(store, method, args, cb) {
    var done = false, tm = setTimeout(function () { fin('timeout'); }, TIMEOUT);
    function fin(err, res) { if (done) return; done = true; clearTimeout(tm); cb(err ? String(err) : null, res); }
    try {
      if (!store || typeof store[method] !== 'function') { fin('unsupported'); return; }
      store[method].apply(store, args.concat([function (err, res) { fin(err, res); }]));
    } catch (e) { fin(String(e && e.message || e)); }
  }
  function cloud() { return ver('6.9') && app.CloudStorage ? app.CloudStorage : null; }
  function device() { return ver('9.0') && app.DeviceStorage ? app.DeviceStorage : null; }
  function parseMeta(s) { try { var m = JSON.parse(s); return m && typeof m === 'object' && m.v === 1 && m.n > 0 && m.n <= MAX_KEYS ? m : null; } catch (e) { return null; } }
  function each(list, limit, worker, done) {   // worker(item, next(err)); все элементы, не больше limit одновременно
    var i = 0, active = 0, finished = false, firstErr = null;
    function pump() {
      if (finished) return;
      if (i >= list.length && active === 0) { finished = true; done(firstErr); return; }
      while (active < limit && i < list.length) {
        (function (item) { active++; worker(item, function (err) { active--; if (err && !firstErr) firstErr = err; pump(); }); })(list[i++]);
      }
    }
    pump();
  }

  // ----- чтение -----
  // validate(raw) бросает ошибку, если данные не годятся. cb({ cloud, device, errors }) : каждый вариант {raw, meta} или null
  function readDevice(validate, cb) {
    var d = device(); if (!d) { cb('unsupported', null); return; }
    call(d, 'getItem', ['zal_meta'], function (e1, ms) {
      if (e1) { cb(e1, null); return; }
      if (!ms) { cb(null, null); return; }
      var meta = parseMeta(ms); if (!meta) { cb(null, null); return; }
      call(d, 'getItem', ['zal_state'], function (e2, raw) {
        if (e2) { cb(e2, null); return; }
        try { if (L.copyOk(meta, raw)) { validate(raw); cb(null, { raw: raw, meta: meta }); return; } } catch (e) {}
        cb(null, null, true);   // запись о копии есть, а сама копия не читается
      });
    });
  }
  function readCloud(validate, cb) {
    var c = cloud(); if (!c) { cb('unsupported', null); return; }
    call(c, 'getItem', ['zal_meta'], function (e1, ms) {
      if (e1) { cb(e1, null); return; }
      var meta = ms ? parseMeta(ms) : null; if (!meta) { cb(null, null); return; }
      var keys = [], parts = {}, batches = [];
      for (var i = 0; i < meta.n; i++) keys.push('zal_c' + i);
      for (var j = 0; j < keys.length; j += 50) batches.push(keys.slice(j, j + 50));
      each(batches, 2, function (b, next) {
        call(c, 'getItems', [b], function (e, res) { if (!e && res) b.forEach(function (k) { parts[k] = res[k]; }); next(e); });
      }, function (err) {
        if (err) { cb(err, null); return; }
        var raw = keys.map(function (k) { return typeof parts[k] === 'string' ? parts[k] : ''; }).join('');
        try { if (L.copyOk(meta, raw)) { validate(raw); cb(null, { raw: raw, meta: meta }); return; } } catch (e) {}
        cb(null, null, true);
      });
    });
  }
  function readCopies(validate, cb) {
    var out = { cloud: null, device: null, errors: {}, bad: {} }, left = 2;
    function one(name, fn) { fn(validate, function (err, r, bad) { if (err) out.errors[name] = err; if (bad) out.bad[name] = true; out[name] = r; if (!--left) cb(out); }); }
    one('device', readDevice); one('cloud', readCloud);
  }
  // Только время и сумма: для строки «Копия в Telegram» и чтобы не переписывать то, что уже лежит
  function readMetas(cb) {
    var out = { cloud: null, device: null }, left = 2;
    function one(name, store) {
      if (!store) { out[name] = null; if (!--left) cb(out); return; }
      call(store, 'getItem', ['zal_meta'], function (e, s) { out[name] = !e && s ? parseMeta(s) : null; if (!--left) cb(out); });
    }
    one('device', device()); one('cloud', cloud());
  }
  // Если в облаке уже лежит ровно эта копия, не пишем куски заново
  function prime(raw, metas) {
    if (metas && metas.cloud && L.copyOk(metas.cloud, raw)) { cache = { chunks: L.splitChunks(raw, CHUNK), sum: metas.cloud.sum, n: metas.cloud.n, t: metas.cloud.t }; }
  }

  // ----- запись -----
  function writeDevice(raw, meta, cb) {
    var d = device(); if (!d) { cb('unsupported'); return; }
    call(d, 'setItem', ['zal_state', raw], function (e) {
      if (e) { cb(e); return; }
      call(d, 'setItem', ['zal_meta', JSON.stringify(meta)], function (e2) { cb(e2); });
    });
  }
  function writeCloud(raw, meta, chunks, cb) {
    var c = cloud(); if (!c) { cb('unsupported'); return; }
    if (chunks.length + 1 > MAX_KEYS) { cb('too_big'); return; }
    var todo = [];
    chunks.forEach(function (s, i) { if (cache.chunks[i] !== s) todo.push(i); });
    if (!todo.length && cache.sum === meta.sum) { cb(null, 'same'); return; }
    var newChunks = cache.chunks.slice();
    each(todo, POOL, function (i, next) {
      call(c, 'setItem', ['zal_c' + i, chunks[i]], function (e) { if (!e) newChunks[i] = chunks[i]; next(e); });
    }, function (err) {
      cache.chunks = newChunks;
      if (err) { cache.sum = null; cb(err); return; }   // meta не трогаем: старая копия останется проверяемой по своей сумме
      call(c, 'setItem', ['zal_meta', JSON.stringify(meta)], function (e2) {
        if (e2) { cache.sum = null; cb(e2); return; }
        cache = { chunks: chunks.slice(), sum: meta.sum };
        // лишние старые куски убираем только после meta
        call(c, 'getKeys', [], function (e3, keys) {
          if (e3 || !Array.isArray(keys)) { cb(null); return; }
          var extra = keys.filter(function (k) { var m = /^zal_c(\d+)$/.exec(k); return m && +m[1] >= chunks.length; });
          var batches = []; for (var j = 0; j < extra.length; j += 100) batches.push(extra.slice(j, j + 100));
          each(batches, 1, function (b, next) { call(c, 'removeItems', [b], function () { next(null); }); }, function () { cb(null); });
        });
      });
    });
  }
  // cb({ t, cloud: err|null, device: err|null, same })
  function writeCopies(raw, now, cb, w) {
    var chunks = L.splitChunks(raw, CHUNK), meta = L.copyMeta(raw, now, chunks.length, w), out = { t: now, cloud: null, device: null }, left = 2;
    function one() { if (!--left) cb(out); }
    writeDevice(raw, meta, function (e) { out.device = e || null; one(); });
    writeCloud(raw, meta, chunks, function (e, same) { out.cloud = e || null; if (same) out.same = true; one(); });
  }

  // ----- прежняя копия (резерв на устройстве) и стирание -----
  // Перед тем как заменить копию в Telegram данными устройства, прежнюю копию кладём отдельно: на устройство, ключи zal_prev_*
  function savePrev(raw, meta, cb) {
    var d = device(); if (!d) { cb('unsupported'); return; }
    call(d, 'setItem', ['zal_prev_state', raw], function (e) {
      if (e) { cb(e); return; }
      call(d, 'setItem', ['zal_prev_meta', JSON.stringify(meta)], function (e2) { cb(e2); });
    });
  }
  function readPrev(validate, cb) {
    var d = device(); if (!d) { cb(null); return; }
    call(d, 'getItem', ['zal_prev_meta'], function (e1, ms) {
      var meta = !e1 && ms ? parseMeta(ms) : null; if (!meta) { cb(null); return; }
      call(d, 'getItem', ['zal_prev_state'], function (e2, raw) {
        try { if (!e2 && L.copyOk(meta, raw)) { validate(raw); cb({ raw: raw, meta: meta }); return; } } catch (e) {}
        cb(null);
      });
    });
  }
  // Стереть всё, что мы положили в Telegram (копию и прежнюю копию). cb({ cloud: err|null, device: err|null })
  function wipe(cb) {
    var out = { cloud: null, device: null }, left = 2;
    cache = { chunks: [], sum: null };
    function one() { if (!--left) cb(out); }
    var d = device();
    if (!d) { one(); } else {
      each(['zal_state', 'zal_meta', 'zal_prev_state', 'zal_prev_meta'], 1, function (k, next) { call(d, 'removeItem', [k], function (e) { if (e && !out.device) out.device = e; next(null); }); }, one);
    }
    var c = cloud();
    if (!c) { one(); return; }
    call(c, 'getKeys', [], function (e, keys) {
      if (e || !Array.isArray(keys)) { out.cloud = e || 'bad_keys'; one(); return; }
      var mine = keys.filter(function (k) { return /^zal_(c\d+|meta)$/.test(k); }), batches = [];
      for (var j = 0; j < mine.length; j += 100) batches.push(mine.slice(j, j + 100));
      each(batches, 1, function (b, next) { call(c, 'removeItems', [b], function (e2) { if (e2 && !out.cloud) out.cloud = e2; next(null); }); }, one);
    });
  }

  root.ZalTG = { savePrev: savePrev, readPrev: readPrev, wipe: wipe, start: start, expected: expected, ver: ver, app: function () { return app; }, readCopies: readCopies, readMetas: readMetas, prime: prime, writeCopies: writeCopies, CHUNK: CHUNK };
})(typeof window !== 'undefined' ? window : globalThis);
