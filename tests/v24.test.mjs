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
const user = async (n, info = {}) => { const c = await A.createUserWithEmailAndPassword(auth, `${n}${Date.now()}@t.co`, 'secret12'); const u = { uid: c.user.uid, email: c.user.email }; await admin(`users/${u.uid}`, { settings: {}, fcmTokens: [], seen: new Date(), telegram: { id: 7001, username: 't', name: 'طالب', at: new Date() } }, false); await O.ensureAccount(u.uid, { name: n, grade: 'السادس الإعدادي', province: 'بغداد', ...info }); return u; };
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

// ---- المرحلة 2: التركيز العميق والإلغاء والتعويض بالقسم ----
const ago = async (uid, sec) => admin(`live/${uid}`, { startedAt: new Date(Date.now() - sec * 1000) });
const seasonNow = async () => (await getDoc(doc(db, 'config', 'app'))).data()?.seasonId || E.SEASON_DEFAULT;
const timeOf = (p, sec, season, day) => { const w = E.weekNumOf(day); return { totalSec: p.totalSec + sec, dayNum: day, daySec: (p.dayNum === day ? p.daySec : 0) + sec, weekNum: w, weekSec: (p.weekNum === w ? p.weekSec : 0) + sec, seasonId: season, seasonSec: (p.seasonId === season ? p.seasonSec : 0) + sec }; };
const dayDoc = async (b, uid, sec, n) => { const r = doc(db, 'days', `${uid}_${O.today()}`), v = (await getDoc(r)).data(); b.set(r, { uid, dayNum: O.today(), sec: (v?.sec || 0) + sec, sessions: (v?.sessions || 0) + n, at: serverTimestamp() }); };
// يكتب ما يكتبه تطبيق معدَّل لإنهاء الجلسة الجارية: نوع العملية وعلامة الإلغاء والنجوم بيده
const forge = async (u, { t = 'session', cut, sdStars, pen = 0, cancels = 0 } = {}) => {
  const l = (await getDoc(O.R.live(u.uid))).data(), p = await P(u.uid), day = O.today(), season = await seasonNow();
  const sec = Math.min(Math.floor(O.sessionState(l).focus), l.planSec), streak = E.nextStreak(p, day), bonus = E.dayBonus(p, day, streak);
  const sd = { subject: l.subject, focus: l.focus, mode: l.mode, planSec: l.planSec, startedAt: l.startedAt, endedAt: serverTimestamp(), sec, stars: sdStars ?? E.starsFor(sec, 'normal'), dayNum: day, note: '' };
  if (cut !== undefined) sd.cut = cut;
  const dd = sd.stars + bonus - pen, b = writeBatch(db);
  b.set(O.R.sub(u.uid, 'sessions', l.sid), sd);
  b.update(O.R.profile(u.uid), { stars: p.stars + dd, ...timeOf(p, sec, season, day), streak, lastDay: day, bestStreak: Math.max(streak, p.bestStreak), sessions: p.sessions + 1, ...(cancels ? { cancels: p.cancels + cancels } : {}), lastOp: { id: l.sid, t, ref: l.sid, d: dd, sec, at: serverTimestamp() } });
  if (dd) b.set(O.R.sub(u.uid, 'ledger', l.sid), { t, ref: l.sid, d: dd, after: p.stars + dd, at: serverTimestamp() });
  await dayDoc(b, u.uid, sec, 1); b.delete(O.R.live(u.uid)); await b.commit();
};
const forgeCancel = async (u, { d, patch = {} }) => {
  const l = (await getDoc(O.R.live(u.uid))).data(), p = await P(u.uid), id = O.randCode(20), b = writeBatch(db);
  b.update(O.R.profile(u.uid), { stars: p.stars + d, cancels: p.cancels + 1, ...patch, lastOp: { id, t: 'cancel', ref: l.sid, d, sec: 0, at: serverTimestamp() } });
  if (d) b.set(O.R.sub(u.uid, 'ledger', id), { t: 'cancel', ref: l.sid, d, after: p.stars + d, at: serverTimestamp() });
  b.delete(O.R.live(u.uid)); await b.commit();
};
const forgeComp = async (u, { type, oath, d, sec }) => {
  const p = await P(u.uid), day = O.today(), id = O.randCode(20), b = writeBatch(db);
  b.set(O.R.sub(u.uid, 'comps', String(day)), { type, n: 1, oath, at: serverTimestamp() });
  b.update(O.R.profile(u.uid), { stars: p.stars + d, ...timeOf(p, sec, await seasonNow(), day), lastOp: { id, t: 'comp', ref: type, d, sec, at: serverTimestamp() } });
  if (d) b.set(O.R.sub(u.uid, 'ledger', id), { t: 'comp', ref: type, d, after: p.stars + d, at: serverTimestamp() });
  await dayDoc(b, u.uid, sec, 0); await b.commit();
};
const deep = (u, planSec = 1800) => O.startSession(u.uid, { subject: 'الرياضيات', mode: 'timer', focus: 'deep', planSec });

const dp = await user('عميق'); await admin(`profiles/${dp.uid}`, { stars: 1000 }); await as(dp);
await ok('deep start', () => deep(dp)); await ago(dp.uid, 600);
await no('cut claimed as a plain session', () => forge(dp, { t: 'session', cut: true }));
await no('cut keeps the deep bonus', () => forge(dp, { t: 'cut', cut: true, sdStars: E.starsFor(600, 'deep'), pen: 150, cancels: 1 }));
await no('cut without the 150', () => forge(dp, { t: 'cut', cut: true, cancels: 1 }));
await no('cut not counted as a cancel', () => forge(dp, { t: 'cut', cut: true, pen: 150 }));
await no('old client deep cancel cuts hours', async () => { const p = await P(dp.uid); await forgeCancel(dp, { d: -100, patch: { seasonSec: Math.max(0, p.seasonSec - 7200) } }); });
const d0 = await P(dp.uid);
const rc = await ok('deep cancel keeps the minutes', () => O.cancelSession(dp.uid));
const d1 = await P(dp.uid);
eq('cut result', [rc?.cut, rc?.pen, rc?.stars], [true, 150, 2]);
eq('cut balance', d1.stars, d0.stars + rc.stars + rc.bonus - 150);
eq('cut hours kept', [d1.totalSec - d0.totalSec, d1.seasonSec - d0.seasonSec, d1.daySec - d0.daySec], [rc.sec, rc.sec, rc.sec]);
eq('cut counts', [d1.sessions - d0.sessions, d1.cancels - d0.cancels], [1, 1]);
eq('cut session doc', (await getDoc(O.R.sub(dp.uid, 'sessions', d1.lastOp.ref))).data()?.cut, true);
eq('cut ledger', (await getDoc(O.R.sub(dp.uid, 'ledger', d1.lastOp.id))).data()?.t, 'cut');
eq('cut day doc', (await getDoc(doc(db, 'days', `${dp.uid}_${O.today()}`))).data()?.sessions, 1);

