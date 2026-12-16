// كل العمليات التي تغيّر النجوم أو الساعات. كل دالة معاملة واحدة ذرّية،
// وfirestore.rules يعيد حساب النتيجة نفسها ويرفض أي اختلاف.
import {
  db, doc, collection, runTransaction, serverTimestamp, setDoc, updateDoc, deleteDoc, getDoc, deleteField,
  writeBatch, increment, arrayUnion, arrayRemove,
} from './fb.js';
import * as E from './econ.js';

// ---- ساعة الخادم ----
export const clock = { offset: 0, now() { return Date.now() + this.offset; } };
export const today = () => E.dayNumOf(clock.now());

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function randCode(n) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, x => ALPHA[x % 32]).join('');
}
const newId = () => randCode(20);

export class OpError extends Error {}
const fail = m => { throw new OpError(m); };

export const R = {
  profile: u => doc(db, 'profiles', u),
  user: u => doc(db, 'users', u),
  live: u => doc(db, 'live', u),
  sub: (u, c, id) => doc(db, 'users', u, c, String(id)),
  subs: (u, c) => collection(db, 'users', u, c),
};

async function syncClock(uid) {
  // فرق ساعة الجهاز عن الخادم يُقاس بكتابة طابع زمني وقراءته
  const t0 = Date.now();
  await updateDoc(R.user(uid), { seen: serverTimestamp() });
  const t1 = Date.now();
  const s = await getDoc(R.user(uid));
  const ms = s.data()?.seen?.toMillis?.();
  if (ms) clock.offset = ms - (t0 + t1) / 2;
}

export async function ensureAccount(uid, info) {
  // الدخول برمز البوت فقط منذ 2.4: البوت يكتب telegram عند الربط وينشئ المستند للحساب الجديد،
  // فمن ليس له ربط (بريد أو ضيف قديم) لا يكمل. يعيد 'cut' له، وfalse لمن لم يكتب ملفه بعد.
  const u = await getDoc(R.user(uid));
  if (!u.data()?.telegram) return 'cut';
  const p = await getDoc(R.profile(uid));
  if (!p.exists()) {
    if (!info) return false;
    if ((await getDoc(doc(db, 'config', 'ctl')).catch(() => null))?.data()?.closed) throw new OpError('التسجيل الجديد متوقف حالياً. حاول لاحقاً.');
    await setDoc(R.profile(uid), {
      name: info.name, avatar: info.avatar || '🧑‍🚀', tag: randCode(6),
      grade: info.grade || '', branch: info.branch || '', province: info.province || '', bio: '',
      color: 'default', sticker: '', stars: E.WELCOME_STARS,
      totalSec: 0, daySec: 0, dayNum: 0, weekSec: 0, weekNum: 0, seasonSec: 0, seasonId: '',
      streak: 0, bestStreak: 0, lastDay: 0, freezeDay: 0, sessions: 0, cancels: 0, exams: 0,
      farmDay: 0, farmSold: 0, schoolId: '', schoolName: '', banned: false, createdAt: serverTimestamp(),
      lastOp: { id: 'init', t: 'init', ref: '', d: E.WELCOME_STARS, sec: 0, at: serverTimestamp() },
    });
  }
  await syncClock(uid).catch(() => {});
  return true;
}

// ---- نواة العمليات ----
async function seasonId(tx) {
  const c = await tx.get(doc(db, 'config', 'app'));
  return c.exists() ? c.data().seasonId || E.SEASON_DEFAULT : E.SEASON_DEFAULT;
}

function commit(tx, uid, p, { id = newId(), t, ref = '', stars = p.stars, sec = 0, patch = {} }) {
  const d = stars - p.stars;
  if (stars < 0) fail(`رصيدك ${p.stars} نجمة ولا يكفي لهذه العملية.`);
  const at = serverTimestamp();
  tx.update(R.profile(uid), { ...patch, stars, lastOp: { id, t, ref: String(ref), d, sec, at } });
  if (d !== 0) tx.set(R.sub(uid, 'ledger', id), { t, ref: String(ref), d, after: stars, at });
  return d;
}

// الأسبوع والموسم و«كل الوقت» التنافسي تأخذ حتى 15 ساعة في اليوم، والمجموع واليوم كاملين
function timePatch(p, sec, season, day) {
  const week = E.weekNumOf(day), before = p.dayNum === day ? p.daySec : 0, daySec = before + sec, add = E.rankAdd(before, sec);
  if (daySec > E.MAX_DAY_SEC) fail('بلغت الحد الأعلى لساعات اليوم (20 ساعة).');
  return {
    totalSec: p.totalSec + sec, dayNum: day, daySec, ...(sec > add ? { overSec: (p.overSec || 0) + sec - add } : {}),
    weekNum: week, weekSec: (p.weekNum === week ? p.weekSec : 0) + add,
    seasonId: season, seasonSec: (p.seasonId === season ? p.seasonSec : 0) + add,
  };
}

