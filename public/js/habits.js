// تذكيرات الدراسة (2.6): التذكير بعد الاستراحة (5.5)، التذكير الذكي من عادة الطالب (5.20)، والعودة بعد انقطاع (5.21).
// لا تتوقف ليلاً: كل وقت يُحسب من عادة الطالب نفسه، فمن يدرس ليلاً يُذكَّر ليلاً.
// في تطبيق أندرويد تُجدول في نظام الهاتف فتصل والتطبيق مغلق، وفي الواجهة المفتوحة تظهر نافذة بزر يبدأ الجلسة.
import { S, on, setting } from './store.js';
import { today, clock } from './ops.js';
import { native } from './native.js';
import { planGroup } from './notify.js';
import { recentSessions, usualStarts, hhmm } from './study.js';
import { html, sheet, $, icon } from './ui.js';

const SHIFT = 10_800_000, DAY = 864e5;
const BREAK = 2001, REM = 2010, BACK = 2020;
const mine = id => id >= 2000 && id < 2100;
/** إعدادات الدراسة الجديدة في مفتاح واحد */
export const st = () => ({ goal: true, clap: true, pvd: false, rm: 'smart', rt: '19:00', ...(setting('st') || {}) });
const dayStart = d => d * DAY - SHIFT; // منتصف ليل بغداد لليوم الدراسي d
const go = s => `/#/timer/subj/${encodeURIComponent(s || '')}`;

// ---- 5.5 و5.21: بعد الاستراحة ----
const BK = 'madar.break';
const pending = () => { try { return JSON.parse(localStorage.getItem(BK) || 'null'); } catch { return null; } };
/** استراحة الآن: إشعار عند نهايتها، ونافذة في التطبيق إن كان مفتوحاً. back: بعد الجلسة القصيرة للعائد */
export function startBreak(min, subject, back = false) {
  localStorage.setItem(BK, JSON.stringify({ at: clock.now() + min * 60_000, subject, back, min }));
  planHabits();
}
export const cancelBreak = () => { localStorage.removeItem(BK); planHabits(); };
const breakText = b => (b.back
  ? { title: 'هل رجعت لمود الدراسة؟', body: 'عد لإكمال جلساتك. جلستك التالية جاهزة بلمسة.' }
  : { title: 'جاهز للجلسة التالية؟', body: `انتهت استراحتك (${b.min} دقائق). ابدأ جلسة ${b.subject} الآن.` });

/** يُستدعى كل ثانية من التطبيق: نافذة حين تنتهي الاستراحة والتطبيق ظاهر */
export function checkBreak() {
  const b = pending();
  if (!b || clock.now() < b.at || document.hidden) return;
  localStorage.removeItem(BK);
  if (S.live) return;
  const t = breakText(b);
  const d = sheet(t.title, html`<div class="stack"><p class="lead">${t.body}</p>
    <div class="row end"><button class="btn" data-close>لاحقاً</button><button class="btn pri" id="bk-go">${icon('play', 'sm')}ابدأ ${b.subject}</button></div></div>`);
  $('#bk-go', d).onclick = () => { d.close(); location.hash = `#/timer/subj/${encodeURIComponent(b.subject)}`; };
}

// ---- الجدولة ----
async function list() {
  const out = [], now = clock.now(), b = pending(), s = st();
  if (b && b.at > now) out.push({ id: BREAK, at: b.at - clock.offset, ...breakText(b), url: go(b.subject), act: 'go' });
  if (!S.me) return out;
  const usual = usualStarts(await recentSessions().catch(() => []));
  const d0 = today(), studied = S.me.dayNum === d0 && (S.me.daySec || 0) > 0;
  // 5.20: قبل الوقت المعتاد لكل يوم بربع ساعة، للأيام السبعة القادمة. يوم درس فيه لا يُذكَّر
  if (s.rm !== 'off') {
    const [fh, fm] = String(s.rt || '19:00').split(':').map(Number), fixed = (fh || 0) * 60 + (fm || 0);
    for (let i = 0; i < 7; i++) {
      const d = d0 + i, wd = new Date(dayStart(d) + 12 * 3600e3).getDay();
      const min = s.rm === 'fixed' ? fixed : usual[wd];
      if (min == null || (i === 0 && studied)) continue;
      const at = dayStart(d) + (min - 15) * 60_000 - clock.offset;
      if (at <= now) continue;
      out.push({ id: REM + i, at, title: 'موعد دراستك بعد ربع ساعة', body: s.rm === 'fixed' ? 'جهّز مكانك ومادتك، وابدأ في وقتك المعتاد.' : `عادتك أن تبدأ نحو ${hhmm(min)}. جهّز مكانك وابدأ في وقتك.`, url: '/#/timer' });
    }
  }
  // 5.21: بعد 3 أيام دون دراسة، رسالة لطيفة بلا لوم في وقت يناسب عادته
  const last = S.me.lastDay || 0;
  if (last && !S.live) {
    const d = last + 3, wd = new Date(dayStart(d) + 12 * 3600e3).getDay(), min = usual[wd] ?? usual.find(x => x != null) ?? 18 * 60;
    const at = dayStart(d) + min * 60_000 - clock.offset;
    if (at > now) out.push({ id: BACK, at, title: 'اشتقنا لك في مدار', body: 'لا بأس بالانقطاع، المهم أن تعود. جلسة قصيرة: 25 دقيقة ثم 5 دقائق راحة.', url: '/#/timer/short', act: 'go' });
  }
  return out;
}

let timer = null;
/** يعيد جدولة التذكيرات: بعد الدخول، وبعد كل جلسة، وعند تغيير الإعدادات */
export function planHabits() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!native) return;
    const l = S.uid ? await list().catch(() => []) : [];
    planGroup('habit', mine, l.map(n => ({ ...n, slack: 0, ch: 'habit' })));
  }, 800);
}

export function watchHabits() {
  on('me priv live', planHabits);
  planHabits();
}