// لا دين: الرصيد أقل من 150
await admin(`profiles/${dp.uid}`, { stars: 140 }); await ok('deep start low', () => deep(dp, 3600)); await ago(dp.uid, 3000);
await no('deep cancel in debt (app)', () => O.cancelSession(dp.uid));
await no('deep cancel in debt (forged cut)', () => forge(dp, { t: 'cut', cut: true, pen: 150, cancels: 1 }));
await no('deep cancel in debt (forged cancel)', () => forgeCancel(dp, { d: -140 }));
await no('deep cancel early rate after a minute', () => forgeCancel(dp, { d: 0 }));
eq('balance untouched', (await P(dp.uid)).stars, 140);
await admin(`profiles/${dp.uid}`, { stars: 300 }); await ok('honest cut written by hand', () => forge(dp, { t: 'cut', cut: true, pen: 150, cancels: 1 }));
eq('honest cut balance', (await P(dp.uid)).stars, 300 + 10 - 150);

// نسخ قديمة: +40% في التركيز العميق مقبولة لأنها أقل، و«تركيز خفيف» الجاري يُلغى بغرامته
await ok('deep start full', () => deep(dp, 3600)); await ago(dp.uid, 3650);
await no('deep finish with +60%', () => forge(dp, { sdStars: 19 }));
await ok('older app deep finish at +40%', () => forge(dp, { sdStars: 16 }));
await ok('deep start full 2', () => deep(dp, 3600)); await ago(dp.uid, 3650);
await ok('deep finish at +50%', async () => eq('deep stars', (await O.finishSession(dp.uid)).stars, 18));
await ok('normal start', () => O.startSession(dp.uid, { subject: 'الفيزياء', mode: 'timer', focus: 'normal', planSec: 3600 })); await ago(dp.uid, 600);
const n0 = await P(dp.uid); await ok('normal cancel', async () => eq('normal pen', (await O.cancelSession(dp.uid)).pen, 2)); const n1 = await P(dp.uid);
eq('normal cancel keeps hours', [n1.seasonSec, n1.totalSec], [n0.seasonSec, n0.totalSec]);
await ok('older app light start', () => O.startSession(dp.uid, { subject: 'الفيزياء', mode: 'timer', focus: 'light', planSec: 3600 })); await ago(dp.uid, 600);
await ok('light cancel', async () => eq('light pen', (await O.cancelSession(dp.uid)).pen, 50));
await ok('normal start 2', () => O.startSession(dp.uid, { subject: 'الفيزياء', mode: 'timer', focus: 'normal', planSec: 3600 })); await ago(dp.uid, 600);
await no('cut on a normal session', () => forge(dp, { t: 'cut', cut: true, pen: 150, cancels: 1 }));
await ok('honest normal cancel written by hand', () => forgeCancel(dp, { d: -2 }));

// التعويض: ثلاث فئات، قسم مطابق، مرة في اليوم، مع نجومه
eq('oath three', E.oathOf('three'), 'اقسم بالله انني درست ثلاث ساعات لكنني لم احتسبها في التطبيق');
eq('oath two', E.oathOf('two'), 'اقسم بالله انني درست ساعتين لكنني لم احتسبها في التطبيق');
eq('oath diff', (({ k, got, need }) => [k, got, need])(E.oathDiff('أقسم بالله', E.oathOf('hour'))), [0, 'أ', 'ا']);
eq('oath spaces', E.oathDiff('  اقسم   بالله انني درست ساعة لكنني لم احتسبها في التطبيق ', E.oathOf('hour')).ok, true);
const cp = await user('معوض'); await as(cp);
await no('comp wrong oath (app)', () => O.compensate(cp.uid, 'hour', 'اقسم بالله'));
await no('comp wrong oath (forged)', () => forgeComp(cp, { type: 'hour', oath: 'أقسم بالله انني درست ساعة لكنني لم احتسبها في التطبيق', d: 12, sec: 3600 }));
await no('comp old type', () => forgeComp(cp, { type: 'school', oath: 'اقسم بالله انني درست ساعتين لكنني لم احتسبها في التطبيق', d: 24, sec: 7200 }));
await no('comp extra stars', () => forgeComp(cp, { type: 'hour', oath: E.oathOf('hour'), d: 30, sec: 3600 }));
await no('comp more hours', () => forgeComp(cp, { type: 'hour', oath: E.oathOf('hour'), d: 12, sec: 7200 }));
await no('comp without oath (older app)', async () => { const p = await P(cp.uid), b = writeBatch(db), id = O.randCode(20); b.set(O.R.sub(cp.uid, 'comps', String(O.today())), { type: 'hour', n: 1, at: serverTimestamp() }); b.update(O.R.profile(cp.uid), { ...timeOf(p, 3600, await seasonNow(), O.today()), lastOp: { id, t: 'comp', ref: 'hour', d: 0, sec: 3600, at: serverTimestamp() } }); await dayDoc(b, cp.uid, 3600, 0); await b.commit(); });
const c0 = await P(cp.uid);
await ok('comp three hours', async () => eq('comp result', await O.compensate(cp.uid, 'three', E.oathOf('three')), { sec: 10800, stars: 36 }));
const c1 = await P(cp.uid); eq('comp adds', [c1.stars - c0.stars, c1.totalSec - c0.totalSec, c1.seasonSec - c0.seasonSec], [36, 10800, 10800]);
eq('comp doc', (await getDoc(O.R.sub(cp.uid, 'comps', String(O.today())))).data()?.oath, E.oathOf('three'));
await no('comp twice (app)', () => O.compensate(cp.uid, 'hour', E.oathOf('hour')));
await no('comp twice (forged)', () => forgeComp(cp, { type: 'hour', oath: E.oathOf('hour'), d: 12, sec: 3600 }));
const cq = await user('معوض٢'); await as(cq); await ok('honest comp written by hand', () => forgeComp(cq, { type: 'two', oath: E.oathOf('two'), d: 24, sec: 7200 }));