// يقرأ مستندات الساعات قبل أي كتابة ثم يعيد دالة تكتبها
async function timeDocs(tx, uid, p, day) {
  const dRef = doc(db, 'days', `${uid}_${day}`);
  const d = await tx.get(dRef);
  const sRef = p.schoolId ? doc(db, 'schools', p.schoolId) : null;
  const s = sRef ? await tx.get(sRef) : null;
  return (sec, isSession) => {
    const at = serverTimestamp(), add = E.rankAdd(p.dayNum === day ? p.daySec : 0, sec);
    tx.set(dRef, {
      uid, dayNum: day, sec: (d.data()?.sec || 0) + sec,
      sessions: (d.data()?.sessions || 0) + (isSession ? 1 : 0), at,
      comp: (d.data()?.comp || 0) + (isSession ? 0 : sec), // التعويض بالقسم لا يدخل المواجهات
    });
    if (s?.exists()) {
      const o = s.data(), week = E.weekNumOf(day), same = o.weekNum === week;
      tx.update(sRef, {
        weekNum: week, weekSec: (same ? o.weekSec : 0) + add,
        prevSec: same ? o.prevSec : o.weekSec, prevWeek: same ? o.prevWeek : o.weekNum,
        totalSec: o.totalSec + add, at,
      });
    }
  };
}

// ضغطتان سريعتان على زرين مختلفين تتصادمان على الملف نفسه، فننفذ العمليات واحدة تلو الأخرى
let queue = Promise.resolve();
const run = fn => { const r = queue.then(() => runTransaction(db, fn)); queue = r.catch(() => {}); return r; };
async function profileIn(tx, uid) {
  const s = await tx.get(R.profile(uid));
  if (!s.exists()) fail('تعذر العثور على حسابك.');
  if (s.data().banned) fail('حسابك موقوف. راسل الدعم للاعتراض.');
  return s.data();
}

// ---- حجب التطبيقات في التركيز العميق ----
// تطبيقان على الأكثر من القائمة الافتراضية يُخرجهما الطالب من الحجب، بـ50 نجمة لكل واحد ولمرة واحدة.
// القواعد تتحقق من السعر والمفتاح والعدد، فلا يُخرج أحد تطبيقاً دون أن يدفع.
export const UNBLOCK = { keys: ['facebook', 'messenger', 'instagram', 'tiktok', 'snapchat'], max: 2, price: 50 };
export function unblockApp(uid, k) {
  if (!UNBLOCK.keys.includes(k)) fail('هذا التطبيق ليس في قائمة الحجب.');
  return run(async tx => {
    const p = await profileIn(tx, uid), was = p.freeApps || [];
    if (was.includes(k)) fail('أخرجت هذا التطبيق من الحجب من قبل.');
    if (was.length >= UNBLOCK.max) fail(`أخرجت ${UNBLOCK.max} تطبيقين من الحجب، وهذا الحد.`);
    return commit(tx, uid, p, { t: 'unblock', ref: k, stars: p.stars - UNBLOCK.price, patch: { freeApps: [...was, k] } });
  });
}

// ---- أصوات من الهاتف ----
// ثلاثة أصوات مجاناً، وكل صوت بعدها يحتاج خانة بـ25 نجمة تبقى للطالب دائماً. الملفات نفسها تبقى على جهازه.
export const SND = { free: 3, price: 25, max: 20 };
export const buySoundSlot = uid => run(async tx => {
  const p = await profileIn(tx, uid), n = p.sndSlots || 0;
  if (n >= SND.max) fail('وصلت إلى أكبر عدد من الأصوات.');
  return commit(tx, uid, p, { t: 'sndslot', ref: String(n + 1), stars: p.stars - SND.price, patch: { sndSlots: n + 1 } });
});

// ---- الجلسات ----
export async function startSession(uid, o) {
  return run(async tx => {
    const p = await profileIn(tx, uid);
    if ((await tx.get(R.live(uid))).exists()) fail('لديك جلسة جارية. أنهها أولاً.');
    const open = o.mode === 'open';
    tx.set(R.live(uid), {
      uid, name: p.name, avatar: p.avatar, subject: o.subject, mode: o.mode, focus: open ? 'normal' : o.focus,
      planSec: open ? E.OPEN_CAP : o.planSec, workMin: o.workMin || 0, breakMin: o.breakMin || 0,
      ...(o.wallSec && !open ? { wallSec: o.wallSec } : {}), // المدة الكلية مع الاستراحات
      startedAt: serverTimestamp(), sid: newId(), pub: o.pub !== false, ...(o.aud === 'friends' ? { aud: 'friends' } : {}), pausedAt: null, pausedMs: 0,
      // 2.6: «ادرس حتى…» لمكافأة الإكمال، وغرفة الدراسة، ومن أوقف التصفيق
      ...(o.myst && !open ? { myst: true } : {}), ...(o.room ? { room: o.room } : {}), ...(o.noClap ? { noClap: true } : {}),
    });
  });
}

