// قسم الدراسة 2.6: ما تحسبه الإضافات الجديدة من سجل الطالب نفسه، في مكان واحد.
// أفضل وقت للدراسة، الامتحان القادم، المقارنة بالأسبوع الماضي، خريطة الساعات، الوقت المعتاد للتذكير الذكي.
import { S } from './store.js';
import { R, today, clock } from './ops.js';
import { query, where, getDocs, getDoc, limit } from './fb.js';

const ms = t => t?.toMillis?.() ?? (typeof t === 'number' ? t : 0);
/** 2026/12/15 */
export const ymd = d => `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
/** 2026-12-15 كما في جدول الامتحانات */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const numDate = s => String(s || '').replaceAll('-', '/');

// ---- الجلسات الأخيرة: قراءة واحدة تُخزَّن عشر دقائق ----
let cache = null, cacheAt = 0, cacheUid = '';
/** جلسات آخر 35 يوماً، الأحدث أولاً */
export async function recentSessions(fresh = false) {
  if (!S.uid) return [];
  if (!fresh && cache && cacheUid === S.uid && Date.now() - cacheAt < 10 * 60_000) return cache;
  const s = await getDocs(query(R.subs(S.uid, 'sessions'), where('dayNum', '>=', today() - 35), limit(600))).catch(() => null);
  if (!s) return cache || [];
  cache = s.docs.map(d => { const x = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...x, t0: ms(x.startedAt), t1: ms(x.endedAt) }; }).sort((a, b) => b.t1 - a.t1);
  cacheAt = Date.now(); cacheUid = S.uid;
  return cache;
}
/** بعد حفظ جلسة أو تقييمها */
export const forgetSessions = () => { cacheAt = 0; };

// ---- 5.8 أفضل وقت لك ----
const RATE_W = { 1: 0.6, 2: 1, 3: 1.4 };
const part = h => (h < 5 ? 'ليلاً' : h < 12 ? 'صباحاً' : h < 15 ? 'ظهراً' : h < 18 ? 'عصراً' : h < 21 ? 'مساءً' : 'ليلاً');
const h12 = h => (h % 12) || 12;
/** أفضل ثلاث ساعات متتالية: وزنها دقائق الدراسة فيها، وتقييم التركيز إن وُجد. لا تظهر قبل 10 جلسات */
export function bestTime(list, min = 10) {
  if (!list || list.length < min) return null;
  const w = Array(24).fill(0);
  for (const x of list) {
    if (!x.t0 || !x.sec) continue;
    spread(x, (h, sec) => { w[h] += sec * (RATE_W[x.rate] || 1); });
  }
  let best = -1, from = 0;
  for (let h = 0; h < 24; h++) { const v = w[h] + w[(h + 1) % 24] + w[(h + 2) % 24]; if (v > best) { best = v; from = h; } }
  if (best <= 0) return null;
  const to = (from + 3) % 24, rated = list.filter(x => x.rate).length;
  const text = `تركيزك أعلى بين ${h12(from)} و${h12(to)} ${part((from + 1) % 24)}`;
  return { from, to, text, rated, n: list.length };
}

/** يوزع ثواني الجلسة على الساعات التي امتدت فيها، بتوقيت الجهاز */
function spread(x, add) {
  const end = x.t1 || x.t0 + x.sec * 1000, span = Math.max(1, end - x.t0), k = x.sec * 1000 / span;
  let t = x.t0;
  while (t < end) {
    const d = new Date(t), next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime(), to = Math.min(end, next);
    add(d.getHours(), Math.round((to - t) / 1000 * k), d.getDay());
    t = to;
  }
}

// ---- 5.18 خريطة الساعات: 7 أيام × 24 ساعة ----
export function heat(list) {
  const m = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const x of list || []) if (x.t0 && x.sec) spread(x, (h, sec, wd) => { m[wd][h] += sec; });
  return m;
}

// ---- 5.17 المقارنة بالأسبوع الماضي ----
/** الأسبوع يبدأ الجمعة كما في المتصدرين. pct: النسبة، أو null إن لم يدرس الأسبوع الماضي */
export function weekCompare(list, dayNum = today()) {
  const wk = d => Math.floor((d + 6) / 7), cur = wk(dayNum);
  const into = dayNum - (cur * 7 - 6); // أيام مضت من هذا الأسبوع قبل اليوم
  let now = 0, prev = 0, prevSame = 0;
  for (const x of list || []) {
    const w = wk(x.dayNum);
    if (w === cur) now += x.sec;
    else if (w === cur - 1) { prev += x.sec; if (x.dayNum - ((cur - 1) * 7 - 6) <= into) prevSame += x.sec; }
  }
  // نقارن بالأيام نفسها من الأسبوع الماضي حتى لا يبدو الأسبوع الجاري ناقصاً في أوله
  const base = prevSame || prev;
  return { now, prev, prevSame, pct: base ? Math.round((now - base) / base * 100) : null };
}

// ---- 5.9 الامتحان القادم ----
let examsAt = 0, examsC = null;
export async function upcomingExams(fresh = false) {
  if (!S.uid) return [];
  if (!fresh && examsC && Date.now() - examsAt < 5 * 60_000) return examsC;
  const d = (await getDoc(R.sub(S.uid, 'schedule', 'main')).catch(() => null))?.data();
  const td = iso(new Date(clock.now()));
  examsC = (d?.exams || []).filter(x => x.date >= td).sort((a, b) => a.date.localeCompare(b.date));
  examsAt = Date.now();
  return examsC;
}
export const forgetExams = () => { examsAt = 0; };
/** الأيام حتى التاريخ، بتوقيت الجهاز */
export function daysTo(date) {
  const [y, m, d] = date.split('-').map(Number), now = new Date(clock.now());
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}
export const whenText = n => (n <= 0 ? 'اليوم' : n === 1 ? 'غداً' : n === 2 ? 'بعد يومين' : `بعد ${n} ${n <= 10 ? 'أيام' : 'يوماً'}`);
/** ما درسه للمادة في آخر 35 يوماً */
export const subjectSec = (list, subj) => (list || []).filter(x => x.subject === subj).reduce((a, x) => a + x.sec, 0);

// ---- 5.20 الوقت المعتاد ----
/** دقيقة البدء المعتادة لكل يوم من الأسبوع، من أول جلسة في كل يوم خلال آخر أسبوعين. null لما لا بيانات له */
export function usualStarts(list, dayNum = today()) {
  const first = new Map();
  for (const x of list || []) {
    if (!x.t0 || x.dayNum < dayNum - 14) continue;
    const k = x.dayNum, cur = first.get(k);
    if (!cur || x.t0 < cur) first.set(k, x.t0);
  }
  const by = Array.from({ length: 7 }, () => []);
  for (const t of first.values()) { const d = new Date(t); by[d.getDay()].push(d.getHours() * 60 + d.getMinutes()); }
  const all = [...first.values()].map(t => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); });
  return by.map(v => (v.length ? median(v) : all.length >= 3 ? median(all) : null));
}
const median = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
export const hhmm = min => { const h = Math.floor(min / 60) % 24, m = min % 60; return `${h12(h)}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