// المؤقت المفتوح بـ100 نجمة
const op = await user('مفتوح'); await admin(`profiles/${op.uid}`, { stars: 400 }); await as(op);
const buyAt = async price => { const p = await P(op.uid), b = writeBatch(db), id = O.randCode(20); b.set(O.R.sub(op.uid, 'inventory', 'open_timer'), { price, at: serverTimestamp() }); b.update(O.R.profile(op.uid), { stars: p.stars - price, lastOp: { id, t: 'buy', ref: 'open_timer', d: -price, sec: 0, at: serverTimestamp() } }); b.set(O.R.sub(op.uid, 'ledger', id), { t: 'buy', ref: 'open_timer', d: -price, after: p.stars - price, at: serverTimestamp() }); await b.commit(); };
await no('open timer at the old price', () => buyAt(300));
await no('open timer cheaper', () => buyAt(50));
await admin(`profiles/${op.uid}`, { stars: 150 });
await ok('open timer for 100', async () => eq('open price', await O.buy(op.uid, 'open_timer'), -100));
eq('open balance', (await P(op.uid)).stars, 50);

// اعتماد دفتر اليوم: مرة في اليوم، وثلاث مهام على الأقل
const pg = n => setDoc(O.R.sub(op.uid, 'pages', String(O.today())), { n, at: serverTimestamp() });
await no('approve with two tasks', () => pg(2));
await no('approve another day', () => setDoc(O.R.sub(op.uid, 'pages', String(O.today() + 1)), { n: 3, at: serverTimestamp() }));
await no('approve extra field', () => setDoc(O.R.sub(op.uid, 'pages', String(O.today())), { n: 3, at: serverTimestamp(), stars: 10 }));
await ok('approve the notebook', () => pg(3));
await no('approve twice', () => pg(5));

// ---- المرحلة 3: الملاحظات في مجلدات، ومفضلة يوتيوب مدار ----
const note = (d, id = 'n1') => setDoc(O.R.sub(op.uid, 'notes', id), { title: 'قانون', body: 'V=IR', subject: '', video: '', at: serverTimestamp(), ...d });
await ok('note without folder (older app)', () => note({}));
await ok('note in a folder', () => note({ folder: 'k3x9ab12' }));
await ok('note leaves the folder', () => note({ folder: '' }));
await no('folder with odd characters', () => note({ folder: '../x' }));
await no('folder too long', () => note({ folder: 'a'.repeat(13) }));
await no('folder not a string', () => note({ folder: 7 }));
await no('note with a stranger field', () => note({ stars: 9 }));
await ok('folder removal updates only folder and time', () => updateDoc(O.R.sub(op.uid, 'notes', 'n1'), { folder: '', at: serverTimestamp() }));
await no('folder removal without the time', () => updateDoc(O.R.sub(op.uid, 'notes', 'n1'), { folder: 'abc' }));
const V11 = 'dQw4w9WgXcQ', fav = (id, d) => setDoc(O.R.sub(op.uid, 'favs', id), { yt: id, list: '', title: 'محاضرة', teacher: 'مدرس', ch: 'UC' + 'x'.repeat(22), dur: 600, at: serverTimestamp(), ...d });
await ok('favourite a video', () => fav(V11));
await no('favourite twice is not an edit', () => fav(V11, { title: 'تغيير' }));
await ok('unfavourite', () => deleteDoc(O.R.sub(op.uid, 'favs', V11)));
await ok('favourite a playlist', () => fav('PL' + '9'.repeat(16), { yt: '', list: 'PL' + '9'.repeat(16) }));
await no('favourite id does not match', () => fav('abcdefghijk', { yt: V11 }));
await no('favourite with extra field', () => fav(V11, { stars: 5 }));
await no('favourite without a title', () => fav(V11, { title: '' }));
await ok('read own favourites', () => getDocs(collection(db, 'users', op.uid, 'favs')));
await as(s); await no('read another student favourites', () => getDocs(collection(db, 'users', op.uid, 'favs')));
await no('write another student favourites', () => setDoc(doc(db, 'users', op.uid, 'favs', V11), { yt: V11, list: '', title: 'x', teacher: '', ch: '', dur: 0, at: serverTimestamp() }));

// ---- المرحلة 4: الإنجازات الجديدة. تطبيق معدَّل يكتب الاستلام بنفسه ----
const forgeAch = async (u, id, d) => {
  const p = await P(u.uid), oid = O.randCode(20), b = writeBatch(db);
  b.set(O.R.sub(u.uid, 'ach', id), { at: serverTimestamp() });
  b.update(O.R.profile(u.uid), { stars: p.stars + d, lastOp: { id: oid, t: 'ach', ref: id, d, sec: 0, at: serverTimestamp() } });
  if (d) b.set(O.R.sub(u.uid, 'ledger', oid), { t: 'ach', ref: id, d, after: p.stars + d, at: serverTimestamp() });
  await b.commit();
};
const ac = await user('أوسمة'); await as(ac);
await no('old achievement (first_session) is gone', () => forgeAch(ac, 'first_session', 5));
await no('old achievement from the app', () => O.claimAch(ac.uid, 'first_session'));
await no('hours not reached', () => forgeAch(ac, 'o_h5', 10));
await admin(`profiles/${ac.uid}`, { totalSec: 18000, bestStreak: 7, sessions: 5, exams: 3 });
const ac0 = (await P(ac.uid)).stars;
await no('more stars than the badge', () => forgeAch(ac, 'o_h5', 11));
await ok('five hours badge', () => forgeAch(ac, 'o_h5', 10));
await no('same badge twice', () => forgeAch(ac, 'o_h5', 10));
await no('next hours badge too early', () => forgeAch(ac, 'o_h25', 25));
await ok('streak badge from the app', async () => eq('streak stars', await O.claimAch(ac.uid, 'o_s7'), 20));
await ok('sessions badge', () => O.claimAch(ac.uid, 'o_n5'));
await ok('exams badge', () => O.claimAch(ac.uid, 'o_e3'));
eq('badge stars', (await P(ac.uid)).stars - ac0, 10 + 20 + 8 + 10);
for (const [k, a] of Object.entries(E.ACH)) if (!(a.n > 0 && a.s > 0 && E.TIERS[a.t])) { fail++; console.log('BAD ACH', k); }