export const setPaused = (uid, live, on) => updateDoc(R.live(uid), on
  ? { pausedAt: serverTimestamp() }
  : { pausedAt: null, pausedMs: Math.round(live.pausedMs + clock.now() - live.pausedAt.toMillis() + 1500) });

export const setLivePublic = (uid, pub) => updateDoc(R.live(uid), { pub });

// «لا تحسب هذه الجلسة»: تستمر بلا استراحات حتى نهاية مدتها الكلية، ثم تُغلق دون أي احتساب
export const voidEnd = l => (l.startedAt?.toMillis?.() ?? clock.now()) + (l.wallSec || l.planSec) * 1000;
export const voidSession = uid => updateDoc(R.live(uid), { void: true, voidAt: serverTimestamp() });

/** أوقات الدراسة بساعة الخادم [[بداية، نهاية]...]: فيها تُحجب التطبيقات، وبينها الاستراحات. */
export function focusWindows(l) {
  const start = l.startedAt?.toMillis?.();
  if (!start) return [];
  if (l.void) return [[start, voidEnd(l)]];
  const t0 = start + (l.pausedMs || 0), w = l.workMin * 60, b = l.breakMin * 60;
  if (!w || !b) return [[t0, t0 + l.planSec * 1000]];
  const out = [];
  for (let left = l.planSec, t = t0; left > 0; left -= w, t += (w + b) * 1000) out.push([t, t + Math.min(w, left) * 1000]);
  return out;
}

/** ثواني التركيز الفعلية ومرحلة المؤقت الحالية، من المستند نفسه دون أي عدّاد محلي. */
export function sessionState(l, now = clock.now()) {
  const start = l.startedAt?.toMillis?.() ?? now;
  if (l.void) { // لا تُحسب: الوقت الباقي حتى نهاية المدة الكلية، بلا استراحات ولا تركيز محسوب
    const left = Math.max(0, (voidEnd(l) - now) / 1000), done = left <= 0;
    return { focus: 0, total: l.planSec, phase: done ? 'done' : 'work', left, round: 1, done, void: true, paused: false, elapsed: (now - start) / 1000,
      expired: now - start > (l.planSec * 2 + E.FINISH_GRACE) * 1000 && now > voidEnd(l) + E.FINISH_GRACE * 1000 };
  }
  const pausedNow = l.pausedAt ? now - l.pausedAt.toMillis() : 0;
  const run = Math.max(0, (now - start - l.pausedMs - pausedNow) / 1000);
  const w = l.workMin * 60, b = l.breakMin * 60;
  let focus, phase = 'work', left, round = 1;
  if (!w || !b) { focus = Math.min(run, l.planSec); left = l.planSec - focus; } else {
    const cyc = w + b, k = Math.floor(run / cyc), r = run - k * cyc;
    focus = Math.min(k * w + Math.min(r, w), l.planSec);
    round = k + 1;
    if (r < w) left = Math.min(w - r, l.planSec - focus);
    else { phase = 'break'; left = cyc - r; }
  }
  const done = focus >= l.planSec;
  const expired = now - start > (l.planSec * 2 + E.FINISH_GRACE) * 1000;
  return { focus: Math.floor(focus), total: l.planSec, phase: done ? 'done' : phase, left: Math.max(0, left), round, done, expired, paused: !!l.pausedAt, elapsed: (now - start) / 1000 };
}

/** مكافأة إكمال «ادرس حتى…» (2.6): 10% من نجوم الجلسة ونجمتان على الأقل */
export const mystBonus = stars => (stars < 20 ? 2 : Math.floor(stars / 10));

