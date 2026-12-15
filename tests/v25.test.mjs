// يشغّل ops.js الحقيقي على محاكي Firestore بقواعد الحماية الفعلية، ثم يجرب محاولات غش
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


// 2.5: نهاية اليوم 11:59 ليلاً، وحد 15 ساعة في اليوم للمنافسة، وساعة دراسة لكل مهمة، والوقت الصافي للجلسة
eq('day shift', E.DAY_SHIFT_MS, 10_800_000);
const bg = (h, m) => Date.UTC(2026, 11, 12, h - 3, m); // بتوقيت بغداد
eq('23:30 same day', E.dayNumOf(bg(23, 30)), E.dayNumOf(bg(12, 0))); eq('23:59 same day', E.dayNumOf(bg(23, 59)), E.dayNumOf(bg(12, 0))); eq('00:00 next day', E.dayNumOf(bg(24, 0)), E.dayNumOf(bg(12, 0)) + 1);
eq('net 2h 50/10', E.netOf(7200, 50, 10), 6000); eq('net 1h 25/5', E.netOf(3600, 25, 5), 3000); eq('net no breaks', E.netOf(3600, 0, 0), 3600); eq('net 3h 50/10', E.netOf(10800, 50, 10), 9000);
eq('rankAdd under', E.rankAdd(0, 3600), 3600); eq('rankAdd cross', E.rankAdd(50400, 7200), 3600); eq('rankAdd over', E.rankAdd(54000, 600), 0);

const a = await user('a'); await ok('create', () => O.ensureAccount(a.uid, { name: 'سارة', grade: 'السادس الإعدادي', province: 'بغداد' }));
const start = o => O.startSession(a.uid, { subject: 'الرياضيات', mode: 'timer', focus: 'normal', planSec: 3600, ...o });
await ok('s1', () => start({})); await ago(a.uid, 3700); await ok('f1', () => O.finishSession(a.uid));
let p = await P(a.uid); eq('no over yet', p.overSec, undefined); eq('rank starts', E.rankOf(p), 3600);

// المهام: الثالثة تحتاج ثلاث ساعات دراسة اليوم
await no('tasks with one hour (forged)', async () => {
  const b = writeBatch(db), day = String(O.today()), id = 'forgedTasks' + Date.now();
  b.set(O.R.sub(a.uid, 'daily', day), { n: 3, at: serverTimestamp() });
  b.update(O.R.profile(a.uid), { stars: p.stars + 10, lastOp: { id, t: 'tasks', ref: day, d: 10, sec: 0, at: serverTimestamp() } });
  b.set(O.R.sub(a.uid, 'ledger', id), { t: 'tasks', ref: day, d: 10, after: p.stars + 10, at: serverTimestamp() });
  await b.commit();
});
try { await O.claimTasks(a.uid, 3); fail++; console.log('HOLE tasks client 1h'); } catch (e) { if (e instanceof O.OpError) pass++; else { fail++; console.log('ODD tasks', e.code, e.message); } }