// ---- المرحلة 4: المتجر (أدوات الدراسة والقسيمة الذهبية) ----
const forgeBuy = async (u, id, price) => {
  const p = await P(u.uid), oid = O.randCode(20), b = writeBatch(db);
  b.set(O.R.sub(u.uid, 'inventory', id), { price, at: serverTimestamp() });
  b.update(O.R.profile(u.uid), { stars: p.stars - price, lastOp: { id: oid, t: 'buy', ref: id, d: -price, sec: 0, at: serverTimestamp() } });
  b.set(O.R.sub(u.uid, 'ledger', oid), { t: 'buy', ref: id, d: -price, after: p.stars - price, at: serverTimestamp() });
  await b.commit();
};
const sh = await user('متسوق'); await admin(`profiles/${sh.uid}`, { stars: 1000 }); await as(sh);
await no('voucher cheaper than 200', () => forgeBuy(sh, 'gold_post', 150));
await no('unknown item', () => forgeBuy(sh, 'gold_post2', 200));
await ok('golden voucher for 200', () => O.buy(sh.uid, 'gold_post'));
eq('voucher cost', (await P(sh.uid)).stars, 800);
await no('second voucher while one is unused', () => forgeBuy(sh, 'gold_post', 200));
await no('second voucher from the app', () => O.buy(sh.uid, 'gold_post'));
await ok('rain sound', () => O.buy(sh.uid, 'snd_rain'));
await ok('study tags', () => O.buy(sh.uid, 'bp_tags'));
await no('papers pack underpaid', () => forgeBuy(sh, 'bp_paper', 10));
eq('shop stars', (await P(sh.uid)).stars, 800 - 120 - 120);
for (const i of E.SHOP) if (!(i.price > 0 && (E.CATS[i.cat] || i.cat === 'farm'))) { fail++; console.log('BAD ITEM', i.id); }
{ // أسعار القواعد تطابق المتجر في التطبيق، عنصراً عنصراً
  const { readFileSync } = await import('node:fs');
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const body = rules.slice(rules.indexOf('function basePrice()'), rules.indexOf('function catalogDoc'));
  const table = Object.fromEntries([...body.matchAll(/'([a-z0-9_]+)':\s*(\d+)/g)].map(m => [m[1], +m[2]]));
  eq('rules price table', table, Object.fromEntries(E.SHOP.map(i => [i.id, i.price])));
}