/** x (2.6): goal هدف الجلسة، qn ملاحظاتها السريعة */
export async function finishSession(uid, note = '', x = {}) {
  return run(async tx => {
    const p = await profileIn(tx, uid);
    const ls = await tx.get(R.live(uid));
    if (!ls.exists()) fail('لا توجد جلسة جارية.');
    const l = ls.data(), st = sessionState(l);
    if (l.void) fail('اخترت ألا تُحسب هذه الجلسة، فلا تُحفظ. تُغلق عند نهاية مدتها.');
    if (st.expired) fail('انتهت صلاحية هذه الجلسة.');
    if (st.paused) fail('استأنف الجلسة قبل إنهائها.');
    const sec = st.focus;
    if (sec < 60) fail('لا تُحفظ جلسة أقل من دقيقة.');
    if (l.focus !== 'normal' && sec < l.planSec) fail('هذا النمط لا يُنهى قبل اكتمال المدة.');
    const day = today(), season = await seasonId(tx), writeTime = await timeDocs(tx, uid, p, day);
    const streak = E.nextStreak(p, day), stars = E.starsFor(sec, l.focus), bonus = E.dayBonus(p, day, streak);
    const mb = l.myst === true && sec === l.planSec ? mystBonus(stars) : 0;
    const goal = String(x.goal || '').trim().slice(0, 120), qn = (x.qn || []).map(t => String(t).slice(0, 190)).filter(Boolean);
    tx.set(R.sub(uid, 'sessions', l.sid), {
      subject: l.subject, focus: l.focus, mode: l.mode, planSec: l.planSec, startedAt: l.startedAt,
      endedAt: serverTimestamp(), sec, stars, dayNum: day, note: note.slice(0, 200),
      ...(mb ? { bonus: mb } : {}), ...(goal ? { goal } : {}), ...(qn.length ? { qn } : {}), ...(l.room ? { room: l.room } : {}),
    });
    commit(tx, uid, p, {
      id: l.sid, t: 'session', ref: l.sid, stars: p.stars + stars + bonus + mb, sec,
      patch: {
        ...timePatch(p, sec, season, day), streak, lastDay: day,
        bestStreak: Math.max(streak, p.bestStreak), sessions: p.sessions + 1,
      },
    });
    writeTime(sec, true);
    tx.delete(R.live(uid));
    return { sec, stars, bonus, mb, streak, subject: l.subject, focus: l.focus, sid: l.sid, goal, room: l.room || '' };
  });
}

/** هل يُرفض إلغاء هذه الجلسة لقلة الرصيد؟ التركيز العميق بعد دقيقته الأولى يحتاج 150 نجمة في الرصيد. */
export function cancelCost(l, p, now = clock.now()) {
  const st = sessionState(l, now);
  if (l.void) return { pen: 0, short: false, st };
  if (st.expired || st.elapsed < 60) return { pen: 0, short: false, st };
  const pen = l.focus === 'deep' ? E.DEEP_CANCEL : (E.FOCUS[l.focus] || E.FOCUS_OLD[l.focus] || E.FOCUS.normal).pen;
  return { pen, short: l.focus === 'deep' && (p?.stars ?? 0) < pen, st };
}

// لا يُخصم وقت دراسة في أي إلغاء. إلغاء التركيز العميق يحفظ الدقائق المدروسة بنجومها العادية ويخصم 150 نجمة من رصيد موجود.
export async function cancelSession(uid) {
  return run(async tx => {
    const p = await profileIn(tx, uid);
    const ls = await tx.get(R.live(uid));
    if (!ls.exists()) fail('لا توجد جلسة جارية.');
    const l = ls.data(), { pen, short, st } = cancelCost(l, p);
    if (l.void && !st.expired) { // لا تُحسب: لا تُغلق قبل نهاية مدتها، ثم تُغلق دون أي احتساب
      if (!st.done) fail('اخترت ألا تُحسب هذه الجلسة، فتستمر حتى نهايتها والتطبيقات محجوبة.');
      tx.delete(R.live(uid));
      commit(tx, uid, p, { t: 'void', ref: l.sid });
      return { pen: 0, void: true };
    }
    if (st.expired) {
      tx.delete(R.live(uid));
      commit(tx, uid, p, { t: 'expire', ref: l.sid });
      return { pen: 0, expired: true };
    }
    const deep = l.focus === 'deep' && pen > 0;
    if (short) fail(`إلغاء التركيز العميق يخصم ${pen} نجمة من رصيدك، ورصيدك الآن ${p.stars}. أكمل الجلسة لتحفظها مع مكافأتها.`);
    if (deep && st.done) fail('اكتملت المدة، فاحفظ الجلسة بدل إلغائها.');
    if (deep && st.focus >= 60) {
      const sec = st.focus, day = today(), season = await seasonId(tx), writeTime = await timeDocs(tx, uid, p, day);
      const streak = E.nextStreak(p, day), stars = E.starsFor(sec, 'normal'), bonus = E.dayBonus(p, day, streak);
      tx.set(R.sub(uid, 'sessions', l.sid), {
        subject: l.subject, focus: l.focus, mode: l.mode, planSec: l.planSec, startedAt: l.startedAt,
        endedAt: serverTimestamp(), sec, stars, dayNum: day, note: '', cut: true,
      });
      commit(tx, uid, p, {
        id: l.sid, t: 'cut', ref: l.sid, stars: p.stars + stars + bonus - pen, sec,
        patch: {
          ...timePatch(p, sec, season, day), streak, lastDay: day,
          bestStreak: Math.max(streak, p.bestStreak), sessions: p.sessions + 1, cancels: p.cancels + 1,
        },
      });
      writeTime(sec, true);
      tx.delete(R.live(uid));
      return { pen, cut: true, sec, stars, bonus, subject: l.subject };
    }
    tx.delete(R.live(uid));
    const stars = deep ? p.stars - pen : Math.max(0, p.stars - pen);
    commit(tx, uid, p, { t: 'cancel', ref: l.sid, stars, patch: { cancels: p.cancels + 1 } });
    return { pen: p.stars - stars };
  });
}