// 14 ساعة اليوم ثم ساعتان: تدخل ساعة واحدة فقط إلى الترتيب، والمجموع يأخذ الساعتين
await admin(`profiles/${a.uid}`, { daySec: 50400, totalSec: 50400, weekSec: 50400, seasonSec: 50400 });
await ok('s2', () => start({ planSec: 7200 })); await ago(a.uid, 7300);
const st0 = (await P(a.uid)).stars; const r2 = await ok('f2', () => O.finishSession(a.uid)); p = await P(a.uid);
eq('total full', p.totalSec, 57600); eq('day full', p.daySec, 57600); eq('over', p.overSec, 3600); eq('rank capped', E.rankOf(p), 54000); eq('week capped', p.weekSec, 54000); eq('season capped', p.seasonSec, 54000);
eq('stars full', p.stars - st0, (r2?.stars || 0) + (r2?.bonus || 0)); eq('stars for 2h', r2?.stars, E.starsFor(7200, 'normal'));
await ok('s3', () => start({ planSec: 600 })); await ago(a.uid, 700); await ok('f3', () => O.finishSession(a.uid)); p = await P(a.uid); eq('rank stays', E.rankOf(p), 54000); eq('over grows', p.overSec, 4200); eq('total grows', p.totalSec, 58200);
await ok('tasks after 3h', () => O.claimTasks(a.uid, 3));
// 2.7: كل ثلاث مهام مكافأة. الثانية تحتاج ست مهام، ولا تُقفز k
try { await O.claimTasks(a.uid, 3); fail++; console.log('HOLE tasks second with 3'); } catch (e) { if (e instanceof O.OpError) pass++; else { fail++; console.log('ODD tasks2', e.code, e.message); } }
await no('tasks k jump (forged)', async () => {
  const b = writeBatch(db), day = String(O.today()), q = await P(a.uid), id = 'forgedK' + Date.now();
  b.set(O.R.sub(a.uid, 'daily', day), { n: 15, k: 5, at: serverTimestamp() });
  b.update(O.R.profile(a.uid), { stars: q.stars + 10, lastOp: { id, t: 'tasks', ref: day, d: 10, sec: 0, at: serverTimestamp() } });
  b.set(O.R.sub(a.uid, 'ledger', id), { t: 'tasks', ref: day, d: 10, after: q.stars + 10, at: serverTimestamp() });
  await b.commit();
});
await ok('tasks second reward with 6', () => O.claimTasks(a.uid, 6));

// تعويض بعد الحد: لا يدخل المنافسة، فلا يُطرح منها شيء
await ok('comp over cap', () => O.compensate(a.uid, 'hour', E.oathOf('hour'))); p = await P(a.uid); eq('comp no rank', E.rankOf(p), 54000); eq('comp no compSec', p.compSec || 0, 0);

// الوقت الصافي: ساعتان بنظام 50/10 تُحفظ 100 دقيقة، والمدة الكلية مع الاستراحات wallSec
const b2 = await user('b'); await ok('create b', () => O.ensureAccount(b2.uid, { name: 'بلال', grade: 'السادس الإعدادي', province: 'بغداد' }));
const startB = o => O.startSession(b2.uid, { subject: 'الفيزياء', mode: 'timer', focus: 'normal', planSec: 6000, wallSec: 7200, workMin: 50, breakMin: 10, ...o });
await ok('net start', () => startB({})); eq('wall stored', (await getDoc(O.R.live(b2.uid))).data()?.wallSec, 7200);
await ago(b2.uid, 6700); await ok('net finish', async () => eq('net sec', (await O.finishSession(b2.uid)).sec, 6000));
await no('wall below plan', () => startB({ wallSec: 3000 }));
await no('wall too long', () => startB({ planSec: 18000, wallSec: 21601 }));
// 2.9.3: خمس ساعات، و«ادرس حتى…» حتى ست ساعات (planSec = wallSec حتى 21600)
await no('plan above 6h', () => startB({ planSec: 21601, wallSec: 21601, workMin: 0, breakMin: 0 }));
await ok('plan 6h', () => startB({ planSec: 21600, wallSec: 21600, workMin: 0, breakMin: 0 }));
await ok('cancel 6h', () => O.cancelSession(b2.uid));
await no('wall on open', () => O.startSession(b2.uid, { subject: 'ف', mode: 'open', focus: 'normal', planSec: 21600, wallSec: 7200 }));

