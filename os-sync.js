/* os-sync.js: optional accounts + cloud sync through Supabase (plain fetch, no library).
   Only the PUBLIC project URL and publishable key live here. Row Level Security in the database
   guarantees each user can read and write only their own row. Without an account everything stays in this browser. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h;
  var URL_ = 'https://kepfauutxpqggejjfqew.supabase.co', KEY_ = 'sb_publishable_0cLsjRyb_tKvQ0_XXWAyvw_AnxxF3L6';
  var AUTH = 'ya-os-auth', META = 'ya-os-sync', GUEST = 'ya-os-guest';
  function S() { return OS.S; }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  var pendingName = '';
  var sess = lsGet(AUTH), state = sess ? 'idle' : 'guest', paused = false, pushTimer = 0, pushing = false, dirty = false, chip = null, lastErr = '';

  /* ---------- low-level requests ---------- */
  function api(path, opts) {
    opts = opts || {};
    var hd = { apikey: KEY_, 'Content-Type': 'application/json' };
    if (opts.token) hd.Authorization = 'Bearer ' + opts.token;
    if (opts.prefer) hd.Prefer = opts.prefer;
    return fetch(URL_ + path, { method: opts.method || 'GET', headers: hd, body: opts.body ? JSON.stringify(opts.body) : undefined }).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not json */ } if (!r.ok) { var e = new Error((j && (j.msg || j.message || j.error_description || j.error)) || ('HTTP ' + r.status)); e.status = r.status; e.code = j && (j.error_code || j.code); throw e; } return j; });
    });
  }
  var ERR = [[/invalid login/i, 'البريد أو كلمة المرور غير صحيحة.'], [/already registered|already been registered/i, 'هذا البريد مسجّل من قبل. جرّب تسجيل الدخول.'], [/at least \d+ char|weak/i, 'كلمة المرور قصيرة أو ضعيفة. استخدم 8 أحرف فأكثر.'],
    [/not confirmed/i, 'لم تؤكّد بريدك بعد. افتح الرسالة التي أرسلناها واضغط الرابط.'], [/rate limit|too many|over_email/i, 'محاولات كثيرة. انتظر دقائق ثم حاول مجدداً.'], [/valid email|email address.*invalid|unable to validate email/i, 'اكتب بريداً إلكترونياً صحيحاً.'],
    [/failed to fetch|networkerror|load failed/i, 'لا يوجد اتصال بالإنترنت.'], [/signups? not allowed|signup.*disabled/i, 'التسجيل مغلق حالياً.'], [/same password|different from the old/i, 'اختر كلمة مرور مختلفة عن القديمة.']];
  function say(e) { var m = (e && e.message) || String(e); for (var i = 0; i < ERR.length; i++) if (ERR[i][0].test(m)) return ERR[i][1]; return 'تعذّر تنفيذ الطلب: ' + m; }

  function setSession(r) {
    if (!r || !r.access_token) return false;
    sess = { access_token: r.access_token, refresh_token: r.refresh_token, expires_at: r.expires_at || Math.floor(Date.now() / 1000) + (r.expires_in || 3600), user: { id: (r.user && r.user.id) || (sess && sess.user && sess.user.id), email: (r.user && r.user.email) || (sess && sess.user && sess.user.email) } };
    lsSet(AUTH, sess); return true;
  }
  function token() {
    if (!sess) return Promise.reject(new Error('no session'));
    if (sess.expires_at - 60 > Date.now() / 1000) return Promise.resolve(sess.access_token);
    return api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: sess.refresh_token } }).then(function (r) { setSession(r); return sess.access_token; }).catch(function (e) {
      if (e.status === 400 || e.status === 401) { drop(); U.toast('انتهت جلستك. سجّل الدخول من جديد.'); showAuth(); }
      throw e;
    });
  }
  function drop() { sess = null; lsSet(AUTH, null); lsSet(META, null); state = 'guest'; paint(); }

  /* ---------- sync ---------- */
  function hasData() { var s = S(); return !!(s.tasks.length || s.sessions.length || s.notes.length || s.habits.length || s.goals.length || s.projects.length || s.events.length || s.lists.length || Object.keys(s.mood).length || Object.keys(s.reviews).length); }
  function paint() {
    if (!chip) return;
    var map = { guest: ['محلي', 'البيانات في هذا المتصفح فقط. اضغط لإنشاء حساب ومزامنتها'], idle: ['☁', 'متصل بحسابك'], ok: ['☁ محفوظ', 'بياناتك محفوظة في حسابك'], sync: ['⟳ يحفظ', 'جارٍ الحفظ في حسابك'], off: ['⚠ غير متصل', 'لم تُحفظ آخر التعديلات سحابياً. سنعيد المحاولة'], wait: ['⏸ بانتظارك', 'اختر أي بيانات تعتمد'] };
    var m = map[state] || map.idle; chip.textContent = m[0]; chip.title = m[1]; chip.className = 'pill sync s-' + state;
  }
  function setState(s) { state = s; paint(); OS.emit('syncstate'); }
  function pull() {
    return token().then(function (t) { return api('/rest/v1/os_data?select=data,updated_at&user_id=eq.' + sess.user.id, { token: t }); }).then(function (rows) { return rows && rows[0] ? rows[0] : null; });
  }
  function push() {
    if (!sess || paused) return Promise.resolve();
    if (pushing) { dirty = true; return Promise.resolve(); }
    pushing = true; dirty = false; setState('sync');
    var s = S(); if (!s.updated) s.updated = Date.now(); var stamp = s.updated;
    return token().then(function (t) {
      return api('/rest/v1/os_data?on_conflict=user_id', { method: 'POST', token: t, prefer: 'resolution=merge-duplicates,return=minimal', body: { user_id: sess.user.id, data: s, updated_at: new Date(stamp).toISOString() } });
    }).then(function () { lsSet(META, { uid: sess.user.id, pushed: stamp }); pushing = false; if (dirty) { schedule(); } else setState('ok'); })
      .catch(function (e) { pushing = false; lastErr = say(e); setState(/failed to fetch|networkerror|load failed/i.test(e.message || '') ? 'off' : 'off'); });
  }
  function schedule() { if (!sess || paused) return; clearTimeout(pushTimer); pushTimer = setTimeout(push, 2000); }
  OS.on('saved', schedule);
  window.addEventListener('online', function () { if (sess && state === 'off') push(); });

  function adopt(remote) {
    try { localStorage.setItem('ya-os-prerestore', JSON.stringify(S())); } catch (e) { /* ignore */ }
    var d = U.migrate(remote); if (!d) { U.toast('بيانات الحساب غير صالحة، فلم أستبدل شيئاً هنا.'); return; }
    d.pomo = S().pomo; U.reset(d); OS.render();
  }
  function reconcile() {
    if (!sess) return Promise.resolve();
    setState('sync');
    return pull().then(function (row) {
      var meta = lsGet(META) || {}, bound = meta.uid === sess.user.id, s = S();
      if (!row) { paused = false; s.updated = s.updated || Date.now(); return push(); }
      var remote = row.data || {}, rt = remote.updated || Date.parse(row.updated_at) || 0, lt = s.updated || 0;
      if (!hasData() && !bound) { adopt(remote); lsSet(META, { uid: sess.user.id, pushed: rt }); return setState('ok'); }
      if (bound) {
        if (rt > lt) { adopt(remote); lsSet(META, { uid: sess.user.id, pushed: rt }); return setState('ok'); }
        if (lt > rt) { paused = false; return push(); }
        return setState('ok');
      }
      /* first login on a device that already has its own data, and the account has data too */
      paused = true; setState('wait');
      var box = h('div', null, h('p', { text: 'هذا الجهاز يحتوي بيانات، وحسابك يحتوي بيانات أخرى. أيهما تعتمد؟' }), h('p', { class: 'muted', text: 'نحتفظ بنسخة من بيانات الجهاز في «النسخ التلقائية» تحسباً، فلن تضيع.' }));
      var dlg = U.modal('اختر بياناتك', box, [
        { label: 'بيانات حسابي (' + (remote.tasks ? remote.tasks.length : 0) + ' مهام)', cls: 'primary', fn: function () { adopt(remote); lsSet(META, { uid: sess.user.id, pushed: rt }); paused = false; setState('ok'); } },
        { label: 'بيانات هذا الجهاز (تستبدل الحساب)', fn: function () { s.updated = Date.now(); paused = false; push(); } }]);
      return null;
    }).catch(function (e) { lastErr = say(e); setState('off'); });
  }

  /* ---------- sign-in screen ---------- */
  var wrap = null;
  function hideAuth() { if (wrap) { wrap.remove(); wrap = null; } document.body.classList.remove('authing'); }
  function showAuth(mode, notice) {
    hideAuth(); mode = mode || 'in'; document.body.classList.add('authing');
    var email = h('input', { type: 'email', autocomplete: 'email', dir: 'ltr', required: true, placeholder: 'البريد الإلكتروني', 'aria-label': 'البريد الإلكتروني' });
    var pass = h('input', { type: 'password', autocomplete: mode === 'up' ? 'new-password' : 'current-password', dir: 'ltr', required: true, minlength: 8, placeholder: 'كلمة المرور (8 أحرف فأكثر)', 'aria-label': 'كلمة المرور' });
    var msg = h('p', { class: 'amsg', role: 'status', text: notice || '' });
    var nameIn = mode === 'up' ? h('input', { type: 'text', autocomplete: 'given-name', dir: 'auto', maxlength: 30, placeholder: 'اسمك (يظهر في التحية)', 'aria-label': 'اسمك' }) : null;
    var go = h('button', { class: 'btn primary', type: 'submit', text: mode === 'up' ? 'إنشاء الحساب' : 'تسجيل الدخول' });
    var form = h('form', { class: 'aform', novalidate: true }, nameIn, email, pass, go);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); msg.className = 'amsg'; msg.textContent = '';
      if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { msg.className = 'amsg bad'; msg.textContent = 'اكتب بريداً إلكترونياً صحيحاً.'; return; }
      if (pass.value.length < 8) { msg.className = 'amsg bad'; msg.textContent = 'كلمة المرور 8 أحرف على الأقل.'; return; }
      go.disabled = true; go.textContent = 'لحظة…';
      var body = { email: email.value.trim(), password: pass.value }, redir = '?redirect_to=' + encodeURIComponent(location.origin + location.pathname);
      var req = mode === 'up' ? api('/auth/v1/signup' + redir, { method: 'POST', body: body }) : api('/auth/v1/token?grant_type=password', { method: 'POST', body: body });
      req.then(function (r) {
        if (r && r.access_token) { pendingName = nameIn ? nameIn.value.trim().slice(0, 30) : ''; setSession(r); try { localStorage.removeItem(GUEST); } catch (e) { /* ignore */ } hideAuth(); U.toast('أهلاً بك'); return reconcile().then(function () { if (pendingName && S().profile && !S().profile.name) { S().profile.name = pendingName; OS.save(); OS.render(); } pendingName = ''; }); }
        msg.className = 'amsg ok'; msg.textContent = 'أرسلنا رسالة تأكيد إلى بريدك. اضغط الرابط فيها ثم عُد وسجّل الدخول.';
      }).catch(function (e) { msg.className = 'amsg bad'; msg.textContent = say(e); }).then(function () { go.disabled = false; go.textContent = mode === 'up' ? 'إنشاء الحساب' : 'تسجيل الدخول'; });
    });
    var swap = h('button', { class: 'linkbtn', type: 'button', text: mode === 'up' ? 'لدي حساب: تسجيل الدخول' : 'ليس لدي حساب: إنشاء حساب', onclick: function () { showAuth(mode === 'up' ? 'in' : 'up'); } });
    var forgot = mode === 'in' ? h('button', { class: 'linkbtn', type: 'button', text: 'نسيت كلمة المرور', onclick: function () {
      if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { msg.className = 'amsg bad'; msg.textContent = 'اكتب بريدك أولاً ثم اضغط «نسيت كلمة المرور».'; return; }
      api('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { method: 'POST', body: { email: email.value.trim() } }).then(function () { msg.className = 'amsg ok'; msg.textContent = 'إن كان البريد مسجّلاً فقد أرسلنا إليه رابط إعادة التعيين.'; }).catch(function (e) { msg.className = 'amsg bad'; msg.textContent = say(e); });
    } }) : null;
    var guest = h('button', { class: 'btn', type: 'button', text: 'تجربة بدون حساب', onclick: function () { lsSet(GUEST, 1); hideAuth(); } });
    wrap = h('div', { class: 'authwrap', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'الدخول' },
      h('div', { class: 'authbox' }, h('span', { class: 'logo', 'aria-hidden': 'true' }), h('h1', { text: OS.u.appName ? OS.u.appName() : 'نَسَق' }), h('p', { class: 'muted', text: mode === 'up' ? 'أنشئ حساباً لتحفظ بياناتك وتفتحها من أي جهاز.' : 'سجّل الدخول لتجد بياناتك على أي جهاز.' }), form, msg, h('div', { class: 'arow3' }, swap, forgot), h('div', { class: 'adiv', text: 'أو' }), guest,
        h('p', { class: 'muted fine', text: 'بدون حساب تبقى بياناتك في هذا المتصفح فقط، وتضيع إن مسحته. كل مستخدم يرى بياناته وحده.' })));
    document.body.append(wrap); email.focus();
  }

  /* links sent by email (confirm signup / reset password) come back with a token in the URL hash */
  function fromHash() {
    var hs = location.hash || ''; if (hs.indexOf('access_token=') < 0) return Promise.resolve(false);
    var p = new URLSearchParams(hs.replace(/^#/, '')), at = p.get('access_token'), type = p.get('type');
    history.replaceState(null, '', location.pathname + '#today');
    if (!at) return Promise.resolve(false);
    return api('/auth/v1/user', { token: at }).then(function (u) {
      setSession({ access_token: at, refresh_token: p.get('refresh_token'), expires_in: +p.get('expires_in') || 3600, user: u });
      try { localStorage.removeItem(GUEST); } catch (e) { /* ignore */ }
      if (type === 'recovery') newPassword();
      return true;
    }).catch(function () { return false; });
  }
  function newPassword() {
    var pass = h('input', { type: 'password', autocomplete: 'new-password', dir: 'ltr', minlength: 8, placeholder: 'كلمة المرور الجديدة (8 أحرف فأكثر)', 'aria-label': 'كلمة المرور الجديدة' });
    var box = h('div', null, h('p', { text: 'اختر كلمة مرور جديدة لحسابك.' }), pass);
    U.modal('كلمة مرور جديدة', box, [{ label: 'حفظ', cls: 'primary', fn: function () {
      if (pass.value.length < 8) { U.toast('كلمة المرور 8 أحرف على الأقل.'); return false; }
      token().then(function (t) { return api('/auth/v1/user', { method: 'PUT', token: t, body: { password: pass.value } }); }).then(function () { U.toast('تم تغيير كلمة المرور.'); }).catch(function (e) { U.toast(say(e)); });
    } }]);
  }

  /* ---------- account card for the settings page ---------- */
  function card() {
    var c = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', { text: 'الحساب والمزامنة' })));
    if (!sess) {
      c.append(h('p', { class: 'muted', text: 'أنت تستخدم المنظومة بدون حساب، وبياناتك في هذا المتصفح فقط. أنشئ حساباً لتحفظها سحابياً وتفتحها من أي جهاز.' }),
        h('div', { class: 'vact' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { showAuth('up'); } }, 'إنشاء حساب'), h('button', { class: 'btn', type: 'button', onclick: function () { showAuth('in'); } }, 'تسجيل الدخول')));
      return c;
    }
    var st = { idle: 'متصل', ok: 'محفوظ في حسابك', sync: 'جارٍ الحفظ…', off: 'غير متصل: ' + (lastErr || 'سنعيد المحاولة'), wait: 'بانتظار اختيارك للبيانات', guest: '' }[state] || '';
    c.append(h('p', null, h('b', { text: sess.user.email, dir: 'ltr' }), h('span', { class: 'muted', text: ' · ' + st })),
      h('p', { class: 'muted fine', text: 'تُحفظ بياناتك في حسابك تلقائياً بعد كل تعديل، ولا يراها أحد غيرك. تبقى نسخة محلية في هذا الجهاز فتعمل بدون إنترنت.' }),
      h('div', { class: 'vact' },
        h('button', { class: 'btn', type: 'button', onclick: function () { paused = false; push().then(function () { U.toast(state === 'ok' ? 'تمت المزامنة.' : 'تعذّرت المزامنة.'); OS.render(); }); } }, 'زامن الآن'),
        h('button', { class: 'btn', type: 'button', onclick: function () { newPassword(); } }, 'تغيير كلمة المرور'),
        h('button', { class: 'btn', type: 'button', onclick: signOut }, 'تسجيل الخروج'),
        h('button', { class: 'btn danger', type: 'button', onclick: delAccount }, 'حذف حسابي')));
    return c;
  }
  function signOut() {
    U.confirmBox('تسجيل الخروج؟ تأكد أن آخر تعديلاتك حُفظت.', function () {
      var go = function () { var t = sess && sess.access_token; if (t) api('/auth/v1/logout', { method: 'POST', token: t }).catch(function () { /* ignore */ }); drop();
        U.confirmBox('هل تمسح بيانات هذا الجهاز أيضاً؟ اختر «نعم» إن كان الجهاز مشتركاً: يُمسح كل ما يخص التطبيق هنا (البيانات واللقطات اليومية ونسخ الأمان ومفتاح الذكاء الاصطناعي). بياناتك باقية في حسابك.', function () { U.reset(U.seed()); U.wipeLocal(); OS.render(); showAuth(); }); setTimeout(function () { if (!wrap && !document.querySelector('dialog[open]')) { OS.render(); } }, 400); };
      if (state === 'ok' || state === 'idle') go(); else push().then(go);
    });
  }
  function delAccount() {
    U.confirmBox('حذف حسابك وكل بياناتك المحفوظة سحابياً نهائياً؟ لا يمكن التراجع.', function () {
      token().then(function (t) { return api('/rest/v1/rpc/delete_my_account', { method: 'POST', token: t, body: {} }); }).then(function () { drop(); U.toast('حُذف حسابك. بقيت نسخة في هذا الجهاز فقط.'); OS.render(); showAuth(); }).catch(function (e) { U.toast(say(e)); });
    });
  }

  OS.sync = { card: card, signIn: function () { showAuth('in'); }, push: push, user: function () { return sess && sess.user; } };

  /* ---------- start ---------- */
  function start() {
    var anchor = document.getElementById('pomo-pill');
    if (anchor) { chip = h('button', { id: 'syncchip', class: 'pill sync', type: 'button', onclick: function () { if (sess) OS.go('settings'); else showAuth('up'); } }); anchor.before(chip); }
    paint();
    fromHash().then(function () {
      if (sess) { state = 'idle'; paint(); reconcile(); }
      else if (!lsGet(GUEST)) showAuth('in');
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || !sess || paused || pushing || state === 'wait') return;
      pull().then(function (row) { if (!row) return; var rt = (row.data && row.data.updated) || 0, lt = S().updated || 0; if (rt > lt && !document.querySelector('dialog[open]')) { adopt(row.data); lsSet(META, { uid: sess.user.id, pushed: rt }); setState('ok'); } }).catch(function () { /* offline: ignore */ });
    });
  }
  if (document.readyState === 'complete') setTimeout(start, 20); else document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 20); });
})();
