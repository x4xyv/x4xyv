// المواجهات والمواسم الرسمية. كل الساعات تُقرأ من مستندات days الموثقة (جلسات مكتملة، وقت تركيز فقط)،
// وfirestore.rules يتحقق من القوائم والمدد والحسم، فلا يستطيع قائد أو ممثل تعديل ساعات أحد.
import {
  db, doc, collection, query, where, orderBy, limit, getDoc, getDocs, getDocFromServer, setDoc, updateDoc, deleteDoc,
  serverTimestamp, getCountFromServer, getAggregateFromServer, sum, count, documentId,
} from './fb.js';
import * as E from './econ.js';
import { R, today, clock, OpError } from './ops.js';

const fail = m => { throw new OpError(m); };
export const CREF = id => doc(db, 'contests', id);
const chunks = (a, n = 30) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const uniq = a => [...new Set(a)];
const ms = t => t?.toMillis?.() ?? (t instanceof Date ? +t : Number(t) || 0);

/** المدد والأنواع التي يسمح بها المالك الآن */
export async function contestCfg() {
  const s = await getDoc(doc(db, 'config', 'contests')).catch(() => null), d = s?.data?.();
  return {
    days: (d?.days?.length ? d.days : E.CONTEST.defDays).filter(x => E.CONTEST.days.includes(x)).sort((a, b) => a - b),
    types: (d?.types?.length ? d.types : Object.keys(E.CONTEST.types)).filter(x => E.CONTEST.types[x]),
  };
}

// ---- الأطراف ----
/** طلاب المؤسسة المعتمدون الآن، حتى 120 طالباً */
export async function schoolStudents(sid) {
  const s = await getDocs(query(collection(db, 'profiles'), where('schoolId', '==', sid), limit(120)));
  return s.docs.map(d => ({ uid: d.id, ...d.data() }));
}
const pub = async uid => (await getDoc(R.profile(uid))).data() || fail('تعذر العثور على الحساب.');
const grp = async gid => (await getDoc(doc(db, 'groups', gid))).data() || fail('لم أجد هذه المجموعة.');
const sch = async sid => (await getDoc(doc(db, 'schools', sid))).data() || fail('لم أجد هذه المؤسسة.');

/** يرسل طلب مواجهة. target: الصديق أو المجموعة أو المؤسسة المنافسة، mine: مجموعتي أو مؤسستي */
export async function createContest(me, { type, target, mine, days, crit }) {
  const cfg = await contestCfg();
  if (!cfg.types.includes(type)) fail('هذا النوع متوقف حالياً.');
  if (!cfg.days.includes(days)) fail('هذه المدة غير متاحة حالياً.');
  if (type === 'solo') crit = 'total';
  let a, b, to;
  if (type === 'solo') {
    const [p, q] = await Promise.all([pub(me), pub(target)]);
    a = { id: me, name: p.name, members: [me] }; b = { id: target, name: q.name, members: [] }; to = target;
  } else if (type === 'group') {
    if (mine === target) fail('اختر مجموعة أخرى.');
    const [g, h] = await Promise.all([grp(mine), grp(target)]);
    if (g.owner !== me) fail('إرسال المواجهة لقائد المجموعة فقط.');
    if (h.owner === me) fail('أنت قائد المجموعتين. اختر مجموعة يقودها غيرك.');
    a = { id: mine, name: g.name, members: g.members }; b = { id: target, name: h.name, members: [] }; to = h.owner;
  } else {
    if (mine === target) fail('اختر مؤسسة أخرى.');
    const [s, t, st] = await Promise.all([sch(mine), sch(target), schoolStudents(mine)]);
    if (s.owner !== me) fail('إرسال المواجهة لممثل المؤسسة فقط.');
    if (t.owner === me) fail('أنت ممثل المؤسستين.');
    a = { id: mine, name: s.name, kind: s.kind, province: s.province, members: uniq([me, ...st.map(x => x.uid)]).slice(0, 120) };
    b = { id: target, name: t.name, kind: t.kind, province: t.province, members: [] }; to = t.owner;
  }
  // طلب واحد معلّق للطرفين نفسيهما في النوع نفسه
  const mineNow = await getDocs(query(collection(db, 'contests'), where('users', 'array-contains', me), orderBy('at', 'desc'), limit(80)));
  if (mineNow.docs.some(d => { const x = d.data(); return x.status === 'pending' && x.type === type && [x.a.id, x.b.id].includes(a.id) && [x.a.id, x.b.id].includes(b.id); }))
    fail('بينكما طلب مواجهة ينتظر الرد.');
  const ref = doc(collection(db, 'contests'));
  await setDoc(ref, {
    type, from: me, to, a, b, users: [me, to], days, crit, status: 'pending',
    startDay: 0, endDay: 0, winner: '', paid: false, reason: '', at: serverTimestamp(),
  });
  return ref.id;
}

