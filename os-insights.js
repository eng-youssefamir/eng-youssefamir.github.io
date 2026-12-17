/* os-insights.js: automatic evaluation of a period from your own data (tasks, study, habits, focus, mood, and the text you write).
   Everything runs in this browser. The text analysis is lexicon based (Arabic + a little English), so it is approximate. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u;
  function S() { return OS.S; }

  /* ---------- Arabic text helpers ---------- */
  function norm(w) {
    w = String(w).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه');
    if (w.length > 4 && /^(وال|بال|كال|فال)/.test(w)) w = w.slice(3);
    else if (w.length > 3 && /^(ال|لل)/.test(w)) w = w.slice(2);
    if (w.length > 5 && w[0] === 'و') w = w.slice(1);
    return w;
  }
  function tokens(text) { return (String(text).match(/[\u0600-\u06FFa-zA-Z']+/g) || []).map(norm).filter(function (w) { return w.length > 1; }); }
  function setOf(list) { var o = {}; list.forEach(function (w) { o[norm(w)] = 1; }); return o; }
  var STOP = setOf('في من علي الي عن ان او ثم هذا هذه ذلك تلك كان كانت يكون ما لا لم لن قد كل بعض مع بعد قبل هو هي انا نحن انت هم التي الذي ده دي دا ايه عشان لان لكن اي حتي حين عند بين فقط جدا كمان بس يوم اليوم امس غدا شيء شي اني انه انها كنت كنا ليس ليست هناك هنا لقد لدي عندي معي ايضا كذلك اذا اذ بل او the and for with that this was are but not you your have has had from just very then than into'.split(' '));
  var NEGATORS = setOf(['لا', 'ما', 'لم', 'لن', 'مش', 'بدون', 'غير', 'ليس', 'not', 'no']);
  var POS = setOf(['انجز', 'انجزت', 'اتممت', 'اكملت', 'خلصت', 'نجح', 'نجحت', 'تقدم', 'تقدمت', 'تحسن', 'تحسنت', 'تعلم', 'تعلمت', 'فهمت', 'استوعبت', 'ركز', 'ركزت', 'التزم', 'التزمت', 'استمر', 'استمررت', 'بدات', 'نشيط', 'نشاط', 'حماس', 'متحمس', 'سعيد', 'سعاده', 'فخور', 'فخر', 'ممتن', 'امتنان', 'شكر', 'مرتاح', 'راحه', 'هادي', 'هدوء', 'واثق', 'ثقه', 'متفائل', 'امل', 'رائع', 'ممتاز', 'جيد', 'افضل', 'مبسوط', 'استمتعت', 'سلام', 'طاقه', 'منتج', 'انتاجيه', 'حققت', 'قوي', 'صبر', 'تنظيم', 'نظمت', 'رتبت']);
  var NEG = setOf(['تعب', 'تعبان', 'تعبت', 'متعب', 'ارهاق', 'مرهق', 'ارهقت', 'ضغط', 'مضغوط', 'قلق', 'قلقان', 'توتر', 'متوتر', 'كسل', 'كسلان', 'كسول', 'تاجيل', 'اجلت', 'ماطلت', 'تسويف', 'ضيعت', 'ضياع', 'ضايع', 'فشل', 'فشلت', 'محبط', 'احباط', 'حزن', 'حزين', 'زهق', 'زهقان', 'ملل', 'مشتت', 'تشتت', 'نسيت', 'تاخرت', 'متاخر', 'عاجز', 'خايف', 'خوف', 'غضب', 'زعلان', 'سيء', 'اسوا', 'يائس', 'ارق', 'صداع', 'مخنوق', 'ضيق', 'ندم', 'عالق', 'مشلول', 'بطيء', 'مستحيل']);
  var OVER = setOf(['تعب', 'تعبان', 'تعبت', 'متعب', 'ارهاق', 'مرهق', 'ارهقت', 'ضغط', 'مضغوط', 'توتر', 'متوتر', 'قلق', 'قلقان', 'مخنوق', 'ضيق', 'زهق', 'زهقان', 'ملل', 'مشتت', 'تشتت', 'عالق']);
  var PROC = setOf(['تاجيل', 'اجلت', 'ماطلت', 'تسويف', 'كسل', 'كسلان', 'كسول', 'نسيت', 'تاخرت', 'ضيعت']);
  var PROG = setOf(['انجز', 'انجزت', 'اتممت', 'اكملت', 'خلصت', 'تقدم', 'تقدمت', 'تعلمت', 'حققت', 'نجحت', 'تحسنت', 'التزمت', 'بدات']);
  function hit(set, w) { return !!set[w] || (w.length >= 5 && !!set[w.slice(0, -1)]) || (w.length >= 6 && !!set[w.slice(0, -2)]); }

  function analyze(texts) {
    var pos = 0, neg = 0, over = 0, proc = 0, prog = 0, freq = {}, words = 0;
    texts.forEach(function (t) {
      var tk = tokens(t);
      tk.forEach(function (w, i) {
        words++;
        var flip = (i > 0 && NEGATORS[tk[i - 1]]) || (i > 1 && NEGATORS[tk[i - 2]]);
        if (hit(POS, w)) { if (flip) neg++; else pos++; }
        else if (hit(NEG, w)) { if (flip) pos++; else neg++; }
        if (!flip) { if (hit(OVER, w)) over++; if (hit(PROC, w)) proc++; if (hit(PROG, w)) prog++; }
        if (w.length >= 3 && !STOP[w] && !NEGATORS[w]) freq[w] = (freq[w] || 0) + 1;
      });
    });
    var themes = Object.keys(freq).filter(function (k) { return freq[k] >= 2; }).sort(function (a, b) { return freq[b] - freq[a]; }).slice(0, 8).map(function (k) { return { w: k, n: freq[k] }; });
    var hits = pos + neg;
    return { n: texts.length, words: words, pos: pos, neg: neg, hits: hits, sentiment: hits ? (pos - neg) / hits : 0, over: over, proc: proc, prog: prog, themes: themes };
  }

  /* everything you wrote inside [from, to] */
  function collectTexts(from, to) {
    var out = [], st = S(), t0 = U.parse(from).getTime(), t1 = U.parse(to).getTime() + 864e5 - 1;
    var days = Math.round((U.parse(to) - U.parse(from)) / 864e5) + 1;
    for (var i = 0; i < days; i++) { var m = st.mood[U.addDays(from, i)]; if (m) ['note', 'intent', 'grat'].forEach(function (k) { if (m[k]) out.push(m[k]); }); }
    st.notes.forEach(function (n) { if (n.at >= t0 && n.at <= t1) out.push((n.title ? n.title + ' ' : '') + n.text); });
    st.tasks.forEach(function (t) { if (t.created >= t0 && t.created <= t1) out.push(t.title + (t.notes ? ' ' + t.notes : '')); });
    st.sessions.forEach(function (x) { if (x.date >= from && x.date <= to && x.note) out.push(x.note); });
    Object.keys(st.reviews).forEach(function (ws) { if (ws >= from && ws <= to) ['wins', 'hard', 'learn'].forEach(function (k) { if (st.reviews[ws][k]) out.push(st.reviews[ws][k]); }); });
    if (days >= 27) Object.keys(st.monthReviews).forEach(function (ym) { if (ym >= from.slice(0, 7) && ym <= to.slice(0, 7)) ['wins', 'hard', 'learn'].forEach(function (k) { if (st.monthReviews[ym][k]) out.push(st.monthReviews[ym][k]); }); });
    return out;
  }

  /* ---------- scoring ---------- */
  var W = { tasks: 25, study: 20, consist: 10, habits: 15, focus: 10, balance: 5, plan: 5, well: 10 };
  var NAMES = { tasks: 'إنجاز المهام', study: 'وقت الدراسة', consist: 'الانتظام', habits: 'العادات', focus: 'جودة التركيز', balance: 'التوازن بين المجالات', plan: 'دقة التقدير', well: 'الحالة والمزاج' };
  function grade(s) { return s == null ? '-' : s >= 85 ? 'ممتاز' : s >= 70 ? 'جيد جداً' : s >= 55 ? 'جيد' : s >= 40 ? 'متوسط' : 'يحتاج إعادة ضبط'; }
  function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }

  function evaluate(from, to) {
    var st = S(), td = U.today(), end = to > td ? td : to;
    if (end < from) return null;
    var days = Math.round((U.parse(end) - U.parse(from)) / 864e5) + 1, c = {}, why = {}, i, d;
    /* tasks due in the period */
    var due = 0, done = 0;
    for (i = 0; i < days; i++) { d = U.addDays(from, i); U.tasksOn(d).forEach(function (t) { due++; if (U.isDone(t, d)) done++; }); }
    if (due) { c.tasks = done / due * 100; why.tasks = done + ' من ' + due + ' مهمة مجدولة'; }
    /* study volume + consistency */
    var sess = st.sessions.filter(function (x) { return x.date >= from && x.date <= end; }), mins = sess.reduce(function (n, x) { return n + x.minutes; }, 0), sd = {};
    sess.forEach(function (x) { sd[x.date] = 1; });
    var studyDays = Object.keys(sd).length, goal = (st.settings.weeklyGoal || 0) * days / 7;
    if (goal) { c.study = Math.min(100, mins / goal * 100); why.study = U.fmtMin(mins) + ' من هدف ' + U.fmtMin(goal); }
    if (days >= 3 && (goal || sess.length)) { c.consist = Math.min(100, studyDays / (days * 5 / 7) * 100); why.consist = 'دراسة في ' + studyDays + ' من ' + days + ' أيام'; }
    /* habits against their own weekly target */
    if (st.habits.length) {
      var rs = st.habits.map(function (h) { var n = 0; for (var k = 0; k < days; k++) if (h.log[U.addDays(from, k)]) n++; var need = Math.max(1, (h.target || 7) / 7 * days); return Math.min(1, n / need); });
      c.habits = avg(rs) * 100; why.habits = 'متوسط التزامك بأهداف عاداتك';
    }
    /* focus quality: session length and share of deep (25+ min) work */
    if (sess.length) {
      var avgLen = mins / sess.length, deep = sess.filter(function (x) { return x.minutes >= 25; }).reduce(function (n, x) { return n + x.minutes; }, 0);
      c.focus = Math.min(100, avgLen / 25 * 100) * 0.5 + (mins ? deep / mins * 100 : 0) * 0.5;
      why.focus = 'متوسط الجلسة ' + Math.round(avgLen) + ' د، و' + Math.round(mins ? deep / mins * 100 : 0) + '% منها جلسات 25 د فأكثر';
    }
    /* balance: how many life areas got real time */
    var touched = {};
    sess.forEach(function (x) { var sk = U.byId(st.skills, x.skillId); if (sk && sk.areaId) touched[sk.areaId] = 1; });
    st.tasks.forEach(function (t) { if (t.areaId) for (var k = 0; k < days; k++) { var dd = U.addDays(from, k); if (U.occurs(t, dd) && U.isDone(t, dd)) { touched[t.areaId] = 1; break; } } });
    var nt = Object.keys(touched).length;
    if ((due || sess.length) && st.areas.length) { c.balance = Math.min(100, nt / Math.min(4, st.areas.length) * 100); why.balance = nt + ' مجالات نالت وقتاً'; }
    /* estimate accuracy */
    var acc = [], ratios = [];
    st.tasks.forEach(function (t) { if (t.est > 0 && t.spent > 0 && t.status === 'done' && t.doneAt && U.ymd(new Date(t.doneAt)) >= from && U.ymd(new Date(t.doneAt)) <= end) { acc.push(1 - Math.min(1, Math.abs(t.spent - t.est) / t.est)); ratios.push(t.spent / t.est); } });
    if (acc.length >= 2) { c.plan = avg(acc) * 100; why.plan = 'مقارنة تقديرك بالوقت الفعلي في ' + acc.length + ' مهام'; }
    /* wellbeing: mood + tone of your own writing */
    var moods = [], hoursMood = {};
    for (i = 0; i < days; i++) { var m = st.mood[U.addDays(from, i)]; if (m && m.mood) moods.push(m.mood); }
    var texts = collectTexts(from, end), tx = analyze(texts), parts = [];
    if (moods.length) parts.push((avg(moods) - 1) / 4 * 100);
    if (tx.hits >= 3) parts.push((tx.sentiment + 1) / 2 * 100);
    if (parts.length) { c.well = avg(parts); why.well = (moods.length ? 'مزاج ' + avg(moods).toFixed(1) + '/5' : '') + (moods.length && tx.hits >= 3 ? ' + ' : '') + (tx.hits >= 3 ? 'نبرة كتابتك' : ''); }

    var sw = 0, sc = 0;
    Object.keys(c).forEach(function (k) { sw += W[k]; sc += W[k] * c[k]; });
    var active = {}; sess.forEach(function (x) { active[x.date] = 1; });
    for (i = 0; i < days; i++) { d = U.addDays(from, i); if (U.tasksOn(d).some(function (t) { return U.isDone(t, d); })) active[d] = 1; if (Object.keys(st.habits).length && st.habits.some(function (h) { return h.log[d]; })) active[d] = 1; }
    var activeDays = Object.keys(active).length;
    return { from: from, to: end, days: days, score: sw ? sc / sw : null, comp: c, why: why, weight: sw, confidence: Math.round(Math.min(1, sw / 70) * Math.min(1, activeDays / Math.min(days, 4)) * 100),
      mins: mins, sessions: sess, studyDays: studyDays, due: due, done: done, tx: tx, ratios: ratios, moods: moods, activeDays: activeDays, goal: goal };
  }

  /* ---------- plain-language findings ---------- */
  function insights(ev, prev, self) {
    var out = [], c = ev.comp, st = S();
    function add(type, text) { out.push({ type: type, text: text }); }
    if (ev.score != null && prev && prev.score != null) {
      var dd = Math.round(ev.score - prev.score);
      if (dd >= 8) add('good', 'ارتفع تقييمك ' + dd + ' نقطة عن الفترة السابقة.');
      else if (dd <= -8) add('warn', 'انخفض تقييمك ' + Math.abs(dd) + ' نقطة عن الفترة السابقة.');
    }
    if (c.tasks != null && ev.due >= 3) {
      if (c.tasks < 50) add('warn', 'أنجزتَ ' + ev.done + ' من ' + ev.due + ' مهمة مجدولة. غالباً تجدول أكثر مما يتسع له وقتك، فقلّل مهام اليوم إلى ما يتسع له وقتك فعلاً.');
      else if (c.tasks >= 85) add('good', 'أنجزتَ ' + ev.done + ' من ' + ev.due + ' مهمة مجدولة، وهذا التزام قوي بخطتك.');
    }
    if (c.study != null) {
      if (c.study < 50) add('warn', 'دراستك ' + U.fmtMin(ev.mins) + ' فقط من هدف ' + U.fmtMin(ev.goal) + '. حدّد وقتاً ثابتاً كل يوم، حتى لو 25 دقيقة.');
      else if (c.study >= 100) add('good', 'بلغتَ هدف الدراسة (' + U.fmtMin(ev.mins) + ').');
    }
    if (c.consist != null && ev.days >= 5 && ev.studyDays <= Math.floor(ev.days / 2)) add('warn', 'درستَ في ' + ev.studyDays + ' أيام فقط من ' + ev.days + '. الدراسة اليومية القصيرة أثبت من الجلسات الطويلة المتباعدة.');
    if (ev.sessions.length >= 3) {
      var avgLen = ev.mins / ev.sessions.length;
      if (avgLen < 20) add('tip', 'متوسط جلستك ' + Math.round(avgLen) + ' دقيقة فقط. جرّب جلسات 25 دقيقة مع إغلاق الإشعارات ليتعمّق تركيزك.');
      else if (c.focus >= 80) add('good', 'تركيزك عميق: متوسط جلستك ' + Math.round(avgLen) + ' دقيقة.');
      var hrs = {}; ev.sessions.forEach(function (x) { if (x.at) { var hh = new Date(x.at).getHours(); hrs[hh] = (hrs[hh] || 0) + x.minutes; } });
      var best = Object.keys(hrs).sort(function (a, b) { return hrs[b] - hrs[a]; })[0];
      if (best != null && ev.sessions.length >= 4 && hrs[best] / ev.mins >= 0.3) add('tip', 'أكثر وقتك إنتاجاً حول الساعة ' + best + ':00 (' + Math.round(hrs[best] / ev.mins * 100) + '% من دراستك). ضع فيها أصعب مهامك.');
    }
    if (ev.ratios.length >= 2) {
      var r = avg(ev.ratios);
      if (r > 1.3) add('warn', 'تستغرق مهامك في الواقع أطول من تقديرك بنحو ' + Math.round((r - 1) * 100) + '%. ضاعف تقديراتك الجديدة.');
      else if (r < 0.7) add('tip', 'تقدّر وقت مهامك أكثر مما تحتاج (تنتهي في ' + Math.round(r * 100) + '% من تقديرك). اضغط تقديراتك.');
    }
    var od = U.overdue().length;
    if (od >= 5) add('warn', 'لديك ' + od + ' مهمة متأخرة. اجلس عشر دقائق وصفّها: أنجز أو أجّل بتاريخ جديد أو احذف.');
    var lowArea = st.areas.slice().sort(function (a, b) { return a.score - b.score; })[0];
    if (lowArea && lowArea.score <= 4) {
      var got = ev.sessions.some(function (x) { var sk = U.byId(st.skills, x.skillId); return sk && sk.areaId === lowArea.id; }) || st.tasks.some(function (t) { return t.areaId === lowArea.id && U.isDone(t, ev.to) && U.occurs(t, ev.to); });
      if (!got) add('tip', 'مجال «' + lowArea.name + '» تقيّمه بـ ' + lowArea.score + '/10 ولم ينل وقتاً في هذه الفترة. ضع له مهمة صغيرة واحدة.');
    }
    /* mood vs study */
    var hi = [], lo = [];
    for (var i = 0; i < ev.days; i++) { var d = U.addDays(ev.from, i), m = st.mood[d]; if (m && m.mood) (m.mood >= 4 ? hi : lo).push(ev.sessions.filter(function (x) { return x.date === d; }).reduce(function (n, x) { return n + x.minutes; }, 0)); }
    if (hi.length >= 2 && lo.length >= 2 && Math.abs(avg(hi) - avg(lo)) >= 30) add('tip', avg(hi) > avg(lo) ? 'تدرس في الأيام الجيدة المزاج أكثر بنحو ' + U.fmtMin(avg(hi) - avg(lo)) + ' (ارتباط لا يثبت سبباً). اعتنِ بنومك وراحتك.' : 'اللافت أنك تدرس أكثر في الأيام الأقل مزاجاً (بنحو ' + U.fmtMin(avg(lo) - avg(hi)) + '). انتبه ألا تعوّض المزاج بالإرهاق.');
    /* what you wrote */
    var tx = ev.tx;
    if (tx.hits >= 3) {
      if (tx.sentiment <= -0.2) add('warn', 'نبرة ما كتبتَه تميل للسلبية (' + tx.neg + ' عبارة سلبية مقابل ' + tx.pos + ' إيجابية). راجع ما يستنزفك، وفكّر فيما يمكن حذفه من جدولك.');
      else if (tx.sentiment >= 0.3) add('good', 'نبرة كتابتك إيجابية (' + tx.pos + ' عبارة إيجابية مقابل ' + tx.neg + ' سلبية).');
    }
    if (tx.over >= 2) add(c.study >= 100 ? 'warn' : 'tip', 'ذكرتَ الإرهاق أو الضغط ' + tx.over + ' مرات' + (c.study >= 100 ? ' وأنت تتجاوز هدفك. أضف يوم راحة حقيقياً.' : '. خفّف الحمل أو اقسم المهام الكبيرة.'));
    if (tx.proc >= 2) add('tip', 'ظهرت كلمات التأجيل والتسويف ' + tx.proc + ' مرات. ابدأ بأصغر خطوة لمدة دقيقتين، فالبداية هي الصعوبة غالباً.');
    if (tx.prog >= 3) add('good', 'كتبتَ عن تقدّمك وإنجازك ' + tx.prog + ' مرات. أنت تلاحظ ما تحققه.');
    if (self && self.rating && ev.score != null && ev.confidence >= 50) {
      var gap = self.rating * 10 - ev.score;
      if (gap >= 15) add('tip', 'تقييمك لنفسك (' + self.rating + '/10) أعلى من أرقامك بنحو ' + Math.round(gap) + ' نقطة. الأرقام لا ترى جودة عملك، لكن فكّر: هل ما تشعر به يطابق ما تسجّله؟');
      else if (gap <= -15) add('tip', 'أنت أقسى على نفسك من أرقامك (تقييمك ' + self.rating + '/10). أرقامك أفضل مما تظن.');
    }
    if (ev.confidence < 60) {
      var miss = []; if (c.tasks == null) miss.push('جدولة مهام'); if (c.habits == null) miss.push('عادات'); if (c.well == null) miss.push('تسجيل مزاجك وكتابة ملاحظات'); if (c.study == null) miss.push('ضبط هدف دراسة أسبوعي');
      add('tip', 'التقييم أولي (الثقة ' + ev.confidence + '%).' + (miss.length ? ' سجّل: ' + miss.join('، ') + ' ليصير أدق.' : ' سجّل نشاطك أياماً أكثر.'));
    }
    var order = { warn: 0, tip: 1, good: 2 };
    return out.sort(function (a, b) { return order[a.type] - order[b.type]; }).slice(0, 8);
  }

  OS.ins = { evaluate: evaluate, insights: insights, analyze: analyze, collectTexts: collectTexts, grade: grade, NAMES: NAMES, W: W, norm: norm };
})();
