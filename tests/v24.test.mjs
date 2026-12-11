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

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
