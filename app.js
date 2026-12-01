/* Интерфейс дневника. Без библиотек: простой перерисовщик экрана целиком. */
(function () {
  'use strict';
  var L = window.Logic, GD = window.GymData, I = window.I18N;
  var ERASEDKEY = 'zal.erased.t';
  var KEY = 'zal.state.v1', BKEY = KEY + '.backup', BTKEY = KEY + '.backup.t', BROKEN = KEY + '.broken', REVKEY = KEY + '.rev';
  var VERSION = '0.4.2';
  var S, exMap = Object.create(null);
  var ui = { tab: 'today', stack: [], openId: null, toast: null, chart: 'w', ignorePop: 0, edit: null, notes: {}, modal: null,
    scrollKey: '', firedEnd: null, search: '', fMuscle: '', fEquip: '', pickSel: [], installEvt: null, persisted: null,
    recovery: null, wdraft: null, memChars: 0, jumpT: null };
  var storageOk = true, myRev = 0, lastSaveWarn = 0, lastBackupWarn = 0;
  // Telegram: app - объект WebApp (пока нет, мы обычный сайт); restore: idle | checking | done | failed
  var TGm = { app: null, restore: 'idle', timer: null, busy: false, again: false, dirty: false, closing: false, t: 0, cloudErr: null, devErr: null, warned: false };
  function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }

  // ---------- хранилище ----------
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { storageOk = false; return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function defLang() { return /^(ru|be|uk)/.test(navigator.language || 'ru') ? 'ru' : 'en'; }
  /* Читаем данные и проверяем структуру. Если не вышло, испорченное кладём отдельно и показываем экран восстановления:
     белого экрана и тихой потери данных быть не должно. */
  function load() {
    var raw = lsGet(KEY);
    myRev = +lsGet(REVKEY) || 0;
    ui.tgWantRestore = true;   // нужна ли проверка копии в Telegram: данных на устройстве нет или они испорчены
    if (raw) {
      try {
        S = L.parseStored(raw, defLang()); ui.memChars = raw.length;
        ui.tgWantRestore = !L.hasRealData(S) && !S.settings.welcomed;   // человек уже начинал пользоваться (в том числе стёр всё сам): копию не возвращаем
        return;
      }
      catch (e) { lsSet(BROKEN, raw); ui.recovery = { why: e && e.message === 'bad_file' ? 'structure' : 'read' }; }
    }
    S = L.defaultState(defLang());
  }
  /* Запись. Две вкладки (или ярлык и вкладка) не должны затирать друг друга: у данных есть номер версии,
     и если пока мы держали старые данные в другом окне записали новые, берём их, а не перетираем. */
  function save(force) {
    if (ui.recovery) return;   // пока человек не выбрал, что делать с испорченными данными, поверх них ничего не пишем
    if (force) myRev = +lsGet(REVKEY) || 0;
    else if ((+lsGet(REVKEY) || 0) !== myRev) { adoptStored(true); return; }
    try {
      var raw = JSON.stringify(S);
      localStorage.setItem(KEY, raw); myRev++; localStorage.setItem(REVKEY, String(myRev));
      ui.memChars = raw.length; storageOk = true; tgDirty(false);
    } catch (e) { storageOk = false; warnSaveFailed(); }
  }
  function warnSaveFailed() {
    var n = Date.now(); if (n - lastSaveWarn < 8000) return; lastSaveWarn = n;
    setTimeout(function () { toast(t('save_failed'), null, 7000); }, 0);
  }
  // В другом окне данные изменились: показываем свежие
  function adoptStored(conflict) {
    if (ui.recovery) return;
    var raw = lsGet(KEY); myRev = +lsGet(REVKEY) || 0;
    if (!raw) return;
    var st; try { st = L.parseStored(raw, defLang()); } catch (e) { return; }
    S = st; ui.memChars = raw.length; buildEx();
    if (S.active && S.settings.welcomed && !ui.stack.length && ui.tab === 'today') { /* остаёмся на «Сегодня»: там видно идущую тренировку */ }
    // сообщение ставим после текущего нажатия, чтобы оно не потерялось под плашкой «Записано»: это нажатие в свежие данные не попало
    if (conflict) setTimeout(function () { toast(t('synced'), null, 6000); }, 0); else render();
  }
  window.addEventListener('storage', function (e) {
    if (e.storageArea && e.storageArea !== window.localStorage) return;
    if (e.key !== null && e.key !== KEY && e.key !== REVKEY) return;
    if ((+lsGet(REVKEY) || 0) !== myRev || e.key === null) adoptStored(false);
  });
  // Резерв: копия того, что сейчас в памяти браузера, перед опасным шагом (загрузка файла, стирание, удаление, правка истории)
  function makeBackup() {
    if (ui.recovery) return;
    if (!S.workouts.length && !S.active && !S.templates.length && !S.customEx.length && !S.body.length) return;   // пустое состояние резервом не делаем
    var raw = lsGet(KEY); if (!raw) return;
    if (lsSet(BKEY, raw)) { lsSet(BTKEY, String(Date.now())); ui.backupFailed = false; return; }
    // копия не поместилась: молча не оставляем. Старая копия при этом осталась (или её нет), человеку говорим сразу и показываем на главной
    ui.backupFailed = true;
    var n = Date.now(); if (n - lastBackupWarn > 8000) { lastBackupWarn = n; setTimeout(function () { toast(t('backup_failed_auto'), null, 8000); }, 0); }
  }
  function readBackup() {
    var raw = lsGet(BKEY); if (!raw) return null;
    try { return { st: L.parseStored(raw, defLang()), t: +lsGet(BTKEY) || null }; } catch (e) { return null; }
  }
  function usedMB() {
    var n = 0;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length; } } catch (e) {}
    return n / 1048576;
  }
  var STORAGE_WARN_MB = 3.5;


  // ---------- Telegram ----------
  function buzz(kind) {
    var a = TGm.app, hf = a && a.HapticFeedback; if (!hf || !a.isVersionAtLeast || !a.isVersionAtLeast('6.1')) return;
    try { if (kind === 'ok') hf.notificationOccurred('success'); else hf.impactOccurred('light'); } catch (e) {}
  }
  // Подтверждение закрытия: включено, пока идёт тренировка
  function tgSync() {
    var a = TGm.app; if (!a) return;
    var want = !!(S && S.active);
    if (want === TGm.closing) return;
    try {
      if (a.isVersionAtLeast && a.isVersionAtLeast('6.2')) { if (want) a.enableClosingConfirmation(); else a.disableClosingConfirmation(); TGm.closing = want; }
    } catch (e) {}
  }
  function tgOn(app) {
    if (TGm.app) return;
    TGm.app = app; ui.inTg = true;
    try { app.ready(); } catch (e) {}
    try { app.expand(); } catch (e) {}
    try { if (app.isVersionAtLeast && app.isVersionAtLeast('7.7') && app.disableVerticalSwipes) app.disableVerticalSwipes(); } catch (e) {}
    try {
      if (app.onEvent) {
        app.onEvent('themeChanged', function () { try { applyTheme(); } catch (e) {} });
        app.onEvent('deactivated', function () { tgFlushNow(); });
        app.onEvent('activated', function () { try { wakeLock(); tick(); } catch (e) {} });
      }
    } catch (e) {}
    applyTheme(); tgSync();
    TGm.restore = 'checking';
    ZalTG.readPrev(function (raw) { L.parseStored(raw, defLang()); }, function (p) { TGm.prev = p; });
    if (ui.tgWantRestore) ZalTG.readCopies(function (raw) { L.parseStored(raw, defLang()); }, tgRestoreCheck);
    else ZalTG.readMetas(function (m) {
      var raw = ui.recovery ? null : lsGet(KEY);
      if (raw) ZalTG.prime(raw, m);
      var t = Math.max(m.cloud ? m.cloud.t : 0, m.device ? m.device.t : 0); if (t) TGm.t = t;
      // в копии тренировок больше, чем на устройстве: так бывает, если данные на устройстве пропали и человек начал заново. Не перезаписываем молча.
      // копия старше стирания (человек стёр данные, а копию стереть не удалось) не считается
      var erasedT = +lsGet(ERASEDKEY) || 0;
      var more = [m.cloud, m.device].some(function (x) { return x && x.w > S.workouts.length && x.t > erasedT; });
      if (more && !ui.recovery) ZalTG.readCopies(function (raw) { L.parseStored(raw, defLang()); }, tgRestoreCheck);
      else tgRestoreEnd();
    });
    render();
  }
  function tgRestoreEnd() { TGm.restore = 'done'; if (TGm.dirty || L.hasRealData(S)) tgDirty(false); }
  function tgRestoreCheck(res) {
    var cands = [res.device, res.cloud].filter(Boolean).sort(function (a, b) { return b.meta.t - a.meta.t; });
    if (!cands.length) {
      // копии нет: если оба хранилища ответили без ошибок, можно начинать писать; если ошибка, копию могли не увидеть - не рискуем
      if (res.errors.device && res.errors.cloud) { TGm.restore = 'failed'; TGm.cloudErr = res.errors.cloud; TGm.devErr = res.errors.device; }
      else {
        // запись о копии есть, а сама копия не читается: человеку говорим, что она была
        if (res.bad && (res.bad.cloud || res.bad.device)) { TGm.badCopy = true; setTimeout(function () { toast(t('tg_bad_copy'), null, 9000); }, 0); }
        tgRestoreEnd();
      }
      render(); return;
    }
    var best = cands[0], st;
    try { st = L.parseStored(best.raw, defLang()); } catch (e) { tgRestoreEnd(); return; }
    TGm.t = best.meta.t;
    function take() {
      makeBackup(); applyState(st); ui.tgRestored = true;
      toast(t('tg_restored'), null, 9000);
    }
    if (!L.hasRealData(S)) { take(); tgRestoreEnd(); }
    else {
      // решает человек, но не посреди тренировки: окно ждёт «Завершить». Пока не решил, в Telegram ничего не пишем, копия не тронута.
      TGm.restore = 'asking'; TGm.pending = { best: best, st: st, take: take };
      if (S.active) toast(t('tg_ask_later'), null, 6000);
      tgAskPending();
    }
  }
  function lastDate(st) { var f = st.workouts.filter(function (w) { return w.end; }); return f.length ? dShort(f.reduce(function (a, b) { return b.start > a.start ? b : a; }).start) : null; }
  function descN(st) { var n = st.workouts.length, d = lastDate(st); return pl(n, 'pl_workouts') + (d ? ', ' + t('tg_last', d) : ''); }
  function tgAskPending() {
    var p = TGm.pending; if (!p || S.active || ui.modal || ui.recovery) return;
    TGm.pending = null;
    var best = p.best;
    function keepLocal() {
      // прежнюю копию из Telegram не теряем: кладём её отдельно (на устройство) и только потом позволяем заменить её данными устройства
      ZalTG.savePrev(best.raw, best.meta, function (err) {
        ui.modal = null;
        if (err) { TGm.restore = 'failed'; toast(t('tg_prev_failed'), null, 8000); render(); return; }
        TGm.prev = { raw: best.raw, meta: best.meta }; tgRestoreEnd(); toast(t('tg_prev_saved'), null, 6000);
      });
    }
    modal({ title: t('tg_restore_q'), text: t('tg_restore_text', descN(S), descN(p.st), tgDate(best.meta.t)), buttons: [
      { label: t('tg_keep_local'), fn: keepLocal },
      { label: t('tg_restore_do'), kind: 'primary', fn: function () { ui.modal = null; p.take(); tgRestoreEnd(); render(); } }] });
  }
  // Стирание: если мы в Telegram, стираем и копии там. Если стереть не удалось, помним время стирания: старая копия потом не вернётся сама.
  function tgWipe(done) {
    if (!TGm.app) { done(true); return; }
    lsSet(ERASEDKEY, String(Date.now()));
    ZalTG.wipe(function (r) {
      TGm.t = 0; TGm.prev = null; TGm.cloudErr = null; TGm.devErr = null; TGm.dirty = false; clearTimeout(TGm.timer);
      done(!r.cloud && !r.device);
    });
  }
  function tgDate(ts) { var d = new Date(ts); return dShort(ts) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  // Запись копии с задержкой: не на каждое касание
  function tgDirty(now) {
    if (!TGm.app) return;
    TGm.dirty = true;
    if (TGm.restore !== 'done') return;   // пока проверка восстановления не закончилась, в Telegram ничего не пишем
    clearTimeout(TGm.timer);
    TGm.timer = setTimeout(tgFlush, now ? 0 : 4000);
  }
  function tgFlushNow() { if (TGm.app && TGm.dirty && TGm.restore === 'done') { clearTimeout(TGm.timer); tgFlush(); } }
  function tgFlush() {
    clearTimeout(TGm.timer);
    if (!TGm.app || TGm.restore !== 'done' || ui.recovery) return;
    if (TGm.busy) { TGm.again = true; return; }
    var raw = lsGet(KEY);
    // пустое состояние копию не затирает: пишем, только когда есть настоящие данные
    if (!raw || !L.hasRealData(S)) { TGm.dirty = false; return; }
    TGm.dirty = false; TGm.busy = true;
    ZalTG.writeCopies(raw, Date.now(), function (r) {
      TGm.busy = false;
      TGm.cloudErr = r.cloud; TGm.devErr = r.device;
      if (!(r.cloud && r.device) && !r.same) TGm.t = r.t;
      else if (r.same && !(r.cloud && r.device)) { /* ничего не менялось: время прежнее */ }
      if (r.cloud === 'too_big' && !TGm.warned) { TGm.warned = true; toast(t('mem_warn') + '. ' + t('tg_err_big'), null, 8000); }
      if (r.cloud && r.device) TGm.dirty = true;   // повторим при следующем изменении или уходе в фон
      if (TGm.again) { TGm.again = false; tgDirty(false); }
      var sc = cur && cur(); if (sc && sc.name === 'data' && !ui.modal) { try { render(); } catch (e) {} }
    }, S.workouts.length);
  }
  function tgStatusNode() {
    if (!TGm.app) return null;
    var line, cls = 'mute small';
    if (TGm.restore === 'checking') line = t('tg_checking');
    else if (TGm.restore === 'failed') { line = t('tg_check_failed'); cls = 'card warn'; }
    else if (TGm.restore === 'asking') { line = t('tg_asking'); cls = 'card warn'; }
    else if (TGm.cloudErr && TGm.devErr) {
      // не записалось ни одно хранилище: время показываем только как «последняя удачная», а не как свежую копию
      line = t('tg_copy_err', t(TGm.cloudErr === 'too_big' ? 'tg_err_big' : 'tg_err_gen')) + (TGm.t ? ' ' + t('tg_last_ok', tgDate(TGm.t)) : ''); cls = 'card warn';
    }
    else if (TGm.t) line = t('tg_copy_row', tgDate(TGm.t));
    else line = t('tg_copy_none');
    var out = [h('p', { class: cls, id: 'tgcopy' }, line)];
    if (TGm.badCopy && !TGm.t) out.push(h('p', { class: 'card warn', id: 'tgbad' }, t('tg_bad_copy')));
    if (TGm.cloudErr === 'too_big') out.push(h('p', { class: 'card warn' }, t('mem_warn') + '. ' + t('tg_err_big')));
    else if ((TGm.cloudErr ? !TGm.devErr : !!TGm.devErr)) out.push(h('p', { class: 'mute small' }, t('tg_one_failed')));
    if (TGm.prev) out.push(h('div', { class: 'card note', id: 'tgprev' }, h('b', null, t('tg_prev_title')), h('span', { class: 'sub' }, t('tg_prev_text', pl(TGm.prev.meta.w || 0, 'pl_workouts'), tgDate(TGm.prev.meta.t))),
      btn(t('tg_prev_do'), 'wide', function () {
        confirmBox(t('tg_prev_q'), t('tg_prev_text', pl(TGm.prev.meta.w || 0, 'pl_workouts'), tgDate(TGm.prev.meta.t)), t('tg_prev_do'), function () {
          var st; try { st = L.parseStored(TGm.prev.raw, defLang()); } catch (e) { toast(t('import_bad')); return; }
          makeBackup(); applyState(st); toast(t('restored'));
        }, false); }, 'undo')));
    out.push(h('p', { class: 'mute small' }, t('tg_note')));
    return out;
  }

  // ---------- язык ----------
  function lang() { return S.settings.lang === 'en' ? 'en' : 'ru'; }
  function t(k) {
    var s = I[lang()][k]; if (s == null) s = I.ru[k]; if (s == null) return k;
    for (var i = 1; i < arguments.length; i++) {
      var a = String(arguments[i]), ph = '{' + (i - 1) + '}';
      if (a.slice(-1) === '.') s = s.split(ph + '.').join(a);   // «1 дек.» или фраза с точкой перед точкой шаблона: без «..»
      s = s.split(ph).join(a);
    }
    return s;
  }
  function pl(n, k) {
    var f = I[lang()][k] || I.ru[k], i;
    if (lang() === 'ru') { var a = n % 10, b = n % 100; i = (a === 1 && b !== 11) ? 0 : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? 1 : 2; }
    else i = n === 1 ? 0 : 1;
    return n + ' ' + f[i];
  }
  function locale() { return lang() === 'ru' ? 'ru-RU' : 'en-GB'; }
  function dFull(ts) { return new Date(ts).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' }); }
  function dShort(ts) { return new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }); }
  function dMonth(ts) { var s = new Date(ts).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }).replace(/ г\.$/, ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function hms(ms) { var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? h + ':' + pad(m) + ':' + pad(s % 60) : m + ':' + pad(s % 60); }
  function num(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

  // ---------- упражнения ----------
  function buildEx() {
    exMap = Object.create(null);
    GD.exercises.forEach(function (e) { exMap[e.id] = e; });
    S.customEx.forEach(function (e) { if (!exMap[e.id]) exMap[e.id] = e; });   // свои упражнения не подменяют встроенные
  }
  function ex(id) { return exMap[id] || { id: id, ru: id, en: id, m: 'full', e: 'other', tipRu: '', tipEn: '' }; }
  function exName(id) { var e = ex(id); return lang() === 'en' ? e.en : e.ru; }
  function exMeta(id) { var e = ex(id); return { tm: !!e.tm, bw: !!e.bw }; }
  function exSub(id) { var e = ex(id); return t('m_' + e.m) + ' · ' + t('e_' + e.e); }
  function startW(it) {
    var e = ex(it.ex); if (e.bw) return 0;
    if (it.w0 > 0) return it.w0;
    if (unit() === 'lb') return L.fromDisp({ barbell: 45, dumbbell: 20, machine: 45, cable: 45, other: 20 }[e.e] || 20, 'lb');
    return { barbell: 20, dumbbell: 10, machine: 20, cable: 20, other: 10 }[e.e] || 10;
  }
  function exMetaFull(id) { var e = ex(id); return { m: e.m, e: e.e, tm: !!e.tm, bw: !!e.bw }; }
  // Значения для подхода: прошлые результаты, а если их нет, вес похожего упражнения, иначе стартовый вес
  function panelVals(w, i, k) {
    var it = w.items[i], p = L.prefill(S.workouts, w, i, k, { w: startW(it) });
    if (p.src === 'default' && !it.bw && !it.tm && !(it.w0 > 0)) {
      var g = L.guessWeight(S.workouts, it.ex, exMetaFull, w.start);
      if (g != null) { p.w = g; p.src = 'guess'; }
    }
    return p;
  }
  function restFor(it) { return (own(S.exRest, it.ex) && S.exRest[it.ex]) || it.rest || S.settings.rest; }
  function bwOn(it) { return !it.tm && L.bwCounted(S.exBw, it.ex, ex(it.ex)); }
  function unitReps(id) { return ex(id).tm ? t('sec') : t('reps_short'); }
  function unit() { return S.settings.unit === 'lb' ? 'lb' : 'kg'; }
  function uLabel() { return t(unit()); }
  function step() { return unit() === 'lb' ? S.settings.stepLb : S.settings.stepKg; }
  // Полная запись для истории: у упражнений с весом тела словами, «+10 кг к весу тела × 10»
  function fmtSetLong(s, it) {
    if (it && it.bw && !it.tm && s.w > 0) return t('bw_plus', L.fmtW(s.w, unit()), uLabel(), s.r);
    if (it && it.bw && !it.tm && s.w < 0) return t('bw_assist', L.fmtW(-s.w, unit()), uLabel(), s.r);
    return fmtSet(s, it);
  }
  function fmtSet(s, it) {
    if (it && it.tm) return s.w > 0 ? L.fmtW(s.w, unit()) + ' ' + uLabel() + ' · ' + s.r + ' ' + t('sec') : s.r + ' ' + t('sec');
    if (it && it.bw && s.w < 0) return '\u2212' + L.fmtW(-s.w, unit()) + '×' + s.r;
    if (it && it.bw && s.w > 0) return '+' + L.fmtW(s.w, unit()) + '×' + s.r;
    if (s.w > 0) return L.fmtW(s.w, unit()) + '×' + s.r;
    return s.r + ' ' + t('reps_short');
  }

  // ---------- построение элементов ----------
  var SVGNS = 'http://www.w3.org/2000/svg';
  function h(tag, a) {
    var el = document.createElement(tag);
    a = a || {};
    for (var k in a) {
      var v = a[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  function sv(tag, a) {
    var el = document.createElementNS(SVGNS, tag);
    for (var k in a || {}) el.setAttribute(k, a[k]);
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]);
    return el;
  }
  var ICONS = {
    today: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12', history: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v5l3 2',
    stats: 'M4 20V11M10 20V4M16 20v-7M2 20h20', more: 'M4 7h16M4 12h16M4 17h16',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.5 4.5L19 7', back: 'M15 5l-7 7 7 7',
    info: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 11v6M12 7.5v.5', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
    up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
    note: 'M5 4h14v16H5zM8 9h8M8 13h8', close: 'M6 6l12 12M18 6L6 18', chev: 'M9 5l7 7-7 7', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
    dots: 'M5 12h.01M12 12h.01M19 12h.01', plates: 'M3 12h18M6.5 6.5v11M10 8.5v7M14 8.5v7M17.5 6.5v11', save: 'M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14',
    load: 'M12 16V5M7.5 9L12 4.5 16.5 9M5 20h14', share: 'M12 15V4M8 8l4-4 4 4M5 12v8h14v-8',
    star: 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.5l6.3-.7z', skip: 'M5 5l10 7-10 7zM18 5v14'
  };
  function icon(n, cls) {
    var p = sv('path', { d: ICONS[n] });
    if (n === 'star') p.setAttribute('fill', 'currentColor');
    return sv('svg', { viewBox: '0 0 24 24', class: 'ic ' + (cls || ''), 'aria-hidden': 'true' }, p);
  }
  function $(id) { return document.getElementById(id); }

  // ---------- навигация ----------
  function cur() {
    if (ui.recovery) return { name: 'recovery', params: {} };
    if (!S.settings.welcomed) return { name: 'welcome', params: {} };
    return ui.stack.length ? ui.stack[ui.stack.length - 1] : { name: ui.tab, params: {} };
  }
  function go(name, params) {
    var e = { name: name, params: params || {}, pushed: false };
    try { history.pushState({ s: ui.stack.length + 1 }, ''); e.pushed = true; } catch (x) {}
    ui.stack.push(e); clearToast(); render();
  }
  function back() {
    if (!ui.stack.length) return;
    var e = ui.stack.pop();
    if (e.pushed) { ui.ignorePop++; try { history.back(); } catch (x) { ui.ignorePop--; } }
    clearToast(); render();
  }
  function replaceTop(name, params) { var e = ui.stack[ui.stack.length - 1]; if (e) { e.name = name; e.params = params || {}; } render(); }
  function setTab(n) { ui.tab = n; ui.stack = []; ui.search = ''; clearToast(); render(); }
  function clearToast() { ui.toast = null; clearTimeout(ui.toastT); }
  // Экраны с несохранёнными правками: и стрелка «Назад», и системная «Назад» сначала спрашивают
  function tplDirty() { var d = ui.draft; return !!(d && !d.preset && d.snap != null && JSON.stringify({ n: d.name, i: d.items }) !== d.snap); }
  function dirtyOf(e) {
    if (!e) return false;
    if (e.name === 'wedit') return !!(ui.wdraft && ui.wdraft.dirty);
    if (e.name === 'tpledit') return tplDirty();
    if (e.name === 'newex') return !!(ui.newEx && (ui.newEx.name || '').trim());
    if (e.name === 'bodyadd') return !!(ui.bdraft && ui.bdraft._touched && Object.keys(ui.bdraft._touched).length);
    return false;
  }
  function askLeave(e) { confirmBox(t('discard_q'), t('discard_text'), t('discard_ok'), function () { if (e.name === 'wedit') leaveWEdit(); else { if (e.name === 'newex') ui.newEx = null; back(); } }, true); }
  function guardedBack() { var e = ui.stack[ui.stack.length - 1]; if (dirtyOf(e)) askLeave(e); else back(); }
  window.addEventListener('popstate', function () {
    if (ui.ignorePop > 0) { ui.ignorePop--; return; }
    if (!ui.stack.length) return;
    var top = ui.stack[ui.stack.length - 1];
    if (dirtyOf(top)) { try { history.pushState({ s: ui.stack.length }, ''); } catch (x) {} askLeave(top); return; }
    ui.stack.pop(); render();
  });

  // ---------- общие кусочки ----------
  function btn(label, cls, fn, iconName) {
    return h('button', { class: 'btn ' + (cls || ''), onclick: fn }, iconName ? icon(iconName) : null, label ? h('span', null, label) : null);
  }
  function chips(opts, curV, onPick, cls) {
    return h('div', { class: 'chips ' + (cls || '') }, opts.map(function (o) {
      return h('button', { class: 'chip' + (String(o.v) === String(curV) ? ' on' : ''), 'aria-pressed': String(o.v) === String(curV), onclick: function () { onPick(o.v); } }, o.label);
    }));
  }
  function section(title, body) { return h('section', { class: 'sec' }, title ? h('h2', null, title) : null, body); }
  function row(title, sub, fn, right) {
    return h('button', { class: 'row', onclick: fn }, h('span', { class: 'rt' }, h('b', null, title), sub ? h('span', { class: 'sub' }, sub) : null), right || icon('chev', 'mute'));
  }
  function tile(v, label) { return h('div', { class: 'tile' }, h('div', { class: 'tv' }, v), h('div', { class: 'tl' }, label)); }
  function toast(text, action, ms) {
    ui.toast = { text: text, actions: action ? (Array.isArray(action) ? action : [action]) : [] };
    clearTimeout(ui.toastT);
    ui.toastT = setTimeout(function () { ui.toast = null; var e = $('toast'); if (e) e.remove(); }, ms || (action ? 5000 : 2500));
    render();
  }
  function modal(o) { ui.modal = o; render(); }
  function closeModal() { ui.modal = null; render(); }
  function confirmBox(title, text, okLabel, fn, danger) {
    modal({ title: title, text: text, buttons: [
      { label: t('cancel'), fn: closeModal },
      { label: okLabel, kind: danger ? 'danger' : 'primary', fn: function () { ui.modal = null; fn(); render(); } }] });
  }
  function ask(title, value, okLabel, fn) {
    modal({ title: title, input: true, value: value, buttons: [
      { label: t('cancel'), fn: closeModal },
      { label: okLabel, kind: 'primary', fn: function () { var v = (ui.modal.value || '').trim(); if (!v) { ui.modal.err = t('need_name'); render(); return; } ui.modal = null; fn(v); render(); } }] });
  }

  // ---------- таймер отдыха и звук ----------
  function unlockAudio() {
    try {
      if (!ui.audio) { var C = window.AudioContext || window.webkitAudioContext; if (C) ui.audio = new C(); }
      if (ui.audio && ui.audio.state === 'suspended') ui.audio.resume();
    } catch (e) {}
  }
  function beep() {
    try {
      if (S.settings.sound && ui.audio) {
        [0, 0.22, 0.44].forEach(function (d, i) {
          var o = ui.audio.createOscillator(), g = ui.audio.createGain(), t0 = ui.audio.currentTime + d;
          o.frequency.value = i === 2 ? 1175 : 880; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18); o.connect(g); g.connect(ui.audio.destination); o.start(t0); o.stop(t0 + 0.2);
        });
      }
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
  }
  function startRest(it, sec) {
    var r = sec || restFor(it); S.active.timer = { end: Date.now() + r * 1000, dur: r }; ui.firedEnd = null;
  }
  // «Ещё 30 с» после конца отдыха: новый отсчёт от сейчас
  function extendTimer(sec) { if (!S.active) return; S.active.timer = { end: Date.now() + sec * 1000, dur: sec }; ui.firedEnd = null; save(); render(); }
  function agoText(sec) { return sec < 60 ? t('ago_s', sec) : t('ago', mmss(sec)); }
  function adjustTimer(sec) {
    var tm = S.active && S.active.timer; if (!tm) return;
    tm.end += sec * 1000; tm.dur = Math.max(5, tm.dur + sec);
    if (tm.end <= Date.now()) tm.end = Date.now() + 1000;
    ui.firedEnd = null; save(); render();
  }
  function skipTimer() { if (S.active) { S.active.timer = null; save(); render(); } }
  function tick() {
    var a = S.active; if (!a) return;
    if (!a.past) {
      var el = $('elapsed'); if (el) el.textContent = hms(Date.now() - a.start);
      var e2 = $('elapsed2'); if (e2) e2.textContent = hms(Date.now() - a.start);
    }
    var tm = a.timer; if (!tm) return;
    var now = Date.now(), over = now >= tm.end;
    var d = $('tleft');
    if (!over) {
      var rem = Math.ceil((tm.end - now) / 1000);
      if (d) d.textContent = mmss(rem);
      var f = $('tfill'); if (f) f.style.width = Math.max(0, Math.min(100, (1 - rem / tm.dur) * 100)) + '%';
    } else {
      // отдых закончился: остаётся надпись «закончился N назад», пока не нажмёшь крестик или не запишешь подход
      if (d) d.textContent = agoText(Math.floor((now - tm.end) / 1000));
      if (ui.firedEnd !== tm.end) { ui.firedEnd = tm.end; if (now - tm.end < 4000) beep(); ui.pendRender = true; }
      // не перерисовываем экран, пока человек набирает число: иначе клавиатура закроется посреди набора
      var fa = document.activeElement;
      if (ui.pendRender && !(fa && (fa.tagName === 'INPUT' || fa.tagName === 'TEXTAREA'))) { ui.pendRender = false; render(); }
    }
    if (now - tm.end > 3600000) { a.timer = null; save(); render(); }
  }
  function wakeLock() {
    try {
      if (S.active && !ui.wl && navigator.wakeLock && document.visibilityState === 'visible') {
        navigator.wakeLock.request('screen').then(function (l) { ui.wl = l; l.addEventListener('release', function () { ui.wl = null; }); }).catch(function () {});
      }
    } catch (e) {}
  }

  function dock(scr) {
    var a = S.active; if (!a) return null;
    var tm = a.timer, onW = scr.name === 'workout';
    if (tm) {
      var now = Date.now(), over = now >= tm.end, rem = Math.ceil((tm.end - now) / 1000);
      var pct = over ? 100 : Math.max(0, Math.min(100, (1 - rem / tm.dur) * 100));
      return h('div', { class: 'dock timer' + (over ? ' fin' : ''), role: 'timer' },
        h('div', { class: 'tfill', id: 'tfill', style: 'width:' + pct + '%' }),
        h('button', { class: 'dleft', onclick: function () { if (!onW) go('workout'); } },
          h('span', { class: 'dl' }, over ? t('rest_over') : t('rest')), h('span', { class: 'big', id: 'tleft' }, over ? agoText(Math.floor((now - tm.end) / 1000)) : mmss(rem))),
        over ? h('button', { class: 'dbtn wide30', onclick: function () { extendTimer(30); } }, t('more30')) : null,
        over ? null : h('button', { class: 'dbtn', 'aria-label': '-15', onclick: function () { adjustTimer(-15); } }, '−15'),
        over ? null : h('button', { class: 'dbtn', 'aria-label': '+15', onclick: function () { adjustTimer(15); } }, '+15'),
        h('button', { class: 'dbtn', 'aria-label': over ? t('dismiss') : t('skip'), onclick: skipTimer }, icon(over ? 'close' : 'skip')));
    }
    if (onW) return null;
    return h('button', { class: 'dock back2', onclick: function () { go('workout'); } },
      h('span', { class: 'dl' }, t('workout_on')), h('span', { class: 'big', id: 'elapsed2' }, elapsedText(a)), icon('chev'));
  }

  // ---------- каркас ----------
  var TABS = [['today', 'tab_today'], ['history', 'tab_history'], ['stats', 'tab_stats'], ['more', 'tab_more']];
  function applyTheme() {
    var r = document.documentElement;
    var tgScheme = TGm.app && (TGm.app.colorScheme === 'dark' || TGm.app.colorScheme === 'light') ? TGm.app.colorScheme : null;
    if (S.settings.theme === 'auto' && !tgScheme) r.removeAttribute('data-theme'); else r.setAttribute('data-theme', S.settings.theme === 'auto' ? tgScheme : S.settings.theme);   // в Telegram «как в телефоне» = тема Telegram
    r.lang = lang();
    var m = document.querySelector('meta[name=theme-color]');
    var dark = S.settings.theme === 'dark' || (S.settings.theme === 'auto' && (tgScheme ? tgScheme === 'dark' : window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches));
    var col = dark ? '#0e1013' : '#f3f4f6';
    if (m) m.setAttribute('content', col);
    if (TGm.app && TGm.col !== col) {
      TGm.col = col;
      try { if (TGm.app.setHeaderColor) TGm.app.setHeaderColor(col); } catch (e) {}
      try { if (TGm.app.setBackgroundColor) TGm.app.setBackgroundColor(col); } catch (e) {}
    }
    document.title = t('app_name');
  }
  function render() {
    try { renderMain(); tgSync(); if (TGm.pending && !S.active && !ui.modal) setTimeout(tgAskPending, 0); }
    catch (err) {
      try { renderCrash(err); }
      catch (e2) { var a = document.getElementById('app'); if (a) a.textContent = 'Error: ' + String(err && err.message || err); }
    }
  }
  function renderMain() {
    var app = $('app'), scr = cur();
    var key = scr.name + (scr.params && (scr.params.id || scr.params.ex) || '');
    var old = app.querySelector('.scroll'), st = old && ui.scrollKey === key ? old.scrollTop : 0;
    ui.scrollKey = key; applyTheme();
    var def = SCREENS[scr.name](scr.params || {}), root = h('div', { class: 'shell' });
    var isTab = !ui.stack.length && S.settings.welcomed && !ui.recovery;
    if (!def.bare) {
      root.appendChild(h('header', { class: 'top' },
        isTab ? null : h('button', { class: 'icon', 'aria-label': t('back'), onclick: def.onBack || back }, icon('back')),
        h('h1', null, def.title),
        h('div', { class: 'tactions' }, def.actions || null)));
    }
    var sc = h('div', { class: 'scroll' }, def.body);
    root.appendChild(h('div', { class: 'wrap' }, sc));
    // плашка стоит в потоке, над нижними панелями: она сдвигает экран, но ничего не закрывает
    if (ui.toast) root.appendChild(h('div', { class: 'toast', id: 'toast', role: 'status' }, h('span', { class: 'ttext' }, ui.toast.text),
      ui.toast.actions.map(function (a) {
        return h('button', { class: 'tbtn' + (a.icon ? ' ic' : ''), 'aria-label': a.icon ? a.label : null, onclick: function () { ui.toast = null; a.fn(); } }, a.icon ? icon(a.icon) : a.label);
      })));
    if (def.footer) root.appendChild(h('div', { class: 'foot' }, def.footer));
    var dk = S.settings.welcomed && !ui.recovery ? dock(scr) : null; if (dk) root.appendChild(dk);
    if (isTab) {
      root.appendChild(h('nav', { class: 'tabs' }, TABS.map(function (tb) {
        return h('button', { class: 'tab' + (ui.tab === tb[0] ? ' on' : ''), 'aria-current': ui.tab === tb[0] ? 'page' : null, onclick: function () { setTab(tb[0]); } },
          h('span', { class: 'tic' }, icon(tb[0]), tb[0] === 'today' && S.active ? h('i', { class: 'dot' }) : null), h('span', null, t(tb[1])));
      })));
    }
    if (ui.modal) root.appendChild(modalEl());
    app.innerHTML = ''; app.appendChild(root);
    sc = app.querySelector('.scroll'); sc.scrollTop = st;
    // тень у липкой панели «Записать» только когда она правда залипла над содержимым
    function stuck() { var pa = sc.querySelector('.pacts'), pn = pa && pa.parentNode; if (!pa) return; var on = pn.getBoundingClientRect().bottom > sc.getBoundingClientRect().bottom + 1; pa.classList.toggle('stuck', on); }
    sc.addEventListener('scroll', stuck);
    if (ui.scrollTo) {
      // идентификатор не вставляем в селектор: в файле он может быть любым, в том числе с кавычкой
      var target = null, cards = app.querySelectorAll('.card.ex');
      for (var ci = 0; ci < cards.length; ci++) if (cards[ci].getAttribute('data-id') === ui.scrollTo) { target = cards[ci]; break; }
      ui.scrollTo = null;
      if (target) {
        var sr = sc.getBoundingClientRect(), tr = target.getBoundingClientRect(), top = sc.scrollTop + (tr.top - sr.top) - 8, pn = target.querySelector('.panel');
        // если упражнение целиком не помещается, важнее показать панель подхода: вес, повторы и «Записать»
        if (pn) { var pr = pn.getBoundingClientRect(); if (pr.bottom - tr.top + 16 > sc.clientHeight) top = sc.scrollTop + (pr.top - sr.top) - 8; }
        sc.scrollTop = Math.max(0, top);
      }
    }
    stuck();
    wakeLock();
  }
  // Если экран упал с ошибкой, показываем не белую страницу, а понятный выход
  function renderCrash(err) {
    ui.stack = []; ui.wdraft = null;
    var app = $('app'), bk = null; try { bk = readBackup(); } catch (e) {}
    var body = h('div', { class: 'pad welcome' },
      h('div', { class: 'logo warnlogo' }, icon('info')),
      h('h1', { class: 'wtitle' }, t('crash_title')), h('p', { class: 'lead' }, t('crash_text')),
      h('p', { class: 'mute small' }, String(err && err.message || err).slice(0, 120)),
      btn(t('go_home'), 'primary big', function () { ui.tab = 'today'; render(); }, 'chev'),
      bk ? btn(t('restore_backup'), 'wide', function () { askRestore(bk); }, 'undo') : null,
      btn(t('download_data'), 'wide', function () { try { saveFile(L.exportJSON(S, Date.now()), 'zal-data-' + ymd(Date.now()) + '.json', 'application/json'); } catch (e) {} }, 'save'));
    app.innerHTML = ''; app.appendChild(h('div', { class: 'shell' }, h('div', { class: 'scroll' }, body)));
    if (ui.modal) app.firstChild.appendChild(modalEl());
  }
  function modalEl() {
    var m = ui.modal, input = null;
    if (m.input) input = h('input', { class: 'minput', type: 'text', value: m.value || '', maxlength: '60', oninput: function (e) { m.value = e.target.value; } });
    var el = h('div', { class: 'overlay', onclick: function (e) { if (e.target === el) closeModal(); } },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h3', null, m.title), m.text ? h('p', null, m.text) : null, m.body || null, input, m.err ? h('p', { class: 'err', role: 'alert' }, m.err) : null,
        h('div', { class: 'mbtns' }, m.buttons.map(function (b) { return h('button', { class: 'btn ' + (b.kind || ''), onclick: b.fn }, b.label); }))));
    if (input && !m.err) setTimeout(function () { input.focus(); input.select(); }, 30);
    return el;
  }

  // ---------- вспомогательное по тренировкам ----------
  function lastWorkout() {
    var f = S.workouts.filter(function (w) { return w.end; });
    return f.length ? f.reduce(function (a, b) { return b.start > a.start ? b : a; }) : null;
  }
  function wTitle(w) { return w.name || t('workout'); }
  function wSummary(w) {
    return pl(w.items.length, 'pl_ex') + ' · ' + pl(L.workCount(w), 'pl_sets');
  }
  function allTemplates() {
    var out = S.templates.map(function (x) { return { id: x.id, name: x.name, items: x.items, custom: true }; });
    GD.presets.forEach(function (p) { out.push({ id: p.id, name: lang() === 'en' ? p.en : p.ru, items: p.items, custom: false }); });
    return out;
  }
  function tplSummary(tp) {
    var s = 0; tp.items.forEach(function (i) { s += i.sets; });
    return pl(tp.items.length, 'pl_ex') + ' · ' + pl(s, 'pl_sets');
  }
  function startWorkout(tpl, name, openPicker) {
    if (S.active) { toast(t('finish_first')); return; }
    var w = tpl ? L.workoutFromTemplate(tpl, name, Date.now(), exMeta) : L.newWorkout('', Date.now());
    S.active = w; ui.openId = null; save(); go('workout');
    if (!tpl && openPicker !== false) openPick();
  }
  function repeatLast() {
    var w = lastWorkout(); if (!w) return;
    startWorkout(L.templateFromWorkout(w, w.name), w.name);
  }
  function shouldRemindBackup() {
    if (!S.workouts.length) return false;
    if (S.finishedSinceExport >= 10) return true;
    if (!S.lastExport) return S.workouts.length >= 3;
    return Date.now() - S.lastExport > 14 * L.DAY;
  }

  // ---------- экран: Сегодня ----------
  function elapsedText(w) { return w.past ? dShort(w.start) : hms(Date.now() - w.start); }
  function tplRow(tp) { return row(tp.name, tplSummary(tp), function () { startWorkout(tp, tp.name); }, icon('plus', 'acc')); }
  // Свои шаблоны, затем готовые схемы: у каждой схемы заголовок, под ним её тренировки
  function templatesList() {
    var list = h('div', { class: 'list' });
    if (S.templates.length) {
      list.appendChild(h('div', { class: 'lh' }, t('my_tpls')));
      S.templates.forEach(function (x) { list.appendChild(tplRow({ id: x.id, name: x.name || t('new_tpl_name'), items: x.items })); });
    }
    GD.schemes.forEach(function (sc) {
      list.appendChild(h('div', { class: 'lh' }, lang() === 'en' ? sc.en : sc.ru));
      GD.presets.filter(function (p) { return p.scheme === sc.id; }).forEach(function (p) { list.appendChild(tplRow({ id: p.id, name: lang() === 'en' ? p.en : p.ru, items: p.items })); });
    });
    return list;
  }
  function parseDT(d, tm) {
    var a = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''), b = /^(\d\d):(\d\d)$/.exec(tm || '');
    if (!a || !b) return null;
    var dt = new Date(+a[1], +a[2] - 1, +a[3], +b[1], +b[2]);
    return dt.getMonth() === +a[2] - 1 && dt.getDate() === +a[3] ? dt.getTime() : null;
  }
  // Записать тренировку задним числом: выбираем день и время, дальше всё как в обычной тренировке, но без таймера отдыха
  function askPast() {
    if (S.active) { toast(t('finish_first')); return; }
    var dv = ymd(Date.now() - L.DAY), tv = '18:00', err = h('p', { class: 'mute err' }, ' ');
    var box = h('div', { class: 'stack' },
      h('label', { class: 'flabel' }, t('date'), h('input', { class: 'minput', type: 'date', value: dv, max: ymd(Date.now()), oninput: function (e) { dv = e.target.value; } })),
      h('label', { class: 'flabel' }, t('time'), h('input', { class: 'minput', type: 'time', value: tv, oninput: function (e) { tv = e.target.value; } })), err);
    modal({ title: t('past_title'), body: box, buttons: [{ label: t('cancel'), fn: closeModal },
      { label: t('start'), kind: 'primary', fn: function () {
        var ts = parseDT(dv, tv);
        if (ts == null || ts > Date.now()) { err.textContent = t('bad_date'); return; }
        ui.modal = null;
        var w = L.newWorkout('', ts); w.past = true; S.active = w; ui.openId = null; save(); go('workout'); openPick();
      } }] });
  }
  function scrToday() {
    var body = h('div', { class: 'pad' });
    if (S.active) {
      body.appendChild(h('div', { class: 'card hero' },
        h('div', { class: 'sub' }, t('workout_on')),
        h('div', { class: 'herot' }, h('span', { id: 'elapsed' }, elapsedText(S.active)), ' · ', pl(L.workCount(S.active), 'pl_sets')),
        btn(t('continue'), 'primary big', function () { go('workout'); }, 'chev')));
    } else {
      body.appendChild(btn(t('start_empty'), 'primary big', function () { startWorkout(null); }, 'plus'));
    }
    var lw = lastWorkout();
    if (ui.tgRestored) body.insertBefore(h('button', { class: 'card note', onclick: function () { ui.tgRestored = false; render(); } }, h('b', null, t('tg_restored')), h('span', { class: 'sub' }, t('tg_restored_hint'))), body.firstChild);
    if (lw && !S.active) body.appendChild(btn(t('repeat_last'), 'wide ghost', repeatLast, 'undo'));
    if (!S.active) body.appendChild(btn(t('past_workout'), 'wide ghost', askPast, 'history'));
    if (!S.workouts.length && !S.active) body.appendChild(h('div', { class: 'card note' }, h('b', null, t('first_title')), h('span', { class: 'sub' }, t('first_hint'))));
    var wk = L.countSince(S.workouts, L.weekStart(Date.now())), stk = L.weeksStreak(S.workouts, Date.now());
    if (S.workouts.length) body.appendChild(h('div', { class: 'tiles' }, tile(wk, t('this_week')), tile(stk, t('streak_weeks'))));
    if (ui.backupFailed) body.appendChild(h('button', { class: 'card warn', id: 'backupfail', onclick: doSendCopy }, h('b', null, t('backup_failed_auto')), h('span', { class: 'sub' }, t('send_copy') + ' →')));
    else if (L.memoryLevel(ui.memChars) === 'warn') body.appendChild(h('button', { class: 'card warn', onclick: doSendCopy }, h('b', null, t('mem_warn')), h('span', { class: 'sub' }, t('send_copy') + ' →')));
    else if (shouldRemindBackup()) body.appendChild(h('button', { class: 'card note', onclick: doSendCopy }, h('b', null, t('backup_title')), h('span', { class: 'sub' }, TGm.app ? t('tg_backup_text') : t('backup_text')), h('b', { class: 'acc' }, t('send_copy') + ' →')));
    body.appendChild(section(t('templates'), templatesList()));
    if (lw) {
      var vol = L.volume(lw);
      body.appendChild(section(t('last_workout'), h('div', { class: 'list' },
        row(dFull(lw.start) + ' · ' + wTitle(lw), wSummary(lw) + (vol > 0 ? ' · ' + num(L.toDisp(vol, unit())) + ' ' + uLabel() : ''), function () { go('histdetail', { id: lw.id }); }))));
    }
    return { title: t('app_name'), body: body };
  }

  // ---------- экран: Тренировка ----------
  function scrWorkout() {
    var w = S.active;
    if (!w) return { title: t('workout'), body: h('div', { class: 'pad' }, h('p', null, t('no_workout')), btn(t('back'), 'wide', back)) };
    var fi = L.focusIndex(w), openId = ui.openId;
    if (openId === null || (openId !== '' && !w.items.some(function (x) { return x.id === openId; }))) openId = fi >= 0 ? w.items[fi].id : '';
    var body = h('div', { class: 'pad' });
    L.groups(w).forEach(function (g) {
      var parent = body;
      if (g.idxs.length > 1) { parent = h('div', { class: 'ssgroup' }, h('div', { class: 'sslabel' }, icon('link'), t('superset'))); body.appendChild(parent); }
      g.idxs.forEach(function (i) { parent.appendChild(itemCard(w, i, openId)); });
    });
    if (!w.items.length) body.appendChild(h('p', { class: 'mute center' }, t('empty_workout')));
    body.appendChild(btn(t('add_ex'), 'wide', openPick, 'plus'));
    return { title: w.past ? h('span', null, t('past_for', dShort(w.start))) : h('span', { id: 'elapsed' }, hms(Date.now() - w.start)), body: body,
      actions: btn(t('finish'), 'primary small', finishPrompt) };
  }
  function openPick() {
    ui.pickSel = []; ui.search = ''; ui.fMuscle = ''; ui.fEquip = '';
    go('pick', { onDone: function (ids) {
      var last;
      ids.forEach(function (id) { var m = exMeta(id); last = L.addExercise(S.active, id, { tm: m.tm, bw: m.bw, plan: L.planFromHistory(S.workouts, S.active, id) }); });
      if (last) { ui.openId = last.id; ui.scrollTo = last.id; }
      save();
    } });
  }
  function itemCard(w, i, openId) {
    var it = w.items[i], open = it.id === openId, ds = L.workSets(it), prev = L.prevSets(S.workouts, w, it);
    var card = h('section', { class: 'card ex' + (open ? ' open' : ''), 'data-id': it.id });
    var sub = it.plan ? t('done_of', ds.length, it.plan) : (ds.length ? pl(ds.length, 'pl_sets') : t('no_sets'));
    card.appendChild(h('div', { class: 'exhead' },
      h('button', { class: 'exname', 'aria-expanded': String(open), onclick: function () { ui.openId = open ? '' : it.id; if (!open) ui.scrollTo = it.id; render(); } },
        h('span', { class: 'tt' }, exName(it.ex)), h('span', { class: 'sub' }, sub)),
      h('button', { class: 'icon', 'aria-label': t('about_ex'), onclick: function () { go('excard', { ex: it.ex }); } }, icon('info')),
      h('button', { class: 'icon', 'aria-label': t('menu'), onclick: function () { itemMenu(it.id); } }, icon('dots', 'dots'))));
    if (!open) return card;
    card.appendChild(h('div', { class: 'prevline' }, prev ? [h('b', null, t('last_time') + ': '), prev.map(function (s) { return fmtSet(s, it); }).join(' · ')] : t('first_time')));
    var prs = L.setPRs(S.workouts, w, it), editK = ui.edit && ui.edit.id === it.id ? ui.edit.k : -1;
    var curK = editK >= 0 ? editK : it.sets.findIndex(function (s) { return !s.done; });
    var grid = h('div', { class: 'sets' });
    it.sets.forEach(function (s, k) {
      if (!s.done || k === curK) return;
      var warm = s.ty === 'warmup';
      grid.appendChild(h('button', { class: 'setrow' + (warm ? ' warm' : ''), 'aria-label': t('set_n', k + 1) + (s.ty ? ' (' + t('ty_' + s.ty) + ')' : '') + ': ' + fmtSet(s, it), onclick: function () { ui.edit = { id: it.id, k: k }; render(); } },
        h('span', { class: 'sn' }, k + 1), h('span', { class: 'sv' }, fmtSet(s, it)),
        s.ty ? h('span', { class: 'tyt' }, t('tys_' + s.ty)) : null,
        prs[k] ? h('span', { class: 'pr', title: t('pr_' + prs[k]) }, icon('star')) : null));
    });
    if (grid.childNodes.length) card.appendChild(grid);
    if (curK >= 0) card.appendChild(setPanel(w, i, curK, editK >= 0));
    if (ui.notes[it.id] || it.note) card.appendChild(h('textarea', { class: 'note', rows: '2', maxlength: '2000', placeholder: t('note_ph'), oninput: function (e) { it.note = e.target.value; save(); } }, it.note || ''));
    return card;
  }
  // Меню упражнения: порядок, суперсет, заметка, убрать. Остаётся открытым после «Выше» и «Ниже», чтобы сдвинуть на несколько мест
  function itemMenu(id) {
    var w = S.active, i = w ? w.items.findIndex(function (x) { return x.id === id; }) : -1;
    if (i < 0) { closeModal(); return; }
    var it = w.items[i], n = w.items.length, linked = i > 0 && it.ss && w.items[i - 1].ss === it.ss;
    function mv(dir) { L.moveItem(w, i, dir); save(); ui.scrollTo = id; itemMenu(id); }
    var body = h('div', { class: 'stack' }, h('div', { class: 'sub' }, t('pos_of', i + 1, n)),
      i > 0 ? btn(t('move_up'), 'wide', function () { mv(-1); }, 'up') : null,
      i < n - 1 ? btn(t('move_down'), 'wide', function () { mv(1); }, 'down') : null,
      i > 0 ? btn(linked ? t('superset_off') : t('superset_prev'), 'wide', function () { if (linked) L.unlink(w, i); else L.linkPrev(w, i); save(); itemMenu(id); }, 'link') : null,
      !(it.note || ui.notes[it.id]) ? btn(t('note'), 'wide', function () { ui.notes[it.id] = true; ui.openId = it.id; closeModal(); }, 'note') : null,
      btn(t('remove_from'), 'wide danger', function () { removeItem(id); }, 'trash'));
    modal({ title: exName(it.ex), body: body, buttons: [{ label: t('close'), fn: closeModal }] });
  }
  // Убрать упражнение: без подходов сразу (с «Вернуть»), с подходами через вопрос
  function removeItem(id) {
    var w = S.active, idx = w.items.findIndex(function (x) { return x.id === id; }); if (idx < 0) { closeModal(); return; }
    var it = w.items[idx];
    function doIt() {
      w.items.splice(idx, 1); L.normalizeSS(w); save();
      toast(t('removed'), { label: t('bring_back'), fn: function () { if (S.active !== w) return; w.items.splice(Math.min(idx, w.items.length), 0, it); L.normalizeSS(w); save(); render(); } });
    }
    if (L.doneSets(it).length) confirmBox(t('remove_ex_q'), exName(it.ex), t('remove'), doIt, true);
    else { ui.modal = null; doIt(); }
  }

  function stepper(label, valStr, uText, onMinus, onPlus, onInput, mode, reg) {
    var inp = h('input', { type: 'text', inputmode: mode || 'decimal', value: valStr, 'aria-label': label, autocomplete: 'off', onfocus: function (e) { e.target.select(); }, oninput: onInput });
    if (reg) reg(inp);
    return h('div', { class: 'srow' }, h('div', { class: 'slabel' }, label),
      h('div', { class: 'stepper' },
        h('button', { class: 'sbtn', 'aria-label': t('minus'), onclick: onMinus }, icon('minus')),
        h('label', { class: 'val' }, inp, h('span', { class: 'u' }, uText)),
        h('button', { class: 'sbtn', 'aria-label': t('plus'), onclick: onPlus }, icon('plus'))));
  }
  // номер подхода среди своих: первый рабочий после разминки называется «Подход 1»
  function countBefore(it, k, warm) { var n = 0; for (var i = 0; i < k; i++) if ((it.sets[i].ty === 'warmup') === warm) n++; return n; }
  function maxRepsFor(it) { return it.tm ? 7200 : 999; }
  function setPanel(w, i, k, editing) {
    var it = w.items[i], s = it.sets[k], neg = bwOn(it), maxD = Math.floor(L.toDisp(L.MAXW, unit()));
    var p = panelVals(w, i, k), lt = L.lastTime(S.workouts, w, i, k), refs = {};
    var panel = h('div', { class: 'panel' + (editing ? ' editing' : '') });
    // То, что сейчас в полях, главнее того, что было при отрисовке: кнопки считают от набранного руками.
    // undefined значит «в поле не число или оно вне допустимого».
    function readW() {
      if (!refs.w) return p.w;
      var v = L.parseNum(refs.w.value, neg); if (v == null || Math.abs(v) > maxD) return undefined;
      return L.fromDisp(v, unit());
    }
    function readR() { var v = L.parseInt0(refs.r.value); return v == null || v > maxRepsFor(it) ? undefined : v; }
    function haveW() { var a = readW(); return a !== undefined ? a : (s.w != null ? s.w : p.w); }
    function haveR() { var b = readR(); return b !== undefined ? b : (s.r != null ? s.r : p.r); }
    function commit() { s.w = haveW(); s.r = haveR(); }
    function onType(kind) {
      return function (e) {
        var v = kind === 'w' ? readW() : readR();
        e.target.parentNode.classList.toggle('bad', v === undefined);
        if (v !== undefined) commit();
      };
    }
    function stepW(dir, amount) { var base = haveW(), r0 = haveR(); s.w = L.stepWeight(base, dir, amount, unit(), neg); s.r = r0; render(); }
    function stepR(dir) { var base = haveR(), w0 = haveW(), rs = it.tm ? 5 : 1; s.r = Math.min(Math.max(base + dir * rs, 1), maxRepsFor(it)); s.w = w0; render(); }
    function cycleType() { if (panel.querySelector('.val.bad')) { toast(t('bad_number')); return; } commit(); L.setType(it, k, L.nextType(s.ty)); save(); render(); }

    var ty = s.ty, tyKey = ty || 'normal', canPlates = ex(it.ex).e === 'barbell' && !it.bw && !it.tm;
    panel.appendChild(h('div', { class: 'phead' }, h('b', null, t('set_n', countBefore(it, k, ty === 'warmup') + 1) + (ty ? ' · ' + t('ty_' + ty) : '')), h('div', { class: 'ptools' },
      canPlates ? h('button', { class: 'icon', 'aria-label': t('plates'), onclick: function () { if (panel.querySelector('.val.bad')) { toast(t('bad_number')); return; } commit(); plateSheet(it, k, haveW(), haveW()); } }, icon('plates')) : null,
      h('button', { class: 'tybtn ' + tyKey, 'aria-label': t('ty_aria', t('ty_' + tyKey)), onclick: cycleType }, t('tys_' + tyKey)))));
    if (p.src === 'guess' && !editing) panel.appendChild(h('p', { class: 'mute hint' }, t('guess_hint')));
    var same = lt && Math.abs(lt.w - p.w) < 1e-6 && lt.r === p.r;
    if (!editing && lt) panel.appendChild(h('button', { class: 'btn ghost lastbtn' + (same ? ' dim' : ''), onclick: function () { s.w = lt.w; s.r = lt.r; render(); } },
      icon('undo'), h('span', null, t('as_last') + ' · ' + fmtSet(lt, it))));
    var showW = !(it.tm && it.bw), bk = neg ? L.latestBodyWeight(S.body) : null;
    if (showW) {
      var wl = neg ? t('extra_or_help') + (bk != null ? ' · ' + t('bw_body', L.fmtW(bk, unit()), uLabel()) : '') : it.bw ? t('extra_weight') : t('weight');
      panel.appendChild(stepper(wl, L.fmtW(p.w, unit()), uLabel(),
        function () { stepW(-1, step()); }, function () { stepW(1, step()); }, onType('w'), 'decimal', function (el) { refs.w = el; }));
      panel.appendChild(h('div', { class: 'qrow' }, [[-1, 10], [-1, 1], [1, 1], [1, 10]].map(function (q) {
        var lbl = (q[0] < 0 ? '−' : '+') + q[1];
        return h('button', { class: 'qbtn', 'aria-label': lbl + ' ' + uLabel(), onclick: function () { stepW(q[0], q[1]); } }, lbl);
      })));
    }
    panel.appendChild(stepper(it.tm ? t('seconds') : t('reps'), String(p.r), it.tm ? t('sec') : t('reps_short'),
      function () { stepR(-1); }, function () { stepR(1); }, onType('r'), 'numeric', function (el) { refs.r = el; }));
    var acts = h('div', { class: 'pacts' });
    if (editing) {
      acts.appendChild(h('button', { class: 'btn danger', onclick: function () {
        var snap = it.sets[k], idx = k;
        L.removeSet(it, k); ui.edit = null; save();
        toast(t('set_deleted'), { label: t('undo'), fn: function () { if (S.active !== w) return; it.sets.splice(Math.min(idx, it.sets.length), 0, snap); L.fixPending(it); save(); render(); } });
      } }, icon('trash'), h('span', null, t('delete'))));
      acts.appendChild(h('button', { class: 'btn primary', onclick: function () {
        if (panel.querySelector('.val.bad')) { toast(t('bad_number')); return; }
        if (neg && s.bwt > 0 && s.w + s.bwt <= 0) { toast(t('help_too_big')); return; }
        ui.edit = null; save(); render(); } }, icon('check'), h('span', null, t('save'))));
    } else {
      acts.appendChild(h('button', { class: 'btn primary ok', 'aria-label': t('log_set'), onclick: function () { logSet(i, k); } }, icon('check'), h('span', null, t('log_set'))));
    }
    panel.appendChild(acts);
    return panel;
  }

  // Шторка с блинами: на каждую сторону грифа. Своя пара «−/+», чтобы видеть, как меняется набор
  function plateSheet(it, k, wKg, panelKg) {
    var u = unit(), bar = u === 'lb' ? S.settings.barLb : S.settings.barKg, plates = u === 'lb' ? S.settings.platesLb : S.settings.platesKg;
    var total = L.snapDisp(L.toDisp(wKg, u), u), res = L.plateCalc(total, bar, plates), parts = [];
    var target = wKg;
    if (!res.below && !res.exact) target = L.fromDisp(res.near, u);
    parts.push(h('div', { class: 'stepper sm psteps' },
      h('button', { class: 'sbtn', 'aria-label': t('minus'), onclick: function () { plateSheet(it, k, L.stepWeight(wKg, -1, step(), u), panelKg); } }, icon('minus')),
      h('span', { class: 'val' }, L.fmtNum(total, 2) + ' ' + uLabel()),
      h('button', { class: 'sbtn', 'aria-label': t('plus'), onclick: function () { plateSheet(it, k, L.stepWeight(wKg, 1, step(), u), panelKg); } }, icon('plus'))));
    parts.push(h('div', { class: 'sub' }, t('plates_bar', bar, uLabel())));
    if (res.below) parts.push(h('div', { class: 'pbig' }, t('plates_below')));
    else {
      parts.push(h('div', { class: 'sub' }, t('plates_side') + ':'));
      parts.push(h('div', { class: 'pbig', id: 'platesout' }, res.per.length ? L.groupPlates(res.per).map(function (g) { return L.fmtNum(g.p, 2) + (g.n > 1 ? ' × ' + g.n : ''); }).join(' + ') : t('plates_bar_only')));
      if (res.per.length > L.MAX_PLATES_SIDE) parts.push(h('div', { class: 'card warn', id: 'platesmany' }, t('plates_many', L.MAX_PLATES_SIDE)));
      if (!res.exact) parts.push(h('div', { class: 'pnear' }, t('plates_near', L.fmtNum(res.near, 2) + ' ' + uLabel(), L.fmtNum(res.diff, 2) + ' ' + uLabel())));
    }
    var btns = [{ label: t('close'), fn: closeModal }];
    if (!res.below && Math.abs(target - panelKg) > 1e-6) btns.push({ label: t('set_it', L.fmtNum(L.snapDisp(L.toDisp(target, u), u), 2)), kind: 'primary', fn: function () { it.sets[k].w = target; ui.modal = null; save(); render(); } });
    modal({ title: t('plates'), body: h('div', { class: 'stack' }, parts), buttons: btns });
  }
  // Вес тела спрашиваем один раз: когда он нужен для нагрузки, а замеров ещё нет
  function askBodyWeight(next) {
    var lb = L.latestBodyWeight(S.body), v = lb != null ? L.round(L.toDisp(lb, unit()), 1) : (unit() === 'lb' ? 155 : 70);   // последний замер, если он есть
    function bump(d) { v = Math.min(500, Math.max(20, L.round(v + d, 1))); show(); }
    function show() {
      var big = h('div', { class: 'chips bwsteps' }, [-10, -5, 5, 10].map(function (d) {
        return h('button', { class: 'chip', 'aria-label': (d > 0 ? '+' : '\u2212') + Math.abs(d), onclick: function () { bump(d); } }, (d > 0 ? '+' : '\u2212') + Math.abs(d)); }));
      var body = h('div', { class: 'stack' }, h('p', null, t('ask_bw_text')),
        stepper(t('f_weight'), L.fmtNum(v, 1), uLabel(),
          function () { bump(-1); }, function () { bump(1); },
          function (e) { var x = L.parseNum(e.target.value); if (x != null && x >= 20 && x <= 500) v = x; }, 'decimal'), big);
      modal({ title: t('ask_bw'), body: body, buttons: [{ label: t('cancel'), fn: closeModal },
        { label: t('save'), kind: 'primary', fn: function () { ui.modal = null; S.body.push({ id: L.uid(), t: Date.now(), weight: L.round(L.fromDisp(v, unit()), 3) }); save(); next(); } }] });
    }
    show();
  }
  function logSet(i, k) {
    var panel = document.querySelector('.panel');
    if (panel && panel.querySelector('.val.bad')) { toast(t('bad_number')); return; }
    var w = S.active, it = w.items[i], s = it.sets[k];
    var p = panelVals(w, i, k);
    if (!(p.r > 0)) { toast(t('need_reps')); return; }
    var val = { w: it.tm && it.bw ? 0 : p.w, r: p.r };
    if (bwOn(it)) {
      var bk = L.latestBodyWeight(S.body);
      if (bk == null) { askBodyWeight(function () { logSet(i, k); }); return; }
      if (val.w + bk <= 0) { toast(t('help_too_big')); return; }
      val.bwt = bk;
    } else if (val.w < 0) val.w = 0;
    unlockAudio(); clearTimeout(ui.jumpT);
    var isWarm = s.ty === 'warmup';
    var tnow = w.past ? w.start + (L.setCount(w) + 1) * 90000 : Date.now();
    var prevTimer = w.timer;
    L.completeSet(w, i, k, val, tnow);
    if (!w.past) {
      if (isWarm) startRest(it, L.WARM_REST);                // после разминки короткий отдых
      else if (L.roundDone(w, i)) startRest(it);              // в суперсете отдых начинается после круга, а не после каждого упражнения
      else w.timer = null;                                    // середина круга: старый таймер не висит
    }
    var nx = L.nextAfter(w, i), nit = w.items[nx], nid = nit.id, jump = false;
    ui.edit = null;
    if (nid === it.id) { ui.openId = it.id; ui.scrollTo = it.id; }   // панель следующего подхода целиком на виду
    else if (it.ss && nit.ss === it.ss) { ui.openId = nid; ui.scrollTo = nid; }   // суперсет: сразу к паре, как и раньше
    else if (S.settings.autoNext) { jump = true; ui.openId = it.id; }              // следующее упражнение: мягко, через секунду
    else ui.openId = it.id;
    save();
    buzz(!w.past && !isWarm && L.setPRs(S.workouts, w, it)[k] ? 'ok' : 'light');   // рекорд: «успех», обычный подход: лёгкий щелчок
    function undo() { if (S.active !== w) return; L.undoSet(w, i, k); w.timer = prevTimer; clearTimeout(ui.jumpT); ui.openId = it.id; save(); render(); }
    if (jump) {
      ui.jumpT = setTimeout(function () {
        if (S.active !== w || ui.openId !== it.id) return;            // человек уже ушёл сам
        var a = document.activeElement; if (a && a.tagName === 'INPUT' && a.closest && a.closest('.panel')) return;   // набирает число: экран не двигаем
        ui.openId = nid; ui.scrollTo = nid; render();
      }, 1000);
      toast(t('next_up', exName(nit.ex)), [{ label: t('one_more'), fn: function () { clearTimeout(ui.jumpT); ui.openId = it.id; ui.scrollTo = it.id; render(); } },
        { label: t('undo'), icon: 'undo', fn: undo }]);
    } else toast(t('set_logged') + ' ' + fmtSet(val, it), { label: t('undo'), fn: undo });
  }
  function finishPrompt() {
    var w = S.active, n = L.workCount(w);
    if (!L.setCount(w)) {
      modal({ title: t('no_sets_title'), text: t('no_sets_text'), buttons: [
        { label: t('keep_going'), fn: closeModal },
        { label: t('discard'), kind: 'danger', fn: function () { S.active = null; ui.modal = null; save(); ui.stack = []; render(); } }] });
      return;
    }
    confirmBox(t('finish_q'), t('finish_text', pl(n, 'pl_sets')), t('finish'), doFinish, false);
  }
  function doFinish() {
    var w = S.active, f;
    if (w.past) f = L.finishWorkout(w, w.start + Math.min(180, Math.max(30, L.setCount(w) * 3)) * 60000);   // за прошлое число длительность прикидываем
    else f = L.finishWorkout(w, Date.now());
    if (!f) return;
    S.workouts.push(f); S.active = null; S.finishedSinceExport = (S.finishedSinceExport || 0) + 1; save(); tgDirty(true); buzz('ok');
    ui.tpl = null; clearToast(); clearTimeout(ui.jumpT);   // плашка «Отменить» относилась к идущей тренировке, теперь она не нужна
    replaceTop('histdetail', { id: f.id, fresh: true });
  }
  // «Вернуть» сразу после завершения: тренировка снова идёт, как будто не завершали
  function reopenFresh(f) {
    if (S.active) { toast(t('finish_first')); return; }
    S.workouts = S.workouts.filter(function (x) { return x.id !== f.id; });
    L.reopenWorkout(f); if (Date.now() - f.start > 12 * 3600000) f.past = true;
    S.active = f; S.finishedSinceExport = Math.max(0, (S.finishedSinceExport || 0) - 1); ui.openId = null; save();
    replaceTop('workout', {}); toast(t('reopened'));
  }

  // ---------- экран: выбор упражнения ----------
  function exName2(e) { return lang() === 'en' ? e.en : e.ru; }
  function usageCounts() {
    var c = {};
    S.workouts.forEach(function (w) { w.items.forEach(function (it) { c[it.ex] = (c[it.ex] || 0) + 1; }); });
    return c;
  }
  function recentIds() {
    var seen = {}, out = [];
    S.workouts.slice().sort(function (a, b) { return b.start - a.start; }).forEach(function (w) {
      w.items.forEach(function (it) { if (!seen[it.ex] && out.length < 8) { seen[it.ex] = 1; out.push(it.ex); } });
    });
    return out;
  }
  function frequentIds(skip) {
    var c = usageCounts(), sk = {}; skip.forEach(function (id) { sk[id] = 1; });
    return Object.keys(c).filter(function (id) { return !sk[id] && exMap[id] && !exMap[id].hidden && c[id] >= 2; })
      .sort(function (a, b) { return c[b] - c[a]; }).slice(0, 6);
  }
  var STARTER = ['bench_press', 'squat', 'deadlift', 'lat_pulldown', 'ohp', 'db_curl', 'leg_press', 'plank'];
  function exTags(e) { return (GD.muscleWords[e.m] || '') + ' ' + (GD.equipWords[e.e] || '') + ' ' + (GD.aliases[e.id] || ''); }
  // Запрос из одних знаков и пробелов («!!!», эмодзи) считается пустым
  function curQuery() { var q = ui.search.trim(); return L.normS(q) ? q : ''; }
  function exList() {
    var all = GD.exercises.concat(S.customEx.filter(function (e) { return !e.hidden; }));
    var res = all.filter(function (e) { return (!ui.fMuscle || e.m === ui.fMuscle) && (!ui.fEquip || e.e === ui.fEquip); });
    var q = curQuery();
    if (q) {
      var rec = {}; recentIds().forEach(function (id) { rec[id] = 1; });
      return L.searchEx(res, q, { tags: exTags, usage: usageCounts(), recent: rec });
    }
    res.sort(function (a, b) { return exName2(a).localeCompare(exName2(b), lang()); });
    return res;
  }
  function scrPick(p) {
    var multi = !!p.onDone, listBox = h('div', { class: 'list' });
    function exRow(e) {
      var on = ui.pickSel.indexOf(e.id) >= 0;
      return h('div', { class: 'row2' + (on ? ' sel' : '') },
        h('button', { class: 'rmain', onclick: function () {
          if (!multi) { go('excard', { ex: e.id }); return; }
          var ix = ui.pickSel.indexOf(e.id); if (ix >= 0) ui.pickSel.splice(ix, 1); else ui.pickSel.push(e.id);
          fill(); updFoot();
        } }, h('span', { class: 'rt' }, h('b', null, exName2(e)), h('span', { class: 'sub' }, t('m_' + e.m) + ' · ' + t('e_' + e.e))),
          multi ? h('span', { class: 'chk' + (on ? ' on' : '') }, on ? icon('check') : null) : icon('chev', 'mute')),
        multi ? h('button', { class: 'icon', 'aria-label': t('about_ex'), onclick: function () { go('excard', { ex: e.id }); } }, icon('info')) : null);
    }
    function group(title, ids) {
      var rows = ids.filter(function (id) { return exMap[id]; });
      if (!rows.length) return;
      listBox.appendChild(h('div', { class: 'lh' }, title)); rows.forEach(function (id) { listBox.appendChild(exRow(ex(id))); });
    }
    function fill() {
      listBox.innerHTML = '';
      var res = exList(), q = curQuery();
      if (!q && !ui.fMuscle && !ui.fEquip) {
        var rec = recentIds(), fr = frequentIds(rec);
        group(t('recent'), rec); group(t('frequent'), fr);
        if (!rec.length) group(t('starter'), STARTER);
        listBox.appendChild(h('div', { class: 'lh' }, t('all_ex')));
      }
      if (!res.length) {
        listBox.appendChild(h('p', { class: 'mute center pad' }, t('nothing_found')));
        if (q) listBox.appendChild(h('div', { class: 'pad' }, btn(t('create_named', q.slice(0, 40)), 'wide', function () {
          ui.newEx = { name: q.slice(0, 60), m: 'chest', e: 'dumbbell', bw: false, tm: false }; go('newex', { fromPick: multi }); }, 'plus')));
      }
      res.forEach(function (e) { listBox.appendChild(exRow(e)); });
    }
    var foot = h('div', { class: 'footrow' });
    function updFoot() {
      foot.innerHTML = '';
      foot.appendChild(btn(t('custom_short'), 'narrow', function () { ui.newEx = null; go('newex', { fromPick: multi }); }, 'plus'));
      if (multi) foot.appendChild(btn(p.forTpl ? t('create_tpl', ui.pickSel.length) : t('add_n', ui.pickSel.length), 'primary' + (ui.pickSel.length ? '' : ' dim'), function () {
        if (!ui.pickSel.length) { toast(t('pick_some')); return; }
        var ids = ui.pickSel.slice(); ui.pickSel = []; back(); p.onDone(ids); render();
      }, 'check'));
    }
    var mus = [{ v: '', label: t('all') }].concat(GD.muscles.map(function (m) { return { v: m, label: t('m_' + m) }; }));
    var eqs = [{ v: '', label: t('all') }].concat(GD.equipment.map(function (m) { return { v: m, label: t('e_' + m) }; }));
    var search = h('input', { class: 'search', type: 'search', placeholder: t('search_ph'), value: ui.search, 'aria-label': t('search_ph'), autocomplete: 'off', oninput: function (e) { ui.search = e.target.value; fill(); } });
    var mc = h('div', { class: 'chips scrollx' }), ec = h('div', { class: 'chips scrollx' });
    function chipRow(box, list, key) {
      box.innerHTML = '';
      list.forEach(function (o) {
        box.appendChild(h('button', { class: 'chip' + (ui[key] === o.v ? ' on' : ''), onclick: function () { ui[key] = o.v; chipRow(box, list, key); fill(); } }, o.label));
      });
    }
    chipRow(mc, mus, 'fMuscle'); chipRow(ec, eqs, 'fEquip'); fill(); updFoot();
    var body = h('div', null, h('div', { class: 'filters' }, search, mc, ec), listBox);
    return { title: multi ? t('choose_ex') : t('library'), body: body, footer: foot, actions: null };
  }

  // ---------- экран: своё упражнение ----------
  function exNameTaken(name, exceptId) {
    var n = L.normS(name);
    return GD.exercises.concat(S.customEx.filter(function (e) { return !e.hidden; })).some(function (e) { return e.id !== exceptId && (L.normS(e.ru) === n || L.normS(e.en) === n); });
  }
  function scrNewEx(p) {
    var d = ui.newEx = ui.newEx || { name: '', m: 'chest', e: 'dumbbell', bw: false, tm: false };
    var nameIn = h('input', { class: 'search', type: 'text', value: d.name, placeholder: t('ex_name_ph'), maxlength: '60', 'aria-label': t('ex_name'), oninput: function (e) { d.name = e.target.value; } });
    var body = h('div', { class: 'pad' },
      section(t('ex_name'), nameIn),
      section(t('muscle'), chips(GD.muscles.map(function (m) { return { v: m, label: t('m_' + m) }; }), d.m, function (v) { d.m = v; render(); })),
      section(t('equip'), chips(GD.equipment.map(function (m) { return { v: m, label: t('e_' + m) }; }), d.e, function (v) { d.e = v; render(); })),
      section(t('kind'), chips([{ v: 'wr', label: t('kind_wr') }, { v: 'bw', label: t('kind_bw') }, { v: 'tm', label: t('kind_tm') }], d.tm ? 'tm' : d.bw ? 'bw' : 'wr',
        function (v) { d.bw = v === 'bw' || v === 'tm' && d.bw; d.tm = v === 'tm'; if (v === 'tm') d.bw = true; if (v === 'wr') { d.bw = false; d.tm = false; } render(); })));
    var foot = btn(t('save'), 'primary big', function () {
      var n = (d.name || '').trim(); if (!n) { toast(t('need_name')); return; }
      if (exNameTaken(n)) { toast(t('dup_ex')); return; }
      var e = { id: 'c_' + L.uid(), ru: n, en: n, m: d.m, e: d.e, tipRu: '', tipEn: '', bw: d.bw, tm: d.tm, custom: true };
      S.customEx.push(e); buildEx(); save(); ui.newEx = null;
      if (p.fromPick) ui.pickSel.push(e.id);
      back();
    }, 'check');
    return { title: t('custom_ex'), body: body, footer: foot, onBack: guardedBack };
  }

  // ---------- графики ----------
  function niceTicks(mn, mx) {
    if (mn === mx) { mn -= 1; mx += 1; }
    var raw = (mx - mn) / 3, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p;
    var st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    var lo = Math.floor(mn / st + 1e-9) * st, hi = Math.ceil(mx / st - 1e-9) * st, ticks = [];
    for (var v = lo; v <= hi + st / 2; v += st) ticks.push(L.round(v, 4));
    return { ticks: ticks, st: st };
  }
  function chart(points) {
    var W = 360, H = 220, ml = 62, mr = 16, mt = 16, mb = 36;
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': t('chart') });
    if (!points.length) return h('p', { class: 'mute center pad' }, t('no_data'));
    points = points.slice(-30);
    var vs = points.map(function (q) { return q.v; });
    var nt = niceTicks(Math.min.apply(null, vs), Math.max.apply(null, vs)), tk = nt.ticks, mn = tk[0], mx = tk[tk.length - 1];
    var dec = nt.st % 1 === 0 ? 0 : (nt.st * 10) % 1 === 0 ? 1 : 2, n = points.length;
    function X(i) { return n === 1 ? ml + (W - ml - mr) / 2 : ml + i / (n - 1) * (W - ml - mr); }
    function Y(v) { return mt + (1 - (v - mn) / (mx - mn)) * (H - mt - mb); }
    tk.forEach(function (v) {
      svg.appendChild(sv('line', { x1: ml, x2: W - mr, y1: Y(v), y2: Y(v), class: 'gl' }));
      var tx = sv('text', { x: ml - 8, y: Y(v) + 5, class: 'tx', 'text-anchor': 'end' }); tx.textContent = dec ? L.fmtNum(v, dec) : num(v); svg.appendChild(tx);
    });
    if (n > 1) svg.appendChild(sv('polyline', { class: 'ln', fill: 'none', points: points.map(function (q, i) { return X(i) + ',' + Y(q.v); }).join(' ') }));
    points.forEach(function (q, i) { svg.appendChild(sv('circle', { cx: X(i), cy: Y(q.v), r: i === n - 1 ? 6 : 4, class: i === n - 1 ? 'pt last' : 'pt' })); });
    var a = sv('text', { x: n === 1 ? X(0) : ml, y: H - 8, class: 'tx', 'text-anchor': n === 1 ? 'middle' : 'start' }); a.textContent = dShort(points[0].t); svg.appendChild(a);
    if (n > 1) { var b = sv('text', { x: W - mr, y: H - 8, class: 'tx', 'text-anchor': 'end' }); b.textContent = dShort(points[n - 1].t); svg.appendChild(b); }
    return svg;
  }

  // ---------- экран: карточка упражнения ----------
  function scrExCard(p) {
    var e = ex(p.ex), sessions = L.sessionsOf(S.workouts, p.ex), rec = L.recordsFor(S.workouts, p.ex);
    var series = L.seriesFor(S.workouts, p.ex), u = unit(), mode = ui.chart;
    var isTm = !!e.tm;
    var body = h('div', { class: 'pad' });
    body.appendChild(h('div', { class: 'sub' }, lang() === 'en' ? e.ru : e.en));
    body.appendChild(h('div', { class: 'tags' }, h('span', { class: 'tag' }, t('m_' + e.m)), h('span', { class: 'tag' }, t('e_' + e.e)), e.custom ? h('span', { class: 'tag' }, t('own')) : null));
    var tip = lang() === 'en' ? e.tipEn : e.tipRu;
    if (tip) body.appendChild(h('div', { class: 'card tip' }, h('b', null, t('technique')), h('p', null, tip)));
    // отдых для этого упражнения: хранится у упражнения, главнее шаблона и общей настройки
    var restOpts = [0, 45, 60, 90, 120, 150, 180, 240].map(function (s) { return { v: s, label: s ? mmss(s) : t('rest_auto') }; });
    body.appendChild(section(t('rest_ex'), [chips(restOpts, own(S.exRest, p.ex) ? S.exRest[p.ex] : 0, function (v) { if (v) S.exRest[p.ex] = v; else delete S.exRest[p.ex]; save(); render(); }),
      h('p', { class: 'mute small' }, t('rest_hint'))]));
    if (e.bw && !e.tm) {
      var on = bwOn({ ex: p.ex, tm: false });
      body.appendChild(section(t('bw_count'), [chips([{ v: 'on', label: t('on') }, { v: 'off', label: t('off') }], on ? 'on' : 'off', function (v) { S.exBw[p.ex] = v === 'on'; save(); render(); }),
        h('p', { class: 'mute small' }, t('bw_count_hint'))]));
    }
    if (rec.n) {
      var tl = [];
      if (rec.maxW > 0) {
        tl.push(tile(L.fmtW(rec.maxW, u) + ' ' + uLabel() + ' × ' + rec.maxWr, t('rec_weight')));
        if (rec.e1 > 0) tl.push(tile(L.fmtW(rec.e1, u) + ' ' + uLabel(), t('rec_e1')));
      } else tl.push(tile(rec.maxR + (isTm ? ' ' + t('sec') : ''), t('rec_reps')));
      tl.push(tile(sessions.length, t('sessions')));
      body.appendChild(h('div', { class: 'tiles' }, tl));
      if (rec.maxW > 0) {
        var opts = [{ v: 'w', label: t('c_weight') }, { v: 'e1', label: t('c_e1') }, { v: 'vol', label: t('c_vol') }];
        var pts = series.map(function (q) { return { t: q.t, v: L.toDisp(mode === 'w' ? q.w : mode === 'e1' ? q.e1 : q.vol, u) }; });
        if (mode === 'e1') pts = pts.filter(function (q) { return q.v > 0; });
        body.appendChild(section(t('progress'), [chips(opts, mode, function (v) { ui.chart = v; render(); }), chart(pts)]));
      } else {
        body.appendChild(section(t('progress'), chart(series.map(function (q) { return { t: q.t, v: q.r }; }))));
      }
      body.appendChild(section(t('history'), h('div', { class: 'list' }, sessions.slice(0, 15).map(function (s) {
        return h('button', { class: 'row', onclick: function () { go('histdetail', { id: s.workout.id }); } },
          h('span', { class: 'rt' }, h('b', null, dFull(s.workout.start)), h('span', { class: 'sub' }, s.sets.map(function (x) { return fmtSetLong(x, { tm: isTm, bw: !!ex(p.ex).bw }); }).join(' · '))), icon('chev', 'mute'));
      }))));
    } else body.appendChild(h('p', { class: 'mute' }, t('never_done')));
    if (e.custom) {
      body.appendChild(btn(t('rename'), 'wide', function () {
        ask(t('rename'), e.ru, t('save'), function (v) {
          if (exNameTaken(v, e.id)) { toast(t('dup_ex')); return; }
          e.ru = v; e.en = v; buildEx(); save(); });
      }, 'note'));
      body.appendChild(btn(t('hide_ex'), 'wide danger', function () {
        confirmBox(t('hide_ex'), e.ru, t('hide'), function () { e.hidden = true; save(); buildEx(); back(); }, true); }, 'trash'));
    }
    return { title: lang() === 'en' ? e.en : e.ru, body: body };
  }

  // ---------- экран: история ----------
  function scrHistory() {
    var fin = S.workouts.filter(function (w) { return w.end; }).sort(function (a, b) { return b.start - a.start; });
    var body = h('div', { class: 'pad' });
    if (!fin.length) { body.appendChild(h('div', { class: 'empty' }, h('b', null, t('hist_empty')), h('p', { class: 'mute' }, t('hist_empty2')))); return { title: t('tab_history'), body: body }; }
    var cm = '', list = null;
    body.appendChild(h('p', { class: 'mute small' }, t('star_legend')));
    fin.forEach(function (w) {
      var m = dMonth(w.start);
      if (m !== cm) { cm = m; body.appendChild(h('h2', { class: 'mh' }, m)); list = h('div', { class: 'list' }); body.appendChild(list); }
      var pr = L.prsForWorkout(fin, w).length;
      list.appendChild(h('button', { class: 'row', onclick: function () { go('histdetail', { id: w.id }); } },
        h('span', { class: 'rt one' }, h('b', null, wTitle(w)),
          h('span', { class: 'sub' }, dFull(w.start) + ' · ' + pl(L.workCount(w), 'pl_sets'))),
        pr ? h('span', { class: 'pr', 'aria-label': pr + ' ' + t('records') }, icon('star'), pr) : null, icon('chev', 'mute')));
    });
    return { title: t('tab_history'), body: body };
  }
  function recText(r) { return r.w > 0 ? L.fmtW(r.w, unit()) + ' ' + uLabel() + ' × ' + r.r : r.r + ' ' + unitReps(r.ex); }
  function scrHistDetail(p) {
    var w = S.workouts.filter(function (x) { return x.id === p.id; })[0];
    if (!w) return { title: t('workout'), body: h('div', { class: 'pad' }, h('p', null, t('not_found'))) };
    var fin = S.workouts.filter(function (x) { return x.end; }), prs = L.prsForWorkout(fin, w);
    var body = h('div', { class: 'pad' });
    function saveTpl() {
      var dd = new Date(w.start), def = w.name || t('tpl_default_name', pad(dd.getDate()) + '.' + pad(dd.getMonth() + 1));
      ask(t('tpl_name'), def, t('save'), function (n) { S.templates.push(L.templateFromWorkout(w, n)); save(); toast(t('tpl_saved')); });
    }
    if (p.fresh) body.appendChild(h('div', { class: 'card hero' }, h('div', { class: 'herot' }, t('well_done')), h('div', { class: 'sub' }, t('saved_in_history')),
      btn(t('save_as_tpl'), 'wide', saveTpl, 'plus'), btn(t('reopen'), 'wide', function () { reopenFresh(w); }, 'undo')));
    if (w.name) body.appendChild(h('div', { class: 'sub' }, w.name));
    var vol = L.volume(w), tiles = [tile(hms(w.end - w.start), t('duration')), tile(L.workCount(w), t('sets'))];
    if (vol > 0) tiles.push(tile(num(L.toDisp(vol, unit())) + ' ' + uLabel(), t('volume')));
    body.appendChild(h('div', { class: 'tiles' }, tiles));
    if (prs.length) body.appendChild(section(t('records'), h('div', { class: 'list' }, prs.map(function (r) {
      return h('button', { class: 'row', onclick: function () { go('excard', { ex: r.ex }); } }, h('span', { class: 'rt' }, h('b', null, exName(r.ex)),
        h('span', { class: 'sub' }, t('pr_' + r.type) + ': ' + recText(r))), h('span', { class: 'pr' }, icon('star')));
    }))));
    L.groups(w).forEach(function (g) {
      var parent = body;
      if (g.idxs.length > 1) { parent = h('div', { class: 'ssgroup' }, h('div', { class: 'sslabel' }, icon('link'), t('superset'))); body.appendChild(parent); }
      g.idxs.forEach(function (i) {
        var it = w.items[i];
        parent.appendChild(h('section', { class: 'card' }, h('button', { class: 'exname plain', onclick: function () { go('excard', { ex: it.ex }); } }, h('span', { class: 'tt' }, exName(it.ex))),
          h('div', { class: 'setgrid' }, it.sets.map(function (s, k) { return h('span', { class: 'tag big' + (s.ty === 'warmup' ? ' warm' : '') }, (k + 1) + '. ' + fmtSetLong(s, it) + (s.ty ? ' · ' + t('tys_' + s.ty) : '')); })),
          it.note ? h('p', { class: 'sub' }, it.note) : null));
      });
    });
    body.appendChild(h('div', { class: 'stack' },
      btn(t('edit_workout'), 'wide', function () { openWEdit(w); }, 'note'),
      btn(t('repeat_this'), 'wide', function () { if (S.active) { toast(t('finish_first')); return; } var tp = L.templateFromWorkout(w, w.name); ui.stack = []; ui.tab = 'today'; startWorkout(tp, w.name); }, 'undo'),
      p.fresh ? null : btn(t('save_as_tpl'), 'wide', saveTpl, 'plus'),
      btn(t('delete_workout'), 'wide danger', function () {
        confirmBox(t('delete_workout'), t('delete_workout_q'), t('delete'), function () { makeBackup(); S.workouts = S.workouts.filter(function (x) { return x.id !== w.id; }); save(); back(); }, true); }, 'trash')));
    return { title: dFull(w.start), body: body, footer: p.fresh ? btn(t('done'), 'primary big', function () { ui.stack = []; ui.tab = 'today'; render(); }, 'check') : null };
  }

  // ---------- экран: правка завершённой тренировки ----------
  function hhmm(ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function openWEdit(w) {
    ui.wdraft = { id: w.id, w: L.clone(w), date: ymd(w.start), time: hhmm(w.start), dur: String(Math.max(1, Math.round((w.end - w.start) / 60000))), dirty: false };
    go('wedit');
  }
  function leaveWEdit() { ui.wdraft = null; back(); }
  function scrWEdit() {
    var d = ui.wdraft;
    if (!d) return { title: t('workout'), body: h('div', { class: 'pad' }, btn(t('back'), 'wide', back)) };
    var w = d.w, body = h('div', { class: 'pad' });
    function mark() { d.dirty = true; }
    function numField(val, kind, maxV, onOk) {
      return h('input', { class: 'cell', type: 'text', inputmode: kind === 'w' ? 'decimal' : 'numeric', value: val, autocomplete: 'off', onfocus: function (e) { e.target.select(); },
        oninput: function (e) {
          var v = kind === 'w' ? L.parseNum(e.target.value) : L.parseInt0(e.target.value);
          var okv = v != null && v <= maxV && (kind === 'w' || v >= 1);
          e.target.classList.toggle('bad', !okv); if (okv) { onOk(v); mark(); }
        } });
    }
    // Поле с крупными «−/+»: вес шагает как при записи подхода (шаг из настроек), повторы на 1 (секунды на 5)
    function stepCell(val, kind, maxV, onOk, unitText, label) {
      var inp = numField(val, kind, maxV, onOk), mx = Math.floor(L.toDisp(L.MAXW, unit()));
      function bump(dir) {
        var nv;
        if (kind === 'w') {
          var cur = L.parseNum(inp.value); if (cur == null || cur > mx) cur = 0;
          nv = L.toDisp(L.stepWeight(L.fromDisp(cur, unit()), dir, step(), unit()), unit()); nv = L.round(nv, 2);
          inp.value = L.fmtNum(nv, 2);
        } else {
          var c = L.parseInt0(inp.value); if (c == null) c = 0;
          nv = Math.min(maxV, Math.max(1, c + dir * (maxV > 999 ? 5 : 1))); inp.value = String(nv);
        }
        inp.classList.remove('bad'); onOk(nv); mark();
      }
      inp.setAttribute('aria-label', label);
      return [h('button', { class: 'sbtn', 'aria-label': t('minus') + ': ' + label, onclick: function () { bump(-1); } }, icon('minus')),
        h('label', { class: 'ewrap' + (unitText.length > 2 ? ' r' : '') }, inp, h('span', { class: 'eu' }, unitText)),
        h('button', { class: 'sbtn', 'aria-label': t('plus') + ': ' + label, onclick: function () { bump(1); } }, icon('plus'))];
    }
    body.appendChild(section(t('workout_name'), h('input', { class: 'search', type: 'text', maxlength: '60', value: w.name || '', placeholder: t('workout'), 'aria-label': t('workout_name'), oninput: function (e) { w.name = e.target.value; mark(); } })));
    body.appendChild(h('div', { class: 'card' },
      h('label', { class: 'flabel' }, t('date'), h('input', { class: 'minput', type: 'date', value: d.date, max: ymd(Date.now()), oninput: function (e) { d.date = e.target.value; mark(); } })),
      h('label', { class: 'flabel' }, t('time'), h('input', { class: 'minput', type: 'time', value: d.time, oninput: function (e) { d.time = e.target.value; mark(); } })),
      h('label', { class: 'flabel' }, t('duration_min'), numField(d.dur, 'r', 1440, function (v) { d.dur = String(v); }))));
    w.items.forEach(function (it, i) {
      var showW = !(it.tm && it.bw), card = h('section', { class: 'card' });
      card.appendChild(h('div', { class: 'exhead' }, h('span', { class: 'exname static' }, h('span', { class: 'tt' }, exName(it.ex))),
        h('button', { class: 'icon danger', 'aria-label': t('remove'), onclick: function () {
          confirmBox(t('remove_ex_q'), exName(it.ex), t('remove'), function () { w.items.splice(i, 1); L.normalizeSS(w); mark(); }, true); } }, icon('trash'))));
      it.sets.forEach(function (s, k) {
        var del = h('button', { class: 'icon danger', 'aria-label': t('delete'), onclick: function () {
          it.sets.splice(k, 1); mark(); if (!it.sets.length) w.items.splice(i, 1); L.normalizeSS(w); render(); } }, icon('trash'));
        var rep = stepCell(String(s.r), 'r', it.tm ? 7200 : 999, function (v) { s.r = v; }, it.tm ? t('sec') : t('reps_short'), (it.tm ? t('seconds') : t('reps')) + ' ' + (k + 1));
        if (showW) {
          card.appendChild(h('div', { class: 'erow' }, h('span', { class: 'sn' }, k + 1),
            stepCell(L.fmtW(s.w, unit()), 'w', Math.floor(L.toDisp(L.MAXW, unit())), function (v) { s.w = L.fromDisp(v, unit()); }, uLabel(), (it.bw ? t('extra_weight') : t('weight')) + ' ' + (k + 1))));
          card.appendChild(h('div', { class: 'erow' }, h('span', { class: 'en' }), rep, del));
        } else card.appendChild(h('div', { class: 'erow' }, h('span', { class: 'sn' }, k + 1), rep, del));
      });
      card.appendChild(btn(t('add_set'), 'wide', function () {
        var last = it.sets[it.sets.length - 1] || { w: startW(it), r: it.tm ? 30 : 10 };
        it.sets.push({ w: last.w, r: last.r, done: true, t: w.start }); mark(); render(); }, 'plus'));
      body.appendChild(card);
    });
    body.appendChild(btn(t('add_ex'), 'wide', function () {
      ui.pickSel = []; ui.search = ''; ui.fMuscle = ''; ui.fEquip = '';
      go('pick', { onDone: function (ids) {
        ids.forEach(function (id) {
          var m = exMeta(id), it = L.newItem(id, { tm: m.tm, bw: m.bw });
          it.sets = [{ w: startW(it), r: m.tm ? 30 : 10, done: true, t: w.start }]; w.items.push(it);
        }); mark();
      } });
    }, 'plus'));
    var foot = btn(t('save'), 'primary big', function () {
      if (document.querySelector('.cell.bad')) { toast(t('bad_number')); return; }
      var start = parseDT(d.date, d.time), dur = L.parseInt0(d.dur);
      if (start == null || start > Date.now() + 60000 || !dur || dur > 1440) { toast(t('bad_date')); return; }
      var items = w.items.filter(function (it) { return it.sets.length; });
      if (!items.length) { toast(t('need_set')); return; }
      makeBackup();
      w.items = items; L.normalizeSS(w); w.name = (w.name || '').trim(); w.start = start; w.end = start + dur * 60000;
      var ix = S.workouts.findIndex(function (x) { return x.id === d.id; });
      if (ix >= 0) S.workouts[ix] = w;
      ui.wdraft = null; save(); back(); toast(t('saved'));
    }, 'check');
    return { title: t('edit_workout'), body: body, footer: foot, onBack: guardedBack };
  }

  // ---------- экран: статистика ----------
  function scrStats() {
    var fin = S.workouts.filter(function (w) { return w.end; }), body = h('div', { class: 'pad' });
    if (!fin.length) { body.appendChild(h('div', { class: 'empty' }, h('b', null, t('stats_empty')), h('p', { class: 'mute' }, t('stats_empty2')))); body.appendChild(row(t('body'), null, function () { go('body'); })); return { title: t('tab_stats'), body: body }; }
    var ws = L.weekStart(Date.now()), d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0);
    var wkW = fin.filter(function (w) { return w.start >= ws; }), vol = 0; wkW.forEach(function (w) { vol += L.volume(w); });
    var tl = [tile(wkW.length, t('this_week')), tile(L.countSince(fin, d.getTime()), t('this_month'))];
    if (vol > 0) tl.push(tile(num(L.toDisp(vol, unit())) + ' ' + uLabel(), t('week_volume')));
    tl.push(tile(L.weeksStreak(fin, Date.now()), t('streak_weeks')));
    body.appendChild(h('div', { class: 'tiles' }, tl));
    var prs = L.allPRs(fin).slice(0, 6);
    body.appendChild(section(t('recent_prs'), prs.length ? h('div', { class: 'list' }, prs.map(function (r) {
      return h('button', { class: 'row', onclick: function () { go('excard', { ex: r.ex }); } }, h('span', { class: 'rt' }, h('b', null, exName(r.ex)),
        h('span', { class: 'sub' }, recText(r) + ' · ' + dShort(r.date))), h('span', { class: 'pr' }, icon('star')));
    })) : h('p', { class: 'mute' }, t('no_prs'))));
    var cnt = {}; fin.forEach(function (w) { var seen = {}; w.items.forEach(function (it) { if (!seen[it.ex]) { seen[it.ex] = 1; cnt[it.ex] = (cnt[it.ex] || 0) + 1; } }); });
    var ids = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; });
    body.appendChild(section(t('your_ex'), h('div', { class: 'list' }, ids.slice(0, 12).map(function (id) {
      return row(exName(id), pl(cnt[id], 'pl_times'), function () { go('excard', { ex: id }); });
    }))));
    body.appendChild(row(t('body'), null, function () { go('body'); }));
    return { title: t('tab_stats'), body: body };
  }

  // ---------- экран: Ещё ----------
  function scrMore() {
    var body = h('div', { class: 'pad' }, h('div', { class: 'list' },
      row(t('library'), pl(GD.exercises.length + S.customEx.filter(function (e) { return !e.hidden; }).length, 'pl_ex'), function () { ui.search = ''; ui.fMuscle = ''; ui.fEquip = ''; go('pick', {}); }),
      row(t('templates'), pl(S.templates.length + GD.presets.length, 'pl_tpl'), function () { go('tpls'); }),
      row(t('body'), S.body.length ? pl(S.body.length, 'pl_entries') : null, function () { go('body'); }),
      row(t('settings'), null, function () { go('settings'); }),
      row(t('data'), null, function () { go('data'); })));
    if (ui.installEvt) body.appendChild(btn(t('install'), 'wide', function () { ui.installEvt.prompt(); ui.installEvt = null; render(); }, 'plus'));
    body.appendChild(h('p', { class: 'mute small' }, t('about_text', VERSION)));
    return { title: t('tab_more'), body: body };
  }

  // ---------- экран: шаблоны ----------
  function mkDraft(d) { d.snap = JSON.stringify({ n: d.name, i: d.items }); return d; }
  // Новый шаблон за несколько касаний: сразу выбор упражнений с галочками, потом правка подходов и повторов (3 × 10 по умолчанию)
  function newTplFromPicker() {
    ui.pickSel = []; ui.search = ''; ui.fMuscle = ''; ui.fEquip = '';
    go('pick', { forTpl: true, onDone: function (ids) {
      var d = mkDraft({ id: L.uid(), name: '', items: [], isNew: true });
      ids.forEach(function (id) { d.items.push({ ex: id, sets: 3, reps: ex(id).tm ? 30 : 10, ss: null }); });
      ui.draft = d; go('tpledit', { id: 'new' });
    } });
  }
  function scrTpls() {
    var body = h('div', { class: 'pad' });
    body.appendChild(btn(t('new_tpl'), 'primary big', newTplFromPicker, 'plus'));
    if (S.templates.length) body.appendChild(section(t('my_tpls'), h('div', { class: 'list' }, S.templates.map(function (tp) {
      return row(tp.name, tplSummary(tp), function () { ui.draft = mkDraft(L.clone(tp)); go('tpledit', { id: tp.id }); }); }))));
    var list = h('div', { class: 'list' });
    GD.schemes.forEach(function (sc) {
      list.appendChild(h('div', { class: 'lh' }, lang() === 'en' ? sc.en : sc.ru));
      GD.presets.filter(function (p) { return p.scheme === sc.id; }).forEach(function (tp) {
        list.appendChild(row(lang() === 'en' ? tp.en : tp.ru, tplSummary(tp), function () { ui.draft = { id: tp.id, name: lang() === 'en' ? tp.en : tp.ru, items: L.clone(tp.items), preset: true }; go('tpledit', { id: tp.id }); }));
      });
    });
    body.appendChild(section(t('ready_tpls'), list));
    return { title: t('templates'), body: body };
  }
  function scrTplEdit() {
    var d = ui.draft;
    if (!d) return { title: t('templates'), body: h('div', { class: 'pad' }, btn(t('back'), 'wide', back)) };
    var ro = !!d.preset, body = h('div', { class: 'pad' });
    if (ro) body.appendChild(h('p', { class: 'mute' }, t('preset_note')));
    else body.appendChild(section(t('tpl_name'), h('input', { class: 'search', type: 'text', value: d.name, placeholder: t('tpl_name_ph'), maxlength: '60', 'aria-label': t('tpl_name'), oninput: function (e) { d.name = e.target.value; } })));
    d.items.forEach(function (it, i) {
      var linked = i > 0 && it.ss && d.items[i - 1].ss === it.ss;
      var card = h('section', { class: 'card' + (linked ? ' linked' : '') }, h('div', { class: 'exhead' }, h('span', { class: 'exname static' }, h('span', { class: 'tt' }, exName(it.ex)), h('span', { class: 'sub' }, exSub(it.ex))),
        ro ? null : h('button', { class: 'icon danger', 'aria-label': t('remove'), onclick: function () { d.items.splice(i, 1); fixTplSS(d); render(); } }, icon('trash'))));
      var e = ex(it.ex);
      card.appendChild(h('div', { class: 'two' },
        miniStep(t('sets'), it.sets, ro, function (v) { it.sets = Math.max(1, Math.min(20, v)); render(); }, 1),
        miniStep(e.tm ? t('seconds') : t('reps'), it.reps, ro, function (v) { it.reps = Math.max(1, Math.min(e.tm ? 3600 : 300, v)); render(); }, e.tm ? 5 : 1)));
      // пауза отдыха для этого упражнения в шаблоне; если не задана, берётся общая из настроек
      var rv = it.rest || S.settings.rest;
      card.appendChild(h('div', { class: 'two' }, miniStep(t('rest'), rv, ro, function (v) { it.rest = Math.max(15, Math.min(900, v)); render(); }, 15, mmss(rv))));
      if (!ro) card.appendChild(h('div', { class: 'tools' },
        i > 0 ? h('button', { class: 'icon' + (linked ? ' on' : ''), 'aria-label': t('superset'), onclick: function () { if (linked) it.ss = null; else { var p = d.items[i - 1]; if (!p.ss) p.ss = L.uid(); it.ss = p.ss; } fixTplSS(d); render(); } }, icon('link')) : null,
        i > 0 ? h('button', { class: 'icon', 'aria-label': t('move_up'), onclick: function () { var x = d.items[i]; d.items[i] = d.items[i - 1]; d.items[i - 1] = x; fixTplSS(d); render(); } }, icon('up')) : null,
        i < d.items.length - 1 ? h('button', { class: 'icon', 'aria-label': t('move_down'), onclick: function () { var x = d.items[i]; d.items[i] = d.items[i + 1]; d.items[i + 1] = x; fixTplSS(d); render(); } }, icon('down')) : null,
        linked ? h('span', { class: 'sub ssn' }, t('in_superset')) : null));
      body.appendChild(card);
    });
    if (!ro) body.appendChild(btn(t('add_ex'), 'wide', function () {
      ui.pickSel = []; ui.search = ''; ui.fMuscle = ''; ui.fEquip = '';
      go('pick', { onDone: function (ids) { ids.forEach(function (id) { d.items.push({ ex: id, sets: 3, reps: ex(id).tm ? 30 : 10, ss: null }); }); } });
    }, 'plus'));
    var foot = h('div', { class: 'footrow' });
    function toTpl() { return { id: d.id, name: d.name.trim() || t('new_tpl_name'), items: d.items }; }
    if (ro) {
      foot.appendChild(btn(t('copy_tpl'), '', function () { var c = { id: L.uid(), name: d.name, items: L.clone(d.items) }; S.templates.push(c); save(); ui.draft = mkDraft(L.clone(c)); replaceTop('tpledit', { id: c.id }); toast(t('tpl_saved')); }, 'plus'));
      foot.appendChild(btn(t('start'), 'primary', function () { var tp = toTpl(); ui.stack = []; ui.tab = 'today'; startWorkout(tp, tp.name); }, 'chev'));
    } else {
      if (!d.isNew) foot.appendChild(btn(t('delete'), 'danger', function () { confirmBox(t('delete_tpl_q'), d.name, t('delete'), function () { S.templates = S.templates.filter(function (x) { return x.id !== d.id; }); save(); back(); }, true); }, 'trash'));
      foot.appendChild(btn(t('save'), 'primary', function () {
        if (!d.items.length) { toast(t('tpl_need_ex')); return; }
        var tp = toTpl(), ix = S.templates.findIndex(function (x) { return x.id === tp.id; });
        if (ix >= 0) S.templates[ix] = tp; else S.templates.push(tp);
        save(); back();
      }, 'check'));
    }
    return { title: ro ? d.name : (d.isNew ? t('new_tpl') : t('edit_tpl')), body: body, footer: foot, onBack: guardedBack };
  }
  function fixTplSS(d) {
    var fake = { items: d.items }; L.normalizeSS(fake);
  }
  function miniStep(label, v, ro, set, st, text) {
    return h('div', { class: 'mini' }, h('div', { class: 'slabel' }, label), h('div', { class: 'stepper sm' },
      ro ? null : h('button', { class: 'sbtn', 'aria-label': t('minus'), onclick: function () { set(v - st); } }, icon('minus')),
      h('span', { class: 'val' }, text != null ? text : v),
      ro ? null : h('button', { class: 'sbtn', 'aria-label': t('plus'), onclick: function () { set(v + st); } }, icon('plus'))));
  }

  // ---------- экран: замеры ----------
  var BODY_F = ['weight', 'chest', 'waist', 'biceps', 'thigh'];
  function bodyDisp(f, v) { if (v == null) return null; if (f === 'weight') return L.round(L.toDisp(v, unit()), 1); return unit() === 'lb' ? L.round(v / 2.54, 1) : v; }
  function bodyStore(f, v) { if (f === 'weight') return L.fromDisp(v, unit()); return unit() === 'lb' ? v * 2.54 : v; }
  function bodyU(f) { return f === 'weight' ? uLabel() : (unit() === 'lb' ? t('inch') : t('cm')); }
  function scrBody() {
    var es = S.body.slice().sort(function (a, b) { return b.t - a.t; }), body = h('div', { class: 'pad' });
    body.appendChild(btn(t('add_measure'), 'primary big', function () {
      // значения прошлого замера показаны как подсказка, но сохраняется только то, что тронул сам человек
      var last = es[0] || {}, dr = { _touched: {} };
      BODY_F.forEach(function (f) { dr[f] = bodyDisp(f, last[f]); });
      ui.bdraft = dr; go('bodyadd');
    }, 'plus'));
    var pts = S.body.filter(function (e) { return e.weight != null; }).sort(function (a, b) { return a.t - b.t; }).map(function (e) { return { t: e.t, v: bodyDisp('weight', e.weight) }; });
    if (pts.length) body.appendChild(section(t('f_weight') + ', ' + uLabel(), chart(pts, function (v) { return L.fmtNum(v, 1); })));
    if (!es.length) body.appendChild(h('p', { class: 'mute center' }, t('body_empty')));
    else body.appendChild(section(t('history'), h('div', { class: 'list' }, es.map(function (e) {
      var parts = BODY_F.filter(function (f) { return e[f] != null; }).map(function (f) { return t('f_' + f) + ' ' + L.fmtNum(bodyDisp(f, e[f]), 1) + ' ' + bodyU(f); });
      return h('div', { class: 'row2' }, h('div', { class: 'rmain static' }, h('span', { class: 'rt' }, h('b', null, dFull(e.t)), h('span', { class: 'sub' }, parts.join(' · ')))),
        h('button', { class: 'icon danger', 'aria-label': t('delete'), onclick: function () { confirmBox(t('delete_measure_q'), dFull(e.t), t('delete'), function () { S.body = S.body.filter(function (x) { return x !== e; }); save(); }, true); } }, icon('trash')));
    }))));
    return { title: t('body'), body: body };
  }
  function scrBodyAdd() {
    var dr = ui.bdraft, body = h('div', { class: 'pad' });
    var defs = { weight: unit() === 'lb' ? 155 : 70, chest: unit() === 'lb' ? 40 : 100, waist: unit() === 'lb' ? 32 : 80, biceps: unit() === 'lb' ? 14 : 35, thigh: unit() === 'lb' ? 22 : 55 };
    BODY_F.forEach(function (f) {
      var st = f === 'weight' ? 0.1 : 0.5;
      function bump(dir) { var c = dr[f] == null ? defs[f] : dr[f]; dr[f] = Math.max(0, L.round(c + dir * st, 1)); dr._touched[f] = true; render(); }
      body.appendChild(h('div', { class: 'card' }, stepper(t('f_' + f), dr[f] == null ? '—' : L.fmtNum(dr[f], 1), bodyU(f), function () { bump(-1); }, function () { bump(1); },
        function (e) { var v = parseFloat(String(e.target.value).replace(',', '.')); dr[f] = isFinite(v) && v > 0 ? v : null; dr._touched[f] = true; })));
    });
    body.appendChild(h('p', { class: 'mute small' }, t('measure_hint')));
    var foot = btn(t('save'), 'primary big', function () {
      var e = { id: L.uid(), t: Date.now() };
      BODY_F.forEach(function (f) { if (dr._touched[f] && dr[f] != null && dr[f] > 0) e[f] = L.round(bodyStore(f, dr[f]), 3); });
      if (Object.keys(e).length <= 2) { toast(t('need_value')); return; }
      S.body.push(e); save(); back();
    }, 'check');
    return { title: t('add_measure'), body: body, footer: foot, onBack: guardedBack };
  }

  // ---------- экран: настройки ----------
  // Блины, которые есть в зале: каждый номинал включается и выключается отдельно
  function plateToggles() {
    var u = unit(), key = u === 'lb' ? 'platesLb' : 'platesKg', cur = S.settings[key];
    return h('div', { class: 'chips' }, L.PLATES[u].map(function (pv) {
      var on = cur.indexOf(pv) >= 0;
      return h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: function () {
        var nxt = on ? cur.filter(function (x) { return x !== pv; }) : L.PLATES[u].filter(function (x) { return x === pv || cur.indexOf(x) >= 0; });
        if (!nxt.length) return;   // хотя бы один номинал должен остаться
        S.settings[key] = nxt; save(); render(); } }, String(pv));
    }));
  }
  function scrSettings() {
    var st = S.settings;
    function set(k, v) { st[k] = v; save(); render(); }
    var steps = unit() === 'lb' ? [2.5, 5, 10] : [1, 1.25, 2.5, 5];
    var body = h('div', { class: 'pad' },
      section(t('language'), chips([{ v: 'ru', label: 'Русский' }, { v: 'en', label: 'English' }], st.lang, function (v) { set('lang', v); })),
      section(t('theme'), chips([{ v: 'auto', label: t('theme_auto') }, { v: 'dark', label: t('theme_dark') }, { v: 'light', label: t('theme_light') }], st.theme, function (v) { set('theme', v); })),
      section(t('units'), chips([{ v: 'kg', label: t('unit_kg') }, { v: 'lb', label: t('unit_lb') }], st.unit, function (v) { set('unit', v); })),
      section(t('rest_default'), chips([30, 45, 60, 90, 120, 150, 180, 240].map(function (s) { return { v: s, label: mmss(s) }; }), st.rest, function (v) { set('rest', v); })),
      section(t('weight_step') + ', ' + uLabel(), chips(steps.map(function (s) { return { v: s, label: String(s) }; }), step(), function (v) { st[unit() === 'lb' ? 'stepLb' : 'stepKg'] = v; save(); render(); })),
      section(t('sound'), [chips([{ v: 'on', label: t('on') }, { v: 'off', label: t('off') }], st.sound ? 'on' : 'off', function (v) { set('sound', v === 'on'); }), h('p', { class: 'mute small' }, t('rest_note'))]),
      section(t('auto_next'), chips([{ v: 'on', label: t('on') }, { v: 'off', label: t('off') }], st.autoNext ? 'on' : 'off', function (v) { set('autoNext', v === 'on'); })),
      section(t('set_bar') + ', ' + uLabel(), chips(L.BARS[unit()].map(function (b) { return { v: b, label: String(b) }; }), unit() === 'lb' ? st.barLb : st.barKg, function (v) { st[unit() === 'lb' ? 'barLb' : 'barKg'] = v; save(); render(); })),
      section(t('set_plates') + ', ' + uLabel(), plateToggles()));
    return { title: t('settings'), body: body };
  }

  // ---------- экран: данные ----------
  function ymd(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  // Отдать файл: на телефоне через «Поделиться», на компьютере скачиванием
  function saveFile(text, name, mime, done, mode) {
    done = done || function () {};
    if (TGm.app) { textCopy(text, name, done); return; }   // в Telegram скачивание файла из страницы не работает (не проверено на iPhone): даём текст, который можно скопировать
    var file = null;
    try { file = new File([text], name, { type: mime }); } catch (e) {}
    var coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
    var tryShare = mode === 'share' || (mode == null && coarse);   // 'download' - всегда обычное скачивание
    if (tryShare && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).then(done).catch(function (e) {
        if (e && e.name === 'AbortError') return;   // закрыл меню: копию не отметили
        saveFile(text, name, mime, done, 'download');
      });
      return;
    }
    var url = URL.createObjectURL(new Blob([text], { type: mime }));
    var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000); done();
  }
  // Копия текстом: показываем её в окне и даём кнопку «Скопировать»
  function textCopy(text, name, done) {
    var ta = h('textarea', { class: 'note', readonly: true, rows: '6', 'aria-label': name, onfocus: function (e) { e.target.select(); } });
    ta.value = text;
    modal({ title: t('tg_text_title'), text: t('tg_text_hint'), body: ta, buttons: [
      { label: t('close'), fn: closeModal },
      { label: t('tg_copy_btn'), kind: 'primary', fn: function () {
        function ok() { ui.modal = null; render(); done(); }
        function manual() { try { ta.focus(); ta.select(); if (document.execCommand && document.execCommand('copy')) { ok(); return; } } catch (e) {} toast(t('tg_copy_manual'), null, 6000); }
        try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(ok, manual); return; } } catch (e) {}
        manual(); } }] });
  }
  function pasteImport() {
    var ta = h('textarea', { class: 'note', rows: '6', placeholder: t('tg_paste_ph') });
    modal({ title: t('tg_paste_title'), text: t('tg_paste_hint'), body: ta, buttons: [
      { label: t('cancel'), fn: closeModal },
      { label: t('import'), kind: 'primary', fn: function () { var v = ta.value; ui.modal = null; importFromText(v, false); } }] });
  }
  function markBackup(msg) { S.lastExport = Date.now(); S.finishedSinceExport = 0; save(); toast(msg); }
  function doExport() {
    saveFile(L.exportJSON(S, Date.now()), 'zal-backup-' + ymd(Date.now()) + '.json', 'application/json', function () { markBackup(t('exported')); }, 'download');
  }
  // «Отправить копию себе»: меню телефона «Поделиться» (Telegram, Файлы, почта), без него обычное скачивание
  function doSendCopy() {
    saveFile(L.exportJSON(S, Date.now()), 'zal-' + ymd(Date.now()) + '.json', 'application/json', function () { markBackup(t('copy_sent')); }, 'share');
  }
  // Для русского Excel: метка порядка байтов, разделитель «;» и числа с запятой; для английского запятая
  function doExportCsv() {
    var sep = lang() === 'ru' ? ';' : ',';
    saveFile('\ufeff' + L.exportCSV(S, exName, sep), 'zal-sets-' + ymd(Date.now()) + '.csv', 'text/csv', function () { toast(t('exported_csv')); }, 'download');
  }
  function applyState(st) {
    ui.recovery = null; S = st; S.settings.welcomed = true; buildEx();
    ui.stack = []; ui.tab = 'today'; ui.openId = null; ui.edit = null; ui.wdraft = null; ui.modal = null; save(true);
    if (S.active) ui.stack = [{ name: 'workout', params: {}, pushed: false }];
  }
  function doImport(file) {
    if (file.size > 30 * 1048576) { toast(t('import_bad')); return; }
    var r = new FileReader();
    r.onload = function () { importFromText(String(r.result)); };
    r.onerror = function () { toast(t('import_bad')); };
    r.readAsText(file);
  }
  function importFromText(txt, askIfEmpty) {
    {
      var st;
      try { st = L.importJSON(txt); } catch (e) { toast(t('import_bad')); return; }
      // в пустое приложение вставляем без вопроса «всё будет заменено»: заменять нечего (только вставка текстом)
      var emptyNow = askIfEmpty === false && !L.hasRealData(S) && !ui.recovery;
      function go2() {
        makeBackup();
        // сначала проверяем, что файл поместится в память браузера: иначе данные «загрузились» бы до перезагрузки и пропали
        var snapshot = lsGet(KEY);
        try { localStorage.setItem(KEY, JSON.stringify(st)); }
        catch (e) { if (snapshot != null) lsSet(KEY, snapshot); toast(t('import_nospace'), null, 6000); return; }
        applyState(st); toast(t('imported'));
      }
      if (emptyNow) go2(); else confirmBox(t('import_q'), t('import_text', st.workouts.length), t('replace'), go2, true);
    }
  }
  // Вернуть из резервной копии; текущее состояние при этом само становится резервным (можно вернуть обратно)
  function askRestore(bk) {
    confirmBox(t('restore_q'), t('restore_text', bk.t ? dFull(bk.t) : '', bk.st.workouts.length), t('restore_backup'), function () {
      var cur = ui.recovery ? null : lsGet(KEY);
      applyState(bk.st);
      if (cur) { lsSet(BKEY, cur); lsSet(BTKEY, String(Date.now())); }
      toast(t('restored'));
    }, true);
  }
  function importInput() {
    return h('input', { type: 'file', accept: '.json,application/json', class: 'hidden', id: 'imp', onchange: function (e) { var f = e.target.files[0]; if (f) doImport(f); e.target.value = ''; } });
  }
  function scrData() {
    var body = h('div', { class: 'pad' }), bk = readBackup();
    body.appendChild(h('div', { class: 'card note' }, h('b', null, t('where_data')), h('p', null, TGm.app ? t('tg_where_text') : t('where_data_text'))));
    var tgs = tgStatusNode(); if (tgs) tgs.forEach(function (n) { body.appendChild(n); });
    body.appendChild(h('div', { class: 'tiles' }, tile(S.workouts.length, t('workouts_n')), tile(S.lastExport ? dShort(S.lastExport) : '—', t('last_backup'))));
    body.appendChild(btn(t('send_copy'), 'primary big', doSendCopy, 'share'));
    body.appendChild(h('p', { class: 'mute small' }, t('send_copy_hint')));
    body.appendChild(btn(t('export'), 'wide', doExport, 'save'));
    body.appendChild(btn(t('export_csv'), 'wide', doExportCsv, 'save'));
    body.appendChild(h('p', { class: 'mute small' }, t('csv_note')));
    var fi = importInput();
    body.appendChild(fi);
    body.appendChild(btn(t('import'), 'wide', function () { fi.click(); }, 'load'));
    if (TGm.app) body.appendChild(btn(t('tg_paste_btn'), 'wide', pasteImport, 'load'));
    if (bk) body.appendChild(h('button', { class: 'btn wide', onclick: function () { askRestore(bk); } }, icon('undo'), h('span', { class: 'lbl' }, t('restore_backup')), bk.t ? h('span', { class: 'nowrap' }, dShort(bk.t)) : null));
    else body.appendChild(h('p', { class: 'mute small' }, t('no_backup')));
    if (!TGm.app) body.appendChild(h('p', { class: 'mute small' }, ui.persisted === true ? t('persist_yes') : ui.persisted === false ? t('persist_no') : t('persist_unknown')));
    var mem = usedMB();
    body.appendChild(h('p', { class: L.memoryLevel(ui.memChars) === 'warn' ? 'card warn' : 'mute small' }, L.memoryLevel(ui.memChars) === 'warn' ? t('mem_warn') + ' (' + L.round(mem, 1) + ' МБ)' : mem < 1 ? t('storage_kb', Math.max(1, Math.round(mem * 1024))) : t('storage_used', L.round(mem, 1))));
    if (!storageOk) body.appendChild(h('div', { class: 'card warn' }, t('storage_bad')));
    function doErase() {
      makeBackup();
      var lang0 = S.settings.lang, st = L.defaultState(lang0);
      if (!TGm.app) { applyState(st); toast(t('erased')); return; }
      // в Telegram стираем и копии там: иначе история вернулась бы сама при следующем открытии
      tgWipe(function (okWipe) { applyState(st); toast(okWipe ? t('erased_tg') : t('erased_tg_fail'), null, okWipe ? 3500 : 9000); });
    }
    body.appendChild(btn(t('erase'), 'wide danger', function () {
      if (!TGm.app) { confirmBox(t('erase_q'), t('erase_text'), t('erase'), doErase, true); return; }
      modal({ title: t('erase_q'), text: t('erase_text_tg'), buttons: [
        { label: t('cancel'), fn: closeModal },
        { label: t('tg_save_first'), fn: function () { ui.modal = null; saveFile(L.exportJSON(S, Date.now()), 'zal-' + ymd(Date.now()) + '.json', 'application/json', function () { markBackup(t('copy_sent')); }, 'share'); } },
        { label: t('erase_all'), kind: 'danger', fn: function () { ui.modal = null; doErase(); render(); } }] });
    }, 'trash'));
    return { title: t('data'), body: body };
  }
  // Данные не открылись: понятный выбор вместо белого экрана
  function scrRecovery() {
    var bk = readBackup();
    var body = h('div', { class: 'pad welcome' },
      h('div', { class: 'logo warnlogo' }, icon('info')),
      h('h1', { class: 'wtitle' }, t('rec_title')), h('p', { class: 'lead' }, t('rec_text')));
    if (bk) {
      body.appendChild(h('p', { class: 'mute' }, t('backup_from', bk.t ? dFull(bk.t) : '', bk.st.workouts.length)));
      body.appendChild(btn(t('restore_backup'), 'primary big', function () { askRestore(bk); }, 'undo'));
    } else body.appendChild(h('p', { class: 'mute' }, t('no_backup')));
    var fi = importInput();
    body.appendChild(fi);
    body.appendChild(btn(t('import'), 'wide', function () { fi.click(); }, 'load'));
    body.appendChild(btn(t('download_broken'), 'wide', function () { saveFile(lsGet(BROKEN) || '', 'zal-broken-' + ymd(Date.now()) + '.json', 'application/json'); }, 'save'));
    body.appendChild(btn(t('start_clean'), 'wide danger', function () {
      confirmBox(t('start_clean_q'), t('start_clean_text'), t('start_clean'), function () { applyState(L.defaultState(defLang())); }, true); }, 'trash'));
    return { bare: true, body: body };
  }

  // ---------- экран: первый запуск ----------
  function scrWelcome() {
    var st = S.settings;
    var body = h('div', { class: 'pad welcome' },
      h('div', { class: 'logo' }, icon('today')),
      h('h1', { class: 'wtitle' }, t('app_name')), h('p', { class: 'lead' }, t('welcome_lead')),
      section(t('language'), chips([{ v: 'ru', label: 'Русский' }, { v: 'en', label: 'English' }], st.lang, function (v) { st.lang = v; render(); })),
      section(t('units'), chips([{ v: 'kg', label: t('unit_kg') }, { v: 'lb', label: t('unit_lb') }], st.unit, function (v) { st.unit = v; render(); })),
      TGm.badCopy ? h('div', { class: 'card warn', id: 'tgbad0' }, t('tg_bad_copy')) : null,
      window.ZalTG && ZalTG.expected() ? null : h('div', { class: 'card note' }, h('b', null, t('install_title')), h('p', null, t('install_ios')), h('p', null, t('install_android'))),
      btn(t('lets_go'), 'primary big', function () { st.welcomed = true; save(); try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (r) { ui.persisted = r; }); } catch (e) {} render(); }, 'chev'));
    return { bare: true, body: body };
  }

  var SCREENS = { today: scrToday, history: scrHistory, stats: scrStats, more: scrMore, workout: scrWorkout, pick: scrPick, newex: scrNewEx, excard: scrExCard,
    histdetail: scrHistDetail, wedit: scrWEdit, tpls: scrTpls, tpledit: scrTplEdit, body: scrBody, bodyadd: scrBodyAdd, settings: scrSettings, data: scrData,
    welcome: scrWelcome, recovery: scrRecovery };

  // ---------- запуск ----------
  function init() {
    load(); buildEx();
    if (!ui.recovery) {
      var tm = S.active && S.active.timer;
      if (tm && tm.end < Date.now() - 3600000) S.active.timer = null;
      else if (tm && tm.end <= Date.now()) ui.firedEnd = tm.end;
      // после перезагрузки или возврата в приложение сразу открываем идущую тренировку
      if (S.active && S.settings.welcomed) ui.stack = [{ name: 'workout', params: {}, pushed: false }];
      // не чаще раза в сутки кладём в резерв состояние на момент запуска
      if ((S.workouts.length || S.active) && (!lsGet(BKEY) || Date.now() - (+lsGet(BTKEY) || 0) > L.DAY)) makeBackup();
    }
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ui.installEvt = e; });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { wakeLock(); tick(); } else tgFlushNow(); });
    window.addEventListener('pagehide', function () { tgFlushNow(); });
    window.addEventListener('focus', function () { try { tick(); } catch (e) {} });
    window.addEventListener('pageshow', function () { try { tick(); } catch (e) {} });
    try { if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(function (r) { ui.persisted = r; }); } catch (e) {}
    setInterval(function () { try { tick(); } catch (e) {} }, 250);
    render();
    try { if (window.ZalTG) ZalTG.start(tgOn); } catch (e) {}   // вне Telegram не делает ничего
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
    window.__zal = { get state() { return S; }, ui: ui, render: function () { render(); }, save: function () { save(); } };
  }
  init();
})();
