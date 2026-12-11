// الموقع الحقيقي (ops.js) يتخاطب مع البوت الحقيقي على المحاكي بالقواعد الفعلية
const J = process.env.APP_JS, [codeA, codeA2, codeNew, codeOwner] = process.argv.slice(2);
const fb = await import(J + '/fb.js'), O = await import(J + '/ops.js');
const { db, auth, authApi: A, doc, collection, getDoc, getDocs, setDoc, updateDoc, addDoc, query, where, orderBy, limit, writeBatch, serverTimestamp } = fb;
fb.connectFirestoreEmulator(db, '127.0.0.1', 8080); A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
let pass = 0, fail = 0; const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? 'ok  ' : 'FAIL', n, c ? '' : JSON.stringify(x)); };
const step = async (n, f) => { try { const r = await f(); ok(n, true); return r; } catch (e) { ok(n, false, `${e.code || ''} ${e.message}`.slice(0, 300)); } };
const until = async (f, n = 120) => { for (let i = 0; i < n; i++) { const v = await f().catch(() => null); if (v) return v; await new Promise(r => setTimeout(r, 250)); } return null; };
const P = async u => (await getDoc(O.R.profile(u))).data();
const link = async (u, c) => { await O.requestLink(u, c); return until(async () => { const d = (await getDoc(doc(db, 'linkRequests', u))).data(); return d && d.status !== 'pending' ? d : null; }); };
// حساب بالبريد من إصدار قبل 2.4، كما كان ينشئه التطبيق، ليجرب البوت ربطه
const legacy = async (uid, info) => {
  await setDoc(O.R.user(uid), { settings: {}, fcmTokens: [], seen: serverTimestamp() });
  await setDoc(O.R.profile(uid), { name: info.name, avatar: '🧑‍🚀', tag: O.randCode(6), grade: info.grade || '', branch: '', province: info.province || '', bio: '', color: 'default', sticker: '', stars: 20,
    totalSec: 0, daySec: 0, dayNum: 0, weekSec: 0, weekNum: 0, seasonSec: 0, seasonId: '', streak: 0, bestStreak: 0, lastDay: 0, freezeDay: 0, sessions: 0, cancels: 0, exams: 0,
    farmDay: 0, farmSold: 0, schoolId: '', schoolName: '', banned: false, createdAt: serverTimestamp(), lastOp: { id: 'init', t: 'init', ref: '', d: 20, sec: 0, at: serverTimestamp() } });
};
const mail = `e2e${Date.now()}@t.co`;

const a = (await A.createUserWithEmailAndPassword(auth, mail, 'secret12')).user.uid;
await step('email account from 2.3', () => legacy(a, { name: 'علي', grade: 'السادس الإعدادي', province: 'بغداد' }));
ok('unlinked account is cut off', await O.ensureAccount(a) === 'cut');
let r = await link(a, codeA); ok('link reply', r?.status === 'done' && !r.token, r);
ok('old points became stars', await until(async () => (await P(a)).stars === 69), (await P(a)).stars);
ok('telegram visible in settings', (await getDoc(O.R.user(a))).data().telegram?.id === 501);
await step('session after the bot wrote', async () => { await O.startSession(a, { subject: 'الفيزياء', mode: 'timer', focus: 'normal', planSec: 3600 }); await O.cancelSession(a); });
ok('reward needs 30 minutes of study', await O.claimTasks(a, 3).then(() => false, e => e instanceof O.OpError));