/** قبول الطلب: تُجمَّد قائمة الطرف الثاني الآن، وتبدأ المواجهة 12 منتصف الليل */
export async function acceptContest(me, c) {
  let members;
  if (c.type === 'solo') members = [me];
  else if (c.type === 'group') {
    const g = await grp(c.b.id);
    if (g.owner !== me) fail('القبول لقائد المجموعة فقط.');
    members = g.members;
  } else {
    const s = await sch(c.b.id);
    if (s.owner !== me) fail('القبول لممثل المؤسسة فقط.');
    members = uniq([me, ...(await schoolStudents(c.b.id)).map(x => x.uid)]).slice(0, 120);
  }
  const d = today();
  await updateDoc(CREF(c.id), {
    status: 'active', startDay: d + 1, endDay: d + c.days, b: { ...c.b, members },
    users: [c.from, c.to, ...c.a.members, ...members],
  });
}
export const declineContest = id => updateDoc(CREF(id), { status: 'declined' });
export const withdrawContest = id => deleteDoc(CREF(id));

// ---- الحساب ----
/** ساعات كل عضو في أيام المواجهة، من مستندات days فقط، و15 ساعة في اليوم حداً أعلى */
async function hoursOf(uids, a, b) {
  const out = Object.fromEntries(uids.map(u => [u, 0]));
  await Promise.all(chunks(uids).map(async ch => {
    const s = await getDocs(query(collection(db, 'days'), where('uid', 'in', ch), where('dayNum', '>=', a), where('dayNum', '<=', b)));
    s.docs.forEach(d => { const x = d.data(); out[x.uid] = (out[x.uid] || 0) + Math.min(x.sec - (x.comp || 0), E.RANK_DAY_CAP); });
  }));
  return out;
}
/** المنتسبون الآن لكل مؤسسة من القائمة المجمدة. من انتقل إلى المؤسسة الأخرى يُحتسب لها وحدها */
async function verifySchools(c) {
  const all = uniq([...c.a.members, ...c.b.members]), sid = {};
  await Promise.all(chunks(all).map(async ch => {
    const s = await getDocs(query(collection(db, 'profiles'), where(documentId(), 'in', ch)));
    s.docs.forEach(d => { sid[d.id] = d.data().schoolId; });
  }));
  return k => c[k].members.filter(u => sid[u] === c[k].id);
}

/** نتيجة مواجهة: لكل طرف المؤهلون، والإجمالي، والمتوسط، ونسبة النشاط، ثم المتقدم بحسب المعيار المعلن */
export async function contestScore(c) {
  const d = today(), started = !!c.startDay && c.startDay <= d && c.status !== 'declined';
  let A = c.a.members, B = c.b.members, shared = [];
  if (c.type === 'inst') { const f = await verifySchools(c); A = f('a'); B = f('b'); }
  else if (c.type === 'group') {
    // عضو في المجموعتين لا يُحتسب لأي منهما، حتى لا تُكرر ساعاته
    shared = A.filter(u => B.includes(u)); A = A.filter(u => !shared.includes(u)); B = B.filter(u => !shared.includes(u));
  }
  A = uniq(A); B = uniq(B);
  const end = Math.min(c.endDay, d), hrs = started ? await hoursOf(uniq([...A, ...B]), c.startDay, end) : {};
  const side = (k, list) => {
    const per = list.map(u => [u, hrs[u] || 0]).sort((x, y) => y[1] - x[1]);
    const total = per.reduce((s, x) => s + x[1], 0), n = list.length, active = per.filter(x => x[1] >= E.CONTEST.activeSec).length;
    return { k, n, total, avg: n ? total / n : 0, active, rate: n ? active / n : 0, per };
  };
  const a = side('a', A), b = side('b', B), v = x => (c.crit === 'avg' ? x.avg : x.total);
  const lead = v(a) > v(b) ? 'a' : v(b) > v(a) ? 'b' : '';
  return { a, b, lead, shared: shared.length, started, ended: c.status === 'done' || (!!c.endDay && c.endDay < d) };
}

/** حالة المواجهة لصاحب الحساب: أي تبويب تظهر فيه */
export function contestBucket(c, me, d = today()) {
  if (c.status === 'pending') return c.to === me ? 'in' : 'out';
  if (c.status === 'active' && c.endDay >= d) return 'active';
  return 'archive';
}

