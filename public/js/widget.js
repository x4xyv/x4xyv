// ودجت الشاشة الرئيسية (2.6، أندرويد فقط): التطبيق يكتب ما يعرضه الودجت كلما تغير، والودجت يرسمه بنفسه.
// الساعات والهدف والأيام المتتالية من الملف، والجلسة الجارية كما هي، والامتحانات القادمة من جدول الامتحانات.
import { S, on, setting } from './store.js';
import { native, P } from './native.js';
import { today, clock } from './ops.js';
import { shownStreak } from './econ.js';
import { upcomingExams, recentSessions, subjectSec } from './study.js';

let timer = null, last = '';
const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
const lastSession = () => { try { return JSON.parse(localStorage.getItem('lastSession') || '{}'); } catch { return {}; } };

async function snapshot() {
  const d = today(), me = S.me, l = S.live, ls = lastSession();
  const [ex, list] = await Promise.all([upcomingExams().catch(() => []), recentSessions().catch(() => [])]);
  return {
    v: 1, day: d, at: Date.now(),
    goal: (setting('goalMin') || 180) * 60,
    today: me?.dayNum === d ? me.daySec || 0 : 0,
    streak: me ? shownStreak(me, d) : 0, lastDay: me?.lastDay || 0,
    exams: ex.slice(0, 3).map(x => ({ s: x.subj, d: x.date, h: subjectSec(list, x.subj) })),
    // في «ادرس حتى…» لا يُرسل ما بقي: المدة نفسها مخفية عن الطالب
    live: l && !l.void ? {
      // أوقات الخادم بساعة الهاتف، فالودجت يعدّ بساعة الهاتف
      s: l.subject, t0: (l.startedAt?.toMillis?.() ?? clock.now()) - clock.offset, pm: l.pausedMs || 0, p: l.pausedAt ? l.pausedAt.toMillis() - clock.offset : 0,
      ...(l.myst || (ls.sid === l.sid && ls.mode === 'myst') ? { my: true } : { plan: l.planSec, wall: l.wallSec || 0, w: l.workMin || 0, b: l.breakMin || 0, open: l.mode === 'open' }),
    } : null,
    c: { bg: css('--bg'), ink: css('--ink'), mut: css('--mut'), acc: css('--acc') },
  };
}

/** يُرسل بعد ثانيتين من آخر تغيير، وفقط إن تغير شيء */
export function syncWidget(now = false) {
  if (!native || !P.Madar?.widgetData || !S.uid) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const s = await snapshot().catch(() => null);
    if (!s) return;
    const key = JSON.stringify({ ...s, at: 0 });
    if (key === last) return;
    last = key;
    P.Madar.widgetData({ data: JSON.stringify(s) }).catch(() => {});
  }, now ? 0 : 2000);
}

/** مرة واحدة بعد الدخول */
export function watchWidget() {
  if (!native) return;
  on('me live priv', () => syncWidget());
  document.addEventListener('visibilitychange', () => { if (document.hidden) syncWidget(true); });
  setInterval(() => syncWidget(), 10 * 60_000);
  syncWidget();
}