// ---- المرحلة 5: المواجهات (فرد، مجموعة، مؤسسة) والمواسم الرسمية ----
{
  const CP = await import(J + '/compete.js'), d = O.today(), now = Date.now(), TS = m => Timestamp.fromMillis(m), H1 = 3600_000;
  const day = (u, n, sec) => admin(`days/${u}_${n}`, { uid: u, dayNum: n, sec, sessions: 1, at: new Date() });
  const load = async id => ({ id, ...(await getDoc(CP.CREF(id))).data() });
  const logged = async (target, fn) => { const b = writeBatch(db), l = doc(collection(db, 'adminLog')); b.set(l, { by: auth.currentUser.uid, byName: 'فريق', act: 'اختبار', target, detail: '', at: serverTimestamp() }); await fn(b, l.id); await b.commit(); };
  const fa = await user('فرد أ'), fbu = await user('فرد ب'), fc = await user('غريب', { grade: 'الثالث المتوسط' });
  for (const u of [fa, fbu, fc]) await admin(`profiles/${u.uid}`, { stars: 1000 });
  const pid = O.pairId(fa.uid, fbu.uid);
  await admin(`friendships/${pid}`, { users: [fa.uid, fbu.uid].sort(), by: fa.uid, names: { [fa.uid]: 'فرد أ', [fbu.uid]: 'فرد ب' }, status: 'accepted', at: new Date() });

  // فرد ضد فرد
  await as(fa);
  const raw = (o = {}) => ({ type: 'solo', from: fa.uid, to: fbu.uid, a: { id: fa.uid, name: 'فرد أ', members: [fa.uid] }, b: { id: fbu.uid, name: 'فرد ب', members: [] }, users: [fa.uid, fbu.uid], days: 3, crit: 'total', status: 'pending', startDay: 0, endDay: 0, winner: '', paid: false, reason: '', at: serverTimestamp(), ...o });
  await no('solo to a non-friend', () => CP.createContest(fa.uid, { type: 'solo', target: fc.uid, days: 1 }));
  await no('solo forged to a non-friend', () => setDoc(doc(collection(db, 'contests')), raw({ to: fc.uid, b: { id: fc.uid, name: 'غريب', members: [] }, users: [fa.uid, fc.uid] })));
  await no('solo duration off the list', () => setDoc(doc(collection(db, 'contests')), raw({ days: 2 })));
  await no('solo forged already active', () => setDoc(doc(collection(db, 'contests')), raw({ status: 'active', startDay: d, endDay: d + 2 })));
  await no('solo forged with avg', () => setDoc(doc(collection(db, 'contests')), raw({ crit: 'avg' })));
  await no('solo forged name', () => setDoc(doc(collection(db, 'contests')), raw({ a: { id: fa.uid, name: 'بطل', members: [fa.uid] } })));
  const c1 = await ok('solo create', () => CP.createContest(fa.uid, { type: 'solo', target: fbu.uid, days: 3 }));
  await no('solo duplicate pending', () => CP.createContest(fa.uid, { type: 'solo', target: fbu.uid, days: 1 }));
  const c1x = await load(c1);
  await no('sender accepts own', () => CP.acceptContest(fa.uid, c1x));
  await as(fc); await no('stranger reads contest', () => getDoc(CP.CREF(c1)));
  await as(fbu);
  await no('accept starting today', () => updateDoc(CP.CREF(c1), { status: 'active', startDay: d, endDay: d + 2, b: { ...c1x.b, members: [fbu.uid] }, users: [fa.uid, fbu.uid, fa.uid, fbu.uid] }));
  await no('accept with extra members', () => updateDoc(CP.CREF(c1), { status: 'active', startDay: d + 1, endDay: d + 3, b: { ...c1x.b, members: [fbu.uid, fc.uid] }, users: [fa.uid, fbu.uid, fa.uid, fbu.uid, fc.uid] }));
  await ok('solo accept', () => CP.acceptContest(fbu.uid, c1x));
  eq('solo window', [(await load(c1)).startDay, (await load(c1)).endDay], [d + 1, d + 3]);
  await no('settle before the end', () => updateDoc(CP.CREF(c1), { status: 'done', winner: fa.uid }));
  // نهاية المواجهة: أيام ماضية موثقة
  await admin(`contests/${c1}`, { startDay: d - 3, endDay: d - 1 });
  await day(fa.uid, d - 3, 3600); await day(fa.uid, d - 2, 1200); await day(fbu.uid, d - 2, 4000); await day(fbu.uid, d - 5, 9000); await day(fbu.uid, d, 9000);
  await as(fa);
  await no('tally inflated', () => setDoc(doc(db, 'contests', c1, 'tally', fa.uid), { sec: 99999, days: { [d - 3]: 99999 }, at: serverTimestamp() }));
  await no('tally hides a day', () => setDoc(doc(db, 'contests', c1, 'tally', fbu.uid), { sec: 0, days: {}, at: serverTimestamp() }));
  await no('tally adds a day outside', () => setDoc(doc(db, 'contests', c1, 'tally', fbu.uid), { sec: 4000, days: { [d - 2]: 4000, [d - 5]: 0 }, at: serverTimestamp() }));
  await no('tally counts a day outside', () => setDoc(doc(db, 'contests', c1, 'tally', fbu.uid), { sec: 13000, days: { [d - 2]: 4000, [d - 5]: 9000 }, at: serverTimestamp() }));
  await no('settle without tallies', () => updateDoc(CP.CREF(c1), { status: 'done', winner: fa.uid }));
  const r1 = await ok('solo settle', async () => CP.settleSolo(await load(c1)));
  eq('solo winner by hours', [r1?.winner, r1?.ta, r1?.tb], [fa.uid, 4800, 4000]);
  await no('tally rewritten', () => setDoc(doc(db, 'contests', c1, 'tally', fa.uid), { sec: 4800, days: { [d - 3]: 3600, [d - 2]: 1200 }, at: serverTimestamp() }));
  await no('winner changed after', () => updateDoc(CP.CREF(c1), { winner: fbu.uid }));
  await as(fbu); await no('loser claims', () => O.claimContest(fbu.uid, c1));
  await as(fa); const st0 = (await P(fa.uid)).stars;
  await ok('winner claims', () => O.claimContest(fa.uid, c1));
  eq('solo prize 15', (await P(fa.uid)).stars - st0, 15);
  await no('claim twice', () => O.claimContest(fa.uid, c1));
  await no('forged second prize', async () => { const p = await P(fa.uid), id = O.randCode(20), b = writeBatch(db); b.update(O.R.profile(fa.uid), { stars: p.stars + 15, lastOp: { id, t: 'contest', ref: c1, d: 15, sec: 0, at: serverTimestamp() } }); b.set(O.R.sub(fa.uid, 'ledger', id), { t: 'contest', ref: c1, d: 15, after: p.stars + 15, at: serverTimestamp() }); await b.commit(); });
  // تعادل: لا فائز ولا جائزة
  const c2 = await ok('solo create 2', () => CP.createContest(fa.uid, { type: 'solo', target: fbu.uid, days: 1 }));
  await as(fbu); await ok('solo accept 2', async () => CP.acceptContest(fbu.uid, await load(c2)));
  await admin(`contests/${c2}`, { startDay: d - 6, endDay: d - 6 });
  await ok('settle a draw', async () => eq('draw', (await CP.settleSolo(await load(c2)))?.winner, ''));
  await no('draw prize', () => O.claimContest(fbu.uid, c2));
  // الرفض والسحب
  await as(fa); const c3 = await ok('solo create 3', () => CP.createContest(fa.uid, { type: 'solo', target: fbu.uid, days: 7 }));
  await as(fbu); await no('receiver withdraws', () => CP.withdrawContest(c3)); await ok('decline', () => CP.declineContest(c3));
  await as(fa); await no('accept after decline', async () => updateDoc(CP.CREF(c3), { status: 'active' }));

  // مجموعة ضد مجموعة: القوائم من المجموعة نفسها، والمتوسط معيار معلن
  const gA = await ok('group A', () => O.createGroup(fa.uid, { name: 'فريق الفجر', desc: '', subject: '', grade: '', pub: true }));
  await as(fbu); const gB = await ok('group B', () => O.createGroup(fbu.uid, { name: 'فريق النجوم', desc: '', subject: '', grade: '', pub: true }));
  await as(fc); await ok('stranger joins A', () => O.groupMembers(gA, m => [...m, fc.uid]));
  await as(fa);
  await no('group forged roster', async () => { const g = (await getDoc(doc(db, 'groups', gA))).data(); await setDoc(doc(collection(db, 'contests')), { ...raw({ type: 'group', to: fbu.uid, crit: 'avg', a: { id: gA, name: g.name, members: [...g.members, fbu.uid] }, b: { id: gB, name: 'فريق النجوم', members: [] } }) }); });
  await no('group by a non-leader', async () => { await as(fc); await CP.createContest(fc.uid, { type: 'group', mine: gA, target: gB, days: 3, crit: 'avg' }); });
  await as(fa);
  const g1 = await ok('group create', () => CP.createContest(fa.uid, { type: 'group', mine: gA, target: gB, days: 3, crit: 'avg' }));
  await as(fbu); await ok('group accept', async () => CP.acceptContest(fbu.uid, await load(g1)));
  const g1x = await load(g1);
  eq('group users frozen', [...g1x.users].sort(), [fa.uid, fbu.uid, fa.uid, fc.uid, fbu.uid].sort());
  await as(fc); await ok('member reads contest', () => getDoc(CP.CREF(g1)));
  await admin(`contests/${g1}`, { startDay: d - 3, endDay: d - 1 });
  await admin(`days/${fc.uid}_${d - 1}`, { uid: fc.uid, dayNum: d - 1, sec: 7200, sessions: 0, comp: 7200, at: new Date() }); // تعويض بالقسم فقط: لا يُحتسب
  const sc = await ok('group score', async () => CP.contestScore(await load(g1)));
  // فريق الفجر: 4800 على عضوين (متوسط 2400)، فريق النجوم: 4000 على عضو واحد (متوسط 4000)
  eq('group score sides', [sc?.a.n, sc?.a.total, sc?.b.n, sc?.b.total, sc?.lead], [2, 4800, 1, 4000, 'b']);
  await no('group has no star prize', () => O.claimContest(fbu.uid, g1));

  // مؤسسة ضد مؤسسة: ممثل كل مؤسسة، ولا يُحتسب غير المنتسب
  const ia = await user('ممثل أ'), ib = await user('ممثل ب'), st1 = await user('طالب مؤسسة');
  for (const u of [ia, ib, st1]) await admin(`profiles/${u.uid}`, { stars: 2000 });
  await as(ia); const sA = await ok('school A', () => O.createSchool(ia.uid, { name: 'إعدادية الرافدين', kind: 'إعدادية', gov: 'حكومية', province: 'بغداد' }));
  await as(ib); const sB = await ok('school B', () => O.createSchool(ib.uid, { name: 'كلية بابل', kind: 'كلية', gov: 'أهلية', province: 'بابل' }));
  await as(st1); await ok('student joins A', () => O.schoolOp(st1.uid, sA, 'join'));
  await as(ia);
  await no('inst forged kind', async () => setDoc(doc(collection(db, 'contests')), raw({ type: 'inst', from: ia.uid, to: ib.uid, users: [ia.uid, ib.uid], a: { id: sA, name: 'إعدادية الرافدين', kind: 'جامعة', province: 'بغداد', members: [ia.uid] }, b: { id: sB, name: 'كلية بابل', kind: 'كلية', province: 'بابل', members: [] } })));
  const i1 = await ok('inst create', () => CP.createContest(ia.uid, { type: 'inst', mine: sA, target: sB, days: 7, crit: 'total' }));
  eq('inst roster', [...(await load(i1)).a.members].sort(), [ia.uid, st1.uid].sort());
  await as(ib); await ok('inst accept', async () => CP.acceptContest(ib.uid, await load(i1)));
  // ممثل يضيف غريباً إلى قائمته: يُرفض أو لا يُحتسب
  await admin(`contests/${i1}`, { startDay: d - 3, endDay: d + 3, a: { id: sA, name: 'إعدادية الرافدين', kind: 'إعدادية', province: 'بغداد', members: [ia.uid, st1.uid, fbu.uid] } });
  await day(st1.uid, d - 1, 5400);
  const isc = await ok('inst score', async () => CP.contestScore(await load(i1)));
  eq('inst outsider not counted', [isc?.a.n, isc?.a.total, isc?.b.n], [2, 5400, 1]);

  // إدارة المواجهات: إلغاء موثّق، والمدد
  await as(fa); await no('student cancels', () => updateDoc(CP.CREF(i1), { status: 'cancelled', reason: 'لا', log: 'x'.repeat(20) }));
  await as(owner);
  await no('cancel without a log', () => updateDoc(CP.CREF(i1), { status: 'cancelled', reason: 'اعتراض موثق' }));
  await ok('cancel with a log', () => logged(i1, (b, lid) => b.update(CP.CREF(i1), { status: 'cancelled', reason: 'اعتراض موثق', log: lid })));
  await no('durations off the list', () => setDoc(doc(db, 'config', 'contests'), { days: [1, 4], types: ['solo'] }));
  await ok('durations', () => setDoc(doc(db, 'config', 'contests'), { days: [1, 2, 3], types: ['solo', 'group', 'inst'] }));
  await as(fa); await no('student sets durations', () => setDoc(doc(db, 'config', 'contests'), { days: [7], types: ['solo'] }));
  await ok('2 days allowed now', async () => { const id = await CP.createContest(fa.uid, { type: 'solo', target: fbu.uid, days: 2 }); await CP.withdrawContest(id); });
  await no('7 days stopped now', () => CP.createContest(fa.uid, { type: 'solo', target: fbu.uid, days: 7 }));

  // المواسم الرسمية
  const SD = (lid, o = {}) => ({ name: 'موسم أبطال السادس', desc: 'منافسة الفصل', ann: '## 🏆 الجوائز\n- الأول: هاتف', cover: '', grades: ['السادس الإعدادي'], branches: [], provinces: ['بغداد'], school: '', schoolName: '', kinds: ['solo', 'group', 'inst'], join: 'opt', imgs: [], regAt: TS(now - 2 * H1), startAt: TS(now - H1), endAt: TS(now + 30 * 24 * H1), status: 'draft', note: '', top: 50, by: owner.uid, at: serverTimestamp(), log: lid, ...o });
  const sref = doc(collection(db, 'seasons')), sid = sref.id, pref = u => CP.PREF(sid, u);
  await as(fa); await no('student creates a season', () => logged(sid, (b, lid) => b.set(sref, { ...SD(lid), by: fa.uid })));
  await as(owner);
  await no('season without a log', () => setDoc(sref, { ...SD(''), log: 'abcdefgh12' }));
  await ok('season draft', () => logged(sid, (b, lid) => b.set(sref, SD(lid))));
  await as(fa); await no('student reads a draft', () => getDoc(sref));
  await as(owner); await ok('season live', () => logged(sid, (b, lid) => b.set(sref, SD(lid, { status: 'live' }))));
  await no('pause without a reason', () => logged(sid, (b, lid) => b.set(sref, SD(lid, { status: 'paused' }))));
  await admin(`profiles/${fa.uid}`, { totalSec: 360000 }); // 100 ساعة قبل الموسم، كمثال المواصفات
  const before = (await P(fa.uid)).totalSec;
  await as(fc); await no('ineligible joins', async () => setDoc(pref(fc.uid), { uid: fc.uid, name: 'غريب', avatar: (await P(fc.uid)).avatar, grade: 'الثالث المتوسط', branch: '', province: 'بغداد', school: '', schoolName: '', base: (await P(fc.uid)).totalSec, sec: 0, at: serverTimestamp() }));
  await no('ineligible joins (app)', async () => CP.joinSeason(fc.uid, { id: sid, ...(await getDoc(sref)).data() }));
  await as(fa);
  const pa = await P(fa.uid), row = o => ({ uid: fa.uid, name: pa.name, avatar: pa.avatar, grade: pa.grade, branch: pa.branch, province: pa.province, school: pa.schoolId, schoolName: pa.schoolName, base: pa.totalSec, sec: 0, at: serverTimestamp(), ...o });
  await no('join with old hours', () => setDoc(pref(fa.uid), row({ base: 0, sec: pa.totalSec })));
  await no('join with a low base', () => setDoc(pref(fa.uid), row({ base: Math.max(0, pa.totalSec - 3600) })));
  await ok('join', async () => CP.joinSeason(fa.uid, { id: sid, ...(await getDoc(sref)).data() }));
  eq('hours before the season do not count', (await getDoc(pref(fa.uid))).data().sec, 0);
  await ok('study in the season', async () => { await O.startSession(fa.uid, { subject: 'الفيزياء', mode: 'timer', focus: 'normal', planSec: 3600 }); await ago(fa.uid, 1500); await O.finishSession(fa.uid); });
  const ct = Object.keys(E.COMP)[0];
  await ok('compensation in the season', () => O.compensate(fa.uid, ct, E.oathOf(ct)));
  eq('compensation recorded apart', [(await P(fa.uid)).compSec, (await getDoc(doc(db, 'days', `${fa.uid}_${O.today()}`))).data().comp], [E.COMP[ct].sec, E.COMP[ct].sec]);
  await ok('sync', () => CP.syncSeasons(fa.uid));
  const got = (await getDoc(pref(fa.uid))).data(), pz = await P(fa.uid);
  eq('season hours = focus study since joining, no compensation', got.sec, pz.totalSec - pz.compSec - before);
  await no('season hours with the compensation', () => updateDoc(pref(fa.uid), { sec: pz.totalSec - before, at: serverTimestamp() }));
  await no('forged season hours', () => updateDoc(pref(fa.uid), { sec: got.sec + 36000, at: serverTimestamp() }));
  await no('forged base', async () => updateDoc(pref(fa.uid), { base: 0, sec: (await P(fa.uid)).totalSec, at: serverTimestamp() }));
  const stand = await ok('standing', () => CP.myStanding(sid, fa.uid));
  eq('standing', [stand?.rank, stand?.total], [1, 1]);
  // موسم مجدول: ينضم قبل البداية ويبدأ العد عند البداية
  const s2 = doc(collection(db, 'seasons'));
  await as(owner); await ok('season 2 draft', () => logged(s2.id, (b, lid) => b.set(s2, SD(lid, { join: 'auto', regAt: TS(now - H1), startAt: TS(now + 5 * H1) }))));
  await ok('season 2 live', () => logged(s2.id, (b, lid) => b.set(s2, SD(lid, { status: 'live', join: 'auto', regAt: TS(now - H1), startAt: TS(now + 5 * H1) }))));
  await as(fbu); await ok('auto join before start', () => CP.syncSeasons(fbu.uid));
  eq('pending base', (await getDoc(CP.PREF(s2.id, fbu.uid))).data()?.base, -1);
  await no('start counting early', () => updateDoc(CP.PREF(s2.id, fbu.uid), { base: 0, sec: 0, at: serverTimestamp() }));
  await admin(`seasons/${s2.id}`, { startAt: new Date(now - 60_000) });
  await ok('sync at start', () => CP.syncSeasons(fbu.uid));
  eq('base set at start', (await getDoc(CP.PREF(s2.id, fbu.uid))).data()?.base, (await P(fbu.uid)).totalSec);
  // بعد النهاية لا تُضاف ساعات جديدة
  await admin(`seasons/${s2.id}`, { endAt: new Date(now - 30_000) });
  await ok('study after the end', async () => { await O.startSession(fbu.uid, { subject: 'الفيزياء', mode: 'timer', focus: 'normal', planSec: 3600 }); await ago(fbu.uid, 900); await O.finishSession(fbu.uid); });
  await no('late hours', async () => updateDoc(CP.PREF(s2.id, fbu.uid), { sec: (await P(fbu.uid)).totalSec - (await getDoc(CP.PREF(s2.id, fbu.uid))).data().base, at: serverTimestamp() }));
  // المجموعات يسجلها قائدها كما هي
  await as(fa); await ok('team register', async () => CP.registerTeam(fa.uid, { id: sid }, gA));
  await no('team padded', () => setDoc(doc(db, 'seasons', sid, 'teams', gA), { gid: gA, name: 'فريق الفجر', lead: fa.uid, members: [fa.uid, fc.uid, fbu.uid], at: serverTimestamp() }));
  await as(fc); await no('member registers the team', async () => CP.registerTeam(fc.uid, { id: sid }, gA));
  const gb = await ok('group board', () => CP.groupBoard(sid)); eq('group board', gb?.map(t => [t.gid, t.n]), [[gA, 1]]);
  // النتائج والجوائز
  await as(owner);
  const rows = [{ id: fa.uid, name: pa.name, sec: got.sec, rank: 1 }];
  await no('results while live', () => logged(sid, (b, lid) => b.set(doc(db, 'seasons', sid, 'results', 'solo'), { rows, n: 1, by: owner.uid, at: serverTimestamp(), log: lid })));
  await ok('to review', () => logged(sid, (b, lid) => b.set(sref, SD(lid, { status: 'review' }))));
  await no('prize before final', () => logged(sid, (b, lid) => b.set(doc(db, 'seasons', sid, 'prizes', 'p1'), { kind: 'solo', target: fa.uid, uid: fa.uid, name: pa.name, rank: 1, prize: 'هاتف', status: 'contact', deliveredAt: null, confirmed: false, confirmedAt: null, notes: '', stars: 0, starsPaid: false, by: owner.uid, at: serverTimestamp(), log: lid })));
  await ok('results in review', () => logged(sid, (b, lid) => b.set(doc(db, 'seasons', sid, 'results', 'solo'), { rows, n: 1, by: owner.uid, at: serverTimestamp(), log: lid })));
  await ok('final', () => logged(sid, (b, lid) => b.set(sref, SD(lid, { status: 'final' }))));
  await no('results after final', () => logged(sid, (b, lid) => b.set(doc(db, 'seasons', sid, 'results', 'solo'), { rows: [], n: 0, by: owner.uid, at: serverTimestamp(), log: lid })));
  const prize = o => ({ kind: 'solo', target: fa.uid, uid: fa.uid, name: pa.name, rank: 1, prize: 'هاتف و100 نجمة', status: 'contact', deliveredAt: null, confirmed: false, confirmedAt: null, notes: '', stars: 100, starsPaid: false, by: owner.uid, at: serverTimestamp(), ...o });
  const prf = doc(db, 'seasons', sid, 'prizes', 'p1');
  await ok('prize record', () => logged(sid, (b, lid) => b.set(prf, prize({ log: lid }))));
  await no('prize marked paid without stars', () => logged(sid, (b, lid) => b.set(prf, prize({ starsPaid: true, log: lid }))));
  const pay = () => logged(sid, async (b, lid) => { const p = await P(fa.uid); b.set(prf, prize({ starsPaid: true, log: lid })); b.update(O.R.profile(fa.uid), { stars: p.stars + 100 }); b.set(doc(O.R.subs(fa.uid, 'ledger')), { t: 'admin', ref: 'جائزة موسم', d: 100, after: p.stars + 100, at: serverTimestamp() }); });
  const sp0 = (await P(fa.uid)).stars;
  await ok('pay prize stars once', pay);
  eq('prize stars', (await P(fa.uid)).stars - sp0, 100);
  await no('pay prize stars twice', () => logged(sid, async (b, lid) => { const p = await P(fa.uid); b.set(prf, prize({ starsPaid: true, status: 'pending', log: lid })); b.update(O.R.profile(fa.uid), { stars: p.stars + 100 }); b.set(doc(O.R.subs(fa.uid, 'ledger')), { t: 'admin', ref: 'جائزة موسم', d: 100, after: p.stars + 100, at: serverTimestamp() }); }));
  await no('unpay the record', () => logged(sid, (b, lid) => b.set(prf, prize({ starsPaid: false, log: lid }))));
  await ok('delivered', () => logged(sid, (b, lid) => b.set(prf, prize({ starsPaid: true, status: 'done', deliveredAt: Timestamp.now(), log: lid }))));
  await as(fbu); await no('other reads the prize', () => getDoc(prf));
  await as(fa);
  const mp = await ok('my prizes', () => CP.myPrizes(sid, fa.uid)); eq('my prizes', mp?.length, 1);
  await ok('winner confirms', () => CP.confirmPrize(prf));
  await no('winner edits the prize', () => updateDoc(prf, { prize: 'سيارة' }));
  // دور «المواسم» يفوّضه المالك صراحةً، والمطور لا يملكه
  const sm = await user('مشرف المواسم'), dv = await user('مطور');
  await as(owner); await ok('grant seasons role', () => setDoc(doc(db, 'admins', sm.uid), { role: 'seasons', name: 'مشرف المواسم', at: serverTimestamp() }));
  await ok('grant dev role', () => setDoc(doc(db, 'admins', dv.uid), { role: 'dev', name: 'مطور', at: serverTimestamp() }));
  const s3 = doc(collection(db, 'seasons'));
  await as(dv); await no('dev creates a season', () => logged(s3.id, (b, lid) => b.set(s3, { ...SD(lid), by: dv.uid })));
  await as(sm); await ok('seasons role creates a season', () => logged(s3.id, (b, lid) => b.set(s3, { ...SD(lid), by: sm.uid })));
}