/** حسم فرد ضد فرد بعد نهايته: حصيلة كل طرف من أيامه الموثقة، ثم الفائز. يكتبها أي من الطرفين، والقواعد تعيد الحساب */
export async function settleSolo(c) {
  if (c.type !== 'solo' || c.status !== 'active' || c.endDay >= today()) return null;
  const tally = async u => {
    const ref = doc(db, 'contests', c.id, 'tally', u), old = await getDoc(ref);
    if (old.exists()) return old.data().sec;
    const days = {};
    await Promise.all(Array.from({ length: c.days }, async (_, i) => {
      const s = await getDoc(doc(db, 'days', `${u}_${c.startDay + i}`));
      if (s.exists()) days[String(c.startDay + i)] = Math.min(s.data().sec - (s.data().comp || 0), E.RANK_DAY_CAP);
    }));
    const sec = Object.values(days).reduce((x, y) => x + y, 0);
    await setDoc(ref, { sec, days, at: serverTimestamp() });
    return sec;
  };
  const ta = await tally(c.a.id), tb = await tally(c.b.id);
  const winner = ta > tb ? c.a.id : tb > ta ? c.b.id : '';
  await updateDoc(CREF(c.id), { status: 'done', winner });
  return { winner, ta, tb };
}

// ---- المواسم الرسمية ----
export const SREF = sid => doc(db, 'seasons', sid);
export const PREF = (sid, uid) => doc(db, 'seasons', sid, 'players', uid);
export const VISIBLE = ['live', 'paused', 'review', 'final', 'archived'];

export function eligible(s, p) {
  if (!p) return false;
  return (!s.grades?.length || s.grades.includes(p.grade)) && (!s.branches?.length || s.branches.includes(p.branch))
    && (!s.provinces?.length || s.provinces.includes(p.province)) && (!s.school || p.schoolId === s.school);
}
/** لماذا لا يحق له المشاركة؟ جملة واحدة واضحة */
export function whyNot(s, p) {
  if (s.grades?.length && !s.grades.includes(p.grade)) return `الموسم لطلاب ${s.grades.join('، ')}. مرحلتك في ملفك: ${p.grade || 'غير محددة'}.`;
  if (s.branches?.length && !s.branches.includes(p.branch)) return `الموسم للفرع ${s.branches.join('، ')}. فرعك في ملفك: ${p.branch || 'غير محدد'}.`;
  if (s.provinces?.length && !s.provinces.includes(p.province)) return `الموسم لمحافظة ${s.provinces.join('، ')}. محافظتك في ملفك: ${p.province || 'غير محددة'}.`;
  if (s.school && p.schoolId !== s.school) return `الموسم لطلاب ${s.schoolName} فقط.`;
  return '';
}
export const canJoinNow = (s, now = clock.now()) => s.status === 'live' && now >= ms(s.regAt) && now < ms(s.endAt);

export async function seasonsList(all = false) {
  const s = await getDocs(all ? collection(db, 'seasons') : query(collection(db, 'seasons'), where('status', 'in', VISIBLE)));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.startAt) - ms(a.startAt));
}

/** مجموع الدراسة الموثقة: كل الساعات ما عدا التعويض بالقسم */
// الساعات التنافسية فقط (15 ساعة في اليوم حداً أعلى)، بلا وقت التعويض
export const studied = p => E.rankOf(p) - (p.compSec || 0);
const playerRow = (uid, p, base) => ({
  uid, name: p.name, avatar: p.avatar, grade: p.grade, branch: p.branch, province: p.province,
  school: p.schoolId, schoolName: p.schoolName, base, sec: 0, at: serverTimestamp(),
});
/** الانضمام اليدوي بزر «انضم إلى الموسم» */
export async function joinSeason(uid, s) {
  const p = (await getDocFromServer(R.profile(uid))).data();
  if (!canJoinNow(s)) fail('التسجيل في هذا الموسم غير مفتوح الآن.');
  if (!eligible(s, p)) fail(whyNot(s, p) || 'لا تنطبق عليك شروط هذا الموسم.');
  await setDoc(PREF(s.id, uid), playerRow(uid, p, clock.now() < ms(s.startAt) ? -1 : studied(p)));
}