// «كل الوقت» يترتب بالساعات التنافسية
// نسخة أقدم لا تعرف overSec: جلستها دون الحد تُقبل، وما يتجاوز الحد يُرفض
const c = await user('c'); await ok('create c', () => O.ensureAccount(c.uid, { name: 'كرار', grade: 'السادس الإعدادي', province: 'بغداد' }));
await ok('c s1', () => O.startSession(c.uid, { subject: 'ف', mode: 'timer', focus: 'normal', planSec: 3600 })); await ago(c.uid, 3700); await ok('c f1', () => O.finishSession(c.uid));
const legacy = async (sec, week = sec) => {
  await O.startSession(c.uid, { subject: 'ف', mode: 'timer', focus: 'normal', planSec: sec }); await ago(c.uid, sec + 60);
  const l = (await getDoc(O.R.live(c.uid))).data(), q = await P(c.uid), b = writeBatch(db), st = E.starsFor(sec, 'normal');
  b.set(O.R.sub(c.uid, 'sessions', l.sid), { subject: l.subject, focus: l.focus, mode: l.mode, planSec: l.planSec, startedAt: l.startedAt, endedAt: serverTimestamp(), sec, stars: st, dayNum: O.today(), note: '' });
  b.delete(O.R.live(c.uid));
  b.update(O.R.profile(c.uid), { stars: q.stars + st, sessions: q.sessions + 1, totalSec: q.totalSec + sec, daySec: q.daySec + sec, weekSec: q.weekSec + week, seasonSec: q.seasonSec + week, lastOp: { id: l.sid, t: 'session', ref: l.sid, d: st, sec, at: serverTimestamp() } });
  b.set(O.R.sub(c.uid, 'ledger', l.sid), { t: 'session', ref: l.sid, d: st, after: q.stars + st, at: serverTimestamp() });
  const dd = (await getDoc(doc(db, 'days', `${c.uid}_${O.today()}`))).data();
  b.set(doc(db, 'days', `${c.uid}_${O.today()}`), { uid: c.uid, dayNum: O.today(), sec: dd.sec + sec, sessions: dd.sessions + 1, at: serverTimestamp() });
  await b.commit();
};
await ok('legacy under cap', () => legacy(3600));
await admin(`profiles/${c.uid}`, { daySec: 52200 }); await admin(`days/${c.uid}_${O.today()}`, { sec: 52200, sessions: 2 });
await no('legacy over cap', () => legacy(3600));
await ok('same write, capped and with overSec, passes', async () => { await O.cancelSession(c.uid).catch(() => {}); await O.startSession(c.uid, { subject: 'ف', mode: 'timer', focus: 'normal', planSec: 3600 }); await ago(c.uid, 3700); await O.finishSession(c.uid); });
eq('c over', (await P(c.uid)).overSec, 1800);

// «كل الوقت»: الاستعلام بالمجموع، والترتيب بالساعات التنافسية
const top = await ok('board all', () => getDocs(query(collection(db, 'profiles'), orderBy('totalSec', 'desc'), limit(5))));
eq('board has a', top?.docs.some(d => d.id === a.uid), true);

// أوقات الحجب: في الدراسة فقط، والاستراحات مفتوحة. و«لا تحسب» متواصلة حتى نهاية المدة الكلية
const T0 = Timestamp.fromMillis(1e12), base = { startedAt: T0, pausedMs: 0, planSec: 3000, wallSec: 3600, workMin: 25, breakMin: 5 };
eq('windows 25/5', JSON.stringify(O.focusWindows(base).map(w => w.map(x => (x - 1e12) / 6e4))), JSON.stringify([[0, 25], [30, 55]]));
eq('windows plain', JSON.stringify(O.focusWindows({ ...base, workMin: 0, breakMin: 0, planSec: 3600 }).map(w => w.map(x => (x - 1e12) / 6e4))), JSON.stringify([[0, 60]]));
eq('windows void', JSON.stringify(O.focusWindows({ ...base, void: true }).map(w => w.map(x => (x - 1e12) / 6e4))), JSON.stringify([[0, 60]]));
const vs = O.sessionState({ ...base, void: true }, 1e12 + 1800e3); eq('void state', [vs.void, vs.phase, vs.left, vs.focus, vs.done].join(), 'true,work,1800,0,false');
eq('void done', O.sessionState({ ...base, void: true }, 1e12 + 3600e3).done, true);

