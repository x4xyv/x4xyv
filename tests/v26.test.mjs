// اختبارات الإصدار 2.6: القواعد الجديدة على محاكي Firestore، مع محاولات غش.
const J = process.env.APP_JS, PROJECT = 'x4xyv-b2abb', H = 'http://127.0.0.1:8080';
const fb = await import(J + '/fb.js'), O = await import(J + '/ops.js'), E = await import(J + '/econ.js');
const { db, auth, authApi: A, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, query, where, orderBy, limit, writeBatch, serverTimestamp, Timestamp } = fb;
fb.connectFirestoreEmulator(db, '127.0.0.1', 8080); A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
let pass = 0, fail = 0;
const ok = async (n, f) => { try { const r = await f(); pass++; return r; } catch (e) { fail++; console.log('FAIL', n, '→', e.code || '', String(e.message).slice(0, 260)); } };
const no = async (n, f) => { try { await f(); fail++; console.log('HOLE', n); } catch (e) { if (e.code === 'permission-denied') pass++; else { fail++; console.log('ODD', n, e.code, e.message.slice(0, 160)); } } };
const eq = (n, a, b) => { if (a === b) pass++; else { fail++; console.log('DIFF', n, a, '!==', b); } };
// كتابة بصلاحية المدير (Bearer owner) لتهيئة الحالات
const enc = v => v === null ? { nullValue: null } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: v };
const admin = async (path, d, merge = true) => { const m = merge ? '?' + Object.keys(d).map(k => `updateMask.fieldPaths=${k}`).join('&') : ''; const r = await fetch(`${H}/v1/projects/${PROJECT}/databases/(default)/documents/${path}${m}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }); if (!r.ok) throw new Error(await r.text()); };
const P = async u => (await getDoc(O.R.profile(u))).data();
const user = async n => { const c = await A.createUserWithEmailAndPassword(auth, `${n}${Date.now()}@t.co`, 'secret12'); await admin(`users/${c.user.uid}`, { settings: {}, fcmTokens: [], seen: new Date(), telegram: { id: 7001, username: 't', name: 'طالب', at: new Date() } }, false); return { uid: c.user.uid, email: c.user.email }; };
const as = u => A.signInWithEmailAndPassword(auth, u.email, 'secret12');
const ago = async (uid, sec) => admin(`live/${uid}`, { startedAt: new Date(Date.now() - sec * 1000) });
const mk = async (n, info = {}) => { const u = await user(n); await O.ensureAccount(u.uid, { name: n, grade: 'السادس الإعدادي', province: 'بغداد', ...info }); return u; };

// ---- 3) أسماء الواجهة: المالك وحده يكتب config/labels ----
{
  const owner = await mk('مالك'); await admin(`admins/${owner.uid}`, { role: 'owner', name: 'مالك', at: new Date() });
  const boss = await mk('مدير'); await admin(`admins/${boss.uid}`, { role: 'admin', name: 'مدير', at: new Date() });
  const st = await mk('طالب');
  const L = (u, map, x = {}) => setDoc(doc(db, 'config', 'labels'), { map, by: u.uid, at: serverTimestamp(), ...x });
  await as(owner); await ok('labels owner', () => L(owner, { 'الرئيسية': 'البداية' }));
  await no('labels by other', () => L(boss, { 'الرئيسية': 'ب' }));
  await no('labels extra field', () => L(owner, {}, { x: 1 }));
  await no('labels too many', () => L(owner, Object.fromEntries(Array.from({ length: 401 }, (_, i) => [`k${i}`, 'v']))));
  await as(boss); await no('labels admin', () => L(boss, { 'الرئيسية': 'ب' }));
  await as(st); await no('labels student', () => L(st, { 'الرئيسية': 'ب' }));
  await ok('labels read', async () => eq('labels map', (await getDoc(doc(db, 'config', 'labels'))).data().map['الرئيسية'], 'البداية'));
}

console.log(`v26: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
