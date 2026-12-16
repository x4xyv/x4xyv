// اختبارات الإصدار 2.6: القواعد الجديدة على محاكي Firestore، مع محاولات غش.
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

// ---- 1) المجتمع: الحقول والمجموعات الجديدة ----
{
  const IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
  const owner = await mk('مالكم'); await admin(`admins/${owner.uid}`, { role: 'owner', name: 'مالكم', at: new Date() });
  const a = await mk('عمار'), b = await mk('بشرى'), c = await mk('جواد'), z = await mk('زائر');
  const me = async u => { await as(u); S.uid = u.uid; S.me = await P(u.uid); S.blocks = new Set(); S.friends = []; S.priv = { settings: {} }; X.resetSocial(); X.communityCfg(true); };
  const post = id => getDoc(X.P(id)).then(d => d.data());
  const CFG = (u, o = {}) => setDoc(doc(db, 'communityCfg', 'settings'), { storyHours: 24, newHours: 0, newPosts: 2, newComments: 2, autoHide: 3, by: u.uid, at: serverTimestamp(), ...o });

  // الإعدادات والكلمات المسيئة: الإدارة وحدها
  await me(owner);
  await ok('cfg owner', () => CFG(owner));
  await no('cfg story hours outside list', () => CFG(owner, { storyHours: 5 }));
  await no('cfg new hours too long', () => CFG(owner, { newHours: 500 }));
  await no('cfg extra field', () => CFG(owner, { x: 1 }));
  await ok('bad words owner', () => setDoc(doc(db, 'communityCfg', 'badWords'), { words: [{ w: 'غبي', f: ['اغبياء'] }], by: owner.uid, at: serverTimestamp() }));
  await no('trending by app', () => setDoc(doc(db, 'communityCfg', 'trending'), { tags: [] }));
  await me(a);
  await no('cfg student', () => CFG(a));
  await no('bad words student', () => setDoc(doc(db, 'communityCfg', 'badWords'), { words: [], by: a.uid, at: serverTimestamp() }));
  await ok('bad words read', () => X.loadBadWords());
  eq('bad word found after normalizing', X.badWord('انت غبي جداً'), 'غبي');
  eq('bad word variant', X.badWord('كلهم اغبياء'), 'غبي');
  eq('no bad word inside another word', X.badWord('غبيرة'), '');
  await no('post with a bad word', () => X.createPost(X.newId(), { kind: 'note', text: 'انت غبي' }));

  // الصداقة بين عمار وبشرى
  await ok('friend request', () => O.requestFriend(a.uid, a.name, b.uid, b.name));
  await me(b); await ok('friend accept', () => updateDoc(doc(db, 'friendships', O.pairId(a.uid, b.uid)), { status: 'accepted' }));
  const fship = (await getDoc(doc(db, 'friendships', O.pairId(a.uid, b.uid)))).data();

  // الأنواع الجديدة والمادة و«بلا إجابة»
  await me(a);
  const h1 = X.newId(), h2 = X.newId();
  await ok('help post with subject', () => X.createPost(h1, { kind: 'help', text: 'من يشرح المشتقة؟ #رياضيات', subject: 'الرياضيات' }));
  await ok('second help post', () => X.createPost(h2, { kind: 'help', text: 'سؤال الكيمياء', subject: 'الكيمياء' }));
  eq('subject saved', (await post(h1)).subject, 'الرياضيات');
  eq('reactions are five', Object.keys((await post(h1)).rx).sort().join(), 'c,f,h,m,s');
  await no('kind outside list', () => setDoc(X.P(X.newId()), { uid: a.uid, name: a.name, avatar: S.me.avatar, color: 'default', kind: 'ad', text: 'x', img: '', desc: '', tags: [], words: [], qid: '', gold: false, hid: false, why: '', rx: { c: 0, h: 0, f: 0, m: 0, s: 0 }, nc: 0, lc: '', at: serverTimestamp(), ed: null, log: '' }));
  await no('poll fields on a note', () => setDoc(X.P(X.newId()), { uid: a.uid, name: a.name, avatar: S.me.avatar, color: 'default', kind: 'note', text: 'x', img: '', desc: '', tags: [], words: [], qid: '', gold: false, hid: false, why: '', rx: { c: 0, h: 0, f: 0, m: 0, s: 0 }, nc: 0, lc: '', at: serverTimestamp(), ed: null, log: '', opts: ['a', 'b'], pv: {}, days: 1, endsAt: Timestamp.fromMillis(Date.now() + 864e5) }));
  const un = await ok('unanswered filter', () => X.feed({ kind: 'help', unanswered: true }));
  eq('unanswered has both', [h1, h2].every(id => un?.v.some(p => p.id === id)), true);
  const bySub = await ok('subject filter', () => X.feed({ kind: 'help', subject: 'الكيمياء' }));
  eq('subject filter result', bySub?.v.map(p => p.id).includes(h2) && !bySub?.v.map(p => p.id).includes(h1), true);
  const srch = await ok('search by word', () => X.feed({ word: 'المشتقه' }));
  eq('search normalizes ة', srch?.v.map(p => p.id), [h1]);

  // التعديل: لا يتغير النوع
  await ok('edit text and subject', async () => X.editPost(h1, { text: 'من يشرح المشتقة الضمنية؟', subject: 'الرياضيات' }, await post(h1)));
  eq('edited mark', !!(await post(h1)).ed, true);
  await no('edit changes kind', () => updateDoc(X.P(h1), { kind: 'note', ed: serverTimestamp() }));
  await me(b); await no('edit someone else post', () => updateDoc(X.P(h1), { text: 'x', ed: serverTimestamp() }));

  // التعليقات: بلا إجابة تتغير بالعداد، والتثبيت حتى 3 لصاحب المنشور
  const cs = [X.newId(), X.newId(), X.newId(), X.newId()];
  for (const [i, id] of cs.entries()) await ok(`comment ${i}`, () => X.addComment(h1, id, `جواب ${i}`));
  eq('commentCount', (await post(h1)).nc, 4);
  eq('answered leaves the filter', (await X.feed({ kind: 'help', unanswered: true })).v.some(p => p.id === h1), false);
  await no('non-owner pins', () => updateDoc(X.P(h1), { pins: arrayUnion(cs[0]) }));
  await me(a);
  let p = await post(h1);
  for (const id of cs.slice(0, 3)) { await ok('pin', async () => X.pinComment({ id: h1, ...p }, id, true)); p = await post(h1); }
  eq('pin order', p.pins, cs.slice(0, 3));
  await no('fourth pin by client', () => X.pinComment({ id: h1, ...p }, cs[3], true));
  await no('fourth pin by rules', () => updateDoc(X.P(h1), { pins: arrayUnion(cs[3]) }));
  await no('pin a missing comment', async () => { await X.pinComment({ id: h1, ...p }, cs[0], false); return updateDoc(X.P(h1), { pins: arrayUnion('NoSuchComment0000') }); });
  p = await post(h1);
  eq('unpin', p.pins, cs.slice(1, 3));
  await me(b);
  await no('delete pinned comment keeping the pin', () => { const w = writeBatch(db); w.delete(doc(db, 'posts', h1, 'comments', cs[1])); w.update(X.P(h1), { nc: increment(-1), lc: cs[1] }); return w.commit(); });
  await ok('delete pinned comment', () => X.deleteComment(h1, { id: cs[1] }));
  eq('pin removed with the comment', (await post(h1)).pins, [cs[2]]);

  // تفاعلات المنشور الخمسة، وتفاعلات التعليق
  await ok('react with a new key', () => X.react(h1, 'h', ''));
  await ok('change to laugh', () => X.react(h1, 'm', 'h'));
  eq('rx after change', [(await post(h1)).rx.h, (await post(h1)).rx.m], [0, 1]);
  await no('reaction outside the five', () => { const w = writeBatch(db); w.set(doc(db, 'posts', h1, 'rx', b.uid), { r: 'x', name: b.name, u: b.uid, p: h1, at: serverTimestamp() }); w.update(X.P(h1), { 'rx.x': increment(1) }); return w.commit(); });
  await ok('comment reaction', () => X.reactComment(h1, cs[2], 'f', ''));
  eq('comment rx', (await getDoc(doc(db, 'posts', h1, 'comments', cs[2]))).data().rx.f, 1);
  eq('my comment reactions', (await X.myCommentReactions(h1)).get(cs[2]), 'f');
  await no('inflate comment rx', () => updateDoc(doc(db, 'posts', h1, 'comments', cs[2]), { 'rx.f': increment(5) }));
  await ok('soft delete a comment with replies', async () => { await X.addComment(h1, X.newId(), 'رد', { id: cs[2], d: 0, re: '' }); await me(a); return X.deleteComment(h1, { id: cs[2] }, true); });
  eq('soft deleted keeps its place', (await getDoc(doc(db, 'posts', h1, 'comments', cs[2]))).data().del, true);

  // منشور قديم بثلاثة تفاعلات: المفاتيح الجديدة تعمل
  const old = X.newId();
  await admin(`posts/${old}`, { uid: a.uid, name: a.name, avatar: '🙂', color: 'default', kind: 'note', text: 'قديم', img: '', desc: '', tags: [], words: [], qid: '', gold: false, hid: false, why: '', rx: { f: 2, c: 1, s: 0 }, nc: 0, lc: '', at: new Date(), ed: null, log: '' }, false);
  await me(b); await ok('react on an old post', () => X.react(old, 'h', ''));
  eq('old post rx', (await post(old)).rx.h, 1);

  // الاستفتاء
  await me(a);
  const pl = X.newId();
  await ok('poll', () => X.createPost(pl, { kind: 'poll', text: 'أفضل وقت للدراسة؟', opts: ['الفجر', 'العصر', 'الليل'], days: 3 }));
  let pd = await post(pl);
  eq('poll fields', [pd.opts.length, pd.days, Object.keys(pd.pv).length], [3, 3, 0]);
  await no('poll with one option', () => X.createPost(X.newId(), { kind: 'poll', text: 'سؤال', opts: ['وحيد'] }));
  await no('poll with a far end', () => setDoc(X.P(X.newId()), { uid: a.uid, name: a.name, avatar: S.me.avatar, color: 'default', kind: 'poll', text: 'س', img: '', desc: '', tags: [], words: [], qid: '', gold: false, hid: false, why: '', rx: { c: 0, h: 0, f: 0, m: 0, s: 0 }, nc: 0, lc: '', at: serverTimestamp(), ed: null, log: '', opts: ['a', 'b'], pv: {}, days: 1, endsAt: Timestamp.fromMillis(Date.now() + 30 * 864e5) }));
  await no('poll with votes at start', () => setDoc(X.P(X.newId()), { uid: a.uid, name: a.name, avatar: S.me.avatar, color: 'default', kind: 'poll', text: 'س', img: '', desc: '', tags: [], words: [], qid: '', gold: false, hid: false, why: '', rx: { c: 0, h: 0, f: 0, m: 0, s: 0 }, nc: 0, lc: '', at: serverTimestamp(), ed: null, log: '', opts: ['a', 'b'], pv: { 0: 50 }, days: 1, endsAt: Timestamp.fromMillis(Date.now() + 864e5) }));
  await me(b);
  await ok('vote', () => X.vote({ id: pl, ...pd }, 1, -1));
  await ok('change vote', () => X.vote({ id: pl, ...pd }, 2, 1));
  pd = await post(pl);
  eq('votes after change', [pd.pv['1'], pd.pv['2']], [0, 1]);
  eq('my vote', (await X.myVotes([pl])).get(pl), 2);
  await no('vote twice', () => updateDoc(X.P(pl), { 'pv.0': increment(1) }));
  await no('vote beyond options', () => { const w = writeBatch(db); w.set(doc(db, 'posts', pl, 'votes', b.uid), { o: 9, u: b.uid, p: pl, at: serverTimestamp() }); w.update(X.P(pl), { 'pv.9': increment(1), 'pv.2': increment(-1) }); return w.commit(); });
  await me(a);
  await no('edit poll options', () => updateDoc(X.P(pl), { opts: ['x', 'y'], ed: serverTimestamp() }));
  await no('edit poll votes', () => updateDoc(X.P(pl), { pv: { 0: 9 } }));
  await ok('edit poll question', () => X.editPost(pl, { text: 'أفضل وقت للمذاكرة؟' }, pd));
  await admin(`posts/${pl}`, { endsAt: new Date(Date.now() - 60000) });
  await me(c); await no('vote after the end', async () => X.vote({ id: pl, ...(await post(pl)) }, 0, -1));
  await no('vote after the end by rules', () => { const w = writeBatch(db); w.set(doc(db, 'posts', pl, 'votes', c.uid), { o: 0, u: c.uid, p: pl, at: serverTimestamp() }); w.update(X.P(pl), { 'pv.0': increment(1) }); return w.commit(); });
  await me(b); await no('change vote after the end', async () => X.vote({ id: pl, ...(await post(pl)) }, 2, 2));

  // القصص: الجمهور والمشاهدة والتفاعل
  await me(a); S.friends = [fship];
  const s1 = X.newId(), s2 = X.newId();
  const L = [{ t: 'text', v: 'قصتي', x: 50, y: 20, s: 1, r: 0, c: 0 }, { t: 'ach', x: 50, y: 55, s: 1, r: 0 }];
  await ok('story for all', () => X.addStory(s1, { bg: 1, L, aud: 'all', ach: { h: 3.5, g: 8, d: 4 } }));
  await ok('story for friends', () => X.addStory(s2, { bg: 2, L, aud: 'friends' }));
  eq('friends list kept', (await getDoc(doc(db, 'stories', s2))).data().fr, [b.uid]);
  await no('story with 13 layers', () => setDoc(doc(db, 'stories', X.newId()), { uid: a.uid, name: a.name, avatar: S.me.avatar, kind: 'v2', text: '', img: '', bg: 0, L: Array.from({ length: 13 }, () => L[0]), at: serverTimestamp(), aud: 'all' }));
  await no('friends story with strangers by aud all', () => setDoc(doc(db, 'stories', X.newId()), { uid: a.uid, name: a.name, avatar: S.me.avatar, kind: 'v2', text: '', img: '', bg: 0, L, at: serverTimestamp(), aud: 'all', fr: [z.uid] }));
  await me(b);
  const seen = await ok('friend sees both', () => X.storiesNow());
  eq('friend story list', seen?.find(g => g.uid === a.uid)?.items.map(i => i.id).sort().join(), [s1, s2].sort().join());
  await ok('friend views friends story', () => setDoc(doc(db, 'stories', s2, 'views', b.uid), { name: b.name, at: serverTimestamp() }));
  await ok('story reaction', () => X.reactStory({ id: s2 }, '🔥'));
  await no('story reaction outside list', () => updateDoc(doc(db, 'stories', s2, 'views', b.uid), { r: '🍕' }));
  await me(z);
  await no('stranger reads friends story', () => getDoc(doc(db, 'stories', s2)));
  await ok('stranger reads public story', () => getDoc(doc(db, 'stories', s1)));
  await no('stranger counts a view on friends story', () => setDoc(doc(db, 'stories', s2, 'views', z.uid), { name: z.name, at: serverTimestamp() }));
  const zs = await ok('stranger story list', () => X.storiesNow());
  eq('stranger sees only the public one', zs?.find(g => g.uid === a.uid)?.items.map(i => i.id).join(), s1);
  await me(a);
  eq('owner sees reaction', (await X.storyViews(s2)).find(v => v.uid === b.uid)?.r, '🔥');

  // الرسائل: الصور بين الأصدقاء، والرد على القصة، والحذف للجميع
  await me(a);
  const m1 = await ok('dm text', () => O.sendDM(a.uid, a.name, fship, 'مرحبا'));
  const m2 = await ok('dm image', () => O.sendDM(a.uid, a.name, fship, '', { img: IMG }));
  await ok('story reply', () => O.sendDM(a.uid, a.name, fship, 'أحسنت', { story: { id: s1, text: 'قصتي' } }));
  const mref = id => doc(db, 'chats', O.pairId(a.uid, b.uid), 'messages', id);
  eq('image kept', (await getDoc(mref(m2))).data().img, IMG);
  await me(b);
  await no('unsend someone else message', () => O.unsendMsg(mref(m1)));
  await me(a);
  await ok('unsend own message', () => O.unsendMsg(mref(m2)));
  eq('unsent message', [(await getDoc(mref(m2))).data().del, 'img' in (await getDoc(mref(m2))).data()], [true, false]);

  // المجموعات: الصورة والهدف والرسالة المثبتة والكتم والأدوار
  const gid = await ok('group', () => O.createGroup(a.uid, { name: 'الكيمياء', desc: 'مراجعة', subject: 'الكيمياء', grade: 'السادس الإعدادي', pub: true, emoji: '⚗️', tint: '#B06BFF' }));
  await me(b); await ok('join', () => updateDoc(doc(db, 'groups', gid), { members: arrayUnion(b.uid) }));
  await me(c); await ok('join 2', () => updateDoc(doc(db, 'groups', gid), { members: arrayUnion(c.uid) }));
  const gm = await ok('group message', () => O.sendGroup(c.uid, c.name, gid, 'السلام عليكم'));
  await no('group image message', () => { const w = writeBatch(db); w.set(doc(collection(db, 'groups', gid, 'messages')), { by: c.uid, name: c.name, text: '', img: IMG, at: serverTimestamp(), react: {} }); return w.commit(); });
  await no('member pins', () => updateDoc(doc(db, 'groups', gid), { pin: gm }));
  await no('member sets goal', () => updateDoc(doc(db, 'groups', gid), { goal: 100 }));
  await me(a);
  await ok('admin pins a message', () => updateDoc(doc(db, 'groups', gid), { pin: gm }));
  await ok('admin sets goal', () => updateDoc(doc(db, 'groups', gid), { goal: 300 }));
  await no('goal too big', () => updateDoc(doc(db, 'groups', gid), { goal: 9000 }));
  await ok('promote b', () => updateDoc(doc(db, 'groups', gid), { mods: [b.uid] }));
  await ok('mute c', () => updateDoc(doc(db, 'groups', gid), { muted: [c.uid] }));
  await me(c); await no('muted member writes', () => O.sendGroup(c.uid, c.name, gid, 'مرحبا'));
  await me(b);
  await no('mod mutes the owner', () => updateDoc(doc(db, 'groups', gid), { muted: [c.uid, a.uid] }));
  await no('mod removes the owner mod list', () => updateDoc(doc(db, 'groups', gid), { mods: [] }));
  await ok('mod deletes a message for everyone', () => O.unsendMsg(doc(db, 'groups', gid, 'messages', gm)));
  await ok('group image square', () => updateDoc(doc(db, 'groups', gid), { img: IMG }));

  // آخر ظهور: للأصدقاء، والإخفاء متبادل
  await me(a); await ok('presence', () => setDoc(doc(db, 'presence', a.uid), { at: serverTimestamp(), hide: false, hideRead: false }));
  await me(b); await ok('friend reads presence', () => getDoc(doc(db, 'presence', a.uid)));
  await ok('b hides own', () => setDoc(doc(db, 'presence', b.uid), { at: serverTimestamp(), hide: true, hideRead: true }));
  await no('who hides does not see others', () => getDoc(doc(db, 'presence', a.uid)));
  await me(a); await no('hidden presence', () => getDoc(doc(db, 'presence', b.uid)));
  await me(z); await no('stranger reads presence', () => getDoc(doc(db, 'presence', a.uid)));
  await no('forged presence time', () => setDoc(doc(db, 'presence', z.uid), { at: Timestamp.fromMillis(Date.now() + 864e5), hide: false, hideRead: false }));

  // المحادثات المثبتة، والمكتومون
  await me(a);
  await ok('pinned chats', () => updateDoc(doc(db, 'users', a.uid), { pinnedChats: ['a', 'b', 'c', 'd', 'e'] }));
  await no('six pinned chats', () => updateDoc(doc(db, 'users', a.uid), { pinnedChats: ['a', 'b', 'c', 'd', 'e', 'f'] }));
  await ok('mute', () => X.toggleMute(c.uid, c.name));
  eq('mute list', [...await X.mutes()], [c.uid]);
  await me(b); await no('read someone else mute list', () => getDoc(doc(db, 'users', a.uid, 'lists', 'mute')));

  // البلاغات بحقولها الجديدة، والقرار
  await me(b);
  const rp = await ok('report a comment', () => X.report({ type: 'comment', ref: `posts/${h1}/comments/${cs[3]}`, uid: a.uid, name: a.name, kind: 'إساءة', note: 'ألفاظ', content: 'جواب 3' }));
  await no('report type outside list', () => X.report({ type: 'ad', uid: a.uid, name: a.name, kind: 'إساءة' }));
  await no('student decides a report', () => updateDoc(rp, { status: 'done', result: 'حُذف' }));
  await me(owner); await ok('owner decides a report', () => updateDoc(rp, { status: 'done', result: 'حُذف التعليق', doneBy: owner.uid, doneAt: serverTimestamp() }));

  // الحساب الجديد: حد يومي، بلا صور، بلا إنشاء مجموعات
  await ok('new account window on', () => CFG(owner, { newHours: 48 }));
  await me(c);
  await ok('new account post 1', () => X.createPost(X.newId(), { kind: 'note', text: 'أول منشور' }));
  await ok('new account post 2', () => X.createPost(X.newId(), { kind: 'note', text: 'ثاني منشور' }));
  await no('new account post 3', () => X.createPost(X.newId(), { kind: 'note', text: 'ثالث' }));
  await no('new account post without the counter', () => setDoc(X.P(X.newId()), { uid: c.uid, name: c.name, avatar: S.me.avatar, color: 'default', kind: 'note', text: 'x', img: '', desc: '', tags: [], words: [], qid: '', gold: false, hid: false, why: '', rx: { c: 0, h: 0, f: 0, m: 0, s: 0 }, nc: 0, lc: '', at: serverTimestamp(), ed: null, log: '' }));
  await no('new account image', () => X.createPost(X.newId(), { kind: 'meme', text: '', img: IMG }));
  await no('new account group', () => O.createGroup(c.uid, { name: 'مجموعتي', desc: '', subject: '', grade: '', pub: true }));
  await ok('new account comment 1', () => X.addComment(h2, X.newId(), 'تعليق'));
  await ok('new account comment 2', () => X.addComment(h2, X.newId(), 'تعليق ثانٍ'));
  await no('new account comment 3', () => X.addComment(h2, X.newId(), 'تعليق ثالث'));
  await no('quota counter reset', () => setDoc(doc(db, 'users', c.uid, 'quota', String(O.today())), { p: 0, c: 0 }));
  await me(owner); await ok('new account window off', () => CFG(owner, { newHours: 0 }));
}

console.log(`v26: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