const v = await user('v'); await ok('create v', () => O.ensureAccount(v.uid, { name: 'وسن', grade: 'السادس الإعدادي', province: 'بغداد' }));
await admin(`profiles/${v.uid}`, { stars: 40 });
const deepV = o => O.startSession(v.uid, { subject: 'الكيمياء', mode: 'timer', focus: 'deep', planSec: 3000, wallSec: 3600, workMin: 25, breakMin: 5, ...o });
await ok('v start', () => deepV({})); await ago(v.uid, 600);
eq('short balance', O.cancelCost((await getDoc(O.R.live(v.uid))).data(), await P(v.uid)).short, true);
const p0 = await P(v.uid);
await ok('void', () => O.voidSession(v.uid)); eq('void stored', (await getDoc(O.R.live(v.uid))).data()?.void, true);
await no('void again', () => updateDoc(O.R.live(v.uid), { void: true, voidAt: serverTimestamp() }));
try { await O.finishSession(v.uid); fail++; console.log('HOLE finish void'); } catch (e) { if (e instanceof O.OpError) pass++; else { fail++; console.log('ODD finish void', e.code, e.message); } }
try { await O.cancelSession(v.uid); fail++; console.log('HOLE cancel void early'); } catch (e) { if (e instanceof O.OpError) pass++; else { fail++; console.log('ODD cancel void', e.code, e.message); } }
const byHand = async (t, d) => { const l = (await getDoc(O.R.live(v.uid))).data(), q = await P(v.uid), id = 'hand' + Date.now(), b = writeBatch(db);
  b.delete(O.R.live(v.uid)); b.update(O.R.profile(v.uid), { stars: q.stars + d, ...(t === 'cancel' ? { cancels: q.cancels + 1 } : {}), lastOp: { id, t, ref: l.sid, d, sec: 0, at: serverTimestamp() } });
  if (d) b.set(O.R.sub(v.uid, 'ledger', id), { t, ref: l.sid, d, after: q.stars + d, at: serverTimestamp() }); await b.commit(); };
await no('close void before its end', () => byHand('void', 0));
await admin(`profiles/${v.uid}`, { stars: 400 }); await no('pay to cancel a void session', () => byHand('cancel', -150)); await admin(`profiles/${v.uid}`, { stars: 40 });
await ago(v.uid, 3605);
const rv = await ok('close void', () => O.cancelSession(v.uid)); eq('void result', rv?.void, true);
const p1 = await P(v.uid);
eq('void: nothing counted', JSON.stringify([p1.totalSec, p1.stars, p1.sessions, p1.cancels, p1.streak, p1.daySec || 0]), JSON.stringify([p0.totalSec, 40, p0.sessions, p0.cancels, p0.streak, p0.daySec || 0]));
await ok('normal start', () => O.startSession(v.uid, { subject: 'ك', mode: 'timer', focus: 'normal', planSec: 3600 }));
await no('void a normal session', () => O.voidSession(v.uid)); await ok('free cancel', () => O.cancelSession(v.uid));
await ok('deep 2', () => deepV({})); await ago(v.uid, 3700); await no('void after the end', () => O.voidSession(v.uid));

// معرّف تيليغرام في الملف: يُنسخ فقط من users.telegram.username الذي يكتبه البوت وحده
await admin(`users/${v.uid}`, { telegram: { id: 7009, username: 'Wasan_99', name: 'وسن', at: new Date() } });
await no('fake handle', () => updateDoc(O.R.profile(v.uid), { tg: 'Owner', tgl: 'owner' }));
await no('handle case trick', () => updateDoc(O.R.profile(v.uid), { tg: 'Wasan_99', tgl: 'WASAN_99' }));
await ok('handle', () => updateDoc(O.R.profile(v.uid), { tg: 'Wasan_99', tgl: 'wasan_99' }));
await no('handle with other fields', () => updateDoc(O.R.profile(v.uid), { tg: 'x', tgl: 'x', name: 'وسن علي' }));
eq('search by handle', (await getDocs(query(collection(db, 'profiles'), where('tgl', '==', 'wasan_99')))).docs[0]?.id, v.uid);
await no('self telegram username', () => updateDoc(O.R.user(v.uid), { 'telegram.username': 'Owner' }));

