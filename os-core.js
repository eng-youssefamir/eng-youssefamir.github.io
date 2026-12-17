/* os-core.js: state, helpers, UI primitives, pomodoro engine, shell + router for the private Life OS page */
(function () {
  'use strict';
  var OS = window.OS = { views: {}, listeners: {} };
  var KEY = 'ya-os-v1';

  /* ---------- dom helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function add(el, kid) {
    if (Array.isArray(kid)) { kid.forEach(function (k) { add(el, k); }); return; }
    if (kid == null || kid === false) return;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  function h(tag, props) {
    var el = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) el.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  /* ---------- dates (week starts Saturday) ---------- */
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function parse(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function today() { return ymd(new Date()); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  function weekStart(s) { var d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 1) % 7)); return ymd(d); }
  function nice(s) { var d = parse(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function fmtMin(m) {
    m = Math.round(m || 0);
    if (m < 60) return m + ' د';
    var hh = Math.floor(m / 60), mm = m % 60;
    return hh + ' س' + (mm ? ' ' + mm + ' د' : '');
  }
  function hours(m) { return (Math.round((m || 0) / 6) / 10).toString(); }

  /* ---------- state ---------- */
  var AREA_COLORS = ['#7C9CFF', '#E08AA0', '#4CC39A', '#F2B65C', '#B79CFF', '#5CC8E8', '#F07F6B', '#9BD16B', '#C79B6B', '#8EA0B0'];
  function seed() {
    var areas = [['الدراسة والبحث', 0], ['المسار المهني', 1], ['العمل الحر', 3], ['الصحة والجسم', 2], ['القراءة والكتابة', 4], ['العلاقات', 6], ['المال', 7], ['الراحة والهدوء', 5]];
    var ar = areas.map(function (a, i) { return { id: 'a' + i, name: a[0], color: AREA_COLORS[a[1]], score: 5 }; });
    return {
      v: 1, areas: ar, projects: [], tasks: [], habits: [], skills: [
        { id: uid(), name: 'Linux', areaId: 'a1', level: 0, target: 100 },
        { id: uid(), name: 'Networking', areaId: 'a1', level: 0, target: 60 }
      ], sessions: [], notes: [], lists: [], wheelHistory: [],
      pomo: { mode: 'work', running: false, endsAt: 0, left: 25 * 60, skillId: '', label: '', cycle: 0 },
      settings: { work: 25, short: 5, long: 15, autoStart: false, sound: true, dailyGoal: 120, lastBackup: 0 },
      created: Date.now()
    };
  }
  var memoryOnly = false;
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); return migrate(d); }
    } catch (e) { memoryOnly = true; }
    return seed();
  }
  function migrate(d) {
    var s = seed();
    Object.keys(s).forEach(function (k) { if (d[k] === undefined) d[k] = s[k]; });
    Object.keys(s.settings).forEach(function (k) { if (d.settings[k] === undefined) d.settings[k] = s.settings[k]; });
    Object.keys(s.pomo).forEach(function (k) { if (d.pomo[k] === undefined) d.pomo[k] = s.pomo[k]; });
    return d;
  }
  var S = OS.S = load();
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(S)); memoryOnly = false; } catch (e) { memoryOnly = true; toast('تعذّر الحفظ في المتصفح. صدّر نسخة احتياطية الآن.'); }
    }, 60);
  }
  function saveNow() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { memoryOnly = true; } }
  window.addEventListener('beforeunload', saveNow);
  window.addEventListener('storage', function (e) { if (e.key === KEY && e.newValue) { try { OS.S = S = migrate(JSON.parse(e.newValue)); P = S.pomo; render(); } catch (x) { /* ignore */ } } });

  /* ---------- tasks logic ---------- */
  function isRep(t) { return t.repeat && t.repeat !== 'none'; }
  function occurs(t, ds) {
    if (!t.date) return false;
    if (!isRep(t)) return t.date === ds;
    if (ds < t.date) return false;
    if (t.until && ds > t.until) return false;
    var a = parse(t.date), b = parse(ds);
    if (t.repeat === 'daily') return true;
    if (t.repeat === 'weekly') return a.getDay() === b.getDay();
    if (t.repeat === 'monthly') return a.getDate() === b.getDate();
    return false;
  }
  function isDone(t, ds) { return isRep(t) ? (t.doneDates || []).indexOf(ds) > -1 : t.status === 'done'; }
  function toggleTask(t, ds) {
    if (isRep(t)) {
      t.doneDates = t.doneDates || [];
      var i = t.doneDates.indexOf(ds);
      if (i > -1) t.doneDates.splice(i, 1); else t.doneDates.push(ds);
    } else {
      if (t.status === 'done') { t.status = 'todo'; t.doneAt = 0; } else { t.status = 'done'; t.doneAt = Date.now(); }
    }
    save();
  }
  function tasksOn(ds) { return S.tasks.filter(function (t) { return occurs(t, ds); }).sort(byTime); }
  function byTime(a, b) { return (a.time || '99:99').localeCompare(b.time || '99:99') || (b.prio || 0) - (a.prio || 0); }
  function overdue() {
    var td = today();
    return S.tasks.filter(function (t) { return !isRep(t) && t.date && t.date < td && t.status !== 'done'; }).sort(function (a, b) { return a.date.localeCompare(b.date); });
  }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function areaOf(id) { return byId(S.areas, id); }
  function skillMinutes(id, from, to) {
    return S.sessions.reduce(function (n, x) { return n + ((!id || x.skillId === id) && (!from || x.date >= from) && (!to || x.date <= to) ? x.minutes : 0); }, 0);
  }
  function minutesByDay() {
    var m = {};
    S.sessions.forEach(function (x) { m[x.date] = (m[x.date] || 0) + x.minutes; });
    return m;
  }
  function habitStreak(hb) {
    var n = 0, d = today();
    if (!hb.log[d]) d = addDays(d, -1);
    while (hb.log[d]) { n++; d = addDays(d, -1); }
    return n;
  }

  /* ---------- UI primitives ---------- */
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.hidden = true; }, 3200);
  }
  function modal(title, body, buttons, opts) {
    var dlg = h('dialog', { class: 'dlg' + (opts && opts.wide ? ' wide' : '') });
    var close = function () { dlg.close(); };
    var head = h('div', { class: 'dlg-head' }, h('h2', { text: title }), h('button', { class: 'ic', type: 'button', 'aria-label': 'إغلاق', onclick: close }, '✕'));
    var foot = h('div', { class: 'dlg-foot' });
    (buttons || []).forEach(function (b) {
      foot.append(h('button', { class: 'btn ' + (b.cls || ''), type: 'button', onclick: function () { if (b.fn() !== false) close(); } }, b.label));
    });
    dlg.append(head, h('div', { class: 'dlg-body' }, body));
    if (buttons && buttons.length) dlg.append(foot);
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    document.body.append(dlg);
    dlg.showModal();
    var first = dlg.querySelector('input,textarea,select');
    if (first && !(opts && opts.noFocus)) first.focus();
    return dlg;
  }
  function confirmBox(msg, ok) {
    modal('تأكيد', h('p', { text: msg }), [{ label: 'إلغاء', cls: 'ghost', fn: function () { } }, { label: 'نعم، تابع', cls: 'danger', fn: ok }]);
  }
  /* fields: [{k,label,type,options,placeholder,full}] ; obj holds initial values */
  function form(title, fields, obj, onSave, onDelete) {
    var inputs = {};
    var grid = h('div', { class: 'fgrid' });
    fields.forEach(function (f) {
      var el;
      var val = obj[f.k] == null ? (f.def == null ? '' : f.def) : obj[f.k];
      if (f.type === 'textarea') el = h('textarea', { rows: f.rows || 3, dir: 'auto', placeholder: f.placeholder || '' });
      else if (f.type === 'select') {
        el = h('select');
        f.options.forEach(function (o) { el.append(h('option', { value: o[0], text: o[1] })); });
      } else if (f.type === 'color') {
        el = h('input', { type: 'color' });
      } else if (f.type === 'check') {
        el = h('input', { type: 'checkbox' });
      } else {
        el = h('input', { type: f.type || 'text', dir: f.type === 'text' || !f.type ? 'auto' : 'ltr', placeholder: f.placeholder || '', min: f.min, max: f.max, step: f.step });
      }
      if (f.type === 'check') el.checked = !!val; else el.value = val;
      inputs[f.k] = el;
      grid.append(h('label', { class: 'field' + (f.full ? ' full' : '') + (f.type === 'check' ? ' chk' : '') }, h('span', { text: f.label }), el));
    });
    var form = h('form', { class: 'form', onsubmit: function (e) { e.preventDefault(); submit(); } }, grid, h('button', { type: 'submit', hidden: true }));
    function submit() {
      var out = {};
      fields.forEach(function (f) {
        var el = inputs[f.k];
        var v = f.type === 'check' ? el.checked : el.value;
        if (f.type === 'number') v = v === '' ? 0 : +v;
        if (typeof v === 'string') v = v.trim();
        out[f.k] = v;
      });
      if (onSave(out) !== false) dlg.close();
    }
    var btns = [{ label: 'حفظ', cls: 'primary', fn: function () { submit(); return false; } }];
    if (onDelete) btns.unshift({ label: 'حذف', cls: 'danger', fn: function () { confirmBox('سيُحذف نهائياً. متأكد؟', function () { onDelete(); dlg.close(); render(); }); return false; } });
    var dlg = modal(title, form, btns);
    return dlg;
  }

  /* ---------- events between modules ---------- */
  OS.on = function (ev, fn) { (OS.listeners[ev] = OS.listeners[ev] || []).push(fn); };
  OS.emit = function (ev) { (OS.listeners[ev] || []).forEach(function (f) { f(); }); };

  /* ---------- pomodoro engine ---------- */
  var P = S.pomo;
  var MODE_NAME = { work: 'تركيز', short: 'استراحة قصيرة', long: 'استراحة طويلة' };
  function modeSecs(m) { return S.settings[m] * 60; }
  function pomoLeft() { return P.running ? Math.max(0, Math.round((P.endsAt - Date.now()) / 1000)) : P.left; }
  function pomoStart() {
    if (!P.running) { P.endsAt = Date.now() + P.left * 1000; P.running = true; if (window.Notification && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) { /* ignore */ } } }
    save(); OS.emit('pomo');
  }
  function pomoPause() { if (P.running) { P.left = pomoLeft(); P.running = false; save(); OS.emit('pomo'); } }
  function pomoSet(mode) { P.mode = mode; P.running = false; P.left = modeSecs(mode); save(); OS.emit('pomo'); }
  function logSession(min, src) {
    if (min < 1) return;
    S.sessions.push({ id: uid(), date: today(), skillId: P.skillId || '', minutes: Math.round(min), note: P.label || '', src: src || 'pomodoro', at: Date.now() });
  }
  function pomoFinishEarly() {
    if (P.mode !== 'work') { pomoSet('work'); return; }
    var elapsed = (modeSecs('work') - pomoLeft()) / 60;
    if (elapsed < 1) { toast('لم يمضِ دقيقة بعد.'); return; }
    logSession(elapsed, 'pomodoro');
    toast('سُجّل ' + fmtMin(elapsed) + '.');
    pomoSet('work');
  }
  function beep() {
    if (!S.settings.sound) return;
    try {
      var c = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.28, 0.56].forEach(function (t, i) {
        var o = c.createOscillator(), g = c.createGain();
        o.frequency.value = 660 + i * 110; o.connect(g); g.connect(c.destination);
        g.gain.setValueAtTime(0.0001, c.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t + 0.24);
        o.start(c.currentTime + t); o.stop(c.currentTime + t + 0.26);
      });
    } catch (e) { /* ignore */ }
  }
  function pomoComplete() {
    var was = P.mode;
    if (was === 'work') { logSession(S.settings.work, 'pomodoro'); P.cycle++; }
    beep();
    var msg = was === 'work' ? 'انتهت جلسة التركيز. سُجّلت ' + S.settings.work + ' دقيقة.' : 'انتهت الاستراحة. جاهز للجلسة التالية؟';
    toast(msg);
    try { if (window.Notification && Notification.permission === 'granted') new Notification('Life OS', { body: msg }); } catch (e) { /* ignore */ }
    var next = was === 'work' ? (P.cycle % 4 === 0 ? 'long' : 'short') : 'work';
    P.mode = next; P.left = modeSecs(next); P.running = false;
    if (S.settings.autoStart) { P.endsAt = Date.now() + P.left * 1000; P.running = true; }
    save(); OS.emit('pomo'); OS.emit('data');
  }
  setInterval(function () {
    if (P.running && pomoLeft() <= 0) pomoComplete();
    OS.emit('tick');
  }, 500);
  function clock(sec) { return p2(Math.floor(sec / 60)) + ':' + p2(sec % 60); }
  OS.on('tick', function () {
    var left = pomoLeft();
    var pill = $('#pomo-pill');
    if (pill) {
      pill.textContent = (P.running ? '● ' : '') + clock(left);
      pill.classList.toggle('on', P.running);
    }
    document.title = P.running ? clock(left) + ' · ' + MODE_NAME[P.mode] : 'Life OS | Youssef Amir';
  });
  OS.pomo = { start: pomoStart, pause: pomoPause, set: pomoSet, left: pomoLeft, finishEarly: pomoFinishEarly, clock: clock, MODE_NAME: MODE_NAME, secs: modeSecs };

  /* ---------- shell + router ---------- */
  var NAV = [
    ['today', 'اليوم', '◉'], ['calendar', 'التقويم', '▦'], ['tasks', 'المهام', '☑'], ['projects', 'المشاريع', '◧'],
    ['habits', 'العادات', '↻'], ['skills', 'المهارات والدراسة', '✎'], ['pomodoro', 'بومودورو', '◔'], ['wheel', 'عجلة الحياة', '✺'],
    ['notes', 'تفريغ الدماغ والملاحظات', '✦'], ['lists', 'القوائم', '☰'], ['stats', 'الإحصاءات', '▤'], ['settings', 'الإعدادات', '⚙']
  ];
  var current = 'today', arg = null;
  function route() {
    var hs = (location.hash || '#today').slice(1).split('/');
    current = OS.views[hs[0]] ? hs[0] : 'today';
    arg = hs[1] || null;
    render();
    $('#side').classList.remove('open');
  }
  function render() {
    var view = $('#view');
    var sy = window.scrollY;
    view.textContent = '';
    try { OS.views[current](view, arg); } catch (e) { view.append(h('p', { class: 'empty', text: 'حدث خطأ في عرض هذه الصفحة: ' + e.message })); }
    $('#nav').querySelectorAll('a').forEach(function (a) { a.classList.toggle('on', a.dataset.v === current); });
    var meta = NAV.filter(function (n) { return n[0] === current; })[0];
    $('#crumb').textContent = meta ? meta[1] : '';
    window.scrollTo(0, sy);
  }
  OS.render = render; OS.save = save; OS.go = function (v) { location.hash = '#' + v; };
  OS.on('data', function () { render(); });

  function search(q) {
    q = q.trim().toLowerCase();
    var box = $('#results'); box.textContent = '';
    if (!q) { box.hidden = true; return; }
    var out = [];
    function m(s) { return s && s.toLowerCase().indexOf(q) > -1; }
    S.tasks.forEach(function (t) { if (m(t.title) || m(t.notes)) out.push(['مهمة', t.title, function () { editTask(t); }]); });
    S.projects.forEach(function (p) { if (m(p.name)) out.push(['مشروع', p.name, function () { OS.go('projects/' + p.id); }]); });
    S.notes.forEach(function (n) { if (m(n.text) || m(n.title)) out.push([n.kind === 'dump' ? 'فكرة' : 'ملاحظة', (n.title || n.text).slice(0, 80), function () { OS.go('notes'); }]); });
    S.skills.forEach(function (s) { if (m(s.name)) out.push(['مهارة', s.name, function () { OS.go('skills'); }]); });
    S.habits.forEach(function (x) { if (m(x.name)) out.push(['عادة', x.name, function () { OS.go('habits'); }]); });
    S.lists.forEach(function (l) { if (m(l.name)) out.push(['قائمة', l.name, function () { OS.go('lists'); }]); });
    if (!out.length) box.append(h('div', { class: 'res none', text: 'لا نتائج.' }));
    out.slice(0, 12).forEach(function (r) {
      box.append(h('button', { class: 'res', type: 'button', onclick: function () { box.hidden = true; $('#q').value = ''; r[2](); } }, h('em', { text: r[0] }), h('span', { text: r[1], dir: 'auto' })));
    });
    box.hidden = false;
  }

  /* quick add: one dialog with a type switch */
  function quickAdd(kind) {
    kind = kind || 'task';
    var types = [['task', 'مهمة'], ['dump', 'فكرة'], ['study', 'وقت دراسة'], ['habit', 'عادة']];
    var holder = h('div');
    var tabs = h('div', { class: 'seg' });
    function draw(k) {
      kind = k; holder.textContent = ''; tabs.textContent = '';
      types.forEach(function (t) { tabs.append(h('button', { type: 'button', class: t[0] === k ? 'on' : '', onclick: function () { draw(t[0]); } }, t[1])); });
      if (k === 'task') holder.append(taskFields({ date: today() }, function (o) { addTask(o); dlg.close(); toast('أُضيفت المهمة.'); render(); }));
      if (k === 'dump') {
        var ta = h('textarea', { rows: 4, dir: 'auto', placeholder: 'أفرغ ما في رأسك. نظّمه لاحقاً.' });
        holder.append(ta, h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { if (!ta.value.trim()) return; S.notes.unshift({ id: uid(), kind: 'dump', text: ta.value.trim(), at: Date.now() }); save(); dlg.close(); toast('حُفظت الفكرة.'); render(); } }, 'حفظ')));
        setTimeout(function () { ta.focus(); }, 30);
      }
      if (k === 'study') holder.append(studyFields(function () { dlg.close(); render(); }));
      if (k === 'habit') {
        var nm = h('input', { type: 'text', dir: 'auto', placeholder: 'اسم العادة، مثلاً: قراءة 20 دقيقة' });
        holder.append(h('label', { class: 'field full' }, h('span', { text: 'العادة' }), nm), h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { if (!nm.value.trim()) return; S.habits.push({ id: uid(), name: nm.value.trim(), areaId: '', log: {} }); save(); dlg.close(); render(); } }, 'إضافة')));
      }
    }
    var dlg = modal('إضافة سريعة', h('div', null, tabs, holder), [], { noFocus: true });
    draw(kind);
  }

  /* shared form pieces used by several views */
  function areaOptions(blank) { return [['', blank || 'بدون مجال']].concat(S.areas.map(function (a) { return [a.id, a.name]; })); }
  function projectOptions() { return [['', 'بدون مشروع']].concat(S.projects.map(function (p) { return [p.id, p.name]; })); }
  function skillOptions() { return [['', 'بدون مهارة']].concat(S.skills.map(function (s) { return [s.id, s.name]; })); }
  var TASK_FIELDS = function () {
    return [
      { k: 'title', label: 'العنوان', full: true },
      { k: 'date', label: 'التاريخ', type: 'date' },
      { k: 'time', label: 'الوقت (اختياري)', type: 'time' },
      { k: 'repeat', label: 'التكرار', type: 'select', options: [['none', 'بدون'], ['daily', 'يومياً'], ['weekly', 'أسبوعياً'], ['monthly', 'شهرياً']], def: 'none' },
      { k: 'prio', label: 'الأولوية', type: 'select', options: [['0', 'عادية'], ['1', 'مهمة'], ['2', 'عاجلة']], def: '0' },
      { k: 'areaId', label: 'المجال', type: 'select', options: areaOptions() },
      { k: 'projectId', label: 'المشروع', type: 'select', options: projectOptions() },
      { k: 'notes', label: 'ملاحظات', type: 'textarea', full: true }
    ];
  };
  function addTask(o) {
    if (!o.title) return null;
    var t = { id: uid(), title: o.title, date: o.date || '', time: o.time || '', repeat: o.repeat || 'none', prio: +o.prio || 0, areaId: o.areaId || '', projectId: o.projectId || '', notes: o.notes || '', status: o.status || 'todo', doneDates: [], created: Date.now() };
    S.tasks.push(t); save(); return t;
  }
  function taskFields(initial, onSave, onDelete) {
    var box = h('div');
    var inputs = {}, grid = h('div', { class: 'fgrid' });
    TASK_FIELDS().forEach(function (f) {
      var val = initial[f.k] == null ? (f.def == null ? '' : f.def) : initial[f.k];
      var el;
      if (f.type === 'textarea') el = h('textarea', { rows: 2, dir: 'auto' });
      else if (f.type === 'select') { el = h('select'); f.options.forEach(function (o) { el.append(h('option', { value: o[0], text: o[1] })); }); }
      else el = h('input', { type: f.type || 'text', dir: f.type ? 'ltr' : 'auto' });
      el.value = String(val); inputs[f.k] = el;
      grid.append(h('label', { class: 'field' + (f.full ? ' full' : '') }, h('span', { text: f.label }), el));
    });
    var foot = h('div', { class: 'dlg-foot' });
    if (onDelete) foot.append(h('button', { class: 'btn danger', type: 'button', onclick: onDelete }, 'حذف'));
    foot.append(h('button', { class: 'btn primary', type: 'button', onclick: go }, 'حفظ'));
    function go() {
      var o = {}; Object.keys(inputs).forEach(function (k) { o[k] = inputs[k].value.trim(); });
      if (!o.title) { inputs.title.focus(); return; }
      onSave(o);
    }
    inputs.title.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    box.append(grid, foot);
    setTimeout(function () { inputs.title.focus(); }, 30);
    return box;
  }
  function editTask(t) {
    var dlg = modal('تعديل المهمة', taskFields(t, function (o) {
      Object.assign(t, o, { prio: +o.prio || 0 }); save(); dlg.close(); render();
    }, function () { confirmBox('حذف هذه المهمة؟', function () { S.tasks.splice(S.tasks.indexOf(t), 1); save(); dlg.close(); render(); }); }), [], { noFocus: true });
  }
  function studyFields(done, preset) {
    preset = preset || {};
    var f = {};
    f.skill = h('select'); skillOptions().forEach(function (o) { f.skill.append(h('option', { value: o[0], text: o[0] ? o[1] : 'بدون مهارة محددة' })); });
    f.skill.value = preset.skillId || '';
    f.date = h('input', { type: 'date', value: today(), dir: 'ltr' });
    f.h = h('input', { type: 'number', min: 0, max: 24, value: 1, dir: 'ltr' });
    f.m = h('input', { type: 'number', min: 0, max: 59, value: 0, dir: 'ltr' });
    f.note = h('input', { type: 'text', dir: 'auto', placeholder: 'ماذا درست؟ مثلاً: الصلاحيات في Linux' });
    var box = h('div', null, h('div', { class: 'fgrid' },
      h('label', { class: 'field' }, h('span', { text: 'المهارة' }), f.skill),
      h('label', { class: 'field' }, h('span', { text: 'التاريخ' }), f.date),
      h('label', { class: 'field' }, h('span', { text: 'ساعات' }), f.h),
      h('label', { class: 'field' }, h('span', { text: 'دقائق' }), f.m),
      h('label', { class: 'field full' }, h('span', { text: 'ملاحظة' }), f.note)),
      h('div', { class: 'dlg-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: function () {
        var mins = (+f.h.value || 0) * 60 + (+f.m.value || 0);
        if (mins < 1) { toast('اكتب مدة أكبر من صفر.'); return; }
        S.sessions.push({ id: uid(), date: f.date.value || today(), skillId: f.skill.value, minutes: mins, note: f.note.value.trim(), src: 'manual', at: Date.now() });
        save(); toast('سُجّل ' + fmtMin(mins) + '.'); done();
      } }, 'تسجيل')));
    return box;
  }
  function openStudy(skillId) {
    var dlg = modal('تسجيل وقت دراسة', studyFields(function () { dlg.close(); }, { skillId: skillId }), [], { noFocus: true });
  }

  /* exports for views */
  OS.u = {
    $: $, h: h, svg: svg, uid: uid, clamp: clamp, DAYS: DAYS, MONTHS: MONTHS, ymd: ymd, parse: parse, today: today, addDays: addDays,
    weekStart: weekStart, nice: nice, fmtMin: fmtMin, hours: hours, p2: p2, occurs: occurs, isDone: isDone, toggleTask: toggleTask, isRep: isRep,
    tasksOn: tasksOn, overdue: overdue, byId: byId, areaOf: areaOf, skillMinutes: skillMinutes, minutesByDay: minutesByDay, habitStreak: habitStreak,
    toast: toast, modal: modal, confirmBox: confirmBox, form: form, quickAdd: quickAdd, editTask: editTask, addTask: addTask, taskFields: taskFields,
    openStudy: openStudy, areaOptions: areaOptions, projectOptions: projectOptions, skillOptions: skillOptions, AREA_COLORS: AREA_COLORS,
    seed: seed, saveNow: saveNow, memoryOnly: function () { return memoryOnly; }, byTime: byTime,
    reset: function (d) { OS.S = S = d; P = S.pomo; OS.u.S = S; saveNow(); }
  };
  Object.defineProperty(OS.u, 'S', { get: function () { return S; }, set: function () { }, configurable: true });
  Object.defineProperty(OS, 'S', { get: function () { return S; }, set: function () { }, configurable: true });

  /* ---------- boot ---------- */
  function boot() {
    var nav = $('#nav');
    NAV.forEach(function (n) { nav.append(h('a', { href: '#' + n[0], 'data-v': n[0] }, h('i', { text: n[2], 'aria-hidden': 'true' }), h('span', { text: n[1] }))); });
    $('#add').addEventListener('click', function () { quickAdd(); });
    $('#fab').addEventListener('click', function () { quickAdd(); });
    $('#menu').addEventListener('click', function () { $('#side').classList.toggle('open'); });
    $('#pomo-pill').addEventListener('click', function () { OS.go('pomodoro'); });
    $('#theme').addEventListener('click', function () {
      var t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) { /* ignore */ }
    });
    $('#q').addEventListener('input', function (e) { search(e.target.value); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.search-wrap')) $('#results').hidden = true; });
    document.addEventListener('keydown', function (e) {
      var typing = /INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''));
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); quickAdd(); }
      else if (!typing && e.key === '/') { e.preventDefault(); $('#q').focus(); }
      else if (!typing && e.key.toLowerCase() === 'n' && !document.querySelector('dialog[open]')) { e.preventDefault(); quickAdd(); }
    });
    window.addEventListener('hashchange', route);
    if (memoryOnly) toast('المتصفح يمنع التخزين المحلي. ستضيع البيانات عند الإغلاق، فصدّر نسخة احتياطية.');
    route();
    OS.emit('tick');
    if ('serviceWorker' in navigator) { /* intentionally not used: keep the site simple */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); });
  else setTimeout(boot, 0);
})();
