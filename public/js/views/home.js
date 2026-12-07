import { S, on, setting, botOnline } from '../store.js';
import { today, clock, joinChallenge, sessionState } from '../ops.js';
import { levelOf, shownStreak } from '../econ.js';
import { db, collection, query, where, limit, orderBy, getDocs } from '../fb.js';
import { $, html, put, icon, hm, num, orbit, bar, mmss, busy, count } from '../ui.js';
import { avatar, name } from '../parts.js';

const TILES = [
  ['الدراسة', [['live', 'users', 'يدرسون الآن'], ['tasks', 'list', 'مهام اليوم'], ['schedule', 'cal', 'الجدول'], ['stats', 'chart', 'الإحصائيات'], ['comp', 'clock', 'التعويض'], ['commit', 'shield', 'الالتزام']]],
  ['التعلم', [['tube', 'video', 'المحاضرات'], ['exams', 'exam', 'الاختبارات'], ['notes', 'note', 'الملاحظات'], ['files', 'file', 'ملفاتي']]],
  ['المنافسة', [['duels', 'swords', 'التحديات'], ['schools', 'school', 'المدارس'], ['ach', 'medal', 'الإنجازات'], ['certs', 'cert', 'الشهادات']]],
  ['عالمك', [['farm', 'sprout', 'المزرعة'], ['planet', 'globe', 'الكوكب'], ['shop', 'bag', 'المتجر'], ['people', 'chat', 'المجتمع']]],
];

export default async function (root, _a, { off, alive }) {
  put(root, html`<div class="stack lg"><section class="hero" id="hero"></section><section id="bot"></section><section class="g2"><div class="card" id="tasks"></div><div class="card" id="news"></div></section>
    ${TILES.map(([t, items]) => html`<section class="stack"><h2>${t}</h2><div class="tiles">${items.map(([h, i, l]) => html`<a class="tile" href="#/${h}">${icon(i)}<span>${l}</span></a>`)}</div></section>`)}</div>`);

  const hero = () => {
    const p = S.me, d = today();
    if (!p) return;
    const sec = p.dayNum === d ? p.daySec : 0, goal = setting('goalMin') * 60, left = goal - sec, lv = levelOf(p.totalSec), st = shownStreak(p, d);
    const l = S.live && sessionState(S.live);
    put($('#hero', root), html`${orbit(sec / goal, { inner: html`<span class="big n">${hm(sec)}</span><span class="mut sm">${left > 0 ? html`بقي ${hm(left)} لهدفك` : 'أكملت هدف اليوم'}</span>` })}
      <div class="stack"><a class="row nw" href="#/me" style="color:inherit;text-decoration:none">${avatar(p, 'lg')}<div class="grow"><h1>${name(p)}</h1><span class="mut">المستوى ${lv.n}: ${lv.name}${p.schoolName ? `، ${p.schoolName}` : ''}</span></div></a>
      ${lv.next ? html`<div>${bar(lv.pct)}<small class="mut">بقي ${hm(lv.left * 3600)} إلى مستوى ${lv.next}</small></div>` : ''}
      <div class="stats"><div class="stat"><b class="n gold">${num(p.stars)}</b><span>نجومك</span></div><div class="stat"><b class="n">${hm(p.seasonSec)}</b><span>${S.config?.seasonName || 'الموسم'}</span></div><div class="stat"><b class="n">${num(st)}</b><span>${st && p.lastDay !== d ? 'أيام متتالية. ادرس اليوم لتستمر' : 'أيام متتالية'}</span></div></div>
      <a class="btn pri big" href="#/timer">${icon('play')}${l ? (l.done ? 'احفظ جلستك المكتملة' : 'العودة إلى الجلسة') : 'ابدأ جلسة دراسة'}</a></div>`);
  };

  const bot = () => {
    const c = S.challenge, box = $('#bot', root), now = clock.now() / 1000;
    if (!c || !botOnline() || (c.status === 'active' && c.endAtUnix < now)) { put(box, S.config?.notice ? html`<p class="note">${S.config.notice}</p>` : ''); return; }
    if (c.status !== 'active') { put(box, c.nextAtUnix > now ? html`<div class="card row sb"><span>تحدي البوت القادم يبدأ بعد</span><b class="n ltr">${mmss(c.nextAtUnix - now)}</b></div>` : ''); return; }
    const can = c.joinUntilUnix > now, key = `${c.challengeId}${!!S.join}${can}`;
    if (box.dataset.k !== key) {
      box.dataset.k = key;
      put(box, html`<div class="card stack"><div class="row sb"><h2>تحدي البوت جارٍ الآن</h2><b class="n ltr gold" id="cl"></b></div><div id="cb"></div>
        <div class="row sb"><span class="mut">${count(c.count || 0, ['مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركاً'])}</span>${S.join ? html`<span class="tag k">${icon('check', 'sm')}أنت مشارك</span>` : can ? html`<button class="btn pri s" id="cj">انضم للتحدي</button>` : html`<span class="tag">أُغلق الانضمام</span>`}</div></div>`);
      $('#cj', box)?.addEventListener('click', e => busy(e.target, () => joinChallenge(S.uid, c.challengeId), 'انضممت. سيرن هاتفك عند انتهاء التحدي.'));
    }
    $('#cl', box).textContent = mmss(c.endAtUnix - now);
    put($('#cb', box), bar(1 - (c.endAtUnix - now) / c.durationSeconds, 't'));
  };
  hero(); bot();
  off(on('me live priv config', hero)); off(on('challenge bot tick', bot));

  const day = today();
  const [t, n] = await Promise.all([
    getDocs(query(collection(db, 'users', S.uid, 'tasks'), where('dayNum', '==', day))).catch(() => null),
    getDocs(query(collection(db, 'announcements'), orderBy('at', 'desc'), limit(2))).catch(() => null),
  ]);
  if (!alive()) return;
  const all = t?.docs.map(d => d.data()) || [], done = all.filter(x => x.state === 'done').length;
  put($('#tasks', root), html`<div class="row sb"><h2>مهام اليوم</h2><a class="btn s" href="#/tasks">${all.length ? 'فتح' : 'إضافة'}</a></div>
    ${all.length ? html`<p class="mut">${done} من ${all.length} مكتملة</p>${bar(done / all.length)}${all.filter(x => x.state !== 'done').slice(0, 3).map(x => html`<div class="li"><span class="grow">${x.text}</span>${x.subject ? html`<span class="tag">${x.subject}</span>` : ''}</div>`)}` : html`<p class="mut">اكتب ما ستنجزه اليوم. إكمال 3 مهام ونصف ساعة دراسة يمنحك 10 نجوم.</p>`}`);
  put($('#news', root), html`<div class="row sb"><h2>آخر التبليغات</h2><a class="btn s" href="#/news">الكل</a></div>${n?.size ? n.docs.map(d => html`<a class="li" href="#/news"><span class="grow"><b>${d.data().title}</b><small>${d.data().body.slice(0, 80)}</small></span></a>`) : html`<p class="mut">لا توجد تبليغات بعد.</p>`}`);
}