// ---- التعويض والمهام والشهادات والإنجازات ----
// تعويض واحد في اليوم بعد كتابة القسم حرفاً بحرف. تُضاف الساعات ونجومها (نجمة لكل 5 دقائق).
export async function compensate(uid, type, oath) {
  const c = E.COMP[type];
  if (!c) fail('اختر نوع التعويض.');
  if (oath !== E.oathOf(type)) fail('اكتب القسم كما هو حرفاً بحرف.');
  return run(async tx => {
    const p = await profileIn(tx, uid), day = today(), ref = R.sub(uid, 'comps', day);
    if ((await tx.get(ref)).exists()) fail('استخدمت تعويض اليوم، ويتجدد غداً.');
    const season = await seasonId(tx), writeTime = await timeDocs(tx, uid, p, day);
    const stars = E.starsFor(c.sec, 'normal');
    tx.set(ref, { type, n: 1, oath, at: serverTimestamp() });
    // التعويض يُطرح من المنافسة بقدر ما أضافه إلى الساعات التنافسية (دون حد اليوم)
    const add = E.rankAdd(p.dayNum === day ? p.daySec : 0, c.sec);
    commit(tx, uid, p, { t: 'comp', ref: type, sec: c.sec, stars: p.stars + stars, patch: { ...timePatch(p, c.sec, season, day), compSec: (p.compSec || 0) + add } });
    writeTime(c.sec, false);
    return { sec: c.sec, stars };
  });
}

// كل ثلاث مهام مشطوبة = 10 نجوم، حتى خمس مرات في اليوم. k في daily: عدد المكافآت المستلمة اليوم.
export const claimTasks = (uid, n) => run(async tx => {
  const p = await profileIn(tx, uid), day = today(), ref = R.sub(uid, 'daily', day), cur = await tx.get(ref);
  const k = (cur.exists() ? cur.data().k || 1 : 0) + 1;
  n = Math.min(n, E.TASK_MAX);
  if (n < k * E.TASK_MIN) fail(`أكمل ${k * E.TASK_MIN} مهام لاستلام المكافأة التالية.`);
  if (p.dayNum !== day || p.daySec < n * E.TASK_HOUR) fail(`كل مهمة تحتاج ساعة دراسة اليوم: ادرس ${n} ساعات لاستلام المكافأة.`);
  tx.set(ref, { n, k, at: serverTimestamp() });
  return commit(tx, uid, p, { t: 'tasks', ref: day, stars: p.stars + E.TASK_REWARD });
});

export const makeCert = (uid, { tpl, name, title, kind }) => run(async tx => {
  const p = await profileIn(tx, uid), id = newId(), day = today();
  const sec = kind === 'daySec' && p.dayNum !== day ? 0 : p[kind];
  if (!sec) fail('لا توجد ساعات مسجلة لهذه الفترة بعد.');
  const c = { tpl, name, title, kind, sec, dayNum: day };
  tx.set(R.sub(uid, 'certs', id), { ...c, at: serverTimestamp() });
  commit(tx, uid, p, { id, t: 'cert', ref: tpl, stars: p.stars - E.CERTS[tpl].price });
  return { id, ...c };
});

export const claimAch = (uid, id) => run(async tx => {
  const p = await profileIn(tx, uid), a = E.ACH[id], ref = R.sub(uid, 'ach', id);
  if (!a) fail('هذا الإنجاز غير موجود.');
  if ((await tx.get(ref)).exists()) fail('استلمت هذا الإنجاز.');
  if (p[a.f] < a.n) fail('لم تكتمل شروط الإنجاز بعد.');
  tx.set(ref, { at: serverTimestamp() });
  return commit(tx, uid, p, { t: 'ach', ref: id, stars: p.stars + a.s });
});

export const saveExam = (uid, r) => run(async tx => {
  const p = await profileIn(tx, uid), id = newId();
  tx.set(R.sub(uid, 'exams', id), { ...r, at: serverTimestamp() });
  commit(tx, uid, p, { id, t: 'exam', ref: id, patch: { exams: p.exams + 1 } });
  return id;
});

