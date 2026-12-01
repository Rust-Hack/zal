/* Логика дневника без интерфейса: подстановка, рекорды, суперсеты, экспорт и импорт.
   Работает и в браузере (window.Logic), и в node (для автопроверки). Вес везде хранится в кг. */
(function (root) {
  var KG_LB = 2.20462262185;
  var DAY = 86400000;

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
  var BARS = { kg: [20, 15, 10], lb: [45, 35, 25] };
  var WARM_REST = 30;   // отдых после разминки, секунд (допущение, без настройки)
  function defaultState(lang) {
    return {
      v: 1,
      settings: { lang: lang || 'ru', theme: 'auto', unit: 'kg', rest: 90, stepKg: 2.5, stepLb: 5, sound: true, autoNext: true,
        barKg: 20, barLb: 45, platesKg: PLATES.kg.slice(), platesLb: PLATES.lb.slice() },
      customEx: [], templates: [], workouts: [], active: null, body: [], exRest: {}, exBw: {}, lastExport: null, finishedSinceExport: 0
    };
  }

  // ---------- единицы ----------
  function toDisp(kg, unit) { return unit === 'lb' ? kg * KG_LB : kg; }
  function fromDisp(v, unit) { return unit === 'lb' ? v / KG_LB : v; }
  function round(n, d) { var m = Math.pow(10, d); return Math.round(n * m) / m; }
  function fmtNum(n, d) { var r = round(n, d == null ? 1 : d); return String(r); }
  // кг показываем с точностью до сотых (61.25), фунты до десятых
  function fmtW(kg, unit) { return fmtNum(toDisp(kg, unit), unit === 'lb' ? 1 : 2); }
  var MAXW = 1000, MAXR = 36000;
  // Вес на экране, «причёсанный»: 44.09 lb (это 20 кг) считаем как 44, чтобы шаг 5 давал 49, а не 49.1
  function snapDisp(d, unit) {
    if (unit === 'lb') { d = round(d, 1); var r = Math.round(d); if (Math.abs(d - r) < 0.15) d = r; return d; }
    return round(d, 2);
  }
  function stepWeight(kg, dir, step, unit, allowNeg) {
    var d = round(snapDisp(toDisp(kg, unit), unit) + dir * step, 2);
    var mx = Math.floor(toDisp(MAXW, unit));
    if (d < (allowNeg ? -mx : 0)) d = allowNeg ? -mx : 0;
    if (d > mx) d = mx;
    return fromDisp(d, unit);
  }
  // Разбор числа из поля: только цифры и одна точка или запятая. Возвращает число или null
  function parseNum(text, signed) {
    var s = String(text == null ? '' : text).replace(/^[\s\u00a0]+|[\s\u00a0]+$/g, '').replace(',', '.');
    if (signed) s = s.replace(/^[\u2212\u2013-]/, '-');
    if (!(signed ? /^-?\d+\.?(\d{1,2})?$/ : /^\d+\.?(\d{1,2})?$/).test(s)) return null;
    return parseFloat(s);
  }
  function parseInt0(text) {
    var s = String(text == null ? '' : text).replace(/^[\s\u00a0]+|[\s\u00a0]+$/g, '');
    if (!/^\d{1,6}$/.test(s)) return null;
    return parseInt(s, 10);
  }

  // ---------- подходы ----------
  // Расчётный максимум по Эпли считаем только до 12 повторов: дальше формула даёт ерунду
  function e1rm(w, r) { if (!(w > 0) || !(r > 0) || r > 12) return 0; return r === 1 ? w : w * (1 + r / 30); }
  function doneSets(item) { return item.sets.filter(function (s) { return s.done; }); }
  /* Рабочие подходы: записанные и не разминка. Только они идут в объём, рекорды, «в прошлый раз» и план. */
  function workSets(item) { return item.sets.filter(function (s) { return s.done && s.ty !== 'warmup'; }); }
  function warmSets(item) { return item.sets.filter(function (s) { return s.done && s.ty === 'warmup'; }); }
  // Нагрузка подхода: вес на снаряде (или доп. вес) плюс вес тела, если он учтён при записи
  function ld(s) { return (s.w || 0) + (s.bwt || 0); }
  function sameSet(a, b) { return a && b && Math.abs(a.w - b.w) < 1e-6 && a.r === b.r; }
  var BW_DEFAULT = { pullup: 1, chinup: 1, dips_chest: 1, dips_tri: 1, pushup: 1, diamond_pushup: 1 };
  /* Считать ли вес тела в нагрузке: свой выбор у упражнения главнее, иначе подтягивания, брусья и отжимания да, остальное нет */
  function bwCounted(exBw, id, e) {
    if (!e || !e.bw || e.tm) return false;
    if (exBw && Object.prototype.hasOwnProperty.call(exBw, id)) return !!exBw[id];
    return !!BW_DEFAULT[id];
  }
  function latestBodyWeight(body) {
    var best = null;
    (body || []).forEach(function (b) { if (b && typeof b.weight === 'number' && b.weight > 0 && (!best || b.t > best.t)) best = b; });
    return best ? best.weight : null;
  }

  function newItem(ex, opts) {
    opts = opts || {};
    var plan = opts.plan || 0, sets = [];
    for (var i = 0; i < Math.max(plan, 1); i++) sets.push({ w: null, r: null, done: false });
    var it = { id: uid(), ex: ex, note: '', ss: opts.ss || null, plan: plan, tr: opts.tr || null, tm: !!opts.tm, bw: !!opts.bw, sets: sets };
    if (opts.rest) it.rest = opts.rest;
    if (opts.w0 > 0) it.w0 = opts.w0;
    return it;
  }

  function newWorkout(name, now) { return { id: uid(), start: now, end: null, name: name || '', items: [], timer: null }; }

  // Предыдущие тренировки с этим упражнением (новые первыми), без текущей. sets - рабочие подходы, warm - разминка
  function sessionsOf(workouts, ex, beforeStart, excludeId) {
    var out = [];
    workouts.forEach(function (w) {
      if (!w.end || w.id === excludeId) return;
      if (beforeStart != null && w.start >= beforeStart) return;
      var sets = [], warm = [];
      w.items.forEach(function (it) { if (it.ex === ex) { sets = sets.concat(workSets(it)); warm = warm.concat(warmSets(it)); } });
      if (sets.length) out.push({ workout: w, sets: sets, warm: warm });
    });
    out.sort(function (a, b) { return b.workout.start - a.workout.start; });
    return out;
  }
  function prevSets(workouts, workout, item) {
    var s = sessionsOf(workouts, item.ex, workout.start, workout.id);
    return s.length ? s[0].sets : null;
  }
  function prevWarm(workouts, workout, item) {
    var s = sessionsOf(workouts, item.ex, workout.start, workout.id);
    return s.length && s[0].warm.length ? s[0].warm : null;
  }
  // Номер подхода среди рабочих (или среди разминочных) перед позицией setIdx
  function idxAmong(item, setIdx, warm) {
    var n = 0;
    for (var i = 0; i < setIdx && i < item.sets.length; i++) if ((item.sets[i].ty === 'warmup') === warm) n++;
    return n;
  }
  // Что было в прошлый раз на этом месте
  function lastTime(workouts, workout, itemIdx, setIdx) {
    var item = workout.items[itemIdx], s = item.sets[setIdx];
    if (s && s.ty === 'warmup') {
      var pw = prevWarm(workouts, workout, item); if (!pw) return null;
      return pw[idxAmong(item, setIdx, true)] || pw[pw.length - 1];
    }
    var p = prevSets(workouts, workout, item);
    if (!p) return null;
    var wi = idxAmong(item, setIdx, false);
    return p[wi] || p[p.length - 1];
  }

  /* Подстановка значений для подхода.
     1. Подход уже записан - его значения.
     2. Есть прошлая тренировка: берём её рабочий подход с тем же номером среди рабочих. Если сегодня уже отошёл от прошлого раза
        (предыдущий рабочий подход не такой, как тогда), копируем только что сделанный подход.
     3. Нет истории: копируем предыдущий подход сегодня, иначе значения по умолчанию.
     Разминка берёт значения прошлой разминки (или предыдущей разминки сегодня), а если их нет, как обычный подход. */
  function prefill(workouts, workout, itemIdx, setIdx, defaults) {
    var item = workout.items[itemIdx], s = item.sets[setIdx], base = null, i;
    if (s && s.done) return { w: s.w, r: s.r, src: 'done' };
    var warm = !!(s && s.ty === 'warmup');
    if (warm) {
      var bw0 = null;
      for (i = setIdx - 1; i >= 0; i--) if (item.sets[i].done && item.sets[i].ty === 'warmup') { bw0 = item.sets[i]; break; }
      if (bw0) base = { w: bw0.w, r: bw0.r, src: 'today' };
      else { var lt = lastTime(workouts, workout, itemIdx, setIdx); if (lt) base = { w: lt.w, r: lt.r, src: 'prev' }; }
    }
    if (!base) {
      var prev = prevSets(workouts, workout, item), before = null, bi = -1;
      for (i = setIdx - 1; i >= 0; i--) if (item.sets[i] && item.sets[i].done && item.sets[i].ty !== 'warmup') { before = item.sets[i]; bi = idxAmong(item, i, false); break; }
      var wi = idxAmong(item, setIdx, false);
      var pat = prev ? (prev[wi] || prev[prev.length - 1]) : null;
      if (before && prev) {
        var pb = prev[bi] || prev[prev.length - 1];
        base = sameSet(pb, before) ? { w: pat.w, r: pat.r, src: 'prev' } : { w: before.w, r: before.r, src: 'today' };
      } else if (prev) base = { w: pat.w, r: pat.r, src: 'prev' };
      else if (before) base = { w: before.w, r: before.r, src: 'today' };
      else {
        var d = defaults || {};
        base = { w: item.bw ? 0 : (d.w != null ? d.w : 20), r: item.tr || d.r || (item.tm ? 30 : 10), src: 'default' };
      }
    }
    if (s && s.w != null) { base.w = s.w; base.src = 'edited'; }
    if (s && s.r != null) { base.r = s.r; base.src = 'edited'; }
    return base;
  }

  // Сколько подходов было в прошлый раз: столько и планируем в тренировке без шаблона
  function planFromHistory(workouts, workout, ex) { var s = sessionsOf(workouts, ex, workout.start, workout.id); return s.length ? Math.min(s[0].sets.length, 20) : 0; }
  function addExercise(workout, ex, meta) {
    var it = newItem(ex, meta); workout.items.push(it); return it;
  }
  function addSet(item) { item.sets.push({ w: null, r: null, done: false }); }
  /* Незаписанных рабочих подходов должно быть столько, сколько осталось до плана (минимум один).
     Лишние пустые в конце убираем, недостающие добавляем. */
  function fixPending(item) {
    var need = Math.max(item.plan - workSets(item).length, 1);
    function have() { return item.sets.filter(function (s) { return !s.done && s.ty !== 'warmup'; }).length; }
    while (have() < need) addSet(item);
    while (have() > need) {
      var a = item.sets[item.sets.length - 1];
      if (a && !a.done && a.w == null && a.r == null && !a.ty && item.sets.length > 1) item.sets.pop(); else break;
    }
  }
  function nextType(ty) { return !ty ? 'warmup' : ty === 'warmup' ? 'failure' : null; }
  // Метка подхода: рабочий, разминка, до отказа. Меняется на ещё не записанном подходе (и на записанном при правке)
  function setType(item, setIdx, ty) {
    var s = item.sets[setIdx]; if (!s) return;
    if (ty) s.ty = ty; else delete s.ty;
    fixPending(item);
  }

  function completeSet(workout, itemIdx, setIdx, vals, now) {
    var item = workout.items[itemIdx], s = item.sets[setIdx];
    s.w = vals.w; s.r = vals.r; s.done = true; s.t = now;
    if (vals.bwt > 0) s.bwt = vals.bwt; else delete s.bwt;
    fixPending(item);
  }
  function undoSet(workout, itemIdx, setIdx) {
    var item = workout.items[itemIdx], s = item.sets[setIdx];
    s.done = false; s.w = null; s.r = null; delete s.t; delete s.bwt;
    fixPending(item);
  }
  function removeSet(item, idx) {
    item.sets.splice(idx, 1);
    if (!item.sets.length) addSet(item); else fixPending(item);
  }
  // Порядок упражнений в идущей тренировке
  function moveItem(workout, idx, dir) {
    // суперсет едет целиком: блок меняется местами с соседним упражнением или соседним блоком
    var gs = groups(workout), gi = -1, k;
    for (k = 0; k < gs.length; k++) if (gs[k].idxs.indexOf(idx) >= 0) gi = k;
    var gj = gi + dir; if (gi < 0 || gj < 0 || gj >= gs.length) return false;
    var tmp = gs[gi]; gs[gi] = gs[gj]; gs[gj] = tmp;
    var items = workout.items, out = [];
    gs.forEach(function (g) { g.idxs.forEach(function (i) { out.push(items[i]); }); });
    workout.items = out; normalizeSS(workout); return true;
  }

  /* Калькулятор блинов. Всё в одних единицах (кг или фунты). Жадно от больших блинов к меньшим. */
  function plateCalc(total, bar, plates) {
    if (total < bar - 1e-6) return { below: true, bar: bar };
    var rem = (total - bar) / 2 * 100, list = [];
    plates.slice().sort(function (a, b) { return b - a; }).forEach(function (p) {
      var pc = p * 100;
      while (rem >= pc - 1e-6) { list.push(p); rem -= pc; }
    });
    if (Math.abs(rem) < 1e-6) rem = 0;
    var near = round(total - 2 * rem / 100, 3);
    return { below: false, bar: bar, per: list, exact: rem === 0, near: near, diff: round(total - near, 3) };
  }

  // Блины на одну сторону: одинаковые подряд собираем в «25 × 20». Больше 10 штук на сторону на гриф не помещается.
  var MAX_PLATES_SIDE = 10;
  function groupPlates(per) {
    var out = [];
    per.forEach(function (p) { var l = out[out.length - 1]; if (l && l.p === p) l.n++; else out.push({ p: p, n: 1 }); });
    return out;
  }

  // ---------- суперсеты ----------
  function normalizeSS(workout) {
    var items = workout.items, i = 0;
    while (i < items.length) {
      var key = items[i].ss;
      if (!key) { i++; continue; }
      var j = i; while (j < items.length && items[j].ss === key) j++;
      if (j - i < 2) items[i].ss = null;
      // тот же ключ дальше, но не подряд - это уже другая группа
      for (var k = j; k < items.length; k++) if (items[k].ss === key) items[k].ss = null;
      i = j;
    }
  }
  function linkPrev(workout, idx) {
    if (idx <= 0) return false;
    var p = workout.items[idx - 1];
    if (!p.ss) p.ss = uid();
    var old = workout.items[idx].ss;
    workout.items.forEach(function (it) { if (old && it.ss === old) it.ss = p.ss; });
    workout.items[idx].ss = p.ss; normalizeSS(workout); return true;
  }
  function unlink(workout, idx) { workout.items[idx].ss = null; normalizeSS(workout); }
  function groups(workout) {
    var out = [], items = workout.items;
    for (var i = 0; i < items.length; i++) {
      var last = out[out.length - 1];
      if (items[i].ss && last && items[last.idxs[0]].ss === items[i].ss) last.idxs.push(i);
      else out.push({ ss: items[i].ss || null, idxs: [i] });
    }
    return out;
  }
  function groupOf(workout, idx) {
    var g = groups(workout);
    for (var i = 0; i < g.length; i++) if (g[i].idxs.indexOf(idx) >= 0) return { g: g[i], gi: i, all: g };
    return null;
  }
  function pending(it) { return it.plan === 0 || workSets(it).length < it.plan; }
  /* Закончен ли круг: в суперсете отдых нужен после последнего упражнения круга, а не после каждого */
  function roundDone(workout, idx) {
    var go = groupOf(workout, idx); if (!go || go.g.idxs.length < 2) return true;
    var mine = workSets(workout.items[idx]).length;
    return !go.g.idxs.some(function (i) { return i !== idx && pending(workout.items[i]) && workSets(workout.items[i]).length < mine; });
  }
  /* Стартовый вес для упражнения без истории: самый тяжёлый подход в последней тренировке
     с похожим упражнением (та же мышца и то же оборудование). meta(id) даёт {m, e} */
  function guessWeight(workouts, ex, meta, beforeStart) {
    var me = meta(ex); if (!me || !me.m) return null;
    var best = null, bestT = -1;
    workouts.forEach(function (w) {
      if (!w.end || (beforeStart != null && w.start >= beforeStart)) return;
      w.items.forEach(function (it) {
        if (it.ex === ex || it.tm || it.bw) return;
        var m2 = meta(it.ex); if (!m2 || m2.m !== me.m || m2.e !== me.e) return;
        var mx = 0; workSets(it).forEach(function (s) { if (s.w > mx) mx = s.w; });
        if (mx > 0 && w.start > bestT) { bestT = w.start; best = mx; }
      });
    });
    return best;
  }
  function fewest(workout, idxs, after) {
    var best = null, min = Infinity, n = idxs.length, start = Math.max(idxs.indexOf(after), -1);
    for (var k = 1; k <= n; k++) {
      var i = idxs[(start + k) % n], c = workSets(workout.items[i]).length;
      if (c < min) { min = c; best = i; }
    }
    return best;
  }
  /* Какое упражнение открыть после записанного подхода */
  function nextAfter(workout, idx) {
    var go = groupOf(workout, idx); if (!go) return idx;
    var cand = go.g.idxs.filter(function (i) { return pending(workout.items[i]); });
    if (cand.length) return fewest(workout, cand, idx);
    for (var gi = go.gi + 1; gi < go.all.length; gi++) {
      var c2 = go.all[gi].idxs.filter(function (i) { return pending(workout.items[i]) && workout.items[i].plan > 0; });
      if (c2.length) return fewest(workout, c2, -1);
    }
    return idx;
  }
  /* Какое упражнение открыто по умолчанию */
  function focusIndex(workout) {
    var g = groups(workout), i;
    for (i = 0; i < g.length; i++) {
      var c = g[i].idxs.filter(function (k) { return workout.items[k].plan > 0 && pending(workout.items[k]); });
      if (c.length) return fewest(workout, c, -1);
    }
    var bestT = -1, bi = -1;
    workout.items.forEach(function (it, k) { doneSets(it).forEach(function (s) { if ((s.t || 0) >= bestT) { bestT = s.t || 0; bi = k; } }); });
    if (bi >= 0) return bi;
    return workout.items.length ? 0 : -1;
  }

  // ---------- шаблоны ----------
  function workoutFromTemplate(tpl, name, now, exMeta) {
    var w = newWorkout(name || tpl.name, now), map = {};
    tpl.items.forEach(function (t) {
      var m = (exMeta && exMeta(t.ex)) || {}, key = null;
      if (t.ss) { map[t.ss] = map[t.ss] || uid(); key = map[t.ss]; }
      w.items.push(newItem(t.ex, { plan: t.sets, tr: t.reps, ss: key, tm: m.tm, bw: m.bw, rest: t.rest, w0: t.w }));
    });
    normalizeSS(w); return w;
  }
  function templateFromWorkout(workout, name) {
    var map = {}, items = [];
    workout.items.forEach(function (it) {
      var d = workSets(it); if (!d.length) return;
      var key = null; if (it.ss) { map[it.ss] = map[it.ss] || uid(); key = map[it.ss]; }
      var last = d[d.length - 1], ti = { ex: it.ex, sets: d.length, reps: last.r, ss: key };
      if (it.rest) ti.rest = it.rest; if (!it.tm && last.w > 0) ti.w = last.w; items.push(ti);
    });
    var t = { id: uid(), name: name, items: items }; return t;
  }

  function finishWorkout(workout, now) {
    workout.items.forEach(function (it) { it.sets = it.sets.filter(function (s) { return s.done; }); });
    workout.items = workout.items.filter(function (it) { return it.sets.length; });
    normalizeSS(workout);
    if (!workout.items.length) return null;
    var end = now, lastT = 0;
    workout.items.forEach(function (it) { it.sets.forEach(function (s) { if ((s.t || 0) > lastT) lastT = s.t; }); });
    // забыл нажать «Завершить»: конец считаем от последнего подхода, а не от сегодняшнего дня
    if (!workout.past && lastT && now - lastT > 2 * 3600000) end = lastT + 120000;
    if (end < workout.start) end = workout.start;
    workout.end = end; workout.timer = null; delete workout.past; return workout;
  }
  // Вернуть завершённую тренировку в работу (кнопка «Вернуть» после «Завершить»)
  function reopenWorkout(workout) {
    workout.end = null; workout.timer = null;
    workout.items.forEach(function (it) { fixPending(it); });
    return workout;
  }

  // ---------- итоги и рекорды ----------
  function volume(workout) {
    var v = 0;
    workout.items.forEach(function (it) { if (it.tm) return; workSets(it).forEach(function (s) { v += ld(s) * s.r; }); });
    return v;
  }
  function setCount(workout) { var n = 0; workout.items.forEach(function (it) { n += doneSets(it).length; }); return n; }
  function workCount(workout) { var n = 0; workout.items.forEach(function (it) { n += workSets(it).length; }); return n; }

  function emptyRec() { return { maxW: 0, maxWr: 0, e1: 0, maxR: 0, n: 0 }; }
  function addToRec(rec, s) {
    var w = ld(s); rec.n++;
    if (w > rec.maxW + 1e-9) { rec.maxW = w; rec.maxWr = s.r; }
    else if (Math.abs(w - rec.maxW) < 1e-9 && s.r > rec.maxWr) rec.maxWr = s.r;   // тот же вес, больше повторов: и это рекорд веса
    var e = e1rm(w, s.r); if (e > rec.e1) rec.e1 = e;
    if (s.r > rec.maxR) rec.maxR = s.r;
  }
  function recordsFor(workouts, ex, beforeStart, excludeId) {
    var rec = emptyRec();
    workouts.forEach(function (w) {
      if (!w.end || w.id === excludeId) return;
      if (beforeStart != null && w.start >= beforeStart) return;
      w.items.forEach(function (it) { if (it.ex === ex) workSets(it).forEach(function (s) { addToRec(rec, s); }); });
    });
    return rec;
  }
  /* Класс подхода относительно рекорда: 'weight', 'e1rm', 'reps' или null */
  function classify(rec, s) {
    if (!rec.n) return null;
    var w = ld(s);
    if (w > 0) {
      if (w > rec.maxW + 1e-9) return 'weight';
      if (e1rm(w, s.r) > rec.e1 + 1e-9) return 'e1rm';
      return null;
    }
    return s.r > rec.maxR ? 'reps' : null;
  }
  // Какие подходы текущей тренировки побили рекорд (для значка у подхода)
  function setPRs(workouts, workout, item) {
    var rec = recordsFor(workouts, item.ex, workout.start, workout.id), res = {};
    item.sets.forEach(function (s, i) {
      if (!s.done || s.ty === 'warmup') return;
      var c = classify(rec, s); if (c) res[i] = c;
      addToRec(rec, s);
    });
    return res;
  }
  function prsForWorkout(workouts, workout) {
    var out = [];
    workout.items.forEach(function (it) {
      var rec = recordsFor(workouts, it.ex, workout.start, workout.id);
      if (!rec.n) return;
      var best = null;
      workSets(it).forEach(function (s) {
        var c = classify(rec, s); if (!c) return;
        var rank = { weight: 3, e1rm: 2, reps: 1 }[c];
        if (!best || rank > best.rank || (rank === best.rank && ld(s) * 1000 + s.r > ld(best.s) * 1000 + best.s.r)) best = { c: c, s: s, rank: rank };
      });
      if (best) out.push({ ex: it.ex, type: best.c, w: ld(best.s), r: best.s.r, prevW: rec.maxW, prevE1: rec.e1, prevR: rec.maxR });
    });
    return out;
  }
  function allPRs(workouts) {
    var fin = workouts.filter(function (w) { return w.end; }).sort(function (a, b) { return a.start - b.start; }), out = [];
    fin.forEach(function (w) { prsForWorkout(fin, w).forEach(function (p) { p.date = w.start; p.wid = w.id; out.push(p); }); });
    return out.reverse();
  }
  // точки графика: по одной на тренировку
  function seriesFor(workouts, ex) {
    var pts = [];
    workouts.filter(function (w) { return w.end; }).sort(function (a, b) { return a.start - b.start; }).forEach(function (w) {
      var maxW = 0, e1 = 0, vol = 0, maxR = 0, n = 0;
      w.items.forEach(function (it) {
        if (it.ex !== ex) return;
        workSets(it).forEach(function (s) { var l = ld(s); n++; if (l > maxW) maxW = l; var e = e1rm(l, s.r); if (e > e1) e1 = e; vol += l * s.r; if (s.r > maxR) maxR = s.r; });
      });
      if (n) pts.push({ t: w.start, w: maxW, e1: e1, vol: vol, r: maxR });
    });
    return pts;
  }

  function weekStart(ts) {
    var d = new Date(ts); d.setHours(0, 0, 0, 0);
    var wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return d.getTime();
  }
  function weeksStreak(workouts, now) {
    var set = {};
    workouts.forEach(function (w) { if (w.end) set[weekStart(w.start)] = 1; });
    var cur = weekStart(now), n = 0;
    if (!set[cur]) { var d = new Date(cur); d.setDate(d.getDate() - 7); cur = d.getTime(); }
    while (set[cur]) { n++; var dd = new Date(cur); dd.setDate(dd.getDate() - 7); cur = dd.getTime(); }
    return n;
  }
  function countSince(workouts, since) { return workouts.filter(function (w) { return w.end && w.start >= since; }).length; }

  // ---------- поиск упражнений ----------
  function normS(s) { return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim(); }
  var RU_END = ['ыми', 'ими', 'ями', 'ами', 'ого', 'его', 'ому', 'ему', 'ией', 'ой', 'ей', 'ий', 'ый', 'ая', 'яя', 'ое', 'ее', 'ие', 'ые', 'ых', 'их', 'ов', 'ев', 'ом', 'ем', 'ам', 'ям', 'ах', 'ях', 'ию', 'ия', 'ью', 'ья',
    'а', 'я', 'у', 'ю', 'ы', 'и', 'е', 'о', 'ь', 'й'].sort(function (a, b) { return b.length - a.length; });
  // Основа слова: «подтягивание» и «подтягивания» дают одно и то же
  function stem(w) {
    if (w.length < 4) return w;
    if (/^[a-z0-9]+$/.test(w)) {
      if (w.length > 4 && !/ss$/.test(w)) { if (/es$/.test(w)) return w.slice(0, -2); if (/s$/.test(w)) return w.slice(0, -1); }
      return w;
    }
    for (var i = 0; i < RU_END.length; i++) { var e = RU_END[i]; if (w.length - e.length >= 3 && w.slice(-e.length) === e) return w.slice(0, -e.length); }
    return w;
  }
  // Различаются не больше чем одной правкой (вставка, пропуск, замена, перестановка соседних букв)
  function editLE1(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
    var i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return la > lb ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
  }
  var docCache = {};
  function exDoc(e, tags) {
    var key = e.id + '|' + e.ru + '|' + e.en + '|' + e.m + '|' + e.e, d = docCache[key];
    if (d) return d;
    d = [];
    function put(text, wt) { normS(text).split(' ').forEach(function (w) { if (w) d.push({ s: stem(w), wt: wt }); }); }
    put(e.ru, 1); put(e.en, 1); put(tags ? tags(e) : '', 1.15);
    docCache[key] = d; return d;
  }
  function tokenScore(ts, doc) {
    var best = 0, n = ts.length;
    for (var i = 0; i < doc.length; i++) {
      var ds = doc[i].s, sc = 0;
      if (ds === ts) sc = 10;
      else if (n >= 2 && ds.indexOf(ts) === 0) sc = 8.5;
      else if (ds.length >= 5 && ts.indexOf(ds) === 0) sc = 7;
      else if ((n >= 5 && editLE1(ts, ds.slice(0, n))) || (n >= 4 && ts[0] === ds[0] && (editLE1(ts, ds.slice(0, n - 1)) || editLE1(ts, ds.slice(0, n + 1))))) sc = 3;   // замена буквы только в словах от 5 знаков
      sc *= doc[i].wt; if (sc > best) best = sc;
    }
    return best;
  }
  /* Поиск: слова в любом порядке, форма слова не важна, е = ё, ищет и по мышце и оборудованию,
     прощает одну опечатку. ctx: { tags(e) -> строка слов, usage: {id: сколько раз}, recent: {id: место} } */
  function searchEx(list, q, ctx) {
    ctx = ctx || {};
    var toks = normS(String(q == null ? '' : q).replace(/([a-z0-9])-([a-z0-9])/gi, '$1$2')).split(' ').filter(Boolean).map(stem);
    if (!toks.length) return list.slice();
    var out = [];
    list.forEach(function (e) {
      var doc = exDoc(e, ctx.tags), total = 0;
      for (var i = 0; i < toks.length; i++) { var sc = tokenScore(toks[i], doc); if (!sc) return; total += sc; }
      var u = ctx.usage && ctx.usage[e.id] || 0; total += Math.min(u, 6) * 0.4;
      if (ctx.recent && ctx.recent[e.id] != null) total += 1.5;
      total -= (e.ru || '').length / 60;
      out.push({ e: e, sc: total });
    });
    out.sort(function (a, b) { return b.sc - a.sc; });
    return out.map(function (x) { return x.e; });
  }

  // ---------- проверка и чистка данных ----------
  var MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hams', 'glutes', 'calves', 'abs', 'forearms', 'full'];
  var EQUIP = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other'];
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function bad() { throw new Error('bad_file'); }
  function fin(n) { return typeof n === 'number' && isFinite(n); }
  // Пределы длины текстов и числа записей: файл с огромным значением не должен подвешивать приложение
  var LIM = { id: 100, name: 100, note: 2000, tip: 2000, workouts: 20000, items: 300, sets: 500, templates: 2000, body: 20000, customEx: 5000 };
  function str(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function cleanSet(s, strict) {
    if (!isObj(s)) bad();
    if (s.done !== true) s.done = false;
    if (s.ty !== 'warmup' && s.ty !== 'failure') delete s.ty;
    if (s.bwt != null && !(fin(s.bwt) && s.bwt > 0 && s.bwt <= MAXW)) delete s.bwt;
    // отрицательный доп. вес (помощь в подтягиваниях) допустим только вместе с весом тела, и нагрузка должна остаться больше нуля
    var negOk = fin(s.w) && s.w < 0 && s.w >= -MAXW && s.bwt > 0 && s.w + s.bwt > 0;
    if (s.done) {
      if (strict) { if (!fin(s.w) || (s.w < 0 && !negOk) || s.w > MAXW || !fin(s.r) || s.r < 1 || s.r > MAXR) bad(); }
      else {
        s.w = fin(s.w) ? (negOk ? s.w : Math.min(Math.max(s.w, 0), MAXW)) : 0;
        s.r = fin(s.r) ? Math.min(Math.max(Math.round(s.r), 1), MAXR) : 1;
      }
    } else {
      if (s.w != null && !(fin(s.w) && ((s.w >= 0 && s.w <= MAXW) || (s.w < 0 && s.w >= -MAXW)))) s.w = null;
      if (s.r != null && !(fin(s.r) && s.r >= 0 && s.r <= MAXR)) s.r = null;
    }
    if (s.t != null && !fin(s.t)) delete s.t;
  }
  function cleanItem(it, strict) {
    if (!isObj(it) || typeof it.ex !== 'string' || !it.ex || !Array.isArray(it.sets) || it.sets.length > LIM.sets) bad();
    it.ex = it.ex.slice(0, LIM.id);
    if (typeof it.id !== 'string' || !it.id) it.id = uid(); else it.id = it.id.slice(0, LIM.id);
    if (!fin(it.plan) || it.plan < 0 || it.plan > 50) it.plan = 0;
    if (it.note != null) it.note = str(it.note, LIM.note);
    if (it.ss != null) it.ss = typeof it.ss === 'string' ? it.ss.slice(0, LIM.id) : null;
    ['tm', 'bw'].forEach(function (k) { if (it[k] != null && typeof it[k] !== 'boolean') it[k] = !!it[k]; });
    if (it.rest != null && !(fin(it.rest) && it.rest >= 15 && it.rest <= 900)) delete it.rest;
    if (it.w0 != null && !(fin(it.w0) && it.w0 > 0 && it.w0 <= MAXW)) delete it.w0;
    it.sets.forEach(function (s) { cleanSet(s, strict); });
  }
  function cleanWorkout(w, strict, active) {
    if (!isObj(w) || !Array.isArray(w.items) || w.items.length > LIM.items) bad();
    if (typeof w.id !== 'string' || !w.id) w.id = uid(); else w.id = w.id.slice(0, LIM.id);
    if (!fin(w.start) || w.start <= 0 || w.start > 4.2e12) { if (strict) bad(); w.start = Date.now(); }
    if (active) w.end = null;
    else if (!fin(w.end) || w.end < w.start) { if (strict) bad(); w.end = w.start; }
    if (w.name != null) w.name = str(w.name, LIM.name);
    // таймер отдыха: пауза до часа, конец не дальше чем через эту паузу
    if (w.timer != null && !(isObj(w.timer) && fin(w.timer.end) && fin(w.timer.dur) && w.timer.dur >= 1 && w.timer.dur <= 3600 && w.timer.end <= Date.now() + w.timer.dur * 1000 + 60000)) w.timer = null;
    w.items.forEach(function (it) { cleanItem(it, strict); });
    // в сохранённой тренировке не бывает незаписанных подходов и пустых упражнений
    if (!active) { w.items.forEach(function (it) { it.sets = it.sets.filter(function (s) { return s.done; }); }); w.items = w.items.filter(function (it) { return it.sets.length; }); }
  }
  function cleanSettings(src, base) {
    var out = Object.assign({}, base);
    if (!isObj(src)) return out;
    if (src.lang === 'ru' || src.lang === 'en') out.lang = src.lang;
    if (src.theme === 'auto' || src.theme === 'dark' || src.theme === 'light') out.theme = src.theme;
    if (src.unit === 'kg' || src.unit === 'lb') out.unit = src.unit;
    if (fin(src.rest) && src.rest >= 15 && src.rest <= 900) out.rest = src.rest;
    if (fin(src.stepKg) && src.stepKg > 0 && src.stepKg <= 50) out.stepKg = src.stepKg;
    if (fin(src.stepLb) && src.stepLb > 0 && src.stepLb <= 100) out.stepLb = src.stepLb;
    if (typeof src.sound === 'boolean') out.sound = src.sound;
    if (typeof src.autoNext === 'boolean') out.autoNext = src.autoNext;
    if (typeof src.welcomed === 'boolean') out.welcomed = src.welcomed;
    if (BARS.kg.indexOf(src.barKg) >= 0) out.barKg = src.barKg;
    if (BARS.lb.indexOf(src.barLb) >= 0) out.barLb = src.barLb;
    ['kg', 'lb'].forEach(function (u) {
      var k = u === 'kg' ? 'platesKg' : 'platesLb';
      if (Array.isArray(src[k])) { var pl = PLATES[u].filter(function (p) { return src[k].indexOf(p) >= 0; }); if (pl.length) out[k] = pl; }
    });
    return out;
  }
  /* Приводит данные к безопасному виду. Испорченную структуру не чинит, а бросает bad_file.
     strict: числа вне допустимого - ошибка (импорт файла); иначе они подрезаются (запуск) */
  function cleanState(d, lang, strict) {
    if (!isObj(d)) bad();
    ['workouts', 'customEx', 'templates', 'body'].forEach(function (k) { if (d[k] != null && !Array.isArray(d[k])) bad(); });
    if ((d.workouts || []).length > LIM.workouts || (d.templates || []).length > LIM.templates || (d.body || []).length > LIM.body || (d.customEx || []).length > LIM.customEx) bad();
    var base = defaultState(lang || 'ru');
    var st = {
      v: 1, settings: cleanSettings(d.settings, base.settings),
      customEx: d.customEx || [], templates: d.templates || [], workouts: d.workouts || [],
      active: d.active || null, body: d.body || [], exRest: {}, exBw: {},
      lastExport: fin(d.lastExport) ? d.lastExport : null,
      finishedSinceExport: fin(d.finishedSinceExport) && d.finishedSinceExport >= 0 ? Math.floor(d.finishedSinceExport) : 0
    };
    st.workouts.forEach(function (w) { cleanWorkout(w, strict, false); });
    if (st.active) cleanWorkout(st.active, strict, true);
    st.customEx.forEach(function (e) {
      if (!isObj(e) || typeof e.id !== 'string' || !e.id || typeof e.ru !== 'string') bad();
      e.id = e.id.slice(0, LIM.id); e.ru = e.ru.slice(0, LIM.name);
      e.en = typeof e.en === 'string' ? e.en.slice(0, LIM.name) : e.ru;
      if (MUSCLES.indexOf(e.m) < 0) e.m = 'full';
      if (EQUIP.indexOf(e.e) < 0) e.e = 'other';
      e.tipRu = str(e.tipRu, LIM.tip); e.tipEn = str(e.tipEn, LIM.tip);
      e.bw = !!e.bw; e.tm = !!e.tm; e.custom = true;
      if (e.hidden != null) e.hidden = !!e.hidden;
      if (e.rest != null && !(fin(e.rest) && e.rest >= 15 && e.rest <= 900)) delete e.rest;
    });
    st.templates.forEach(function (tp) {
      if (!isObj(tp) || !Array.isArray(tp.items) || tp.items.length > LIM.items) bad();
      if (typeof tp.id !== 'string' || !tp.id) tp.id = uid(); else tp.id = tp.id.slice(0, LIM.id);
      tp.name = str(tp.name, LIM.name);
      tp.items.forEach(function (i) {
        if (!isObj(i) || typeof i.ex !== 'string' || !i.ex) bad();
        i.ex = i.ex.slice(0, LIM.id);
        i.sets = fin(i.sets) ? Math.min(Math.max(Math.round(i.sets), 1), 20) : 3;
        i.reps = fin(i.reps) ? Math.min(Math.max(Math.round(i.reps), 1), 3600) : 10;
        if (i.ss != null) i.ss = typeof i.ss === 'string' ? i.ss.slice(0, LIM.id) : null;
        if (i.rest != null && !(fin(i.rest) && i.rest >= 15 && i.rest <= 900)) delete i.rest;
        if (i.w != null && !(fin(i.w) && i.w > 0 && i.w <= MAXW)) delete i.w;
      });
    });
    st.body.forEach(function (b) {
      if (!isObj(b) || !fin(b.t)) bad();
      ['weight', 'chest', 'waist', 'biceps', 'thigh'].forEach(function (f) { if (b[f] != null && !(fin(b[f]) && b[f] > 0 && b[f] < 1000)) delete b[f]; });
    });
    if (isObj(d.exRest)) Object.keys(d.exRest).forEach(function (k) { var v = d.exRest[k]; if (k !== '__proto__' && fin(v) && v >= 15 && v <= 900) st.exRest[k.slice(0, LIM.id)] = v; });
    if (isObj(d.exBw)) Object.keys(d.exBw).forEach(function (k) { if (k !== '__proto__' && typeof d.exBw[k] === 'boolean') st.exBw[k.slice(0, LIM.id)] = d.exBw[k]; });
    return st;
  }

  // ---------- экспорт и импорт ----------
  function exportJSON(state, now) {
    return JSON.stringify({ app: 'zal', format: 1, exportedAt: now || Date.now(), data: state }, null, 1);
  }
  function importJSON(text) {
    var o;
    try { o = JSON.parse(text); } catch (e) { throw new Error('bad_json'); }
    if (!isObj(o) || o.app !== 'zal' || !isObj(o.data)) throw new Error('bad_file');
    return cleanState(o.data, 'ru', true);
  }
  // Данные приложения из памяти браузера (строка JSON): чистим мягко, числа подрезаем
  function parseStored(text, lang) { return cleanState(JSON.parse(text), lang, false); }

  function csvCell(v, sep) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;   // защита от формул в Excel
    return s.indexOf(sep) >= 0 || /["\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  /* Таблица подходов: одна строка на подход, вес всегда в кг. nameOf(id) даёт название упражнения.
     sep: ',' (английский) или ';' (русский Excel; тогда и десятичная запятая, иначе Excel примет числа за текст).
     Столбцы: дата, время, тренировка, упражнение, номер подхода, вес (доп. вес), повторы, секунды, заметка, тип подхода, вес тела. */
  function exportCSV(state, nameOf, sep) {
    sep = sep || ',';
    var dec = function (n) { return sep === ';' ? String(n).replace('.', ',') : n; };
    var rows = [['date', 'time', 'workout', 'exercise', 'set', 'weight_kg', 'reps', 'seconds', 'note', 'set_type', 'bodyweight_kg']], pad2 = function (n) { return n < 10 ? '0' + n : '' + n; };
    state.workouts.filter(function (w) { return w.end; }).sort(function (a, b) { return a.start - b.start; }).forEach(function (w) {
      var d = new Date(w.start), date = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()), time = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
      w.items.forEach(function (it) {
        doneSets(it).forEach(function (s, k) {
          rows.push([date, time, w.name || '', nameOf(it.ex), k + 1, dec(round(s.w, 3)), it.tm ? '' : s.r, it.tm ? s.r : '', k === 0 ? (it.note || '') : '',
            s.ty === 'warmup' ? 'warmup' : s.ty === 'failure' ? 'failure' : 'normal', s.bwt > 0 ? dec(round(s.bwt, 3)) : '']);
        });
      });
    });
    return rows.map(function (r) { return r.map(function (c) { return csvCell(c, sep); }).join(sep); }).join('\r\n') + '\r\n';
  }

  // ---------- копия в хранилище Telegram: куски, контрольная сумма ----------
  // Есть ли в данных что-то настоящее (пустое начальное состояние не считается и никогда не затирает копию)
  function hasRealData(st) {
    return !!(st && ((st.workouts && st.workouts.length) || st.active || (st.templates && st.templates.length) || (st.customEx && st.customEx.length) || (st.body && st.body.length)));
  }
  // Контрольная сумма строки (FNV-1a, 32 бита) - ловит обрыв записи и перемешанные куски
  function sum32(s) {
    var x = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    return x.toString(16);
  }
  // Режем на куски не длиннее size; парную пару символов (эмодзи) не разрываем
  function splitChunks(s, size) {
    var out = [], i = 0;
    while (i < s.length) {
      var e = Math.min(s.length, i + size);
      if (e < s.length) { var c = s.charCodeAt(e - 1); if (c >= 0xD800 && c <= 0xDBFF) e--; }
      out.push(s.slice(i, e)); i = e;
    }
    return out;
  }
  function copyMeta(raw, now, n, w) { return { v: 1, t: now, n: n, len: raw.length, sum: sum32(raw), w: w || 0 }; }
  // Целая ли копия: длина и сумма совпадают с записью в meta
  function copyOk(meta, raw) {
    return !!meta && meta.v === 1 && typeof raw === 'string' && raw.length > 0 && raw.length === meta.len && sum32(raw) === meta.sum;
  }
  // Какая часть памяти занята: 'ok', 'warn' (больше 3,5 млн символов) - пора сделать копию
  // Порог выбран так, чтобы предупреждение шло раньше, чем автокопия перестаёт влезать в память браузера
  // (основные данные + копия рядом не помещаются примерно после 2,6 млн знаков) и раньше предела облака Telegram (1000 ключей по 4000 знаков).
  var MEM_WARN = 2000000;
  var CLOUD_LIMIT = 1000 * 4000;
  function memoryLevel(chars) { return chars > MEM_WARN ? 'warn' : 'ok'; }

  root.Logic = {
    KG_LB: KG_LB, DAY: DAY, uid: uid, clone: clone, defaultState: defaultState,
    toDisp: toDisp, fromDisp: fromDisp, round: round, fmtNum: fmtNum, fmtW: fmtW, stepWeight: stepWeight,
    e1rm: e1rm, snapDisp: snapDisp, planFromHistory: planFromHistory, ld: ld, workSets: workSets, warmSets: warmSets, workCount: workCount, prevWarm: prevWarm, setType: setType, nextType: nextType, fixPending: fixPending,
    moveItem: moveItem, plateCalc: plateCalc, PLATES: PLATES, BARS: BARS, WARM_REST: WARM_REST, bwCounted: bwCounted, latestBodyWeight: latestBodyWeight, MAXW: MAXW, MAXR: MAXR, parseNum: parseNum, parseInt0: parseInt0, doneSets: doneSets, newItem: newItem, newWorkout: newWorkout,
    sessionsOf: sessionsOf, prevSets: prevSets, lastTime: lastTime, prefill: prefill,
    addExercise: addExercise, addSet: addSet, completeSet: completeSet, undoSet: undoSet, removeSet: removeSet,
    normalizeSS: normalizeSS, linkPrev: linkPrev, unlink: unlink, groups: groups, groupOf: groupOf,
    nextAfter: nextAfter, focusIndex: focusIndex, roundDone: roundDone, guessWeight: guessWeight, reopenWorkout: reopenWorkout,
    workoutFromTemplate: workoutFromTemplate, templateFromWorkout: templateFromWorkout, finishWorkout: finishWorkout,
    volume: volume, setCount: setCount, recordsFor: recordsFor, setPRs: setPRs, prsForWorkout: prsForWorkout, allPRs: allPRs,
    seriesFor: seriesFor, weekStart: weekStart, weeksStreak: weeksStreak, countSince: countSince,
    hasRealData: hasRealData, sum32: sum32, splitChunks: splitChunks, copyMeta: copyMeta, copyOk: copyOk,
    exportJSON: exportJSON, memoryLevel: memoryLevel, MEM_WARN: MEM_WARN, CLOUD_LIMIT: CLOUD_LIMIT, groupPlates: groupPlates, MAX_PLATES_SIDE: MAX_PLATES_SIDE, importJSON: importJSON, cleanState: cleanState, parseStored: parseStored, exportCSV: exportCSV,
    searchEx: searchEx, normS: normS, stem: stem
  };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window !== 'undefined' ? window : globalThis);
