// اختبارات المجتمع (2.4 المرحلة 6): social.js وops.js الحقيقيان على محاكي Firestore بالقواعد الفعلية، مع محاولات تجاوز.
const J = process.env.APP_JS, PROJECT = 'x4xyv-b2abb', H = 'http://127.0.0.1:8080';
globalThis.localStorage ??= { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = String(v); } };
const fb = await import(J + '/fb.js'), O = await import(J + '/ops.js'), X = await import(J + '/social.js'), { S } = await import(J + '/store.js');
const { db, auth, authApi: A, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, orderBy, writeBatch, serverTimestamp, Timestamp, increment, arrayUnion } = fb;
fb.connectFirestoreEmulator(db, '127.0.0.1', 8080); A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
let pass = 0, fail = 0;
const ok = async (n, f) => { try { const r = await f(); pass++; return r; } catch (e) { fail++; console.log('FAIL', n, '→', e.code || '', String(e.message).slice(0, 260)); } };
const no = async (n, f) => { try { await f(); fail++; console.log('HOLE', n); } catch (e) { if (e.code === 'permission-denied' || e instanceof O.OpError) pass++; else { fail++; console.log('ODD', n, e.code, e.message.slice(0, 160)); } } };
const eq = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; console.log('DIFF', n, JSON.stringify(a), '!==', JSON.stringify(b)); } };
const enc = v => v === null ? { nullValue: null } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: v };
const admin = async (path, d) => { const m = '?' + Object.keys(d).map(k => `updateMask.fieldPaths=${k}`).join('&'); const r = await fetch(`${H}/v1/projects/${PROJECT}/databases/(default)/documents/${path}${m}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }); if (!r.ok) throw new Error(await r.text()); };
const P = async u => (await getDoc(O.R.profile(u))).data();
const user = async n => { const c = await A.createUserWithEmailAndPassword(auth, `${Date.now()}${Math.random().toString(36).slice(2, 6)}@t.co`, 'secret12'); const u = { uid: c.user.uid, email: c.user.email, name: n }; await admin(`users/${u.uid}`, { settings: {}, fcmTokens: [], seen: new Date(), telegram: { id: 7001, username: 't', name: 'طالب', at: new Date() } }); await O.ensureAccount(u.uid, { name: n, grade: 'السادس الإعدادي', province: 'بغداد' }); return u; };
// يدخل بالحساب ويجهز حالة التطبيق كما يفعل store.js
const me = async u => { await A.signInWithEmailAndPassword(auth, u.email, 'secret12'); S.uid = u.uid; S.me = await P(u.uid); S.blocks = new Set(); X.resetSocial(); };
const logged = async (target, fn, id = null) => { const b = writeBatch(db), l = id ? doc(db, 'adminLog', id) : doc(collection(db, 'adminLog')); b.set(l, { by: auth.currentUser.uid, byName: 'مشرف', act: 'اختبار', target, detail: 'سبب', at: serverTimestamp() }); await fn(b, l.id); await b.commit(); };
const post = id => getDoc(X.P(id)).then(d => d.data());
const C = (pid, cid) => doc(db, 'posts', pid, 'comments', cid);
const IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

const owner = await user('مالك'); await admin(`admins/${owner.uid}`, { role: 'owner', name: 'مالك', at: new Date() });
const a = await user('أحمد'), b = await user('بلال'), c = await user('جنى');
const raw = (u, o = {}) => ({ uid: u.uid, name: u.name, avatar: '🙂', color: 'default', kind: 'note', text: 'نص', img: '', desc: '', tags: [], words: [], qid: '', gold: false, hid: false, why: '', rx: { c: 0, h: 0, f: 0, m: 0, s: 0 }, nc: 0, lc: '', at: serverTimestamp(), ed: null, log: '', ...o });

// ---- المنشورات ----
await me(a); S.me.avatar = (await P(a.uid)).avatar;
const avA = S.me.avatar, rawA = o => raw(a, { avatar: avA, ...o });
const p1 = X.newId();
await ok('post', () => X.createPost(p1, { kind: 'note', text: 'ملخص الفصل الأول #فيزياء', tags: 'مراجعة' }));
const d1 = await post(p1);
eq('tags as written', d1.tags, ['مراجعة', 'فيزياء']);
eq('tag keys for search', d1.words.slice(0, 2), ['#مراجعه', '#فيزياء']);
eq('post counters', [d1.rx, d1.nc, d1.gold, d1.hid], [{ c: 0, h: 0, f: 0, m: 0, s: 0 }, 0, false, false]);
await ok('same id twice is one post', () => X.createPost(p1, { kind: 'note', text: 'مكرر' }));
eq('first text kept', (await post(p1)).text, 'ملخص الفصل الأول #فيزياء');
await ok('post with picture', () => X.createPost(X.newId(), { kind: 'meme', text: '', img: IMG, desc: 'صورة' }));
await no('empty post', () => X.createPost(X.newId(), { kind: 'note', text: '  ' }));
await no('forged name', () => setDoc(X.P(X.newId()), rawA({ name: 'إدارة مدار' })));
await no('forged counters', () => setDoc(X.P(X.newId()), rawA({ rx: { c: 0, h: 0, f: 90, m: 0, s: 0 } })));
await no('post for another student', () => setDoc(X.P(X.newId()), raw(b, { avatar: avA })));
await no('kind outside the four', () => setDoc(X.P(X.newId()), rawA({ kind: 'ad' })));
await no('script as picture', () => setDoc(X.P(X.newId()), rawA({ img: 'javascript:alert(1)' })));
await no('born with a hiding reason', () => setDoc(X.P(X.newId()), rawA({ hid: false, why: 'x' })));
await no('gold without a voucher', () => X.createPost(X.newId(), { kind: 'win', text: 'إنجاز', gold: true }));
await no('forged gold flag', () => setDoc(X.P(X.newId()), rawA({ gold: true })));
await ok('edit own post', () => X.editPost(p1, { kind: 'note', text: 'ملخص الفصل الأول والثاني #فيزياء', tags: 'مراجعة' }));
eq('edited mark', !!(await post(p1)).ed, true);
await me(b);
await no('edit someone else post', () => updateDoc(X.P(p1), { text: 'تخريب', ed: serverTimestamp() }));
await no('delete someone else post', () => deleteDoc(X.P(p1)));
const feed = await ok('feed', () => X.feed({}));
eq('feed has the post', feed?.v.some(p => p.id === p1), true);
const byTag = await ok('feed by tag', () => X.feed({ tag: 'فيزياء' }));
eq('tag search', byTag?.v.map(p => p.id), [p1]);
eq('tag search ignores ة and ه', (await X.feed({ tag: 'مراجعه' })).v.map(p => p.id), [p1]);

// منشور بأقصى حجم: 60 كلمة بحث وخمسة وسوم وصورة كبيرة، ثم كل ما يمر على قواعده
await me(a);
const big = X.newId(), longText = Array.from({ length: 90 }, (_, i) => `كلمة${i}`).join(' ') + ' #أ1 #ب2 #ج3 #د4 #هـ5';
const bigImg = 'data:image/jpeg;base64,' + 'A'.repeat(230000);
await ok('biggest post', () => X.createPost(big, { kind: 'note', text: longText, img: bigImg, desc: 'وصف' }));
eq('word cap', (await post(big)).words.length, 60);
await ok('edit biggest post', () => X.editPost(big, { kind: 'win', text: longText + ' تعديل', img: bigImg, desc: 'وصف' }));
await me(b);
await ok('react on biggest post', () => X.react(big, 's', ''));
await ok('comment on biggest post', () => X.addComment(big, X.newId(), 'رائع'));
await no('picture over the limit', () => X.createPost(X.newId(), { kind: 'note', text: 'x', img: 'data:image/jpeg;base64,' + 'A'.repeat(250000) }));

// ---- التفاعلات: واحد لكل طالب ----
await ok('react', () => X.react(p1, 'f', ''));
const rx = async () => { const r = (await post(p1)).rx; return [r.f, r.c, r.s]; };
eq('rx after react', await rx(), [1, 0, 0]);
await ok('change reaction', () => X.react(p1, 'c', 'f'));
eq('rx after change', await rx(), [0, 1, 0]);
await no('count twice', () => { const w = writeBatch(db); w.set(doc(db, 'posts', p1, 'rx', b.uid), { r: 'c', name: b.name, u: b.uid, p: p1, at: serverTimestamp() }); w.update(X.P(p1), { 'rx.c': increment(1) }); return w.commit(); });
await no('inflate a counter', () => updateDoc(X.P(p1), { 'rx.f': increment(5) }));
const mine = await ok('my reactions', () => X.myReactions([p1]));
eq('my reaction read back', mine?.get(p1), 'c');
eq('who reacted', (await X.reactors(p1)).map(x => x.uid), [b.uid]);
await ok('remove reaction', () => X.react(p1, 'c', 'c'));
eq('rx after remove', await rx(), [0, 0, 0]);
await me(c);
await no('react in someone else name', () => { const w = writeBatch(db); w.set(doc(db, 'posts', p1, 'rx', b.uid), { r: 's', name: b.name, u: b.uid, p: p1, at: serverTimestamp() }); w.update(X.P(p1), { 'rx.s': increment(1) }); return w.commit(); });

// ---- التعليقات والردود ----
await me(b);
const c1 = X.newId(), r1 = X.newId();
await ok('comment', () => X.addComment(p1, c1, 'شرح ممتاز، شكراً'));
await ok('same comment sent twice', () => X.addComment(p1, c1, 'شرح ممتاز، شكراً'));
eq('comment counted once', (await post(p1)).nc, 1);
await me(c);
await ok('reply', () => X.addComment(p1, r1, 'وأنا استفدت', c1));
eq('two comments', (await post(p1)).nc, 2);
await ok('reply to a reply (depth 2)', () => X.addComment(p1, X.newId(), 'عمق ثانٍ', { id: r1, d: 1, re: c1 }));
await no('forged depth 3', async () => { const d2 = (await getDocs(query(collection(db, 'posts', p1, 'comments'), where('d', '==', 2)))).docs[0].id; const w = writeBatch(db), id = X.newId(); w.set(C(p1, id), { uid: c.uid, name: c.name, avatar: S.me.avatar, re: d2, d: 3, text: 'عمق ثالث', at: serverTimestamp(), ed: null }); w.update(X.P(p1), { nc: increment(1), lc: id }); return w.commit(); });
await no('comment without the counter', () => setDoc(C(p1, X.newId()), { uid: c.uid, name: c.name, avatar: S.me.avatar, re: '', text: 'x', at: serverTimestamp(), ed: null }));
await no('counter without a comment', () => updateDoc(X.P(p1), { nc: increment(1), lc: X.newId() }));
await no('edit someone else comment', () => X.editComment(p1, c1, 'تعديل'));
await ok('edit own reply', () => X.editComment(p1, r1, 'وأنا استفدت كثيراً'));
const cm = await ok('read comments', () => X.comments(p1));
eq('comments order', cm?.map(x => x.id).slice(0, 2), [c1, r1]);
await me(a);
await ok('post owner removes a reply', () => X.deleteComment(p1, r1));
eq('count after delete', (await post(p1)).nc, 2);

// ---- الحظر: لا تفاعل ولا تعليق ممن حظرتُه ----
await ok('block', () => setDoc(O.R.sub(a.uid, 'blocks', c.uid), { name: c.name, at: serverTimestamp() }));
await me(c);
await no('blocked student reacts', () => X.react(p1, 'f', ''));
await no('blocked student comments', () => X.addComment(p1, X.newId(), 'تعليق'));
await me(a);
await ok('unblock', () => deleteDoc(O.R.sub(a.uid, 'blocks', c.uid)));

// ---- الحفظ والإخفاء والاقتباس ----
await me(c);
await ok('save', () => X.save(p1, true));
eq('saved', (await X.savedList()).v.map(x => x.id), [p1]);
await ok('hide for me', () => X.hide(p1, true));
eq('hidden set', (await X.hidden()).has(p1), true);
const q1 = X.newId();
await ok('quote', () => X.createPost(q1, { kind: 'note', text: 'أتفق تماماً', qid: p1 }));
await no('quote a missing post', () => X.createPost(X.newId(), { kind: 'note', text: 'x', qid: X.newId() }));
await me(b);
await no('read someone else saved', () => getDocs(collection(db, 'users', c.uid, 'saved')));
await no('read someone else hidden', () => getDocs(collection(db, 'users', c.uid, 'hidden')));

// ---- القصص ----
await me(a);
const s1 = X.newId();
await ok('story', () => X.addStory(s1, { kind: 'win', text: 'أنهيت 4 ساعات اليوم', bg: 'c' }));
await ok('picture story', () => X.addStory(X.newId(), { kind: 'pic', text: '', img: IMG, bg: 'a' }));
await no('empty story', () => X.addStory(X.newId(), { kind: 'text', text: '' }));
await no('story kind outside the list', () => setDoc(doc(db, 'stories', X.newId()), { uid: a.uid, name: a.name, avatar: avA, kind: 'ad', text: 'x', img: '', bg: 'a', at: serverTimestamp() }));
await me(b);
const now = await ok('stories now', () => X.storiesNow());
eq('story group', now?.find(g => g.uid === a.uid)?.items.length, 2);
X.viewStory({ id: s1, uid: a.uid });
await new Promise(r => setTimeout(r, 600));
await no('viewer reads the views', () => X.storyViews(s1));
await no('delete someone else story', () => X.deleteStory(s1));
await me(a);
await no('owner counts as a viewer', () => setDoc(doc(db, 'stories', s1, 'views', a.uid), { name: a.name, at: serverTimestamp() }));
eq('owner sees who viewed', (await X.storyViews(s1)).map(x => x.uid), [b.uid]);
eq('archive', (await X.myStoryArchive()).length, 2);
await me(owner);
await ok('story hours setting', () => setDoc(doc(db, 'config', 'community'), { storyHours: 12 }));
await no('story hours outside the list', () => setDoc(doc(db, 'config', 'community'), { storyHours: 5 }));
await me(b);
await no('student changes story hours', () => setDoc(doc(db, 'config', 'community'), { storyHours: 72 }));

// ---- الإبلاغ والدعم ----
await ok('report a post', () => X.report({ ref: `posts/${p1}`, uid: a.uid, name: a.name, kind: 'محتوى غير مناسب', text: 'سبب', quote: 'مقطع' }));
await no('report kind outside the list', () => X.report({ ref: `posts/${p1}`, uid: a.uid, name: a.name, kind: 'لا يعجبني' }));
await no('student reads reports', () => getDocs(collection(db, 'reports')));
const tk = doc(collection(db, 'tickets'));
await ok('ticket with title', () => setDoc(tk, { uid: b.uid, name: b.name, title: 'النجوم لم تصل', kind: 'نجوم', text: 'أنهيت جلسة ولم تصل نجومها', status: 'new', reply: '', at: serverTimestamp(), notified: false }));
await no('student answers own ticket', () => updateDoc(tk, { status: 'answered', reply: 'تم' }));
await me(owner);
await ok('support marks it in review', () => updateDoc(tk, { status: 'open' }));
await ok('support answers', () => { const w = writeBatch(db); w.update(tk, { status: 'answered', reply: 'أُضيفت النجوم' }); w.set(doc(O.R.subs(b.uid, 'inbox')), { title: 'رد الدعم: النجوم لم تصل', body: 'أُضيفت النجوم', url: '#/support', type: 'support', read: false, at: serverTimestamp() }); return w.commit(); });
await me(b);
await ok('student closes own ticket', () => updateDoc(tk, { status: 'closed' }));
await no('student reopens', () => updateDoc(tk, { status: 'new' }));

// ---- الإشراف: إخفاء وحذف وتقييد، وكلها بسطر في السجل ----
await me(owner);
await no('hide without a log line', () => updateDoc(X.P(p1), { hid: true, why: 'مخالف للقواعد', log: 'abcdefgh12' }));
await no('hide without a reason', () => logged(p1, (w, lid) => w.update(X.P(p1), { hid: true, why: '', log: lid })));
await ok('hide with reason', () => logged(p1, (w, lid) => w.update(X.P(p1), { hid: true, why: 'مخالف للقواعد', log: lid })));
await me(c);
await no('others cannot read a hidden post', () => getDoc(X.P(p1)));
await no('reaction on a hidden post', () => X.react(p1, 's', ''));
eq('feed skips it', (await X.feed({})).v.some(p => p.id === p1), false);
await me(a);
eq('owner still sees it', (await post(p1))?.hid, true);
await me(owner);
await ok('hide the biggest post', () => logged(big, (w, lid) => w.update(X.P(big), { hid: true, why: 'مراجعة المحتوى', log: lid })));
await ok('unhide the biggest post', () => logged(big, (w, lid) => w.update(X.P(big), { hid: false, why: '', log: lid })));
await ok('unhide', () => logged(p1, (w, lid) => w.update(X.P(p1), { hid: false, why: '', log: lid })));
await no('mod deletes a comment with no log', () => { const w = writeBatch(db); w.delete(C(p1, c1)); w.update(X.P(p1), { nc: increment(-1), lc: c1 }); return w.commit(); });
await ok('mod deletes a comment with a log line', () => logged(c1, (w) => { w.delete(C(p1, c1)); w.update(X.P(p1), { nc: increment(-1), lc: c1 }); }, 'x' + c1));
eq('count after mod delete', (await post(p1)).nc, 1); // يبقى رد العمق الثاني
await ok('mod deletes a story', () => logged(s1, w => w.delete(doc(db, 'stories', s1)), 'x' + s1));
const week = () => Timestamp.fromMillis(Date.now() + 7 * 864e5);
await no('restrict without a log line', () => setDoc(doc(db, 'restrict', c.uid), { until: week(), why: 'نشر مزعج', by: owner.uid, at: serverTimestamp(), log: 'abcdefgh12' }));
await no('restrict for a year', () => logged(c.uid, (w, lid) => w.set(doc(db, 'restrict', c.uid), { until: Timestamp.fromMillis(Date.now() + 365 * 864e5), why: 'نشر مزعج', by: owner.uid, at: serverTimestamp(), log: lid })));
await no('restrict an admin', () => logged(owner.uid, (w, lid) => w.set(doc(db, 'restrict', owner.uid), { until: week(), why: 'تجربة', by: owner.uid, at: serverTimestamp(), log: lid })));
await ok('restrict', () => logged(c.uid, (w, lid) => { w.set(doc(db, 'restrict', c.uid), { until: week(), why: 'نشر مزعج', by: owner.uid, at: serverTimestamp(), log: lid }); w.set(doc(O.R.subs(c.uid, 'inbox')), { title: 'قُيّد نشرك في المجتمع مؤقتاً', body: 'نشر مزعج', url: '#/news/inbox', type: 'warn', read: false, at: serverTimestamp() }); }));
await me(c);
eq('student sees the restriction', !!(await X.myRestriction()), true);
await no('post while restricted', () => X.createPost(X.newId(), { kind: 'vent', text: 'تجربة' }));
await no('comment while restricted', () => X.addComment(p1, X.newId(), 'تعليق'));
await no('story while restricted', () => X.addStory(X.newId(), { kind: 'text', text: 'قصة' }));
await no('student lifts own restriction', () => setDoc(doc(db, 'restrict', c.uid), { until: serverTimestamp(), why: 'رفع', by: c.uid, at: serverTimestamp(), log: 'x' }));
await ok('reading still works', () => X.feed({}));
await me(owner);
await ok('lift', () => logged(c.uid, (w, lid) => w.set(doc(db, 'restrict', c.uid), { until: serverTimestamp(), why: 'رُفع التقييد', by: owner.uid, at: serverTimestamp(), log: lid })));
await me(c);
await ok('post after lift', () => X.createPost(X.newId(), { kind: 'vent', text: 'عدت' }));

// ---- قسيمة المنشور الذهبي: تُستعمل مرة، ولا تمس النجوم ----
await admin(`profiles/${a.uid}`, { stars: 500 });
await me(a);
await ok('buy voucher', () => O.buy(a.uid, 'gold_post'));
const st0 = (await P(a.uid)).stars;
const g1 = X.newId();
await ok('golden post', () => X.createPost(g1, { kind: 'win', text: 'أنهيت المنهج', gold: true }));
eq('post is golden', (await post(g1)).gold, true);
eq('voucher used up', (await getDoc(O.R.sub(a.uid, 'inventory', 'gold_post'))).exists(), false);
eq('stars untouched', (await P(a.uid)).stars, st0);
await no('second golden post', () => X.makeGold(p1));
await no('gold flag by hand', () => updateDoc(X.P(p1), { gold: true }));

// ---- الرسائل: غير المقروء وحالة القراءة والحذف من قائمتي ----
await ok('friend request', () => O.requestFriend(a.uid, a.name, b.uid, b.name));
await me(b); const fid = O.pairId(a.uid, b.uid);
await ok('accept', () => updateDoc(doc(db, 'friendships', fid), { status: 'accepted' }));
const fr = (await getDoc(doc(db, 'friendships', fid))).data();
await me(a);
await ok('dm', () => O.sendDM(a.uid, a.name, fr, 'السلام عليكم'));
await ok('second dm', () => O.sendDM(a.uid, a.name, fr, 'هل أنهيت الواجب؟'));
const chat = doc(db, 'chats', fid), ch = async () => (await getDoc(chat)).data();
eq('unread for the friend', (await ch()).un?.[b.uid], 2);
await me(b);
await no('inflate the other side', () => updateDoc(chat, { [`un.${a.uid}`]: 9 }));
await no('fake the other side read', () => updateDoc(chat, { [`seen.${a.uid}`]: serverTimestamp() }));
await ok('mark read', () => updateDoc(chat, { [`un.${b.uid}`]: 0, [`seen.${b.uid}`]: serverTimestamp() }));
eq('read', (await ch()).un?.[b.uid], 0);
await ok('hide the chat for me', () => updateDoc(chat, { [`hide.${b.uid}`]: serverTimestamp() }));
await ok('block', () => setDoc(O.R.sub(b.uid, 'blocks', a.uid), { name: a.name, at: serverTimestamp() }));
await me(a);
await no('dm after block', () => O.sendDM(a.uid, a.name, fr, 'مرحبا'));
await me(b);
await ok('unblock', () => deleteDoc(O.R.sub(b.uid, 'blocks', a.uid)));

// ---- المجموعات الخاصة: رمز منفصل يغيّره القائد ----
await me(a);
const gp = await ok('private group', () => O.createGroup(a.uid, { name: 'مذاكرة الفيزياء', desc: '', subject: 'الفيزياء', grade: '', pub: false }));
const sec = await ok('lead reads the code', async () => (await getDoc(doc(db, 'groups', gp, 'secret', 'code'))).data().code);
await me(c);
await no('join by the group id', () => O.joinByCode(c.uid, gp));
await no('member-less reads the code', () => getDoc(doc(db, 'groups', gp, 'secret', 'code')));
await no('join without the code doc', () => updateDoc(doc(db, 'groups', gp), { members: arrayUnion(c.uid) }));
await ok('join by code', () => O.joinByCode(c.uid, sec));
eq('member', (await getDoc(doc(db, 'groups', gp))).data().members.includes(c.uid), true);
await no('member reads the code', () => getDoc(doc(db, 'groups', gp, 'secret', 'code')));
await me(a);
await ok('owner names a mod', () => updateDoc(doc(db, 'groups', gp), { mods: [c.uid] }));
await no('six mods', () => updateDoc(doc(db, 'groups', gp), { mods: [c.uid, b.uid, 'x1', 'x2', 'x3', 'x4'] }));
const sec2 = await ok('rotate the code', async () => { const w = writeBatch(db); const k = O.newGroupCode(w, gp, sec); await w.commit(); return k; });
await me(b);
await no('old code', () => O.joinByCode(b.uid, sec));
await ok('new code', () => O.joinByCode(b.uid, sec2));
await me(c);
await ok('mod reads the code', () => getDoc(doc(db, 'groups', gp, 'secret', 'code')));
await no('mod removes the owner', () => updateDoc(doc(db, 'groups', gp), { members: [c.uid, b.uid], mods: [c.uid] }));
await ok('mod removes a member', async () => updateDoc(doc(db, 'groups', gp), { members: (await getDoc(doc(db, 'groups', gp))).data().members.filter(u => u !== b.uid), mods: [c.uid] }));
await no('mod reads private chats', () => getDocs(collection(db, 'chats', fid, 'messages')));
await ok('mod leaves', async () => updateDoc(doc(db, 'groups', gp), { members: (await getDoc(doc(db, 'groups', gp))).data().members.filter(u => u !== c.uid), mods: [] }));
await me(a);
await no('owner leaves own group', () => updateDoc(doc(db, 'groups', gp), { members: [], mods: [] }));

// ---- المجموعات العامة بطلب انضمام ----
const ga = await ok('public group', () => O.createGroup(a.uid, { name: 'تحدي الكيمياء', desc: 'للسادس', subject: 'الكيمياء', grade: '', pub: true, ask: true }));
await me(b);
await no('self join when requests are on', () => updateDoc(doc(db, 'groups', ga), { members: arrayUnion(b.uid) }));
await ok('request to join', () => setDoc(doc(db, 'groups', ga, 'requests', b.uid), { name: b.name, avatar: (S.me.avatar), at: serverTimestamp() }));
await me(c);
await no('read someone else request', () => getDoc(doc(db, 'groups', ga, 'requests', b.uid)));
await me(a);
await ok('accept request', () => { const w = writeBatch(db); w.update(doc(db, 'groups', ga), { members: arrayUnion(b.uid) }); w.delete(doc(db, 'groups', ga, 'requests', b.uid)); return w.commit(); });
await no('add someone who never asked', () => updateDoc(doc(db, 'groups', ga), { members: arrayUnion(c.uid) }));

// ---- رمز ولي الأمر ساعة واحدة ----
await me(b);
await no('parent code for two hours', () => setDoc(doc(db, 'parentInvites', 'ABCDEFGH12'), { uid: b.uid, name: b.name, exp: Timestamp.fromMillis(Date.now() + 2 * 3600e3) }));
await ok('parent code for an hour', () => setDoc(doc(db, 'parentInvites', 'ABCDEFGH12'), { uid: b.uid, name: b.name, exp: Timestamp.fromMillis(Date.now() + 3500e3) }));

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