export const redeemGift = (uid, code) => run(async tx => {
  const p = await profileIn(tx, uid), g = await tx.get(doc(db, 'gifts', code));
  if (!g.exists()) fail('رمز الهدية غير صحيح.');
  const d = g.data(), mine = R.sub(uid, 'gifts', code);
  if ((await tx.get(mine)).exists()) fail('استلمت هذه الهدية من قبل.');
  if (d.used >= d.max) fail('نفدت هذه الهدية.');
  if (d.exp.toMillis() < clock.now()) fail('انتهت صلاحية هذه الهدية.');
  tx.set(mine, { at: serverTimestamp() });
  tx.update(g.ref, { used: d.used + 1 });
  return commit(tx, uid, p, { t: 'gift', ref: code, stars: p.stars + d.stars });
});

// ---- المتجر والمزرعة ----
export const buy = (uid, item) => run(async tx => {
  const p = await profileIn(tx, uid), ref = R.sub(uid, 'inventory', item);
  const c = await tx.get(doc(db, 'catalog', item));
  if ((await tx.get(ref)).exists()) fail('تملك هذا العنصر.');
  if (c.exists() && !c.data().active) fail('هذا العنصر متوقف حالياً.');
  const price = c.exists() ? c.data().price : E.ITEM[item].price;
  tx.set(ref, { price, at: serverTimestamp() });
  return commit(tx, uid, p, { t: 'buy', ref: item, stars: p.stars - price });
});

export const plant = (uid, plot, crop) => run(async tx => {
  const p = await profileIn(tx, uid), ref = R.sub(uid, 'farm', plot);
  if ((await tx.get(ref)).exists()) fail('هذه القطعة مزروعة.');
  tx.set(ref, { crop, atSec: p.totalSec, at: serverTimestamp() });
  return commit(tx, uid, p, { t: 'plant', ref: plot, stars: p.stars - E.CROPS[crop].cost });
});

export const harvest = (uid, plot) => run(async tx => {
  const p = await profileIn(tx, uid), ref = R.sub(uid, 'farm', plot), f = (await tx.get(ref)).data();
  if (!f) fail('القطعة فارغة.');
  const c = E.CROPS[f.crop], day = today();
  if (p.totalSec - f.atSec < c.min * 60) fail('لم ينضج المحصول بعد.');
  const sold = (p.farmDay === day ? p.farmSold : 0) + c.value;
  if (sold > E.FARM_DAILY_CAP) fail('بلغت حد البيع اليومي. عد غداً.');
  tx.delete(ref);
  return commit(tx, uid, p, { t: 'harvest', ref: plot, stars: p.stars + c.value, patch: { farmDay: day, farmSold: sold } });
});

// ---- المؤسسات ----
export const createSchool = (uid, m) => run(async tx => {
  const p = await profileIn(tx, uid);
  if (p.schoolId) fail('أنت عضو في مؤسسة. غادرها أولاً.');
  const id = newId();
  tx.set(doc(db, 'schools', id), {
    ...m, owner: uid, ownerName: p.name, members: 1, cap: E.SCHOOL.cap,
    weekSec: 0, weekNum: 0, prevSec: 0, prevWeek: 0, totalSec: 0, at: serverTimestamp(),
  });
  commit(tx, uid, p, { t: 'sch_new', ref: id, stars: p.stars - E.SCHOOL.create, patch: { schoolId: id, schoolName: m.name } });
  return id;
});

export const schoolOp = (uid, id, what) => run(async tx => {
  const p = await profileIn(tx, uid), ref = doc(db, 'schools', id), s = (await tx.get(ref)).data();
  if (!s) fail('المؤسسة غير موجودة.');
  const at = serverTimestamp();
  if (what === 'join') {
    if (p.schoolId) fail('أنت عضو في مؤسسة. غادرها أولاً.');
    if (s.members >= s.cap) fail('اكتملت مقاعد هذه المؤسسة.');
    tx.update(ref, { members: s.members + 1, at });
    return commit(tx, uid, p, { t: 'sch_join', ref: id, stars: p.stars - E.SCHOOL.join, patch: { schoolId: id, schoolName: s.name } });
  }
  if (what === 'leave') {
    if (s.owner === uid) fail('ممثل المؤسسة لا يستطيع المغادرة.');
    tx.update(ref, { members: s.members - 1, at });
    return commit(tx, uid, p, { t: 'sch_leave', ref: id, stars: p.stars - E.SCHOOL.leave, patch: { schoolId: '', schoolName: '' } });
  }
  tx.update(ref, { cap: E.SCHOOL.capUp, at });
  return commit(tx, uid, p, { t: 'sch_up', ref: id, stars: p.stars - E.SCHOOL.upgrade });
});