/** يزامن ساعات الطالب في كل موسم جارٍ، ويسجّل المؤهلين تلقائياً حيث يختار المالك ذلك. لا يرمي أخطاء */
let syncing = null, again = false;
export function syncSeasons(uid) {
  if (!uid) return Promise.resolve();
  if (syncing) { again = true; return syncing; } // طلب أثناء مزامنة: تُعاد مرة واحدة بعدها بأحدث الساعات
  syncing = (async () => {
    try {
      const ss = await getDocs(query(collection(db, 'seasons'), where('status', 'in', ['live', 'review'])));
      if (ss.empty) return;
      const p = (await getDocFromServer(R.profile(uid))).data(), now = clock.now();
      if (!p || p.banned) return;
      for (const d of ss.docs) {
        const s = { id: d.id, ...d.data() }, ref = PREF(s.id, uid);
        try {
          const x = await getDocFromServer(ref);
          if (!x.exists()) {
            if (s.join === 'auto' && canJoinNow(s, now) && eligible(s, p)) await setDoc(ref, playerRow(uid, p, now < ms(s.startAt) ? -1 : studied(p)));
            continue;
          }
          const o = x.data();
          if (now < ms(s.startAt)) continue;
          if (o.base < 0) {
            if (now < ms(s.endAt)) await updateDoc(ref, { name: p.name, avatar: p.avatar, base: studied(p), sec: 0, at: serverTimestamp() });
            continue;
          }
          const sec = studied(p) - o.base;
          if (sec === o.sec && o.name === p.name && o.avatar === p.avatar) continue;
          if (now >= ms(s.endAt) && ms(p.lastOp?.at) > ms(s.endAt)) continue; // ما بعد النهاية لا يُحتسب
          await updateDoc(ref, { name: p.name, avatar: p.avatar, sec, at: serverTimestamp() });
        } catch (e) { console.warn('season sync', s.id, e.code || e.message); }
      }
    } catch (e) { console.warn('season sync', e.code || e.message); } finally { syncing = null; }
  })().then(() => { if (again) { again = false; return syncSeasons(uid); } });
  return syncing;
}

/** بطاقة ترتيب الطالب: مركزه من أصل كم، والفارق مع من فوقه، وساعات الأول */
export async function myStanding(sid, uid) {
  const col = collection(db, 'seasons', sid, 'players'), me = await getDoc(PREF(sid, uid));
  const [tot, top] = await Promise.all([getCountFromServer(col), getDocs(query(col, orderBy('sec', 'desc'), limit(1)))]);
  const first = top.docs[0]?.data() || null;
  if (!me.exists()) return { joined: false, total: tot.data().count, first };
  const m = me.data();
  const [above, next] = await Promise.all([
    getCountFromServer(query(col, where('sec', '>', m.sec))),
    getDocs(query(col, where('sec', '>', m.sec), orderBy('sec', 'asc'), limit(1))),
  ]);
  return { joined: true, me: m, rank: above.data().count + 1, total: tot.data().count, first, above: next.docs[0]?.data() || null };
}
export async function topPlayers(sid, n = 50) {
  const s = await getDocs(query(collection(db, 'seasons', sid, 'players'), orderBy('sec', 'desc'), limit(n)));
  return s.docs.map(d => d.data());
}
/** ترتيب المجموعات: مجموع ساعات أعضائها المشتركين في الموسم */
export async function groupBoard(sid) {
  const teams = (await getDocs(collection(db, 'seasons', sid, 'teams'))).docs.map(d => d.data());
  const col = collection(db, 'seasons', sid, 'players');
  await Promise.all(teams.map(async t => {
    t.sec = 0; t.n = 0;
    await Promise.all(chunks(t.members).map(async ch => {
      const r = (await getAggregateFromServer(query(col, where('uid', 'in', ch)), { s: sum('sec'), n: count() })).data();
      t.sec += r.s || 0; t.n += r.n || 0;
    }));
    t.avg = t.n ? t.sec / t.n : 0;
  }));
  return teams.sort((a, b) => b.sec - a.sec);
}
/** ترتيب المؤسسات: مجموع ساعات طلابها المشتركين في الموسم، بحسب انتسابهم عند الانضمام */
export async function instBoard(sid, max = 3000) {
  const s = await getDocs(query(collection(db, 'seasons', sid, 'players'), where('school', '!=', ''), limit(max)));
  const m = new Map();
  s.docs.forEach(d => {
    const x = d.data(), o = m.get(x.school) || { id: x.school, name: x.schoolName, sec: 0, n: 0 };
    o.sec += x.sec; o.n += 1; m.set(x.school, o);
  });
  return [...m.values()].map(o => ({ ...o, avg: o.n ? o.sec / o.n : 0 })).sort((a, b) => b.sec - a.sec);
}
export async function results(sid) {
  const s = await getDocs(collection(db, 'seasons', sid, 'results'));
  return Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
}
export async function myPrizes(sid, uid) {
  const s = await getDocs(query(collection(db, 'seasons', sid, 'prizes'), where('uid', '==', uid)));
  return s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() }));
}
export const confirmPrize = ref => updateDoc(ref, { confirmed: true, confirmedAt: serverTimestamp() });

/** تسجيل مجموعة في الموسم بيد قائدها، أو تحديث أعضائها قبل البداية */
export async function registerTeam(uid, s, gid) {
  const g = await grp(gid);
  if (g.owner !== uid) fail('تسجيل المجموعة لقائدها فقط.');
  await setDoc(doc(db, 'seasons', s.id, 'teams', gid), { gid, name: g.name, lead: uid, members: g.members, at: serverTimestamp() });
}
export const ms0 = ms;
export const shortDate = t => new Date(ms(t)).toLocaleDateString('ar-IQ-u-nu-latn', { day: 'numeric', month: 'short' });
