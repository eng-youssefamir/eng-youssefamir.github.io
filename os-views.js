/* os-views.js: every page of the private Life OS */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, svg = U.svg, V = OS.views;
  function S() { return OS.S; }
  var save = function () { OS.save(); };
  var rerender = function () { OS.render(); };

  /* ---------- shared bits ---------- */
  function areaChip(id) {
    var a = U.areaOf(id);
    return a ? h('span', { class: 'chip', style: { '--c': a.color } }, h('b'), a.name) : null;
  }
  function head(title, sub, actions) {
    return h('div', { class: 'vhead' }, h('div', null, h('h1', { text: title }), sub ? h('p', { class: 'sub', text: sub }) : null), h('div', { class: 'vact' }, actions || []));
  }
  function btn(label, fn, cls) { return h('button', { class: 'btn ' + (cls || ''), type: 'button', onclick: fn }, label); }
  function empty(msg, action) { return h('div', { class: 'empty' }, h('p', { text: msg }), action || null); }
  function card(title, body, extra) {
    return h('section', { class: 'card' }, title ? h('div', { class: 'card-h' }, h('h2', { text: title }), extra || null) : null, body);
  }
  function bar(pct, color) {
    return h('div', { class: 'bar' }, h('i', { style: { width: U.clamp(pct, 0, 100) + '%', background: color || '' } }));
  }
  function stat(label, value, sub, pct) {
    return h('div', { class: 'stat' }, h('span', { class: 'sl', text: label }), h('strong', { text: value }), sub ? h('small', { text: sub }) : null, pct != null ? bar(pct) : null);
  }
  function inlineAdd(placeholder, onAdd) {
    var inp = h('input', { type: 'text', dir: 'auto', placeholder: placeholder, 'aria-label': placeholder });
    function go() { var v = inp.value.trim(); if (!v) return; onAdd(v); }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    return h('div', { class: 'inline-add' }, inp, h('button', { class: 'btn primary', type: 'button', onclick: go }, 'إضافة'));
  }
  function taskRow(t, ds) {
    var done = U.isDone(t, ds), proj = U.byId(S().projects, t.projectId), a = U.areaOf(t.areaId);
    var meta = h('span', { class: 'tmeta' });
    if (t.time) meta.append(h('span', { class: 'tag', text: t.time }));
    if (U.isRep(t)) meta.append(h('span', { class: 'tag', text: '↻' }));
    if (t.prio === 2) meta.append(h('span', { class: 'tag hot', text: 'عاجلة' })); else if (t.prio === 1) meta.append(h('span', { class: 'tag warm', text: 'مهمة' }));
    if (proj) meta.append(h('span', { class: 'tag', text: proj.name }));
    if (t.date && ds && t.date !== ds && !U.isRep(t)) meta.append(h('span', { class: 'tag', text: U.nice(t.date) }));
    return h('div', { class: 'trow' + (done ? ' done' : ''), style: a ? { '--c': a.color } : {} },
      h('button', { class: 'cb' + (done ? ' on' : ''), type: 'button', 'aria-label': done ? 'إلغاء الإنجاز' : 'إنجاز', onclick: function () { U.toggleTask(t, ds || t.date || U.today()); rerender(); } }, done ? '✓' : ''),
      h('button', { class: 'tmain', type: 'button', onclick: function () { U.editTask(t); } }, h('span', { class: 'ttitle', text: t.title, dir: 'auto' }), meta));
  }
  function barChart(data, opts) {
    opts = opts || {};
    var W = 600, H = opts.h || 150, pad = 22, n = data.length, max = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([opts.min || 1]));
    var bw = (W - pad) / n, g = svg('svg', { viewBox: '0 0 ' + W + ' ' + (H + 22), class: 'chart', role: 'img', 'aria-label': opts.label || 'رسم بياني' });
    [0.5, 1].forEach(function (f) { g.append(svg('line', { x1: 0, x2: W, y1: H - H * f * 0.9, y2: H - H * f * 0.9, class: 'grid' })); });
    data.forEach(function (d, i) {
      var bh = Math.max(d.v ? 3 : 0, (d.v / max) * H * 0.9), x = i * bw + 4;
      var r = svg('rect', { x: x, y: H - bh, width: Math.max(2, bw - 8), height: bh, rx: 3, class: 'bar-r' + (d.hi ? ' hi' : '') });
      r.append(svg('title', null, d.tip || (d.l + ': ' + d.v)));
      g.append(r);
      if (d.l != null && (n <= 16 || i % Math.ceil(n / 12) === 0)) g.append(svg('text', { x: x + (bw - 8) / 2, y: H + 15, class: 'ax', 'text-anchor': 'middle' }, d.l));
    });
    return g;
  }
  function heatmap(map, weeks, unit) {
    var end = U.today(), start = U.weekStart(U.addDays(end, -(weeks - 1) * 7));
    var cell = 13, gap = 3, W = weeks * (cell + gap), g = svg('svg', { viewBox: '0 0 ' + W + ' ' + (7 * (cell + gap)), class: 'heat', role: 'img', 'aria-label': 'خريطة النشاط' });
    var max = 1; Object.keys(map).forEach(function (k) { if (map[k] > max) max = map[k]; });
    for (var w = 0; w < weeks; w++) for (var d = 0; d < 7; d++) {
      var ds = U.addDays(start, w * 7 + d); if (ds > end) continue;
      var v = map[ds] || 0, lvl = v ? Math.min(4, Math.ceil(v / max * 4)) : 0;
      var r = svg('rect', { x: w * (cell + gap), y: d * (cell + gap), width: cell, height: cell, rx: 3, class: 'hc l' + lvl });
      r.append(svg('title', null, U.nice(ds) + ': ' + (unit === 'min' ? U.fmtMin(v) : v)));
      g.append(r);
    }
    return g;
  }
  function areaDonutList(counts) {
    var total = 0; Object.keys(counts).forEach(function (k) { total += counts[k]; });
    var box = h('div', { class: 'bars-list' });
    S().areas.concat([{ id: '', name: 'بدون مجال', color: '#8EA0B0' }]).forEach(function (a) {
      var v = counts[a.id] || 0; if (!v) return;
      box.append(h('div', { class: 'brow' }, h('span', { class: 'bl' }, h('b', { style: { background: a.color } }), a.name), bar(v / total * 100, a.color), h('span', { class: 'bv', text: v })));
    });
    if (!total) box.append(h('p', { class: 'muted', text: 'لا بيانات بعد.' }));
    return box;
  }

  /* ================= TODAY ================= */
  V.today = function (root) {
    var td = U.today(), hr = new Date().getHours();
    var greet = hr < 12 ? 'صباح الخير' : hr < 18 ? 'نهارك سعيد' : 'مساء الخير';
    var tasks = U.tasksOn(td), od = U.overdue();
    var doneN = tasks.filter(function (t) { return U.isDone(t, td); }).length;
    var mins = U.skillMinutes(null, td, td), goal = S().settings.dailyGoal || 120;
    var hb = S().habits, hbDone = hb.filter(function (x) { return x.log[td]; }).length;
    var pomos = S().sessions.filter(function (x) { return x.date === td && x.src === 'pomodoro'; }).length;
    root.append(head(greet + ' يا يوسف', U.nice(td), [btn('+ مهمة', function () { U.quickAdd('task'); }, 'primary'), btn('سجّل وقت دراسة', function () { U.openStudy(); })]));
    root.append(h('div', { class: 'stats' },
      stat('مهام اليوم', doneN + ' / ' + tasks.length, od.length ? od.length + ' متأخرة' : 'لا متأخرات', tasks.length ? doneN / tasks.length * 100 : 0),
      stat('العادات', hbDone + ' / ' + hb.length, null, hb.length ? hbDone / hb.length * 100 : 0),
      stat('وقت الدراسة', U.fmtMin(mins), 'الهدف ' + U.fmtMin(goal), mins / goal * 100),
      stat('جلسات التركيز', String(pomos), 'بومودورو اليوم')));

    var left = h('div', { class: 'col' }), right = h('div', { class: 'col' });
    var list = h('div', { class: 'tlist' });
    if (od.length) { list.append(h('h3', { class: 'gh bad', text: 'متأخرة' })); od.forEach(function (t) { list.append(taskRow(t, t.date)); }); list.append(h('h3', { class: 'gh', text: 'اليوم' })); }
    if (!tasks.length) list.append(empty('لا مهام لليوم. أضف أول مهمة من الأسفل.'));
    tasks.forEach(function (t) { list.append(taskRow(t, td)); });
    left.append(card('مهام اليوم', h('div', null, list, inlineAdd('أضف مهمة لليوم واضغط Enter', function (v) { U.addTask({ title: v, date: td }); rerender(); }))));

    var hl = h('div', { class: 'hlist' });
    if (!hb.length) hl.append(empty('لا عادات بعد.', btn('إضافة عادة', function () { OS.go('habits'); })));
    hb.forEach(function (x) {
      var on = !!x.log[td];
      hl.append(h('button', { class: 'hpill' + (on ? ' on' : ''), type: 'button', onclick: function () { if (on) delete x.log[td]; else x.log[td] = 1; save(); rerender(); } }, h('i', { text: on ? '✓' : '' }), h('span', { text: x.name, dir: 'auto' }), h('small', { text: U.habitStreak(x) ? '🔥' + U.habitStreak(x) : '' })));
    });
    right.append(card('عادات اليوم', hl));

    var P = S().pomo, pc = h('div', { class: 'pmini' }, h('div', { class: 'pclock', id: 'mini-clock', text: OS.pomo.clock(OS.pomo.left()) }), h('div', { class: 'pbtns' },
      btn(P.running ? 'إيقاف مؤقت' : 'ابدأ تركيزاً', function () { if (P.running) OS.pomo.pause(); else OS.pomo.start(); rerender(); }, 'primary'), btn('فتح المؤقت', function () { OS.go('pomodoro'); })));
    OS.tickHook = { el: pc, fn: function () { var c = U.$('#mini-clock'); if (c) c.textContent = OS.pomo.clock(OS.pomo.left()); } };
    right.append(card('بومودورو', pc));

    var ta = h('textarea', { rows: 2, dir: 'auto', placeholder: 'فكرة عابرة؟ اكتبها هنا (Ctrl+Enter للحفظ)' });
    function dump() { var v = ta.value.trim(); if (!v) return; S().notes.unshift({ id: U.uid(), kind: 'dump', text: v, at: Date.now() }); save(); ta.value = ''; U.toast('حُفظت في تفريغ الدماغ.'); }
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); dump(); } });
    right.append(card('تفريغ سريع', h('div', null, ta, h('div', { class: 'row-end' }, btn('حفظ', dump)))));

    var up = [];
    for (var i = 1; i <= 7; i++) { var d = U.addDays(td, i), n = U.tasksOn(d).length; if (n) up.push(h('button', { class: 'uprow', type: 'button', onclick: function (ds) { return function () { OS.go('calendar/' + ds); }; }(d) }, h('span', { text: U.nice(d) }), h('b', { text: n + ' مهمة' }))); }
    right.append(card('الأسبوع القادم', up.length ? h('div', { class: 'uplist' }, up) : h('p', { class: 'muted', text: 'لا مهام مجدولة في الأيام السبعة القادمة.' })));
    root.append(h('div', { class: 'two' }, left, right));
  };

  /* ================= CALENDAR ================= */
  var cal = { mode: 'month', date: null };
  V.calendar = function (root, arg) {
    if (arg && /^\d{4}-\d{2}-\d{2}$/.test(arg)) { cal.date = arg; cal.mode = 'week'; }
    if (!cal.date) cal.date = U.today();
    var td = U.today(), cur = U.parse(cal.date);
    var title = cal.mode === 'month' ? U.MONTHS[cur.getMonth()] + ' ' + cur.getFullYear() : 'أسبوع ' + U.nice(U.weekStart(cal.date));
    function step(n) {
      var d = U.parse(cal.date);
      if (cal.mode === 'month') { d.setDate(1); d.setMonth(d.getMonth() + n); } else d.setDate(d.getDate() + 7 * n);
      cal.date = U.ymd(d); rerender();
    }
    root.append(head('التقويم', title, [
      h('div', { class: 'seg' }, btn('شهر', function () { cal.mode = 'month'; rerender(); }, cal.mode === 'month' ? 'on' : ''), btn('أسبوع', function () { cal.mode = 'week'; rerender(); }, cal.mode === 'week' ? 'on' : '')),
      btn('›', function () { step(-1); }, 'ic'), btn('اليوم', function () { cal.date = td; rerender(); }), btn('‹', function () { step(1); }, 'ic'), btn('+ مهمة', function () { U.quickAdd('task'); }, 'primary')]));
    var hdr = h('div', { class: 'cal-h' });
    [6, 0, 1, 2, 3, 4, 5].forEach(function (d) { hdr.append(h('span', { text: U.DAYS[d] })); });
    var grid = h('div', { class: 'cal-g ' + cal.mode });
    var start, count;
    if (cal.mode === 'month') { var f = U.parse(cal.date); f.setDate(1); start = U.weekStart(U.ymd(f)); var last = new Date(f.getFullYear(), f.getMonth() + 1, 0); count = Math.ceil((Math.round((last - U.parse(start)) / 864e5) + 1) / 7) * 7; }
    else { start = U.weekStart(cal.date); count = 7; }
    var mins = U.minutesByDay();
    for (var i = 0; i < count; i++) {
      var ds = U.addDays(start, i), d = U.parse(ds), ts = U.tasksOn(ds);
      var out = cal.mode === 'month' && d.getMonth() !== cur.getMonth();
      var cell = h('div', { class: 'cell' + (ds === td ? ' today' : '') + (out ? ' out' : ''), tabindex: 0, role: 'button', 'aria-label': U.nice(ds), onclick: function (x) { return function () { dayModal(x); }; }(ds), onkeydown: function (x) { return function (e) { if (e.key === 'Enter') dayModal(x); }; }(ds) },
        h('div', { class: 'cn' }, h('b', { text: d.getDate() }), mins[ds] ? h('small', { text: U.fmtMin(mins[ds]) }) : null));
      var max = cal.mode === 'week' ? 12 : 3;
      ts.slice(0, max).forEach(function (t) {
        var a = U.areaOf(t.areaId);
        cell.append(h('div', { class: 'cchip' + (U.isDone(t, ds) ? ' done' : ''), style: { '--c': a ? a.color : 'var(--accent)' } }, (t.time ? t.time + ' ' : '') + t.title));
      });
      if (ts.length > max) cell.append(h('div', { class: 'more', text: '+' + (ts.length - max) }));
      grid.append(cell);
    }
    root.append(h('div', { class: 'calwrap' }, hdr, grid));
  };
  function dayModal(ds) {
    var box = h('div');
    function draw() {
      box.textContent = '';
      var ts = U.tasksOn(ds);
      var l = h('div', { class: 'tlist' });
      if (!ts.length) l.append(h('p', { class: 'muted', text: 'لا مهام في هذا اليوم.' }));
      ts.forEach(function (t) {
        var done = U.isDone(t, ds);
        l.append(h('div', { class: 'trow' + (done ? ' done' : '') },
          h('button', { class: 'cb' + (done ? ' on' : ''), type: 'button', onclick: function () { U.toggleTask(t, ds); draw(); rerender(); } }, done ? '✓' : ''),
          h('button', { class: 'tmain', type: 'button', onclick: function () { dlg.close(); U.editTask(t); } }, h('span', { class: 'ttitle', text: t.title, dir: 'auto' }), t.time ? h('span', { class: 'tmeta' }, h('span', { class: 'tag', text: t.time })) : null)));
      });
      var m = U.skillMinutes(null, ds, ds);
      box.append(l);
      if (m) box.append(h('p', { class: 'muted', text: 'وقت الدراسة في هذا اليوم: ' + U.fmtMin(m) }));
      box.append(inlineAdd('أضف مهمة لهذا اليوم', function (v) { U.addTask({ title: v, date: ds }); draw(); rerender(); }));
    }
    draw();
    var dlg = U.modal(U.nice(ds), box, [], { noFocus: true });
  }

  /* ================= TASKS ================= */
  var tf = { filter: 'open', area: '', q: '' };
  V.tasks = function (root) {
    root.append(head('المهام', 'كل ما عليك في مكان واحد', [btn('+ مهمة', function () { U.quickAdd('task'); }, 'primary')]));
    var q = h('input', { type: 'search', placeholder: 'بحث في المهام', dir: 'auto', value: tf.q });
    q.addEventListener('input', function () { tf.q = q.value; var pos = q.selectionStart; rerender(); var n = U.$('#view input[type=search]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    var area = h('select'); U.areaOptions('كل المجالات').forEach(function (o) { area.append(h('option', { value: o[0], text: o[1] })); }); area.value = tf.area;
    area.addEventListener('change', function () { tf.area = area.value; rerender(); });
    var seg = h('div', { class: 'seg' });
    [['open', 'المفتوحة'], ['today', 'اليوم'], ['done', 'المنجزة'], ['all', 'الكل']].forEach(function (f) { seg.append(btn(f[1], function () { tf.filter = f[0]; rerender(); }, tf.filter === f[0] ? 'on' : '')); });
    root.append(h('div', { class: 'toolbar' }, seg, area, q));
    var td = U.today(), all = S().tasks.filter(function (t) {
      if (tf.area && t.areaId !== tf.area) return false;
      if (tf.q && (t.title + ' ' + t.notes).toLowerCase().indexOf(tf.q.toLowerCase()) < 0) return false;
      return true;
    });
    function sec(title, arr, ds, cls) {
      if (!arr.length) return;
      var l = h('div', { class: 'tlist' }); arr.forEach(function (t) { l.append(taskRow(t, ds || t.date || td)); });
      root.append(h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { class: cls || '', text: title }), h('span', { class: 'muted', text: arr.length })), l));
    }
    var openNR = all.filter(function (t) { return !U.isRep(t) && t.status !== 'done'; });
    if (tf.filter === 'open' || tf.filter === 'all') {
      sec('متأخرة', openNR.filter(function (t) { return t.date && t.date < td; }).sort(function (a, b) { return a.date.localeCompare(b.date); }), null, 'bad');
      sec('اليوم', all.filter(function (t) { return U.occurs(t, td) && !U.isDone(t, td); }).sort(U.byTime), td);
      sec('قادمة', openNR.filter(function (t) { return t.date && t.date > td; }).sort(function (a, b) { return a.date.localeCompare(b.date); }));
      sec('متكررة', all.filter(function (t) { return U.isRep(t) && !U.occurs(t, td); }), td);
      sec('بدون تاريخ', openNR.filter(function (t) { return !t.date; }));
    }
    if (tf.filter === 'today') { sec('اليوم', all.filter(function (t) { return U.occurs(t, td); }).sort(U.byTime), td); }
    if (tf.filter === 'done' || tf.filter === 'all') {
      sec('منجزة', all.filter(function (t) { return !U.isRep(t) && t.status === 'done'; }).sort(function (a, b) { return (b.doneAt || 0) - (a.doneAt || 0); }).slice(0, 60));
    }
    if (!root.querySelector('.card')) root.append(empty('لا توجد مهام هنا.'));
  };

  /* ================= PROJECTS ================= */
  var COLS = [['todo', 'للتنفيذ'], ['doing', 'قيد العمل'], ['done', 'منجز']];
  V.projects = function (root, arg) {
    var proj = arg && U.byId(S().projects, arg);
    if (proj) return projectBoard(root, proj);
    root.append(head('المشاريع', 'لوحة لكل مشروع بثلاثة أعمدة', [btn('+ مشروع', function () { editProject(); }, 'primary')]));
    if (!S().projects.length) { root.append(empty('لا مشاريع بعد. المشروع هو أي هدف له عدة خطوات.', btn('أنشئ أول مشروع', function () { editProject(); }, 'primary'))); return; }
    var g = h('div', { class: 'cards' });
    S().projects.forEach(function (p) {
      var ts = S().tasks.filter(function (t) { return t.projectId === p.id; }), dn = ts.filter(function (t) { return t.status === 'done'; }).length;
      g.append(h('a', { class: 'pcard', href: '#projects/' + p.id, style: { '--c': p.color || 'var(--accent)' } }, h('h3', { text: p.name, dir: 'auto' }), p.desc ? h('p', { class: 'muted', text: p.desc, dir: 'auto' }) : null, areaChip(p.areaId), bar(ts.length ? dn / ts.length * 100 : 0, p.color), h('small', { class: 'muted', text: dn + ' من ' + ts.length + ' مهمة' })));
    });
    root.append(g);
  };
  function editProject(p) {
    var isNew = !p; p = p || { name: '', desc: '', areaId: '', color: U.AREA_COLORS[S().projects.length % 10] };
    U.form(isNew ? 'مشروع جديد' : 'تعديل المشروع', [
      { k: 'name', label: 'الاسم', full: true }, { k: 'desc', label: 'وصف قصير', type: 'textarea', full: true },
      { k: 'areaId', label: 'المجال', type: 'select', options: U.areaOptions() }, { k: 'color', label: 'اللون', type: 'color' }
    ], p, function (o) {
      if (!o.name) return false;
      if (isNew) { var np = { id: U.uid(), name: o.name, desc: o.desc, areaId: o.areaId, color: o.color }; S().projects.push(np); save(); OS.go('projects/' + np.id); }
      else { Object.assign(p, o); save(); rerender(); }
    }, isNew ? null : function () {
      S().tasks = S().tasks.filter(function (t) { return t.projectId !== p.id; });
      S().projects.splice(S().projects.indexOf(p), 1); save(); OS.go('projects');
    });
  }
  function projectBoard(root, p) {
    root.append(head(p.name, p.desc || 'مشروع', [btn('→ كل المشاريع', function () { OS.go('projects'); }), btn('تعديل', function () { editProject(p); })]));
    var board = h('div', { class: 'board' });
    COLS.forEach(function (c) {
      var ts = S().tasks.filter(function (t) { return t.projectId === p.id && (t.status || 'todo') === c[0]; });
      var list = h('div', { class: 'klist', 'data-col': c[0] });
      list.addEventListener('dragover', function (e) { e.preventDefault(); list.classList.add('over'); });
      list.addEventListener('dragleave', function () { list.classList.remove('over'); });
      list.addEventListener('drop', function (e) {
        e.preventDefault(); list.classList.remove('over');
        var t = U.byId(S().tasks, e.dataTransfer.getData('text/plain'));
        if (t) { t.status = c[0]; t.doneAt = c[0] === 'done' ? Date.now() : 0; save(); rerender(); }
      });
      ts.forEach(function (t) {
        var k = h('div', { class: 'kcard', draggable: 'true' }, h('button', { class: 'kt', type: 'button', text: t.title, dir: 'auto', onclick: function () { U.editTask(t); } }),
          h('div', { class: 'kmeta' }, t.date ? h('span', { class: 'tag', text: U.nice(t.date) }) : null, t.prio === 2 ? h('span', { class: 'tag hot', text: 'عاجلة' }) : null,
            h('span', { class: 'kmove' }, COLS.map(function (m) { return m[0] === c[0] ? null : h('button', { class: 'mini', type: 'button', title: m[1], onclick: function () { t.status = m[0]; t.doneAt = m[0] === 'done' ? Date.now() : 0; save(); rerender(); } }, m[1]); }))));
        k.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; });
        list.append(k);
      });
      board.append(h('div', { class: 'kcol' }, h('div', { class: 'kh' }, h('b', { text: c[1] }), h('span', { text: ts.length })), list,
        inlineAdd('مهمة جديدة', function (v) { U.addTask({ title: v, projectId: p.id, areaId: p.areaId, status: c[0] }); rerender(); })));
    });
    root.append(board);
  }

  /* ================= HABITS ================= */
  V.habits = function (root) {
    root.append(head('العادات', 'اضغط على المربع لتسجيل اليوم', [btn('+ عادة', function () { editHabit(); }, 'primary')]));
    if (!S().habits.length) { root.append(empty('ابدأ بعادة واحدة صغيرة. الاستمرار أهم من الحجم.', btn('أضف عادة', function () { editHabit(); }, 'primary'))); return; }
    var td = U.today(), days = []; for (var i = 13; i >= 0; i--) days.push(U.addDays(td, -i));
    var wrap = h('div', { class: 'htable' });
    var hd = h('div', { class: 'hrow hh' }, h('span', { class: 'hn' }), h('span', { class: 'hd' }, days.map(function (d) { return h('i', { class: d === td ? 'tdy' : '', text: U.parse(d).getDate(), title: U.nice(d) }); })), h('span', { class: 'hs', text: 'سلسلة' }), h('span', { class: 'hs', text: '30 يوماً' }));
    wrap.append(hd);
    S().habits.forEach(function (x) {
      var rate = 0; for (var j = 0; j < 30; j++) if (x.log[U.addDays(td, -j)]) rate++;
      wrap.append(h('div', { class: 'hrow' }, h('button', { class: 'hn', type: 'button', onclick: function () { editHabit(x); } }, h('span', { text: x.name, dir: 'auto' }), areaChip(x.areaId)),
        h('span', { class: 'hd' }, days.map(function (d) { return h('button', { class: 'hbox' + (x.log[d] ? ' on' : '') + (d === td ? ' tdy' : ''), type: 'button', 'aria-label': x.name + ' ' + U.nice(d), 'aria-pressed': String(!!x.log[d]), onclick: function () { if (x.log[d]) delete x.log[d]; else x.log[d] = 1; save(); rerender(); } }); })),
        h('span', { class: 'hs', text: U.habitStreak(x) ? '🔥 ' + U.habitStreak(x) : '0' }), h('span', { class: 'hs', text: Math.round(rate / 30 * 100) + '%' })));
    });
    root.append(h('div', { class: 'card' }, wrap));
  };
  function editHabit(x) {
    var isNew = !x; x = x || { name: '', areaId: '' };
    U.form(isNew ? 'عادة جديدة' : 'تعديل العادة', [{ k: 'name', label: 'اسم العادة', full: true }, { k: 'areaId', label: 'المجال', type: 'select', options: U.areaOptions() }], x, function (o) {
      if (!o.name) return false;
      if (isNew) S().habits.push({ id: U.uid(), name: o.name, areaId: o.areaId, log: {} }); else Object.assign(x, o);
      save(); rerender();
    }, isNew ? null : function () { S().habits.splice(S().habits.indexOf(x), 1); save(); });
  }

  /* ================= SKILLS & STUDY ================= */
  V.skills = function (root) {
    var td = U.today(), ws = U.weekStart(td), total = U.skillMinutes(), wk = U.skillMinutes(null, ws, td);
    root.append(head('المهارات والدراسة', 'سجّل كل ساعة تتعلمها وشاهد تقدمك', [btn('+ مهارة', function () { editSkill(); }), btn('سجّل وقت دراسة', function () { U.openStudy(); }, 'primary')]));
    root.append(h('div', { class: 'stats' }, stat('الإجمالي', U.hours(total) + ' ساعة', S().sessions.length + ' جلسة'), stat('هذا الأسبوع', U.fmtMin(wk), 'منذ السبت'), stat('اليوم', U.fmtMin(U.skillMinutes(null, td, td)), 'الهدف ' + U.fmtMin(S().settings.dailyGoal), U.skillMinutes(null, td, td) / S().settings.dailyGoal * 100), stat('المهارات', String(S().skills.length))));
    if (!S().skills.length) root.append(empty('أضف مهارة تتعلمها لتبدأ بتسجيل الوقت.', btn('أضف مهارة', function () { editSkill(); }, 'primary')));
    var g = h('div', { class: 'cards' });
    S().skills.forEach(function (s) {
      var m = U.skillMinutes(s.id), tgt = (s.target || 0) * 60, wm = U.skillMinutes(s.id, ws, td);
      var lvl = h('input', { type: 'range', min: 0, max: 100, step: 5, value: s.level || 0, 'aria-label': 'مستوى ' + s.name });
      var lbl = h('b', { text: (s.level || 0) + '%' });
      lvl.addEventListener('input', function () { lbl.textContent = lvl.value + '%'; });
      lvl.addEventListener('change', function () { s.level = +lvl.value; save(); });
      var a = U.areaOf(s.areaId);
      g.append(h('div', { class: 'scard', style: { '--c': a ? a.color : 'var(--accent)' } },
        h('div', { class: 'sh' }, h('h3', { text: s.name, dir: 'auto' }), h('button', { class: 'mini', type: 'button', onclick: function () { editSkill(s); } }, 'تعديل')),
        areaChip(s.areaId),
        h('div', { class: 'srow' }, h('span', { text: 'الوقت المسجّل' }), h('b', { text: U.fmtMin(m) })),
        tgt ? h('div', null, bar(m / tgt * 100, a && a.color), h('small', { class: 'muted', text: Math.round(m / tgt * 100) + '% من هدف ' + s.target + ' ساعة' })) : null,
        h('div', { class: 'srow' }, h('span', { text: 'هذا الأسبوع' }), h('b', { text: U.fmtMin(wm) })),
        h('div', { class: 'srow' }, h('span', { text: 'مستوى الإتقان' }), lbl), lvl,
        h('div', { class: 'sbtns' }, btn('+ سجّل وقتاً', function () { U.openStudy(s.id); }, 'primary'), btn('ابدأ بومودورو', function () { S().pomo.skillId = s.id; save(); OS.go('pomodoro'); }))));
    });
    root.append(g);
    var days = [], mm = U.minutesByDay();
    for (var i = 13; i >= 0; i--) { var d = U.addDays(td, -i); days.push({ l: U.parse(d).getDate(), v: Math.round((mm[d] || 0) / 6) / 10, hi: d === td, tip: U.nice(d) + ': ' + U.fmtMin(mm[d] || 0) }); }
    root.append(h('div', { class: 'two even' }, card('آخر 14 يوماً (بالساعات)', barChart(days, { label: 'ساعات الدراسة اليومية' })), card('النشاط خلال 20 أسبوعاً', heatmap(mm, 20, 'min'))));
    var log = h('div', { class: 'slog' });
    var rec = S().sessions.slice().sort(function (a, b) { return b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0); }).slice(0, 40);
    if (!rec.length) log.append(h('p', { class: 'muted', text: 'لا جلسات مسجّلة بعد.' }));
    rec.forEach(function (x) {
      var sk = U.byId(S().skills, x.skillId);
      log.append(h('div', { class: 'logrow' }, h('span', { class: 'ld', text: U.nice(x.date) }), h('b', { text: sk ? sk.name : 'عام', dir: 'auto' }), h('span', { class: 'lm', text: U.fmtMin(x.minutes) }), h('span', { class: 'ln muted', text: (x.src === 'pomodoro' ? '◔ ' : '') + (x.note || ''), dir: 'auto' }),
        h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف الجلسة', onclick: function () { U.confirmBox('حذف هذه الجلسة؟', function () { S().sessions.splice(S().sessions.indexOf(x), 1); save(); rerender(); }); } }, '✕')));
    });
    root.append(card('سجل الجلسات', log));
  };
  function editSkill(s) {
    var isNew = !s; s = s || { name: '', areaId: 'a1', target: 50, level: 0 };
    U.form(isNew ? 'مهارة جديدة' : 'تعديل المهارة', [{ k: 'name', label: 'اسم المهارة', full: true }, { k: 'areaId', label: 'المجال', type: 'select', options: U.areaOptions() }, { k: 'target', label: 'هدف الساعات (اختياري)', type: 'number', min: 0 }], s, function (o) {
      if (!o.name) return false;
      if (isNew) S().skills.push({ id: U.uid(), name: o.name, areaId: o.areaId, target: o.target, level: 0 }); else Object.assign(s, o);
      save(); rerender();
    }, isNew ? null : function () { S().skills.splice(S().skills.indexOf(s), 1); S().sessions.forEach(function (x) { if (x.skillId === s.id) x.skillId = ''; }); save(); });
  }

  /* ================= POMODORO ================= */
  V.pomodoro = function (root) {
    var P = S().pomo, PO = OS.pomo;
    root.append(head('بومودورو', 'كل جلسة تركيز تُسجَّل تلقائياً في وقت الدراسة'));
    var seg = h('div', { class: 'seg' });
    ['work', 'short', 'long'].forEach(function (m) { seg.append(btn(PO.MODE_NAME[m], function () { if (P.running) { U.toast('أوقف المؤقت أولاً.'); return; } PO.set(m); }, P.mode === m ? 'on' : '')); });
    var R = 120, C = 2 * Math.PI * R, ring = svg('circle', { cx: 140, cy: 140, r: R, class: 'ring-f', 'stroke-dasharray': C, transform: 'rotate(-90 140 140)' });
    var clock = svg('text', { x: 140, y: 152, 'text-anchor': 'middle', class: 'ring-t' }, PO.clock(PO.left()));
    var big = svg('svg', { viewBox: '0 0 280 280', class: 'ring', role: 'timer', 'aria-label': 'مؤقت' }, svg('circle', { cx: 140, cy: 140, r: R, class: 'ring-b' }), ring, clock);
    function paint() {
      var left = PO.left(), tot = PO.secs(P.mode);
      clock.textContent = PO.clock(left);
      ring.setAttribute('stroke-dashoffset', C * (1 - (tot - left) / tot));
    }
    paint();
    OS.tickHook = { el: big, fn: paint };
    var skill = h('select'); U.skillOptions().forEach(function (o) { skill.append(h('option', { value: o[0], text: o[0] ? o[1] : 'بدون مهارة محددة' })); }); skill.value = P.skillId || '';
    skill.addEventListener('change', function () { P.skillId = skill.value; save(); });
    var lab = h('input', { type: 'text', dir: 'auto', placeholder: 'على ماذا ستركّز؟ (اختياري)', value: P.label || '' });
    lab.addEventListener('input', function () { P.label = lab.value; save(); });
    var dots = h('div', { class: 'cyc' }); for (var i = 0; i < 4; i++) dots.append(h('i', { class: i < (P.cycle % 4) ? 'on' : '' }));
    var ctr = h('div', { class: 'pctrl' }, btn(P.running ? 'إيقاف مؤقت' : (PO.left() < PO.secs(P.mode) ? 'متابعة' : 'ابدأ'), function () { if (P.running) PO.pause(); else PO.start(); }, 'primary big'),
      btn(P.mode === 'work' ? 'إنهاء وتسجيل ما مضى' : 'تخطّ الاستراحة', function () { PO.finishEarly(); }), btn('إعادة', function () { PO.set(P.mode); }));
    root.append(h('div', { class: 'pomo-view two even' },
      h('section', { class: 'card pbig' }, seg, big, dots, ctr),
      h('div', { class: 'col' }, card('الإعداد', h('div', { class: 'fgrid' }, h('label', { class: 'field full' }, h('span', { text: 'المهارة' }), skill), h('label', { class: 'field full' }, h('span', { text: 'التركيز' }), lab))),
        card('جلسات اليوم', todaySessions()))));
  };
  function todaySessions() {
    var td = U.today(), l = h('div', { class: 'slog' }), ss = S().sessions.filter(function (x) { return x.date === td; });
    if (!ss.length) l.append(h('p', { class: 'muted', text: 'لا جلسات اليوم بعد.' }));
    ss.forEach(function (x) { var sk = U.byId(S().skills, x.skillId); l.append(h('div', { class: 'logrow' }, h('b', { text: sk ? sk.name : 'عام', dir: 'auto' }), h('span', { class: 'lm', text: U.fmtMin(x.minutes) }), h('span', { class: 'ln muted', text: x.note || '', dir: 'auto' }))); });
    return l;
  }
  OS.on('pomo', function () { if (U.$('.pomo-view') || U.$('#mini-clock')) OS.render(); });
  OS.on('tick', function () {
    var t = OS.tickHook;
    if (!t) return;
    if (!t.el.isConnected) { OS.tickHook = null; return; }
    t.fn();
  });

  /* ================= WHEEL ================= */
  V.wheel = function (root) {
    var A = S().areas;
    root.append(head('عجلة الحياة', 'قيّم كل مجال من 1 إلى 10 بصدق، ثم احفظ لقطة لمقارنتها لاحقاً', [btn('إدارة المجالات', function () { manageAreas(); }), btn('احفظ لقطة اليوم', function () {
      S().wheelHistory.push({ date: U.today(), scores: A.reduce(function (o, a) { o[a.id] = a.score; return o; }, {}) }); save(); U.toast('حُفظت اللقطة.'); rerender();
    }, 'primary')]));
    if (A.length < 3) { root.append(empty('تحتاج 3 مجالات على الأقل.', btn('إدارة المجالات', manageAreas))); return; }
    var cx = 200, cy = 200, R = 150, n = A.length, g = svg('svg', { viewBox: '-40 0 480 400', class: 'radar', role: 'img', 'aria-label': 'عجلة الحياة' });
    function pt(i, v) { var ang = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * v / 10; return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)]; }
    for (var k = 2; k <= 10; k += 2) g.append(svg('polygon', { points: A.map(function (a, i) { return pt(i, k).join(','); }).join(' '), class: 'rg' }));
    A.forEach(function (a, i) { var p = pt(i, 10), l = pt(i, 11.8); g.append(svg('line', { x1: cx, y1: cy, x2: p[0], y2: p[1], class: 'rg' })); g.append(svg('text', { x: l[0], y: l[1] + 4, 'text-anchor': 'middle', class: 'rl' }, a.name.length > 14 ? a.name.slice(0, 13) + '…' : a.name)); });
    var hist = S().wheelHistory;
    if (hist.length) { var last = hist[hist.length - 1]; g.append(svg('polygon', { points: A.map(function (a, i) { return pt(i, last.scores[a.id] || 0).join(','); }).join(' '), class: 'rprev' })); }
    g.append(svg('polygon', { points: A.map(function (a, i) { return pt(i, a.score).join(','); }).join(' '), class: 'rpoly' }));
    A.forEach(function (a, i) { var p = pt(i, a.score); g.append(svg('circle', { cx: p[0], cy: p[1], r: 4.5, fill: a.color, class: 'rdot' })); });
    var sl = h('div', { class: 'sliders' });
    A.forEach(function (a) {
      var v = h('b', { text: a.score }), r = h('input', { type: 'range', min: 1, max: 10, step: 1, value: a.score, 'aria-label': a.name });
      r.addEventListener('input', function () { v.textContent = r.value; });
      r.addEventListener('change', function () { a.score = +r.value; save(); rerender(); });
      sl.append(h('div', { class: 'srow2' }, h('span', { class: 'bl' }, h('b', { style: { background: a.color } }), a.name), r, v));
    });
    var avg = (A.reduce(function (s, a) { return s + a.score; }, 0) / n).toFixed(1);
    var low = A.slice().sort(function (a, b) { return a.score - b.score; })[0];
    root.append(h('div', { class: 'two even' }, card('عجلتك الآن', h('div', null, g, h('p', { class: 'muted ctr', text: 'المتوسط ' + avg + ' / 10 · الأضعف: ' + low.name + (hist.length ? ' · الخط المنقط = آخر لقطة' : '') }))), card('التقييم', sl)));
    if (hist.length) {
      var hl = h('div', { class: 'slog' });
      hist.slice().reverse().slice(0, 12).forEach(function (hh, idx, arr) {
        var vals = A.map(function (a) { return hh.scores[a.id]; }).filter(function (x) { return x != null; }), av = vals.length ? (vals.reduce(function (s, x) { return s + x; }, 0) / vals.length).toFixed(1) : '-';
        hl.append(h('div', { class: 'logrow' }, h('span', { class: 'ld', text: U.nice(hh.date) }), h('b', { text: 'المتوسط ' + av }), h('span', { class: 'ln muted', text: A.map(function (a) { return a.name + ' ' + (hh.scores[a.id] != null ? hh.scores[a.id] : '-'); }).join(' · ') }),
          h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف', onclick: function () { S().wheelHistory.splice(hist.indexOf(hh), 1); save(); rerender(); } }, '✕')));
      });
      root.append(card('اللقطات السابقة', hl));
    }
  };
  function manageAreas() {
    var box = h('div');
    function draw() {
      box.textContent = '';
      S().areas.forEach(function (a) {
        var nm = h('input', { type: 'text', value: a.name, dir: 'auto', 'aria-label': 'اسم المجال' }), cl = h('input', { type: 'color', value: a.color, 'aria-label': 'اللون' });
        nm.addEventListener('change', function () { if (nm.value.trim()) { a.name = nm.value.trim(); save(); } });
        cl.addEventListener('change', function () { a.color = cl.value; save(); });
        box.append(h('div', { class: 'arow' }, cl, nm, h('button', { class: 'mini', type: 'button', onclick: function () {
          U.confirmBox('حذف المجال "' + a.name + '"؟ لن تُحذف المهام المرتبطة به.', function () { S().areas.splice(S().areas.indexOf(a), 1); save(); draw(); rerender(); });
        } }, '✕')));
      });
      box.append(inlineAdd('اسم مجال جديد', function (v) { S().areas.push({ id: U.uid(), name: v, color: U.AREA_COLORS[S().areas.length % 10], score: 5 }); save(); draw(); rerender(); }));
    }
    draw();
    U.modal('المجالات', box, [], { noFocus: true });
  }

  /* ================= NOTES / BRAIN DUMP ================= */
  var nf = 'all';
  V.notes = function (root) {
    root.append(head('تفريغ الدماغ والملاحظات', 'أفرغ أولاً، ورتّب لاحقاً', [btn('+ ملاحظة', function () { editNote(); }, 'primary')]));
    var ta = h('textarea', { rows: 3, dir: 'auto', placeholder: 'اكتب أي شيء يشغل بالك. كل سطر فكرة مستقلة. (Ctrl+Enter للحفظ)' });
    function dump() {
      var lines = ta.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      if (!lines.length) return;
      lines.reverse().forEach(function (l) { S().notes.unshift({ id: U.uid(), kind: 'dump', text: l, at: Date.now() }); });
      save(); rerender();
    }
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); dump(); } });
    root.append(card(null, h('div', null, ta, h('div', { class: 'row-end' }, btn('أفرغ', dump, 'primary')))));
    var seg = h('div', { class: 'seg' });
    [['all', 'الكل'], ['dump', 'أفكار'], ['note', 'ملاحظات']].forEach(function (f) { seg.append(btn(f[1], function () { nf = f[0]; rerender(); }, nf === f[0] ? 'on' : '')); });
    root.append(h('div', { class: 'toolbar' }, seg));
    var items = S().notes.filter(function (n) { return nf === 'all' || n.kind === nf; });
    if (!items.length) root.append(empty('لا شيء هنا بعد.'));
    var g = h('div', { class: 'notes' });
    items.forEach(function (n) {
      var c = h('article', { class: 'note ' + n.kind },
        n.title ? h('h3', { text: n.title, dir: 'auto' }) : null,
        h('p', { text: n.text, dir: 'auto' }),
        h('div', { class: 'nfoot' }, h('small', { class: 'muted', text: new Date(n.at).toLocaleDateString('en-GB') }),
          h('span', { class: 'nbtn' },
            n.kind === 'dump' ? h('button', { class: 'mini', type: 'button', onclick: function () { U.addTask({ title: n.text.slice(0, 140), date: U.today() }); S().notes.splice(S().notes.indexOf(n), 1); save(); U.toast('تحوّلت إلى مهمة لليوم.'); rerender(); } }, '→ مهمة') : null,
            n.kind === 'dump' ? h('button', { class: 'mini', type: 'button', onclick: function () { n.kind = 'note'; n.title = ''; save(); rerender(); } }, '→ ملاحظة') : h('button', { class: 'mini', type: 'button', onclick: function () { editNote(n); } }, 'تعديل'),
            h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف', onclick: function () { S().notes.splice(S().notes.indexOf(n), 1); save(); rerender(); } }, '✕'))));
      g.append(c);
    });
    root.append(g);
  };
  function editNote(n) {
    var isNew = !n; n = n || { title: '', text: '' };
    U.form(isNew ? 'ملاحظة جديدة' : 'تعديل الملاحظة', [{ k: 'title', label: 'العنوان', full: true }, { k: 'text', label: 'النص', type: 'textarea', rows: 8, full: true }], n, function (o) {
      if (!o.title && !o.text) return false;
      if (isNew) S().notes.unshift({ id: U.uid(), kind: 'note', title: o.title, text: o.text, at: Date.now() }); else Object.assign(n, o);
      save(); rerender();
    });
  }

  /* ================= LISTS ================= */
  V.lists = function (root) {
    root.append(head('القوائم', 'قوائم مرنة: مشتريات، كتب للقراءة، أفلام، أي شيء', [btn('+ قائمة', function () {
      U.form('قائمة جديدة', [{ k: 'name', label: 'اسم القائمة', full: true }], {}, function (o) { if (!o.name) return false; S().lists.push({ id: U.uid(), name: o.name, items: [] }); save(); rerender(); });
    }, 'primary')]));
    if (!S().lists.length) { root.append(empty('لا قوائم بعد.')); return; }
    var g = h('div', { class: 'cards lists' });
    S().lists.forEach(function (l) {
      var body = h('div', { class: 'tlist' });
      l.items.forEach(function (it) {
        body.append(h('div', { class: 'trow' + (it.done ? ' done' : '') }, h('button', { class: 'cb' + (it.done ? ' on' : ''), type: 'button', onclick: function () { it.done = !it.done; save(); rerender(); } }, it.done ? '✓' : ''),
          h('span', { class: 'tmain static' }, h('span', { class: 'ttitle', text: it.t, dir: 'auto' })), h('button', { class: 'mini', type: 'button', 'aria-label': 'حذف', onclick: function () { l.items.splice(l.items.indexOf(it), 1); save(); rerender(); } }, '✕')));
      });
      var dn = l.items.filter(function (x) { return x.done; }).length;
      g.append(h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { text: l.name, dir: 'auto' }), h('span', { class: 'muted', text: dn + '/' + l.items.length })), body,
        inlineAdd('عنصر جديد', function (v) { l.items.push({ t: v, done: false }); save(); rerender(); }),
        h('div', { class: 'row-end' }, dn ? h('button', { class: 'mini', type: 'button', onclick: function () { l.items = l.items.filter(function (x) { return !x.done; }); save(); rerender(); } }, 'امسح المنجز') : null,
          h('button', { class: 'mini', type: 'button', onclick: function () { U.form('تعديل القائمة', [{ k: 'name', label: 'الاسم', full: true }], l, function (o) { if (!o.name) return false; l.name = o.name; save(); rerender(); }, function () { S().lists.splice(S().lists.indexOf(l), 1); save(); }); } }, 'تعديل'))));
    });
    root.append(g);
  };

  /* ================= STATS ================= */
  V.stats = function (root) {
    var td = U.today(), mm = U.minutesByDay(), s30 = U.skillMinutes(null, U.addDays(td, -29), td), ws = U.weekStart(td), lw = U.addDays(ws, -7);
    var thisW = U.skillMinutes(null, ws, td), lastW = U.skillMinutes(null, lw, U.addDays(ws, -1));
    var doneTasks = S().tasks.reduce(function (n, t) { return n + (U.isRep(t) ? (t.doneDates || []).length : (t.status === 'done' ? 1 : 0)); }, 0);
    var done30 = S().tasks.reduce(function (n, t) {
      if (U.isRep(t)) return n + (t.doneDates || []).filter(function (d) { return d >= U.addDays(td, -29); }).length;
      return n + (t.status === 'done' && t.doneAt >= Date.now() - 30 * 864e5 ? 1 : 0);
    }, 0);
    var best = S().habits.reduce(function (m, x) { return Math.max(m, U.habitStreak(x)); }, 0);
    var pomoN = S().sessions.filter(function (x) { return x.src === 'pomodoro'; }).length;
    root.append(head('الإحصاءات', 'أرقامك الحقيقية'));
    var diff = lastW ? Math.round((thisW - lastW) / lastW * 100) : null;
    root.append(h('div', { class: 'stats' }, stat('إجمالي الدراسة', U.hours(U.skillMinutes()) + ' ساعة'), stat('آخر 30 يوماً', U.hours(s30) + ' ساعة', 'بمعدل ' + U.fmtMin(s30 / 30) + ' يومياً'),
      stat('هذا الأسبوع', U.fmtMin(thisW), diff == null ? '' : (diff >= 0 ? '▲ ' : '▼ ') + Math.abs(diff) + '% عن الماضي'), stat('جلسات بومودورو', String(pomoN)),
      stat('مهام منجزة', String(doneTasks), done30 + ' في 30 يوماً'), stat('أطول سلسلة عادات', String(best), 'يوم متتالٍ')));
    var days = []; for (var i = 29; i >= 0; i--) { var d = U.addDays(td, -i); days.push({ l: U.parse(d).getDate(), v: Math.round((mm[d] || 0) / 6) / 10, hi: d === td, tip: U.nice(d) + ': ' + U.fmtMin(mm[d] || 0) }); }
    var wd = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
    Object.keys(mm).forEach(function (k) { var x = (U.parse(k).getDay() + 1) % 7; wd[x] += mm[k]; cnt[x]++; });
    var wdata = [6, 0, 1, 2, 3, 4, 5].map(function (dw, idx) { return { l: U.DAYS[dw].replace('ال', ''), v: cnt[idx] ? Math.round(wd[idx] / cnt[idx] / 6) / 10 : 0 }; });
    root.append(h('div', { class: 'two even' }, card('الدراسة خلال 30 يوماً (ساعات)', barChart(days)), card('متوسط الدراسة حسب اليوم (ساعات)', barChart(wdata, { h: 130 }))));
    var sk = h('div', { class: 'bars-list' }), tot = U.skillMinutes() || 1;
    S().skills.map(function (s) { return [s, U.skillMinutes(s.id)]; }).sort(function (a, b) { return b[1] - a[1]; }).forEach(function (r) {
      var a = U.areaOf(r[0].areaId);
      sk.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: r[0].name, dir: 'auto' }), bar(r[1] / tot * 100, a && a.color), h('span', { class: 'bv', text: U.fmtMin(r[1]) })));
    });
    if (!S().skills.length) sk.append(h('p', { class: 'muted', text: 'لا مهارات.' }));
    var ac = {}; S().tasks.forEach(function (t) { var c = U.isRep(t) ? (t.doneDates || []).length : (t.status === 'done' ? 1 : 0); if (c) ac[t.areaId || ''] = (ac[t.areaId || ''] || 0) + c; });
    root.append(h('div', { class: 'two even' }, card('الوقت حسب المهارة', sk), card('المهام المنجزة حسب المجال', areaDonutList(ac))));
    root.append(card('النشاط خلال 26 أسبوعاً', heatmap(mm, 26, 'min')));
    var hb = S().habits.map(function (x) { var r = 0; for (var j = 0; j < 30; j++) if (x.log[U.addDays(td, -j)]) r++; return [x, r]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (hb.length) { var hl = h('div', { class: 'bars-list' }); hb.forEach(function (r) { hl.append(h('div', { class: 'brow' }, h('span', { class: 'bl', text: r[0].name, dir: 'auto' }), bar(r[1] / 30 * 100), h('span', { class: 'bv', text: r[1] + '/30' }))); }); root.append(card('التزام العادات (30 يوماً)', hl)); }
  };

  /* ================= SETTINGS ================= */
  V.settings = function (root) {
    var st = S().settings;
    root.append(head('الإعدادات', 'بياناتك محفوظة في هذا المتصفح فقط'));
    root.append(card('المؤقت والأهداف', h('div', null, h('div', { class: 'fgrid' }, num('تركيز (دقائق)', 'work', 1, 120), num('استراحة قصيرة', 'short', 1, 60), num('استراحة طويلة', 'long', 1, 90), num('هدف الدراسة اليومي (دقائق)', 'dailyGoal', 10, 900)),
      chk('ابدأ الجلسة التالية تلقائياً', 'autoStart'), chk('صوت التنبيه عند الانتهاء', 'sound'))));
    function num(label, k, a, b) {
      var i = h('input', { type: 'number', min: a, max: b, value: st[k], dir: 'ltr' });
      i.addEventListener('change', function () { st[k] = U.clamp(+i.value || a, a, b); i.value = st[k]; var P = S().pomo; if (!P.running && (k === 'work' || k === 'short' || k === 'long')) P.left = OS.pomo.secs(P.mode); save(); });
      return h('label', { class: 'field' }, h('span', { text: label }), i);
    }
    function chk(label, k) { var i = h('input', { type: 'checkbox' }); i.checked = !!st[k]; i.addEventListener('change', function () { st[k] = i.checked; save(); }); return h('label', { class: 'field chk' }, i, h('span', { text: label })); }

    var last = st.lastBackup ? new Date(st.lastBackup).toLocaleDateString('en-GB') : 'لم تُنشأ نسخة بعد';
    var file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    file.addEventListener('change', function () {
      var f = file.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var d = JSON.parse(r.result); if (!d || !Array.isArray(d.tasks) || !Array.isArray(d.areas)) throw new Error('bad');
          U.confirmBox('سيستبدل هذا الملف كل بياناتك الحالية. تابع؟', function () { U.reset(d); location.reload(); });
        } catch (e) { U.toast('الملف غير صالح.'); }
      };
      r.readAsText(f);
    });
    root.append(card('النسخ الاحتياطي', h('div', null,
      h('p', { text: 'كل شيء هنا يُخزَّن في متصفح هذا الجهاز فقط (localStorage)، ولا يُرفع إلى GitHub ولا إلى أي خادم. هذا يعني أن بياناتك خاصة، وأنها لا تظهر على جهاز آخر، وتضيع إن مسحتَ بيانات المتصفح. لذلك صدّر نسخة بين وقت وآخر.' }),
      h('p', { class: 'muted', text: 'آخر نسخة احتياطية: ' + last }),
      h('div', { class: 'row' }, btn('تصدير نسخة (JSON)', function () {
        var blob = new Blob([JSON.stringify(S(), null, 2)], { type: 'application/json' }), a = h('a', { href: URL.createObjectURL(blob), download: 'life-os-' + U.today() + '.json' });
        document.body.append(a); a.click(); a.remove(); st.lastBackup = Date.now(); save(); U.toast('نُزّلت النسخة.'); rerender();
      }, 'primary'), btn('استيراد نسخة', function () { file.click(); }), file))));
    root.append(card('المجالات', h('div', null, h('p', { class: 'muted', text: 'المجالات تربط المهام والمهارات والعجلة معاً.' }), btn('إدارة المجالات', manageAreas))));
    root.append(card('اختصارات', h('ul', { class: 'keys' }, h('li', null, h('kbd', { text: 'N' }), ' أو ', h('kbd', { text: 'Ctrl+K' }), ' إضافة سريعة'), h('li', null, h('kbd', { text: '/' }), ' بحث'), h('li', null, h('kbd', { text: 'Enter' }), ' حفظ أي حقل إضافة سريع'))));
    root.append(card('منطقة الخطر', h('div', null, h('p', { class: 'muted', text: 'مسح كل البيانات والبدء من جديد.' }), btn('مسح كل شيء', function () { U.confirmBox('سيُحذف كل شيء نهائياً. هل صدّرت نسخة؟', function () { U.reset(U.seed()); location.reload(); }); }, 'danger'))));
  };
})();
