import { S, on, setting, saveSetting, botOnline } from '../store.js';
import { today, clock, joinChallenge, sessionState } from '../ops.js';
import { levelOf, shownStreak, TASK_MIN, TASK_REWARD, dayToDate } from '../econ.js';
import { db, collection, query, where, limit, orderBy, getDocs, getDoc, doc, onSnapshot } from '../fb.js';
import { $, $$, html, put, icon, hm, num, orbit, bar, mmss, busy, count, dots, sheet } from '../ui.js';
import { avatar, name, handleTag } from '../parts.js';
import { featureOn } from '../features.js';
import { myBotChallenge } from '../guard.js';
import { helpBtn } from '../help.js';
import { APK, newerApk } from '../native.js';
import { HUBS } from '../hubs.js';
import { recentSessions, bestTime, upcomingExams, daysTo, whenText, subjectSec, numDate } from '../study.js';

// 00:00:00 لوقت الجلسة الجارية
const clockOf = sec => { const s = Math.max(0, Math.floor(sec)), p = x => String(x).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };

// أدوات الدراسة تحت «يدرسون الآن». بقية الأقسام في الشريط السفلي
const TILES = [HUBS.home];

export default async function (root, _a, { off, alive }) {
  put(root, html`<div class="stack lg"><section class="hero" id="hero"></section><section class="stack" id="nt"></section><section class="stack hx-s" id="xs"></section><section id="bot"></section>${featureOn('live') ? html`<section class="now" id="now"></section>` : ''}<section class="g2"><div class="card st-today" id="ses"></div><div class="card" id="tasks"></div></section><section class="card" id="news"></section>
    ${TILES.map(([t, k, items]) => [t, k, items.filter(i => featureOn(i[0]))]).filter(x => x[2].length).map(([t, k, items]) => html`<section class="stack"><div class="row sb"><h2>${t}</h2>${helpBtn(k)}</div><div class="tiles ${items[0][3] ? '' : 'x3'} c${TILES.findIndex(x => x[0] === t) + 1}">${items.map(([h, i, l, m]) => html`<a class="tile" href="#/${h}">${icon(i)}<span><b>${l}</b>${m ? html`<small>${m}</small>` : ''}</span></a>`)}</div></section>`)}</div>`);

  // ---- البطاقة الأولى: هدف اليوم، وجلستك الجارية أو اقتراحات تبدأ بها بلمسة ----
  let sched = [], openTasks = [];
  const t12 = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
  const minsNow = () => { const n = new Date(clock.now()); return n.getHours() * 60 + n.getMinutes(); };
  const mm = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const lastS = () => { try { return JSON.parse(localStorage.getItem('lastSession') || '{}'); } catch { return {}; } };
  /** ثلاثة اقتراحات كحد أعلى: الحصة الجارية أو التالية من الجدول، وأول مهمة مفتوحة، وآخر جلسة. */
  const ideas = () => {
    const out = [], wd = dayToDate(today()).getUTCDay(), now = minsNow(), ls = lastS();
    const cls = sched.filter(x => x.d === wd && mm(x.e) > now && mm(x.s) - now <= 120).sort((a, b) => a.s.localeCompare(b.s))[0];
    if (cls) out.push({ k: 'sch', ic: 'cal', t: mm(cls.s) <= now ? `حصة الآن: ${cls.subj}` : `${cls.subj} ${t12(cls.s)}`, o: { subject: cls.subj, plan: Math.min(4, Math.max(1, Math.round((mm(cls.e) - mm(cls.s)) / 60))) * 3600, task: '', taskText: '' } });
    // «الأهم اليوم» يُقترح قبل غيره
    const tk = openTasks.find(t => t.top && t.subject !== 'شخصية') || openTasks.find(t => t.subject !== 'شخصية');
    if (tk) out.push({ k: 'task', ic: tk.top ? 'flag' : 'list', t: tk.top ? `الأهم: ${tk.text}` : tk.text, o: { ...(tk.subject ? { subject: tk.subject } : {}), ...(tk.plan ? { plan: tk.plan } : {}), ...(tk.cyc ? { cyc: tk.cyc } : {}), kind: tk.kind || '', task: tk.id, taskText: tk.text } });
    if (ls.subject && !out.some(x => x.o.subject === ls.subject)) out.push({ k: 'last', ic: 'refresh', t: `تابع ${ls.subject}`, o: { task: '', taskText: '' } });
    return out.slice(0, 3);
  };
  const goalSheet = () => {
    const d = sheet('هدفك اليومي', html`<div class="stack"><p class="mut sm">كم ساعة تريد أن تدرس كل يوم؟ يظهر تقدمك في دائرة الصفحة الرئيسية.</p>
      <div class="st-goal">${[60, 120, 180, 240, 300, 360, 480, 600].map(m => html`<button data-g="${m}" aria-pressed="${setting('goalMin') === m}">${m % 60 ? hm(m * 60) : `${m / 60}`}<small>${m === 60 ? 'ساعة' : m === 120 ? 'ساعتان' : m <= 600 ? 'ساعات' : ''}</small></button>`)}</div></div>`);
    $$('[data-g]', d).forEach(b => { b.onclick = () => { busy(null, () => saveSetting({ goalMin: Number(b.dataset.g) })); d.close(); }; });
  };
  const hero = () => {
    const p = S.me, d = today();
    if (!p) return;
    const sec = p.dayNum === d ? p.daySec : 0, goal = setting('goalMin') * 60, left = goal - sec, lv = levelOf(p.totalSec), st = shownStreak(p, d);
    const l = S.live && sessionState(S.live), ls0 = lastS(), hide = !!(S.live && ls0.mode === 'myst' && ls0.sid === S.live.sid); // «ادرس حتى…»: لا يظهر الوقت المتبقي
    hideLeft = hide;
    const live = l ? html`<a class="st-live ${l.phase === 'break' ? 'rest' : ''}" href="#/timer"><span class="st-dot"></span><span class="grow"><b>${S.live.subject}</b><small>${l.done ? 'اكتملت، احفظها لتُحسب' : l.paused ? 'متوقفة مؤقتاً' : l.phase === 'break' ? 'استراحة' : S.live.mode === 'open' ? 'مؤقت مفتوح' : 'جلستك جارية'}</small></span>
      <span class="st-left"><b class="n ltr" id="lt">${l.done ? '✓' : S.live.mode === 'open' || hide ? mmss(l.focus) : mmss(l.left)}</b><small>${l.done ? 'احفظ' : hide ? 'درست' : 'متبقٍ'}</small></span>${hide ? '' : bar(l.done ? 1 : l.focus / (l.total || 1), 't')}</a>` : '';
    const sug = l ? [] : ideas();
    // بطاقة مختصرة: حلقة هدف اليوم صغيرة بجانب الاسم والأرقام، ثم البدء أو الجلسة الجارية
    put($('#hero', root), html`<div class="hz">
        <button class="st-orb" id="goal" aria-label="هدفك اليومي ${hm(goal)}، اضغط لتغييره">${orbit(sec / goal, { size: 112, inner: html`<span class="big n">${hm(sec)}</span><span class="mut">من ${hm(goal)}</span>` })}</button>
        <div class="hz-me"><div class="row nw"><a class="hz-id grow" href="#/me">${avatar(p)}<span class="grow"><b>${name(p)}</b><small>${dots(`المستوى ${lv.n}: ${lv.name}`, p.schoolName)}</small></span></a>${helpBtn('home')}</div>
          ${lv.next ? html`<div class="hz-lv">${bar(lv.pct)}<small>بقي ${hm(lv.left * 3600)} إلى ${lv.next}</small></div>` : ''}
          <div class="hz-st"><span><b class="n gold">${num(p.stars)}</b><small>نجمة</small></span><span><b class="n">${hm(p.seasonSec)}</b><small>${S.config?.seasonName || 'الموسم'}</small></span><span><b class="n">${num(st)}</b><small>${icon('flame', 'sm')}متتالية</small></span></div></div></div>
      <p class="hz-goal">${left > 0 ? html`بقي <b>${hm(left)}</b> على هدف اليوم` : html`${icon('check', 'sm')} أكملت هدف اليوم`}${st && p.lastDay !== d ? html` · ${icon('flame', 'sm gold')} ادرس اليوم لتحافظ على أيامك` : ''}</p>
      ${live || html`<a class="btn pri big" href="#/timer">${icon('play')}ابدأ جلسة دراسة</a>`}
      ${sug.length ? html`<div class="st-sug"><span>أو ابدأ بـ</span>${sug.map((x, i) => html`<button class="chip" data-q="${i}">${icon(x.ic, 'sm')}<span>${x.t}</span></button>`)}</div>` : ''}`);
    const gb = $('#goal', root);
    if (!gb) return; // غادر الطالب الصفحة قبل اكتمال الرسم
    gb.onclick = goalSheet;
    $$('[data-q]', root).forEach(b => { b.onclick = () => { const x = sug[Number(b.dataset.q)]; try { localStorage.setItem('lastSession', JSON.stringify({ ...lastS(), ...x.o, sid: '', pend: false })); } catch { /* */ } location.hash = '#/timer'; }; });
  };
  // الوقت المتبقي في بطاقة الجلسة الجارية يتقدم كل ثانية دون إعادة رسم البطاقة
  let hideLeft = false;
  const tickLive = () => { const e = $('#lt', root), l = S.live && sessionState(S.live); if (e && l && !l.done) e.textContent = S.live.mode === 'open' || hideLeft ? mmss(l.focus) : mmss(l.left); };

  let noted;
  const note = () => {
    const up = newerApk(S.bot?.apk?.version), k = JSON.stringify([S.config?.notice, S.role, up]);
    if (k === noted) return; // config/bot يتجدد كل 4 دقائق، فلا نعيد الرسم دون تغيير
    noted = k;
    put($('#nt', root), html`${up ? html`<div class="hub upd"><a href="${APK}" target="_blank" rel="noopener"><span class="bi">${icon('download')}</span><span class="grow"><b>نسخة جديدة من مدار: ${up}</b><small>اضغط لتنزيلها من البوت. تُثبَّت فوق نسختك دون أن تفقد شيئاً.</small></span>${icon('go', 'sm')}</a></div>` : ''}${S.config?.notice ? html`<p class="note">${S.config.notice}</p>` : ''}${S.role ? html`<div class="hub"><a class="c1" href="#/admin"><span class="bi">${icon('shield')}</span><span class="grow"><b>لوحة الإدارة</b><small>التطبيق والبوت والطلاب</small></span>${icon('go', 'sm')}</a></div>` : ''}`);
  };
  const bot = () => {
    const c = S.challenge, box = $('#bot', root), now = clock.now() / 1000;
    const set = (k, h) => { if (box.dataset.k !== k) { box.dataset.k = k; put(box, h()); } };
    if (!c || (!botOnline() && !myBotChallenge()) || (c.status === 'active' && c.endAtUnix < now)) { set('-', () => ''); return; }
    if (c.status !== 'active') {
      if (c.nextAtUnix <= now) { set('-', () => ''); return; }
      set('next', () => html`<div class="card row sb"><span>تحدي البوت القادم يبدأ بعد</span><b class="n ltr gold" id="cn"></b></div>`);
      $('#cn', box).textContent = mmss(c.nextAtUnix - now);
      return;
    }
    const can = c.joinUntilUnix > now, key = `${c.challengeId}${!!S.join}${can}${c.count}`;
    if (box.dataset.k !== key) {
      box.dataset.k = key;
      put(box, html`<div class="card stack"><div class="row sb"><h2>تحدي البوت جارٍ الآن</h2><b class="n ltr gold" id="cl"></b></div><div id="cb"></div>
        <div class="row sb"><span class="mut">${count(c.count || 0, ['مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركاً'])}</span>${S.join ? html`<span class="tag k">${icon('check', 'sm')}أنت مشترك</span><a class="btn s" href="#/duels/bot">إدارة</a>` : can ? html`<button class="btn pri s" id="cj">انضم للتحدي</button>` : html`<span class="tag">أُغلق الانضمام</span>`}</div></div>`);
      $('#cj', box)?.addEventListener('click', e => busy(e.target, () => joinChallenge(S.uid, c.challengeId), 'انضممت. سيرن هاتفك عند انتهاء التحدي.'));
    }
    $('#cl', box).textContent = mmss(c.endAtUnix - now);
    put($('#cb', box), bar(1 - (c.endAtUnix - now) / c.durationSeconds, 't'));
  };
  // 2.6: الامتحان القادم (5.9) وأفضل وقت لك بعد 10 جلسات (5.8)
  const extras = async () => {
    const [ex, list] = await Promise.all([upcomingExams(), recentSessions()]).catch(() => [[], []]);
    const box = $('#xs', root);
    if (!alive() || !box) return;
    const e = ex[0], bt = bestTime(list), n = e ? daysTo(e.date) : 0, done = e ? subjectSec(list, e.subj) : 0;
    // 5.21: بعد 3 أيام دون دراسة، رسالة لطيفة بلا لوم وجلسة قصيرة
    const away = S.me?.lastDay && !S.live ? today() - S.me.lastDay : 0;
    put(box, html`${away >= 3 ? html`<a class="hx back" href="#/timer/short"><span class="hx-i">${icon('sprout')}</span>
        <span class="grow"><small>اشتقنا لك</small><b>لا بأس بالانقطاع، المهم أن تعود</b><small>جلسة قصيرة: 25 دقيقة ثم 5 دقائق راحة</small></span><span class="hx-go">${icon('play', 'sm')}</span></a>` : ''}
      ${e ? html`<a class="hx" href="#/timer/subj/${encodeURIComponent(e.subj)}" aria-label="ابدأ جلسة ${e.subj}"><span class="hx-i">${icon('exam')}</span>
        <span class="grow"><small>الامتحان القادم</small><b>${e.subj} · <bdi class="n">${numDate(e.date)}</bdi> · ${whenText(n)}</b><small>${done ? `درست لها ${hm(done)} في آخر 5 أسابيع` : 'لم تدرس لها بعد. ابدأ الآن'}</small></span>
        <span class="hx-go">${icon('play', 'sm')}</span></a>` : ''}
      ${bt ? html`<div class="hx"><span class="hx-i">${icon('clock')}</span><span class="grow"><small>أفضل وقت لك</small><b>${bt.text}</b><small>من آخر ${num(bt.n)} جلسة${bt.rated ? ' وتقييمك لتركيزك' : ''}</small></span></div>` : ''}`);
  };
  extras();
  off(on('live', () => { if (!S.live) setTimeout(extras, 1500); }));
  hero(); note(); bot();
  off(on('me live priv config', hero)); off(on('config role bot', note)); off(on('challenge bot tick', bot)); off(on('tick', tickLive));
  off(onSnapshot(doc(db, 'users', S.uid, 'schedule', 'main'), q => { sched = q.data()?.items || []; hero(); }, () => {}));

  // «يدرسون الآن»: أول ثلاثة بوقت جلستهم الجارية، يعدّ كل ثانية. تظهر فقط الجلسات التي جعلها أصحابها ظاهرة
  const nowBox = $('#now', root);
  if (nowBox) {
    let lives = [], order = '';
    const prof = new Map();
    const need = uid => {
      if (prof.has(uid)) return;
      prof.set(uid, null);
      getDoc(doc(db, 'profiles', uid)).then(s => { prof.set(uid, s.data() || {}); order = ''; tickNow(); }).catch(() => {});
    };
    const tickNow = () => {
      const ok = lives.map(l => ({ l, st: sessionState(l) })).filter(x => !x.st.done && !x.st.expired).sort((a, b) => b.st.focus - a.st.focus);
      const top = ok.slice(0, 3), key = top.map(x => x.l.uid + (x.st.paused ? 'p' : x.st.phase)).join() + ok.length;
      top.forEach(x => need(x.l.uid));
      if (key !== order) {
        order = key;
        put(nowBox, html`<div class="card stack"><div class="row sb nw"><h2 class="row nw"><span class="pulse" aria-hidden="true"></span>يدرسون الآن</h2><a class="btn s" href="#/live">${ok.length ? `الكل (${num(ok.length)})` : 'فتح'}</a></div>
          ${top.length ? html`<ol class="now-l">${top.map(({ l, st }, i) => {
            const p = { ...l, ...(prof.get(l.uid) || {}) }, lv = p.totalSec != null ? levelOf(p.totalSec).n : 0;
            return html`<li><a class="now-r r${i + 1}" href="#/u/${l.uid}"><span class="now-k n">${i + 1}</span><span class="avw">${avatar(p, '', l.uid)}<span class="on-dot" title="${st.phase === 'break' || st.paused ? 'في استراحة' : 'يدرس الآن'}"></span></span>
              <span class="grow"><b>${name(p)}</b><small>${p.tg || p.tag ? html`${handleTag(p)} · ` : ''}${l.subject}${lv ? ` · المستوى ${lv}` : ''}</small></span>
              <span class="now-t"><b class="n ltr" data-t="${l.uid}">${clockOf(st.focus)}</b><small>${st.paused ? 'متوقف مؤقتاً' : st.phase === 'break' ? 'في استراحة' : 'يدرس'}</small></span></a></li>`;
          })}</ol>` : html`<p class="mut">لا أحد يدرس الآن. ابدأ جلسة ليظهر اسمك هنا أولاً.</p><a class="btn pri" href="#/timer">${icon('play', 'sm')}ابدأ جلسة</a>`}</div>`);
        return;
      }
      top.forEach(({ l, st }) => { const e = nowBox.querySelector(`[data-t="${l.uid}"]`); if (e) e.textContent = clockOf(st.focus); });
    };
    off(onSnapshot(query(collection(db, 'live'), where('pub', '==', true), orderBy('startedAt', 'desc'), limit(100)), s => { lives = s.docs.map(d => d.data({ serverTimestamps: 'estimate' })); tickNow(); }, () => put(nowBox, '')));
    off(on('tick', tickNow));
  }

  const day = today();
  // جلسات اليوم: ثلاث آخرها، ومجموعها مقابل الهدف
  off(onSnapshot(query(collection(db, 'users', S.uid, 'sessions'), where('dayNum', '==', day)), q => {
    const ss = q.docs.map(x => x.data({ serverTimestamps: 'estimate' })).sort((a, b) => (b.endedAt?.toMillis?.() || 0) - (a.endedAt?.toMillis?.() || 0));
    const tot = ss.reduce((a, x) => a + x.sec, 0), stars2 = ss.reduce((a, x) => a + (x.stars || 0), 0);
    const tm = t => t?.toDate ? t.toDate().toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' }) : '';
    // البطاقة ملخص فقط، والجلسات نفسها تظهر حين يضغط «السجل»
    put($('#ses', root), html`<div class="row sb"><h2>جلسات اليوم</h2><button class="btn s" id="sl">السجل</button></div>
      ${ss.length ? html`<div class="st-sum"><span><b class="n">${num(ss.length)}</b><small>${ss.length === 1 ? 'جلسة' : ss.length === 2 ? 'جلستان' : 'جلسات'}</small></span><span><b class="n">${hm(tot)}</b><small>دراسة</small></span><span><b class="n gold">+${num(stars2)}</b><small>نجمة</small></span></div>`
        : html`<p class="mut">لم تحفظ جلسة اليوم بعد. أول جلسة تبدأ سلسلة يومك.</p>`}`);
    if (!$('#sl', root)) return;
    $('#sl', root).onclick = () => {
      const d = sheet('جلسات اليوم', html`<div class="stack">${ss.length ? html`<p class="mut sm">${count(ss.length, ['جلسة واحدة', 'جلستان', 'جلسات', 'جلسة'])} · ${hm(tot)} · <span class="gold">+${num(stars2)}</span></p>
          <ol class="st-ses">${ss.map(x => html`<li><i></i><span class="grow"><b>${x.subject}</b><small>${tm(x.startedAt)} – ${tm(x.endedAt)}${x.note ? ` · ${x.note}` : ''}</small></span><b class="n">${hm(x.sec)}</b></li>`)}</ol>`
        : html`<p class="mut">لا جلسات محفوظة اليوم بعد.</p>`}
        <a class="btn block" href="#/stats/log">${icon('chart', 'sm')}السجل الكامل لكل الأيام</a></div>`);
      $('a', d).onclick = () => d.close();
    };
  }, () => put($('#ses', root), '')));
  const [t, n] = await Promise.all([
    getDocs(query(collection(db, 'users', S.uid, 'tasks'), where('dayNum', '==', day))).catch(() => null),
    getDocs(query(collection(db, 'announcements'), orderBy('at', 'desc'), limit(2))).catch(() => null),
  ]);
  if (!alive()) return;
  const all = t?.docs.map(d => ({ id: d.id, ...d.data() })) || [], done = all.filter(x => x.state === 'done').length;
  openTasks = all.filter(x => x.state !== 'done').sort((a, b) => (b.top ? 1 : 0) - (a.top ? 1 : 0) || (a.ord ?? 99) - (b.ord ?? 99)); hero();
  put($('#tasks', root), html`<div class="row sb"><h2>دفتر اليوم</h2><a class="btn s" href="#/tasks">${all.length ? 'فتح' : 'اكتب مهامك'}</a></div>
    ${all.length ? html`<p class="mut">شطبت ${num(done)} من ${num(all.length)}</p>${bar(done / all.length)}${openTasks.slice(0, 3).map(x => html`<div class="li"><span class="grow">${x.text}</span></div>`)}` : html`<p class="mut">اكتب مهامك واشطبها واحدة واحدة. كل ${num(TASK_MIN)} مهام تشطبها تمنحك ${num(TASK_REWARD)} نجوم.</p>`}`);
  put($('#news', root), html`<div class="row sb"><h2>آخر التبليغات</h2><a class="btn s" href="#/news">الكل</a></div>${n?.size ? n.docs.map(d => html`<a class="li" href="#/news"><span class="grow"><b>${d.data().title}</b><small>${d.data().body.slice(0, 80)}</small></span></a>`) : html`<p class="mut">لا توجد تبليغات بعد.</p>`}`);
}