const v = (await A.signInAnonymously(auth)).user.uid; r = await link(v, codeA2); ok('visitor gets a token', !!r?.token, r);
const back = await step('token signs in', () => A.signInWithCustomToken(auth, r.token)); ok('same account', back?.user.uid === a, back?.user.uid);
const v2 = (await A.signInAnonymously(auth)).user.uid; r = await link(v2, codeNew); ok('telegram-only student', !!r?.token, r);
const t = (await step('new token signs in', () => A.signInWithCustomToken(auth, r.token)))?.user.uid; ok('tg uid', t === 'tg_505', t);
ok('asks for name first', await O.ensureAccount(t) === false);
await step('setup form', () => O.ensureAccount(t, { name: 'جديد', grade: 'السادس الإعدادي', province: 'بغداد' }));
ok('telegram kept after setup', (await getDoc(O.R.user(t))).data().telegram?.id === 505);
ok('old points arrive soon after setup', await until(async () => (await P(t)).stars === 27), (await P(t)).stars);
await step('telegram student: session', async () => { await O.startSession(t, { subject: 'الكيمياء', mode: 'timer', focus: 'normal', planSec: 3600 }); await O.cancelSession(t); });
await step('telegram student: edit', () => updateDoc(O.R.profile(t), { name: 'اسم جديد', bio: 'نبذة' }));

console.log('READY'); // البوت يبدأ تحدياً الآن
const c = await until(async () => { const d = (await getDoc(doc(db, 'challenges', 'current'))).data(); return d?.status === 'active' ? d : null; }); ok('app sees the round', !!c);
await step('join from the app', () => O.joinChallenge(t, c.challengeId)); const s0 = (await P(t)).stars;
ok('round completes', await until(async () => (await getDoc(doc(db, 'challenges', 'current'))).data().status === 'completed'));
await step('answer from the app', () => O.answerChallenge(t, c.challengeId, 'done')); ok('star arrives', await until(async () => (await P(t)).stars === s0 + 1), [(await P(t)).stars, s0]);
await step('session after the prize', async () => { await O.startSession(t, { subject: 'الكيمياء', mode: 'timer', focus: 'normal', planSec: 3600 }); await O.cancelSession(t); });

await step('ticket', async () => { const k = await addDoc(collection(db, 'tickets'), { uid: t, name: 'اسم جديد', kind: 'سؤال', text: 'سؤال تجريبي', status: 'new', reply: '', at: serverTimestamp(), notified: false }); if (!await until(async () => (await getDoc(k)).data().notified)) throw new Error('bot did not take it'); console.log('TICKET ' + k.id); if (!await until(async () => (await getDoc(k)).data().reply === 'الجواب')) throw new Error('no reply'); });
ok('reply in inbox', await until(async () => (await getDocs(collection(db, `users/${t}/inbox`))).docs.some(x => x.data().title.includes('رد الدعم'))));
await step('deletion like settings.js', async () => { const b = writeBatch(db); b.set(doc(db, 'deletions', t), { at: serverTimestamp() }); b.delete(O.R.profile(t)); b.update(O.R.user(t), { fcmTokens: [] }); await b.commit(); await A.deleteUser(auth.currentUser); });

await A.signInWithEmailAndPassword(auth, mail, 'secret12'); await step('report', () => addDoc(collection(db, 'reports'), { by: a, target: t, targetName: 'علي', kind: 'غش', text: 'تفاصيل', status: 'new', at: serverTimestamp(), notified: false }));
const v3 = (await A.signInAnonymously(auth)).user.uid; r = await link(v3, codeOwner); await step('owner signs in', () => A.signInWithCustomToken(auth, r.token)); ok('owner role', (await getDoc(doc(db, 'admins', 'tg_500'))).data()?.role === 'owner');
const n = await step('owner announces', () => addDoc(collection(db, 'announcements'), { title: 'خبر تجريبي', body: 'نص', kind: 'خبر', pinned: false, toTelegram: true, sent: false, by: 'المالك', at: serverTimestamp() })); ok('bot posted it', await until(async () => (await getDoc(n)).data().sent));
ok('owner reads the report', await until(async () => (await getDocs(query(collection(db, 'reports'), orderBy('at', 'desc'), limit(60)))).docs.some(x => x.data().notified)));
ok('deleted account is gone', await until(async () => !(await getDoc(doc(db, 'profiles', 'tg_505'))).exists()));
console.log(`site passed ${pass} failed ${fail}`); process.exit(0);