// ---- المواجهات: الفائز في فرد ضد فرد يستلم 15 نجمة مرة واحدة ----
export const claimContest = (uid, id) => run(async tx => {
  const p = await profileIn(tx, uid), ref = doc(db, 'contests', id), c = (await tx.get(ref)).data();
  if (!c || c.type !== 'solo' || c.status !== 'done') fail('لم تُحسم هذه المواجهة بعد.');
  if (c.winner !== uid) fail('الجائزة للفائز وحده.');
  if (c.paid) fail('استلمت جائزة هذه المواجهة.');
  tx.update(ref, { paid: true });
  return commit(tx, uid, p, { t: 'contest', ref: id, stars: p.stars + E.CONTEST.prize });
});

// ---- التحدي الجماعي 10 ضد 10 (يحسمه البوت، ولم يعد يظهر في قسم التحديات) ----
export async function joinTeam(uid, tier) {
  const day = today();
  for (let n = 0; n < 60; n++) {
    const id = `${day}_${tier}_${n}`;
    const ok = await run(async tx => {
      const p = await profileIn(tx, uid), slot = R.sub(uid, 'team', day), ref = doc(db, 'teams', id);
      if ((await tx.get(slot)).exists()) fail('اخترت تحدي اليوم من قبل.');
      const s = await tx.get(ref), t = s.data();
      if (t && t.members.length >= 20) return false;
      tx.set(slot, { room: id });
      if (!t) {
        tx.set(ref, { dayNum: day, tier, n, a: [uid], b: [], members: [uid], names: { [uid]: p.name }, status: 'open', at: serverTimestamp() });
      } else {
        const side = t.a.length <= t.b.length ? 'a' : 'b';
        tx.update(ref, { [side]: [...t[side], uid], members: [...t.members, uid], names: { ...t.names, [uid]: p.name } });
      }
      return true;
    });
    if (ok) return id;
  }
  fail('كل الغرف ممتلئة الآن. حاول لاحقاً.');
}

// ---- التواصل ----
export const pairId = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);

export async function requestFriend(me, meName, uid, name) {
  const users = [me, uid].sort();
  await setDoc(doc(db, 'friendships', pairId(me, uid)), {
    users, by: me, names: { [me]: meName, [uid]: name }, status: 'pending', at: serverTimestamp(),
  });
}

/** رسالة خاصة بين صديقين: نص، أو صورة (extra.img)، أو رد على قصة (extra.story) */
export async function sendDM(me, meName, friendship, text, extra = {}) {
  const id = pairId(...friendship.users), ref = doc(db, 'chats', id), b = writeBatch(db), to = friendship.users.find(u => u !== me);
  const head = { last: (text || (extra.img ? '📷 صورة' : '')).slice(0, 80), lastAt: serverTimestamp(), lastBy: me };
  // غير المقروء يزيد عند الطرف الآخر، وأنا قرأت كل شيء بما أني أرسلت. ومن أخفى علامة القراءة لا يكتب وقت قراءته
  const seen = extra.noSeen ? {} : { [`seen.${me}`]: serverTimestamp() };
  if ((await getDoc(ref)).exists()) b.update(ref, { ...head, [`un.${to}`]: increment(1), [`un.${me}`]: 0, ...seen });
  else b.set(ref, { users: friendship.users, names: friendship.names, ...head, un: { [to]: 1 }, ...(extra.noSeen ? {} : { seen: { [me]: serverTimestamp() } }) });
  const m = doc(collection(ref, 'messages'));
  b.set(m, { by: me, name: meName, text: text || '', at: serverTimestamp(), react: {}, ...(extra.img ? { img: extra.img } : {}), ...(extra.story ? { story: extra.story } : {}) });
  await b.commit();
  return m.id;
}

export async function sendGroup(me, meName, gid, text) {
  const ref = doc(db, 'groups', gid), b = writeBatch(db), m = doc(collection(ref, 'messages'));
  b.set(m, { by: me, name: meName, text, at: serverTimestamp(), react: {} });
  b.update(ref, { last: text.slice(0, 80), lastAt: serverTimestamp(), lastBy: meName });
  await b.commit();
  return m.id;
}
/** حذف الرسالة للجميع: يبقى مكانها «حُذفت هذه الرسالة» */
export const unsendMsg = ref => updateDoc(ref, { text: '', img: deleteField(), story: deleteField(), del: true });