// ---- المرحلة 7: الدخول برمز البوت، وحجب التطبيقات في التركيز العميق، وقناة التليجرام ----
{
  // الحساب غير المرتبط بتيليغرام لا يكمل، والمرتبط يُطلب منه ملفه
  const old = await A.createUserWithEmailAndPassword(auth, `old${Date.now()}@t.co`, 'secret12');
  eq('unlinked is cut off', await O.ensureAccount(old.user.uid), 'cut');
  await no('cut account cannot write telegram itself', () => setDoc(O.R.user(old.user.uid), { settings: {}, fcmTokens: [], seen: serverTimestamp(), telegram: { id: 1 } }));
  const nu = await A.createUserWithEmailAndPassword(auth, `nu${Date.now()}@t.co`, 'secret12');
  await admin(`users/${nu.user.uid}`, { settings: {}, fcmTokens: [], seen: new Date(), telegram: { id: 9, username: '', name: 'x', at: new Date() } }, false);
  eq('linked asks for the profile', await O.ensureAccount(nu.user.uid), false);
  await no('student writes telegram.left', () => updateDoc(O.R.user(nu.user.uid), { 'telegram.left': false }));

  // إخراج تطبيق من الحجب: 50 نجمة، مرة لكل تطبيق، تطبيقان على الأكثر، دون دين
  const b = await user('حاجب'); await admin(`profiles/${b.uid}`, { stars: 120 });
  await as(b);
  await ok('unblock tiktok', () => O.unblockApp(b.uid, 'tiktok'));
  eq('paid 50, tiktok out', [(await P(b.uid)).stars, (await P(b.uid)).freeApps], [70, ['tiktok']]);
  await no('same app twice', () => O.unblockApp(b.uid, 'tiktok'));
  await no('unknown app', () => O.unblockApp(b.uid, 'youtube'));
  await ok('unblock instagram', () => O.unblockApp(b.uid, 'instagram'));
  eq('two out', [(await P(b.uid)).stars, (await P(b.uid)).freeApps], [20, ['tiktok', 'instagram']]);
  await admin(`profiles/${b.uid}`, { stars: 500 });
  await no('third app', () => O.unblockApp(b.uid, 'snapchat'));
  const c = await user('حاجب ثان'); await admin(`profiles/${c.uid}`, { stars: 49 });
  const forge = (d, ref, free) => P(c.uid).then(pr => updateDoc(O.R.profile(c.uid), { freeApps: free, stars: pr.stars + d, lastOp: { id: 'f' + Math.random().toString(36).slice(2, 12), t: 'unblock', ref, d, sec: 0, at: serverTimestamp() } }));
  await as(c); await no('no debt', () => O.unblockApp(c.uid, 'facebook'));
  await no('forged: no debt at server', () => forge(-50, 'facebook', ['facebook']));
  await admin(`profiles/${c.uid}`, { stars: 300 });
  await no('forged: cheaper', () => forge(-10, 'facebook', ['facebook']));
  await no('forged: free list does not match', () => forge(-50, 'facebook', ['facebook', 'tiktok']));
  await no('forged: three at once', () => forge(-50, 'facebook', ['snapchat', 'tiktok', 'facebook']));
  await no('forged: app not in the list', () => forge(-50, 'youtube', ['youtube']));
  await no('forged: freeApps without an op', () => updateDoc(O.R.profile(c.uid), { freeApps: ['messenger'] }));
  await ok('real unblock after forging fails', () => O.unblockApp(c.uid, 'messenger'));
  // قائمة التطبيقات المضافة: 30 على الأكثر
  await ok('30 extra apps', () => updateDoc(O.R.user(c.uid), { settings: { blockExtra: Array.from({ length: 30 }, (_, i) => `com.app${i}`) } }));
  await no('31 extra apps', () => updateDoc(O.R.user(c.uid), { settings: { blockExtra: Array.from({ length: 31 }, (_, i) => `com.app${i}`) } }));

  // «انضممت، تحقق»: طلب باسمه فقط ووقت الخادم، والبوت يقرؤه
  await ok('sub check', () => setDoc(doc(db, 'subChecks', c.uid), { at: serverTimestamp() }));
  await ok('sub check again', () => setDoc(doc(db, 'subChecks', c.uid), { at: serverTimestamp() }));
  await no('sub check for another', () => setDoc(doc(db, 'subChecks', b.uid), { at: serverTimestamp() }));
  await no('sub check with extra', () => setDoc(doc(db, 'subChecks', c.uid), { at: serverTimestamp(), ok: true }));
  await no('sub check with a client time', () => setDoc(doc(db, 'subChecks', c.uid), { at: Timestamp.fromMillis(Date.now() - 60000) }));
  // منشورات القناة: يقرؤها المسجّلون ولا يكتبها إلا البوت
  await admin('channel/120', { id: 120, chat: 'Manhajak_Darasy', text: 'منشور', kind: 'text', at: new Date(), edited: false }, false);
  await ok('read channel posts', () => getDocs(query(collection(db, 'channel'))));
  await no('student writes a channel post', () => setDoc(doc(db, 'channel', '121'), { id: 121, chat: 'x', text: 'y', kind: 'text', at: serverTimestamp(), edited: false }));
}

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
