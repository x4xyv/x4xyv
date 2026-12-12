import { S, on, setting, botOnline } from '../store.js';
import { today, clock, joinChallenge, sessionState } from '../ops.js';
import { levelOf, shownStreak, TASK_MIN, TASK_REWARD } from '../econ.js';
import { db, collection, query, where, limit, orderBy, getDocs, getDoc, doc, onSnapshot } from '../fb.js';
import { $, html, put, icon, hm, num, orbit, bar, mmss, busy, count, dots } from '../ui.js';
import { avatar, name, handleTag } from '../parts.js';
import { featureOn } from '../features.js';
import { myBotChallenge } from '../guard.js';
import { helpBtn } from '../help.js';
import { APK, newerApk } from '../native.js';

// 00:00:00 لوقت الجلسة الجارية
const clockOf = sec => { const s = Math.max(0, Math.floor(sec)), p = x => String(x).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };

const TILES = [
  ['الدراسة', 'study', [['live', 'users', 'يدرسون الآن'], ['tasks', 'list', 'مهام اليوم'], ['schedule', 'cal', 'الجدول'], ['stats', 'chart', 'الإحصائيات'], ['comp', 'clock', 'التعويض'], ['commit', 'shield', 'الالتزام']]],
  ['التعلم', 'learn', [['tube', 'video', 'يوتيوب مدار', 'فيديوهات تعليمية فقط'], ['exams', 'exam', 'الاختبارات', 'اختبر نفسك وصحّح'], ['notes', 'note', 'الملاحظات', 'مع وقت المحاضرة'], ['files', 'file', 'ملفاتي', 'صور وكتب على جهازك']]],
  ['المنافسة', 'compete', [['duels', 'swords', 'التحديات', 'مواجهات ومواسم رسمية'], ['schools', 'school', 'المدارس', 'ترتيب كل أسبوع'], ['ach', 'medal', 'الإنجازات', 'كل إنجاز بنجوم'], ['certs', 'cert', 'الشهادات', 'شهادة بساعاتك']]],
  ['عالمك', 'world', [['farm', 'sprout', 'المزرعة', 'تنمو بدراستك'], ['planet', 'globe', 'المدار', 'يكبر مع ساعاتك'], ['shop', 'bag', 'المتجر', 'ثيمات وألوان'], ['people', 'chat', 'المجتمع', 'منشورات وأصدقاء ومجموعات']]],
];

export default async function (root, _a, { off, alive }) {
  put(root, html`<div class="stack lg"><section class="hero" id="hero"></section><section class="stack" id="nt"></section><section id="bot"></section>${featureOn('live') ? html`<section class="now" id="now"></section>` : ''}<section class="g2"><div class="card" id="tasks"></div><div class="card" id="news"></div></section>
    ${TILES.map(([t, k, items]) => [t, k, items.filter(i => featureOn(i[0]))]).filter(x => x[2].length).map(([t, k, items]) => html`<section class="stack"><div class="row sb"><h2>${t}</h2>${helpBtn(k)}</div><div class="tiles ${items[0][3] ? '' : 'x3'} c${TILES.findIndex(x => x[0] === t) + 1}">${items.map(([h, i, l, m]) => html`<a class="tile" href="#/${h}">${icon(i)}<span><b>${l}</b>${m ? html`<small>${m}</small>` : ''}</span></a>`)}</div></section>`)}</div>`);

  const hero = () => {
    const p = S.me, d = today();
    if (!p) return;
    const sec = p.dayNum === d ? p.daySec : 0, goal = setting('goalMin') * 60, left = goal - sec, lv = levelOf(p.totalSec), st = shownStreak(p, d);
    const l = S.live && sessionState(S.live);
    put($('#hero', root), html`${orbit(sec / goal, { inner: html`<span class="big n">${hm(sec)}</span><span class="mut sm">${left > 0 ? html`بقي ${hm(left)} لهدفك` : 'أكملت هدف اليوم'}</span>` })}
      <div class="stack"><div class="row nw"><a class="row nw grow" href="#/me" style="color:inherit;text-decoration:none">${avatar(p, 'lg')}<div class="grow"><h1>${name(p)}</h1><span class="mut">${dots(`المستوى ${lv.n}: ${lv.name}`, p.schoolName)}</span></div></a>${helpBtn('home')}</div>
      ${lv.next ? html`<div>${bar(lv.pct)}<small class="mut">بقي ${hm(lv.left * 3600)} إلى مستوى ${lv.next}</small></div>` : ''}
      <div class="stats"><div class="stat"><b class="n gold">${num(p.stars)}</b><span>نجومك</span></div><div class="stat"><b class="n">${hm(p.seasonSec)}</b><span>${S.config?.seasonName || 'الموسم'}</span></div><div class="stat"><b class="n">${num(st)}</b><span>أيام متتالية</span></div></div>${st && p.lastDay !== d ? html`<p class="sm">${icon('flame', 'sm gold')} ادرس اليوم لتحافظ على أيامك المتتالية.</p>` : ''}
      <a class="btn pri big" href="#/timer">${icon('play')}${l ? (l.done ? 'احفظ جلستك المكتملة' : 'العودة إلى الجلسة') : 'ابدأ جلسة دراسة'}</a></div>`);
  };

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
  hero(); note(); bot();
  off(on('me live priv config', hero)); off(on('config role bot', note)); off(on('challenge bot tick', bot));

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
            return html`<li><a class="now-r r${i + 1}" href="#/u/${l.uid}"><span class="now-k n">${i + 1}</span>${avatar(p, '', l.uid)}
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
  const [t, n] = await Promise.all([
    getDocs(query(collection(db, 'users', S.uid, 'tasks'), where('dayNum', '==', day))).catch(() => null),
    getDocs(query(collection(db, 'announcements'), orderBy('at', 'desc'), limit(2))).catch(() => null),
  ]);
  if (!alive()) return;
  const all = t?.docs.map(d => d.data()) || [], done = all.filter(x => x.state === 'done').length;
  put($('#tasks', root), html`<div class="row sb"><h2>دفتر اليوم</h2><a class="btn s" href="#/tasks">${all.length ? 'فتح' : 'اكتب مهامك'}</a></div>
    ${all.length ? html`<p class="mut">شطبت ${num(done)} من ${num(all.length)}</p>${bar(done / all.length)}${all.filter(x => x.state !== 'done').slice(0, 3).map(x => html`<div class="li"><span class="grow">${x.text}</span></div>`)}` : html`<p class="mut">اكتب ${num(TASK_MIN)} مهام لليوم واشطبها واحدة واحدة. ${num(TASK_MIN)} مهام ونصف ساعة دراسة تمنحك ${num(TASK_REWARD)} نجوم.</p>`}`);
  put($('#news', root), html`<div class="row sb"><h2>آخر التبليغات</h2><a class="btn s" href="#/news">الكل</a></div>${n?.size ? n.docs.map(d => html`<a class="li" href="#/news"><span class="grow"><b>${d.data().title}</b><small>${d.data().body.slice(0, 80)}</small></span></a>`) : html`<p class="mut">لا توجد تبليغات بعد.</p>`}`);
}