export async function createGroup(uid, g) {
  const id = randCode(8), b = writeBatch(db), ref = doc(db, 'groups', id);
  // المجموعة الخاصة تبدأ برمز دخول منفصل عن معرفها، فلا يدخلها من عرف معرفها من مواجهة أو موسم
  const priv = g.pub === false;
  b.set(ref, { ...g, mods: [], rot: priv, owner: uid, members: [uid], bot: false, last: '', lastAt: serverTimestamp(), lastBy: '', at: serverTimestamp() });
  if (priv) newGroupCode(b, id);
  await b.commit();
  return id;
}
/** رمز دخول جديد للمجموعة الخاصة: يُكتب الرمز، ونسخته التي يراها المنشئ والمشرفون. old: الرمز السابق ليُلغى. */
export function newGroupCode(b, gid, old = '') {
  const code = randCode(8);
  b.set(doc(db, 'groupCodes', code), { gid, at: serverTimestamp() });
  b.set(doc(db, 'groups', gid, 'secret', 'code'), { code, at: serverTimestamp() });
  if (old) b.delete(doc(db, 'groupCodes', old));
  return code;
}
/** الدخول برمز: رمز المجموعة الخاصة، أو معرف مجموعة لم يتغير رمزها. يعيد معرف المجموعة. */
export async function joinByCode(uid, raw) {
  const code = raw.trim().toUpperCase(), c = await getDoc(doc(db, 'groupCodes', code)).catch(() => null);
  const gid = c?.exists() ? c.data().gid : code, g = (await getDoc(doc(db, 'groups', gid)).catch(() => null))?.data();
  if (!g) fail('لا توجد مجموعة بهذا الرمز.');
  if (g.members.includes(uid)) return gid;
  if (g.members.length >= 50) fail('المجموعة ممتلئة.');
  if (!c?.exists() && g.rot) fail('تغيّر رمز هذه المجموعة. اطلب الرمز الجديد من منشئها أو مشرفها.');
  if (!c?.exists() && g.pub && g.ask) fail('هذه المجموعة تقبل الأعضاء بطلب انضمام. افتحها من قائمة المجموعات واطلب الانضمام.');
  const b = writeBatch(db);
  if (c?.exists()) b.set(doc(db, 'groups', gid, 'joins', uid), { code, at: serverTimestamp() });
  b.update(doc(db, 'groups', gid), { members: arrayUnion(uid) });
  await b.commit();
  return gid;
}
export const groupMembers = (gid, fn) => run(async tx => {
  const ref = doc(db, 'groups', gid), g = (await tx.get(ref)).data();
  if (!g) fail('لا توجد مجموعة بهذا الرمز.');
  const members = fn(g.members);
  if (members.length > 50) fail('المجموعة ممتلئة.');
  if (members.length !== g.members.length) tx.update(ref, { members });
});

// ---- المنشور الذهبي ----
/**
 * يستعمل قسيمة المنشور الذهبي: post لمنشور جديد يُنشر ذهبياً، أو بلا post لتمييز منشور قائم.
 * الرصيد لا يتغير، والقسيمة تُسحب، وتُسجَّل العملية في السجل بصفر نجوم.
 */
export const useGoldPost = (uid, pid, post = null) => run(async tx => {
  const p = await profileIn(tx, uid), inv = R.sub(uid, 'inventory', 'gold_post'), ref = doc(db, 'posts', pid);
  if (!(await tx.get(inv)).exists()) fail('لا تملك قسيمة منشور ذهبي. تجدها في المتجر.');
  if (!post) {
    const x = await tx.get(ref);
    if (!x.exists() || x.data().uid !== uid) fail('المنشور غير موجود.');
    if (x.data().gold) fail('هذا المنشور ذهبي من قبل.');
    tx.update(ref, { gold: true });
  } else tx.set(ref, { ...post, gold: true });
  tx.delete(inv);
  const id = newId();
  commit(tx, uid, p, { id, t: 'gold', ref: pid });
  tx.set(R.sub(uid, 'ledger', id), { t: 'gold', ref: pid, d: 0, after: p.stars, at: serverTimestamp() });
});

// ---- ربط تيليغرام وتحدي البوت ----
export const requestLink = (uid, code) =>
  setDoc(doc(db, 'linkRequests', uid), { code, status: 'pending', at: serverTimestamp() });

export const joinChallenge = (uid, cid) =>
  setDoc(doc(db, 'challengeJoins', `${cid}_${uid}`), { uid, cid, answer: '', at: serverTimestamp() });
/** يلغي الاشتراك قبل نهاية التحدي. البوت يحذفه من تيليغرام أيضاً، ويمكن الانضمام من جديد ما دام الباب مفتوحاً. */
export const leaveChallenge = (uid, cid) =>
  updateDoc(doc(db, 'challengeJoins', `${cid}_${uid}`), { answer: 'left' });
export const answerChallenge = (uid, cid, answer) =>
  updateDoc(doc(db, 'challengeJoins', `${cid}_${uid}`), { answer });

export { increment, deleteDoc };