// الصورة الشخصية: photos/{uid} ونسختها في الملف
const img = n => 'data:image/webp;base64,' + 'QUJD'.repeat(n);
const photo = (d, ver, uid = v.uid) => { const b = writeBatch(db); b.set(doc(db, 'photos', uid), { d, v: ver, at: serverTimestamp() }); b.update(O.R.profile(uid), { photo: ver }); return b.commit(); };
await ok('photo', () => photo(img(1000), 1)); eq('photo version', (await P(v.uid)).photo, 1);
await no('photo skips a version', () => photo(img(1000), 3));
await no('photo too big', () => photo(img(16000), 2));
await no('photo not an image', () => photo('data:text/html;base64,PHNjcmlwdD4=', 2));
await no('photo of someone else', () => photo(img(10), 1, a.uid));
await no('photo doc alone', () => setDoc(doc(db, 'photos', v.uid), { d: img(10), v: 2, at: serverTimestamp() }));
await ok('photo again', () => photo(img(500), 2));
await ok('photo removed', () => { const b = writeBatch(db); b.delete(doc(db, 'photos', v.uid)); b.update(O.R.profile(v.uid), { photo: 0 }); return b.commit(); });
await ok('photo after removal starts at 1', () => photo(img(10), 1));
await no('photo zero while the picture stays', () => updateDoc(O.R.profile(v.uid), { photo: 0 }));

// لوحات المتصدرين المجمّعة: يقرأها الجميع ويكتبها البوت وحده
await admin('boards/groups_hours_week', { rows: [{ id: 'G1', name: 'مجموعة', v: 3600 }], day: 1, week: 1, season: 's1' });
await ok('boards readable', async () => { const s = await getDoc(doc(db, 'boards', 'groups_hours_week')); if (s.data().rows[0].v !== 3600) throw new Error('rows'); });
await no('boards written by a student', () => setDoc(doc(db, 'boards', 'groups_hours_week'), { rows: [{ id: 'G1', name: 'مجموعتي', v: 999999 }] }));
await no('boards created by a student', () => setDoc(doc(db, 'boards', 'students_stars_day'), { rows: [] }));
await no('boards deleted by a student', () => deleteDoc(doc(db, 'boards', 'groups_hours_week')));

// ---- 2.9.3: خانات أصوات الهاتف ----
{
  const z = await user('z'); await ok('create z', () => O.ensureAccount(z.uid, { name: 'زيد', grade: 'السادس الإعدادي', province: 'بغداد' }));
  await admin(`profiles/${z.uid}`, { stars: 1000 });
  await ok('sndslot 1', () => O.buySoundSlot(z.uid)); let q = await P(z.uid); eq('sndslot count', q.sndSlots, 1); eq('sndslot price', q.stars, 975);
  const forge = async (d, n) => { const q2 = await P(z.uid), id = 'snd' + Date.now(), b = writeBatch(db); b.update(O.R.profile(z.uid), { stars: q2.stars + d, sndSlots: n, lastOp: { id, t: 'sndslot', ref: String(n), d, sec: 0, at: serverTimestamp() } }); b.set(O.R.sub(z.uid, 'ledger', id), { t: 'sndslot', ref: String(n), d, after: q2.stars + d, at: serverTimestamp() }); await b.commit(); };
  await no('sndslot wrong price', () => forge(-5, 2));
  await no('sndslot skip', () => forge(-25, 3));
  await admin(`profiles/${z.uid}`, { sndSlots: 20 });
  await ok('sndslot after 20 refused in app', () => O.buySoundSlot(z.uid).then(() => { throw new Error('bought'); }, e => { if (!/أكبر عدد/.test(e.message)) throw e; }));
  await no('sndslot forged 21', () => forge(-25, 21));
}
console.log(`v25: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
