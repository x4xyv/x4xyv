// اختبارات قسم الدراسة 2.6 (النقطة 5): مكافأة «ادرس حتى…»، الهدف والتقييم، المهام، الغرف، التصفيق، مشاركة الجدول.
const J = process.env.APP_JS, PROJECT = 'x4xyv-b2abb', H = 'http://127.0.0.1:8080';
globalThis.localStorage ??= { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } };
const fb = await import(J + '/fb.js'), O = await import(J + '/ops.js'), E = await import(J + '/econ.js'), X = await import(J + '/social.js'), { S } = await import(J + '/store.js');
const { db, auth, authApi: A, doc, collection, collectionGroup, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, query, where, orderBy, limit, writeBatch, serverTimestamp, Timestamp, increment, arrayUnion, arrayRemove, deleteField } = fb;
fb.connectFirestoreEmulator(db, '127.0.0.1', 8080); A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
let pass = 0, fail = 0;
const ok = async (n, f) => { try { const r = await f(); pass++; return r; } catch (e) { fail++; console.log('FAIL', n, '→', e.code || '', String(e.message).slice(0, 260)); } };
const no = async (n, f) => { try { await f(); fail++; console.log('HOLE', n); } catch (e) { if (e.code === 'permission-denied' || e instanceof O.OpError) pass++; else { fail++; console.log('ODD', n, e.code, e.message.slice(0, 160)); } } };
const eq = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; console.log('DIFF', n, a, '!==', b); } };
// كتابة بصلاحية المدير (Bearer owner) لتهيئة الحالات
const enc = v => v === null ? { nullValue: null } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: v };
const admin = async (path, d, merge = true) => { const m = merge ? '?' + Object.keys(d).map(k => `updateMask.fieldPaths=${k}`).join('&') : ''; const r = await fetch(`${H}/v1/projects/${PROJECT}/databases/(default)/documents/${path}${m}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }); if (!r.ok) throw new Error(await r.text()); };
const P = async u => (await getDoc(O.R.profile(u))).data();
const user = async n => { const c = await A.createUserWithEmailAndPassword(auth, `${n}${Date.now()}@t.co`, 'secret12'); await admin(`users/${c.user.uid}`, { settings: {}, fcmTokens: [], seen: new Date(), telegram: { id: 7001, username: 't', name: 'طالب', at: new Date() } }, false); return { uid: c.user.uid, email: c.user.email }; };
const as = u => A.signInWithEmailAndPassword(auth, u.email, 'secret12');
const ago = async (uid, sec) => admin(`live/${uid}`, { startedAt: new Date(Date.now() - sec * 1000) });
const mk = async (n, info = {}) => { const u = await user(n); await O.ensureAccount(u.uid, { name: n, grade: 'السادس الإعدادي', province: 'بغداد', ...info }); return { ...u, name: n }; };
const day = O.today();
const friends = async (x, y) => admin(`friendships/${O.pairId(x.uid, y.uid)}`, { users: [x.uid, y.uid].sort(), by: x.uid, names: { [x.uid]: x.name, [y.uid]: y.name }, status: 'accepted', at: new Date() }, false);
const me = async u => { await as(u); S.uid = u.uid; S.me = await P(u.uid); S.priv = { settings: {} }; };

// ---- مكافأة «ادرس حتى…»، الهدف، الملاحظات، التقييم ----
{
  const a = await mk('سارة'); await me(a);
  const start = o => O.startSession(a.uid, { subject: 'الفيزياء', mode: 'timer', focus: 'normal', planSec: 600, wallSec: 600, workMin: 0, breakMin: 0, ...o });
  await no('myst deep', () => start({ myst: true, focus: 'deep' }));
  await no('myst with rounds', () => start({ myst: true, planSec: 3000, wallSec: 3600, workMin: 25, breakMin: 5 }));
  await ok('myst start', () => start({ myst: true }));
  eq('live keeps myst', (await getDoc(O.R.live(a.uid))).data().myst, true);
  await ago(a.uid, 660);
  const s0 = (await P(a.uid)).stars;
  const r = await ok('myst finish', () => O.finishSession(a.uid, '', { goal: 'حل 10 مسائل', qn: ['راجع قانون نيوتن', 'اسأل المدرس'] }));
  eq('myst bonus', r.mb, r.stars < 20 ? 2 : Math.floor(r.stars / 10));
  eq('stars with bonus', (await P(a.uid)).stars, s0 + r.stars + r.bonus + r.mb);
  const sref = doc(db, 'users', a.uid, 'sessions', r.sid), sd = (await getDoc(sref)).data();
  eq('session keeps bonus goal notes', [sd.bonus, sd.goal, sd.qn.length], [r.mb, 'حل 10 مسائل', 2]);
  await ok('rate', () => updateDoc(sref, { rate: 3 }));
  await ok('goal done', () => updateDoc(sref, { got: 'part' }));
  await no('rate outside', () => updateDoc(sref, { rate: 5 }));
  await no('got outside', () => updateDoc(sref, { got: 'maybe' }));
  await no('edit sec after save', () => updateDoc(sref, { sec: 9000 }));
  await no('edit bonus after save', () => updateDoc(sref, { bonus: 50 }));
  // أنهاها قبل النهاية: دون مكافأة
  await ok('myst start 2', () => start({ myst: true }));
  await ago(a.uid, 300);
  const r2 = await ok('myst early finish', () => O.finishSession(a.uid));
  eq('no bonus when early', [r2.mb, 'bonus' in (await getDoc(doc(db, 'users', a.uid, 'sessions', r2.sid))).data()], [0, false]);
  await no('got without goal', () => updateDoc(doc(db, 'users', a.uid, 'sessions', r2.sid), { got: 'yes' }));
  // جلسة عادية: لا مكافأة ولو اكتملت
  await ok('plain start', () => start({}));
  await ago(a.uid, 660);
  const r3 = await ok('plain finish', () => O.finishSession(a.uid));
  eq('no bonus for plain', r3.mb, 0);
  await no('too many notes', async () => { await start({}); await ago(a.uid, 660); await O.finishSession(a.uid, '', { qn: Array.from({ length: 11 }, (_, i) => `ملاحظة ${i}`) }); });
  await O.cancelSession(a.uid).catch(() => {});

  // المهام: الوقت المتوقع، الأهم اليوم، الوقت الفعلي
  const T = x => addDoc(O.R.subs(a.uid, 'tasks'), { text: 'مراجعة الفصل', subject: 'الفيزياء', prio: 0, state: 'todo', dayNum: day, note: '', at: serverTimestamp(), ...x });
  const t = await ok('task est top', () => T({ est: 25, top: true }));
  await ok('task took', () => updateDoc(t, { took: 2400, state: 'done' }));
  await no('task est too big', () => T({ est: 700 }));
  await no('task top text', () => T({ top: 'yes' }));
  await no('task est decimal', () => T({ est: 2.5 }));

  // إعدادات الدراسة في st
  await ok('settings st', () => updateDoc(O.R.user(a.uid), { settings: { st: { goal: false, clap: true, rm: 'fixed', rt: '20:30' } } }));
  await no('settings st too many', () => updateDoc(O.R.user(a.uid), { settings: { st: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`k${i}`, 1])) } }));
  await no('settings st not map', () => updateDoc(O.R.user(a.uid), { settings: { st: 'x' } }));
}

// ---- غرفة الدراسة ----
{
  const h = await mk('حسن'), b = await mk('بلال'), c = await mk('كرار'), d = await mk('دانة'), e = await mk('إيناس'), f = await mk('فرح');
  for (const x of [b, d, e, f]) await friends(h, x);
  const R = code => doc(db, 'rooms', code);
  const make = (u, code, x = {}) => setDoc(R(code), { host: u.uid, members: [u.uid], names: { [u.uid]: u.name }, subject: 'الكيمياء', planSec: 1800, workMin: 0, breakMin: 0, state: 'wait', left: [], startAt: null, at: serverTimestamp(), ...x });
  const room = async code => (await getDoc(R(code))).data();
  const join = async (u, code) => { const r = await room(code); return updateDoc(R(code), { members: [...r.members, u.uid], names: { ...r.names, [u.uid]: u.name } }); };
  await me(h);
  await no('room bad code', () => make(h, 'abc'));
  await no('room with others', () => make(h, 'AAAAA1', { members: [h.uid, b.uid] }));
  await no('room already running', () => make(h, 'AAAAA2', { state: 'run' }));
  await no('room long plan', () => make(h, 'AAAAA3', { planSec: 30000 }));
  await ok('room create', () => make(h, 'ROOM01'));
  await me(c); await no('room stranger joins', () => join(c, 'ROOM01'));
  await me(b); await no('room start by guest', () => updateDoc(R('ROOM01'), { state: 'run', startAt: serverTimestamp() }));
  await ok('room friend joins', () => join(b, 'ROOM01'));
  await no('room join twice', () => join(b, 'ROOM01'));
  await no('room guest changes plan', () => updateDoc(R('ROOM01'), { planSec: 3600 }));
  await ok('room guest leaves before start', async () => { const r = await room('ROOM01'); const names = { ...r.names }; delete names[b.uid]; await updateDoc(R('ROOM01'), { members: r.members.filter(x => x !== b.uid), names }); });
  await me(h); await no('room start alone', () => updateDoc(R('ROOM01'), { state: 'run', startAt: serverTimestamp() }));
  await ok('room host changes plan', () => updateDoc(R('ROOM01'), { planSec: 2400 }));
  for (const x of [b, d, e]) { await me(x); await ok('room join ' + x.name, () => join(x, 'ROOM01')); }
  await me(f); await no('room fifth member', () => join(f, 'ROOM01'));
  await me(b); await no('room live before start', () => O.startSession(b.uid, { subject: 'الكيمياء', mode: 'timer', focus: 'normal', planSec: 2400, room: 'ROOM01' }));
  await me(h); await ok('room start', () => updateDoc(R('ROOM01'), { state: 'run', startAt: serverTimestamp() }));
  await me(f); await no('room join after start', () => join(f, 'ROOM01'));
  await me(b); await ok('room member live', () => O.startSession(b.uid, { subject: 'الكيمياء', mode: 'timer', focus: 'normal', planSec: 2400, room: 'ROOM01' }));
  await me(c); await no('room stranger live', () => O.startSession(c.uid, { subject: 'الكيمياء', mode: 'timer', focus: 'normal', planSec: 2400, room: 'ROOM01' }));
  await no('room stranger marks left', () => updateDoc(R('ROOM01'), { left: [c.uid] }));
  await me(b); await ok('room member leaves', () => updateDoc(R('ROOM01'), { left: [b.uid] }));
  await no('room leave twice', () => updateDoc(R('ROOM01'), { left: [b.uid, b.uid] }));
  await no('room member marks another', async () => updateDoc(R('ROOM01'), { left: [b.uid, d.uid] }));
  await no('room delete by guest', () => deleteDoc(R('ROOM01')));
  await O.cancelSession(b.uid).catch(() => {});
  await me(h); await ok('room delete by host', () => deleteDoc(R('ROOM01')));
}

// ---- التصفيق في «يدرسون الآن» ----
{
  const a = await mk('علي'), b = await mk('باسم'), c = await mk('جنى'), z = await mk('زينب');
  await friends(a, b);
  const live = async () => (await getDoc(O.R.live(a.uid))).data();
  const clap = async (u, x = {}) => {
    const l = await live(), w = writeBatch(db), cnt = doc(db, 'clapDay', `${u.uid}_${day}`), have = await getDoc(cnt).catch(() => null);
    w.set(doc(db, 'claps', `${x.sid || l.sid}_${u.uid}`), { to: a.uid, from: u.uid, sid: l.sid, day, at: serverTimestamp(), ...x });
    if (have?.exists()) w.update(cnt, { n: have.data().n + 1 }); else w.set(cnt, { n: 1 });
    return w.commit();
  };
  await me(a); await ok('clap live', () => O.startSession(a.uid, { subject: 'الأحياء', mode: 'timer', focus: 'normal', planSec: 3600 }));
  await me(b); await ok('clap friend', () => clap(b));
  await no('clap twice', () => clap(b));
  await me(c); await ok('clap public', () => clap(c));
  await me(z); await no('clap count skip', async () => { const l = await live(), w = writeBatch(db); w.set(doc(db, 'claps', `${l.sid}_${z.uid}`), { to: a.uid, from: z.uid, sid: l.sid, day, at: serverTimestamp() }); w.set(doc(db, 'clapDay', `${z.uid}_${day}`), { n: 5 }); await w.commit(); });
  await no('clap without count', () => setDoc(doc(db, 'claps', `x_${z.uid}`), { to: a.uid, from: z.uid, sid: 'x', day, at: serverTimestamp() }));
  await me(c);
  await no('clap wrong session', () => clap(c, { sid: 'nosuchsid' }));
  await no('clap as other', () => clap(c, { from: b.uid }));
  await me(a); await no('clap self', () => clap(a, { to: a.uid }));
  await ok('clap read mine', async () => eq('clap count', (await getDocs(query(collection(db, 'claps'), where('to', '==', a.uid), where('sid', '==', (await live()).sid)))).size, 2));
  await me(z); await no('clap read others', () => getDocs(query(collection(db, 'claps'), where('to', '==', a.uid))));
  // اليوم 20 على الأكثر
  await admin(`clapDay/${z.uid}_${day}`, { n: 20 }, false);
  await no('clap over daily limit', () => clap(z));
  // من أوقف التصفيق، ومن يدرس للأصدقاء فقط
  await me(a); await O.cancelSession(a.uid).catch(() => {});
  await ok('live friends only', () => O.startSession(a.uid, { subject: 'الأحياء', mode: 'timer', focus: 'normal', planSec: 3600, pub: false, aud: 'friends' }));
  await me(c); await no('clap stranger on friends only', () => clap(c));
  await me(b); await ok('clap friend on friends only', () => clap(b));
  await me(a); await O.cancelSession(a.uid).catch(() => {});
  await ok('live no claps', () => O.startSession(a.uid, { subject: 'الأحياء', mode: 'timer', focus: 'normal', planSec: 3600, noClap: true }));
  await me(c); await no('clap when turned off', () => clap(c));
  await me(a); await O.cancelSession(a.uid).catch(() => {});
}

// ---- مشاركة الجدول ----
{
  const a = await mk('أمل'), b = await mk('بتول');
  const SH = (code, x = {}) => setDoc(doc(db, 'shares', code), { by: a.uid, name: 'أمل', items: [{ d: 0, s: '16:00', subj: 'الرياضيات', c: '#3dff8b' }], at: serverTimestamp(), exp: new Date(Date.now() + 3 * 864e5), ...x });
  await me(a);
  await ok('share create', () => SH('ABCD2345'));
  await no('share short code', () => SH('ABC'));
  await no('share too long', () => SH('ABCD2346', { exp: new Date(Date.now() + 8 * 864e5) }));
  await no('share past', () => SH('ABCD2347', { exp: new Date(Date.now() - 1000) }));
  await no('share as other', () => SH('ABCD2348', { by: b.uid }));
  await no('share too many items', () => SH('ABCD2349', { items: Array.from({ length: 121 }, () => ({ d: 0 })) }));
  await me(b);
  await ok('share read', async () => eq('share items', (await getDoc(doc(db, 'shares', 'ABCD2345'))).data().items.length, 1));
  await no('share edit by other', () => updateDoc(doc(db, 'shares', 'ABCD2345'), { name: 'بتول' }));
  await no('share delete by other', () => deleteDoc(doc(db, 'shares', 'ABCD2345')));
  await admin('shares/ABCD2345', { exp: new Date(Date.now() - 1000) });
  await no('share expired', () => getDoc(doc(db, 'shares', 'ABCD2345')));
  await me(a); await ok('share delete', () => deleteDoc(doc(db, 'shares', 'ABCD2345')));
}

console.log(`study: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
