// اختبارات الإصدار 2.4: ops.js الحقيقي على محاكي Firestore بالقواعد الفعلية، مع محاولات غش.
const J = process.env.APP_JS, PROJECT = 'x4xyv-b2abb', H = 'http://127.0.0.1:8080';
const fb = await import(J + '/fb.js'), O = await import(J + '/ops.js'), E = await import(J + '/econ.js');
const { db, auth, authApi: A, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, query, where, writeBatch, serverTimestamp, Timestamp } = fb;
fb.connectFirestoreEmulator(db, '127.0.0.1', 8080); A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
let pass = 0, fail = 0;
const ok = async (n, f) => { try { const r = await f(); pass++; return r; } catch (e) { fail++; console.log('FAIL', n, '→', e.code || '', String(e.message).slice(0, 260)); } };
const no = async (n, f) => { try { await f(); fail++; console.log('HOLE', n); } catch (e) { if (e.code === 'permission-denied' || e instanceof O.OpError) pass++; else { fail++; console.log('ODD', n, e.code, e.message.slice(0, 160)); } } };
const eq = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; console.log('DIFF', n, JSON.stringify(a), '!==', JSON.stringify(b)); } };
const enc = v => v === null ? { nullValue: null } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: v };
const admin = async (path, d, merge = true) => { const m = merge ? '?' + Object.keys(d).map(k => `updateMask.fieldPaths=${k}`).join('&') : ''; const r = await fetch(`${H}/v1/projects/${PROJECT}/databases/(default)/documents/${path}${m}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }); if (!r.ok) throw new Error(await r.text()); };
const P = async u => (await getDoc(O.R.profile(u))).data();
const user = async (n, info = {}) => { const c = await A.createUserWithEmailAndPassword(auth, `${n}${Date.now()}@t.co`, 'secret12'); const u = { uid: c.user.uid, email: c.user.email }; await O.ensureAccount(u.uid, { name: n, grade: 'السادس الإعدادي', province: 'بغداد', ...info }); return u; };
const as = u => A.signInWithEmailAndPassword(auth, u.email, 'secret12');
const CTL = { off: [], soon: [], maint: false, maintMsg: '', closed: false, ytKey: '', ytSafe: 'strict', ytEdu: false, ytChannels: [] };

// ---- التحكم بالأزرار: «يضاف لاحقاً» مغلق على الخادم أيضاً ----
const owner = await user('مالك'); await admin(`admins/${owner.uid}`, { role: 'owner', name: 'مالك', at: new Date() });
const s = await user('طالب'); await admin(`profiles/${s.uid}`, { stars: 5000 });
await as(owner); await ok('soon shop', () => setDoc(doc(db, 'config', 'ctl'), { ...CTL, soon: ['shop'] }));
await ok('older admin client without soon', () => setDoc(doc(db, 'config', 'ctl'), { ...Object.fromEntries(Object.entries(CTL).filter(([k]) => k !== 'soon')), off: [] }));
await ok('soon shop again', () => setDoc(doc(db, 'config', 'ctl'), { ...CTL, soon: ['shop'] }));
await no('soon not a list', () => setDoc(doc(db, 'config', 'ctl'), { ...CTL, soon: 'shop' }));
await as(s); await no('student writes ctl', () => setDoc(doc(db, 'config', 'ctl'), CTL));
await no('buy while soon', () => O.buy(s.uid, 's_book'));
await as(owner); await ok('owner buys while soon', () => O.buy(owner.uid, 's_book').catch(e => { if (/رصيدك/.test(e.message)) return; throw e; }));
await ok('shop back on', () => setDoc(doc(db, 'config', 'ctl'), CTL));
await as(s); await ok('buy when on', () => O.buy(s.uid, 's_book'));

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
