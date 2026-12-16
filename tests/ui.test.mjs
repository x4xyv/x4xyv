import { register } from 'node:module'; register('./uihooks.mjs', import.meta.url);
import { JSDOM, VirtualConsole } from 'jsdom'; import 'fake-indexeddb/auto'; import { readFileSync } from 'node:fs';
const PUB = process.env.PUB, PROJECT = 'x4xyv-b2abb';
const dom = new JSDOM(readFileSync(PUB + '/index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'http://localhost/?emu=1', pretendToBeVisual: true, virtualConsole: new VirtualConsole() }), w = dom.window;
const nodeFetch = globalThis.fetch;
for (const k of ['window', 'document', 'location', 'localStorage', 'sessionStorage', 'HTMLElement', 'Event', 'FormData', 'getComputedStyle', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'EventTarget', 'CustomEvent', 'DOMParser', 'history', 'FileReader', 'AbortController']) Object.defineProperty(globalThis, k, { value: k === 'window' ? w : w[k], configurable: true, writable: true });
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test', language: 'ar', clipboard: { writeText: async () => {} } }, configurable: true });
globalThis.addEventListener = w.addEventListener.bind(w); globalThis.scrollTo = () => {}; globalThis.innerHeight = 800; globalThis.innerWidth = 400; globalThis.devicePixelRatio = 2; globalThis.scrollY = 0; globalThis.print = () => {}; globalThis.matchMedia = () => ({ matches: false });
w.Element.prototype.scrollIntoView = () => {};
// jsdom لا يعرف المراقبين: كل صفحة PDF تُعد ظاهرة
w.IntersectionObserver = globalThis.IntersectionObserver = class { constructor(f) { this.f = f; } observe(e) { setTimeout(() => this.f([{ target: e, isIntersecting: true }]), 0); } disconnect() {} };
w.ResizeObserver = globalThis.ResizeObserver = class { observe() {} disconnect() {} }; globalThis.screen = w.screen; w.open = globalThis.open = () => {}; globalThis.URL.createObjectURL ??= () => 'blob:x';
w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; w.HTMLDialogElement.prototype.close = function () { if (this.hasAttribute('open')) { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); } };
w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 10 })), set: (t, k, v) => (t[k] = v, true) }); w.HTMLCanvasElement.prototype.toBlob = function (f) { f(new Blob(['x'], { type: 'image/png' })); };
globalThis.fetch = (u, o) => (typeof u === 'string' && u.startsWith('/') ? Promise.resolve(new Response(readFileSync(PUB + u))) : nodeFetch(u, o));
import { appendFileSync } from "node:fs"; const LOG = process.env.LOG; console.log = (...a) => appendFileSync(LOG, a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" ") + "\n");
const errs = []; let where = 'boot';
const rec = e => { const m = String(e?.stack || e).split('\n').slice(0, 3).join(' | ').slice(0, 400); if (!errs.some(x => x[1] === m)) { errs.push([where, m]); console.log("ERR", where, "::", m); } };
process.on('unhandledRejection', rec); process.on('uncaughtException', rec); w.addEventListener('error', e => rec(e.error || e.message));
const ce = console.error, cw = console.warn; console.error = (...a) => rec(a.find(x => x instanceof Error) || a.join(' ')); console.warn = (...a) => { const e = a.find(x => x instanceof Error || x?.code); if (e && e.constructor.name !== 'OpError') rec(e); else if (a[0] === 'listen') rec(a.join(' ')); };
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, n = 100) => { for (let i = 0; i < n; i++) { if (f()) return true; await sleep(100); } return false; };
const H = 'http://127.0.0.1:8080', enc = v => v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: v };
const admin = async (p, d, merge) => { const m = merge ? '?' + Object.keys(d).map(k => `updateMask.fieldPaths=${k}`).join('&') : '', r = await nodeFetch(`${H}/v1/projects/${PROJECT}/databases/(default)/documents/${p}${m}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }); if (!r.ok) throw new Error(await r.text()); };
const click = async (q, ms = 500) => { const b = typeof q === 'string' ? $(q) : q; if (!b) throw new Error('no element ' + q); b.click(); await sleep(ms); };
const submit = async (f, v = {}, ms = 900) => { for (const [k, x] of Object.entries(v)) f.elements[k].value = x; const b = f.querySelector('button.pri, button:not([type=button])'); f.dispatchEvent(Object.assign(new w.SubmitEvent('submit', { cancelable: true, bubbles: true, submitter: b }))); await sleep(ms); };
const visit = async h => { where = h; location.hash = h + (location.hash === h ? '/' : ''); await sleep(120); const ok = await until(() => $('#view') && !$('#view .sk')); const t = ($('#view')?.textContent || '').replace(/\s+/g, ' ').trim(); if (!ok) rec('still loading: ' + h); if (t.includes('تعذر فتح هذه الصفحة')) rec('page failed ' + h); if (/undefined|\[object|NaN|null/.test(t)) rec(`bad text in ${h}: ` + t.match(/.{0,40}(undefined|\[object|NaN|null).{0,40}/)[0]); return t; };

await import(PUB + '/js/app.js');
const st = await import(PUB + '/js/store.js');
if (!(await until(() => $('.auth form')))) { console.log('no sign-in screen'); console.log(errs); process.exit(1); }
const EMAIL = `ui${Date.now()}@t.co`, AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake';
const su = await (await nodeFetch(AUTH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: 'secret12', returnSecureToken: true }) })).json();
await admin('users/' + su.localId, { settings: {}, fcmTokens: [], seen: new Date(), telegram: { id: 7001, username: 'zainab_t', name: 'زينب', at: new Date() } }); // يكتبه البوت عند الدخول برمزه
{ const fb = await import(PUB + '/js/fb.js'); await fb.authApi.signInWithEmailAndPassword(fb.auth, EMAIL, 'secret12'); await sleep(1500); }
await until(() => $('.auth [name=name]')); await submit($('.auth form'), { name: 'زينب', grade: 'السادس الإعدادي', province: 'بغداد' }, 1500);
await until(() => st.S.me && $('#view')); const uid = st.S.uid; console.log('signed in', !!uid, st.S.me?.name);
// بيانات مساعدة: طالب آخر، صداقة، محتوى
const day = Math.floor((Date.now() + 10800000) / 864e5), prof = (n, x = {}) => ({ name: n, avatar: '🦊', tag: 'ABC234', grade: 'السادس الإعدادي', branch: '', province: 'بغداد', bio: 'نبذة', color: 'c_gold', sticker: 's_crown', stars: 900, totalSec: 90000, daySec: 7200, dayNum: day, weekSec: 9000, weekNum: Math.floor((day + 6) / 7), seasonSec: 80000, seasonId: 's1', streak: 4, bestStreak: 9, lastDay: day, freezeDay: 0, sessions: 20, cancels: 1, exams: 2, farmDay: 0, farmSold: 0, schoolId: '', schoolName: '', banned: false, createdAt: new Date(), lastOp: { id: 'init', t: 'init', ref: '', d: 20, sec: 0, at: new Date() }, ...x });
const O2 = 'zzz_other', pair = [uid, O2].sort(); await admin('profiles/' + O2, prof('أحمد <b>اختبار</b>')); await admin(`users/${O2}/ach/h10`, { at: new Date() });
await admin('friendships/' + pair.join('_'), { users: pair, by: O2, names: { [uid]: 'زينب', [O2]: 'أحمد' }, status: 'accepted', at: new Date() });
await admin('announcements/n1', { title: 'أهلاً', body: 'نص التبليغ', kind: 'إعلان', pinned: true, toTelegram: false, sent: false, by: 'الإدارة', at: new Date() }); await admin('library/l1', { yt: 'abcdefghijk', list: '', title: 'محاضرة المتسعات', teacher: 'أ. سعد', subject: 'الفيزياء', grade: '', chapter: 'الأول', at: new Date() });
await admin(`users/${uid}/inbox/i1`, { title: 'جائزة', body: 'ربحت', url: '#/stats', type: 'star', read: false, at: new Date() }); await admin(`users/${uid}/warnings/w1`, { kind: 'أخرى', reason: 'تجربة', at: new Date(), by: 'x', appeal: '' });
await admin(`live/${O2}`, { uid: O2, name: 'أحمد', avatar: '🦊', subject: 'الكيمياء', mode: 'timer', focus: 'normal', planSec: 3600, workMin: 0, breakMin: 0, startedAt: new Date(), sid: 'abcdefabcdef', pub: true, pausedAt: null, pausedMs: 0 });
const sch = { name: 'ثانوية النور', kind: 'ثانوية', gov: 'أهلية', province: 'بغداد', owner: O2, ownerName: 'أحمد', members: 1, cap: 30, weekSec: 5000, weekNum: Math.floor((day + 6) / 7), prevSec: 100, prevWeek: 1, totalSec: 50000, at: new Date() }; await admin('schools/sc1', sch);
await admin(`duels/d1`, { users: [O2, uid], from: O2, to: uid, names: { [uid]: 'زينب', [O2]: 'أحمد' }, days: 3, status: 'active', startDay: day, endDay: day + 2, at: new Date(), notified: true }); await admin(`duels/d2`, { users: [O2, uid], from: O2, to: uid, names: { [uid]: 'زينب', [O2]: 'أحمد' }, days: 1, status: 'pending', startDay: 0, endDay: 0, at: new Date(), notified: true });
await admin('groups/ABCDEFGH', { name: 'مجموعة عامة', desc: 'و', subject: '', grade: '', pub: true, owner: O2, members: [O2], bot: false, last: '', lastAt: new Date(), lastBy: '', at: new Date() });
const now = Math.floor(Date.now() / 1000); await admin('config/bot', { beat: new Date() }); await admin('challenges/current', { status: 'active', challengeId: 'ch1', endAtUnix: now + 900, joinUntilUnix: now + 600, durationSeconds: 3000, count: 3, nextAtUnix: now + 1500 });
await admin('profiles/' + uid, { stars: 8000 }, true);
// المرحلة 5: مواجهات وموسم منشور وموسم بنتائج نهائية
const side = (id, name, members) => ({ id, name, members });
await admin('contests/k1', { type: 'solo', from: O2, to: uid, a: side(O2, 'أحمد', [O2]), b: side(uid, 'زينب', [uid]), users: [O2, uid, O2, uid], days: 3, crit: 'total', status: 'active', startDay: day - 1, endDay: day + 1, winner: '', paid: false, reason: '', at: new Date() });
await admin('contests/k2', { type: 'group', from: O2, to: uid, a: side('ABCDEFGH', 'مجموعة عامة', [O2]), b: side('ZZZZ1111', 'مجموعتي', []), users: [O2, uid], days: 7, crit: 'avg', status: 'pending', startDay: 0, endDay: 0, winner: '', paid: false, reason: '', at: new Date() });
await admin('contests/k3', { type: 'solo', from: uid, to: O2, a: side(uid, 'زينب', [uid]), b: side(O2, 'أحمد', [O2]), users: [uid, O2, uid, O2], days: 1, crit: 'total', status: 'done', startDay: day - 4, endDay: day - 4, winner: uid, paid: false, reason: '', at: new Date(Date.now() - 4 * 864e5) });
await admin(`days/${O2}_${day - 1}`, { uid: O2, dayNum: day - 1, sec: 5400, sessions: 2, at: new Date() });
const SE = (o = {}) => ({ name: 'موسم أبطال السادس', desc: 'منافسة رسمية على ساعات الدراسة', ann: '## 🏆 الجوائز\n- **الأول:** هاتف ذكي\n- الثاني: 100 ألف دينار\n\nتُسلَّم بعد تثبيت النتائج.', cover: '', imgs: [], grades: ['السادس الإعدادي'], branches: [], provinces: [], school: '', schoolName: '', kinds: ['solo', 'group', 'inst'], join: 'opt', regAt: new Date(Date.now() - 864e5 * 3), startAt: new Date(Date.now() - 864e5 * 2), endAt: new Date(Date.now() + 864e5 * 40), status: 'live', note: '', top: 50, by: O2, at: new Date(), log: 'seed', ...o });
await admin('seasons/se1', SE());
await admin('seasons/se1/players/' + O2, { uid: O2, name: 'أحمد', avatar: '🦊', grade: 'السادس الإعدادي', branch: '', province: 'بغداد', school: 'sc1', schoolName: 'ثانوية النور', base: 0, sec: 7200, at: new Date() });
await admin('seasons/se1/teams/ABCDEFGH', { gid: 'ABCDEFGH', name: 'مجموعة عامة', lead: O2, members: [O2], at: new Date() });
await admin('seasons/se2', SE({ name: 'موسم الخريف', status: 'final', join: 'auto', endAt: new Date(Date.now() - 864e5) , regAt: new Date(Date.now() - 864e5 * 30), startAt: new Date(Date.now() - 864e5 * 29) }));
await admin('seasons/se2/results/solo', { rows: [{ id: uid, name: 'زينب', avatar: '🦉', sec: 90000, rank: 1, sub: 'بغداد' }, { id: O2, name: 'أحمد', avatar: '🦊', sec: 7200, rank: 2, sub: 'بغداد' }], n: 2, by: O2, at: new Date(), log: 'seed' });
await admin('seasons/se2/prizes/p1', { kind: 'solo', target: uid, uid, name: 'زينب', rank: 1, prize: 'هاتف ذكي', status: 'done', deliveredAt: new Date(), confirmed: false, confirmedAt: null, notes: '', stars: 50, starsPaid: false, by: O2, at: new Date(), log: 'seed' });
// المرحلة 6: منشورات وتعليق وقصة ومجموعة خاصة برمز وبلاغ
const IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
const PO = (id, o = {}) => admin('posts/' + id, { uid: O2, name: 'أحمد', avatar: '🦊', color: 'c_gold', kind: 'note', text: 'ملخص الفصل الأول #فيزياء\nالقانون الأول مهم جداً', img: '', desc: '', tags: ['فيزياء'], words: ['#فيزياء', 'ملخص', 'الفصل', 'الاول'], qid: '', gold: false, hid: false, why: '', rx: { f: 2, c: 1, s: 0 }, nc: 1, lc: 'cmt000000001', at: new Date(), ed: null, log: '', ...o });
await PO('pst000000001', { gold: true });
await PO('pst000000002', { kind: 'meme', text: '', img: IMG, desc: 'لقطة من المراجعة', tags: [], words: [], rx: { f: 0, c: 0, s: 3 }, nc: 0, lc: '', at: new Date(Date.now() - 3600e3) });
await PO('pst000000003', { uid, name: 'زينب', avatar: st.S.me.avatar, color: 'default', kind: 'vent', text: 'أتفق تماماً', qid: 'pst000000001', tags: [], words: [], rx: { f: 0, c: 0, s: 0 }, nc: 0, lc: '' });
await admin('posts/pst000000001/comments/cmt000000001', { uid: O2, name: 'أحمد', avatar: '🦊', re: '', text: 'شرح ممتاز', at: new Date(), ed: null });
await admin('stories/sty000000001', { uid: O2, name: 'أحمد', avatar: '🦊', kind: 'win', text: 'أنهيت 4 ساعات اليوم', img: '', bg: 'c', at: new Date() });
await admin(`users/${uid}/saved/pst000000002`, { at: new Date() });
await admin('reports/r1', { by: O2, target: uid, targetName: 'زينب', kind: 'محتوى غير مناسب', ref: 'posts/pst000000003', text: 'تجربة', status: 'new', at: new Date(), notified: false });
const G = (o = {}) => ({ name: 'مذاكرة الفيزياء', desc: 'خاصة', subject: 'الفيزياء', grade: '', pub: false, rot: true, ask: false, mods: [], owner: O2, members: [O2], bot: false, last: '', lastAt: new Date(), lastBy: '', at: new Date(), ...o });
await admin('groups/PRIV0001', G({ owner: uid, members: [uid, O2], mods: [O2] })); await admin('groups/PRIV0001/secret/code', { code: 'KEYA2345', at: new Date() }); await admin('groupCodes/KEYA2345', { gid: 'PRIV0001', at: new Date() });
await admin('groups/JOIN0001', G({ name: 'تحدي الكيمياء' })); await admin('groupCodes/KEYB2345', { gid: 'JOIN0001', at: new Date() });
await admin('groups/ASK00001', G({ name: 'نادي الرياضيات', pub: true, rot: false, ask: true }));

// جلسة كاملة من الواجهة
await visit('#/timer'); await click('#start', 1200); where = 'session'; if (!st.S.live) rec('session did not start'); await admin(`live/${uid}`, { startedAt: new Date(Date.now() - 3700e3) }, true); await sleep(1500); await click('#view [data-f]', 1800); console.log('session saved', st.S.me.totalSec, $('dialog')?.textContent.replace(/\s+/g, ' ').slice(0, 90)); $$('dialog').forEach(d => d.close());
const routes = ['#/', '#/learn', '#/compete', '#/world', '#/top/hours/groups', '#/top/hours/schools/season', '#/top/hours/provinces/all', '#/top/stars/day', '#/top/stars/groups/all', '#/live', '#/tasks', '#/schedule', '#/stats', '#/stats/log', '#/stats/stars', '#/ach', '#/certs', '#/comp', '#/commit', '#/duels', '#/duels/in', '#/duels/out', '#/duels/archive', '#/duels/c/k1', '#/duels/c/k2', '#/duels/c/k3', '#/duels/new/solo/' + O2, '#/duels/bot', '#/seasons/se1', '#/seasons/se1/group', '#/seasons/se1/inst', '#/seasons/se2', '#/schools', '#/schools/sc1', '#/farm', '#/planet', '#/shop', '#/shop/color', '#/shop/sticker', '#/shop/shape', '#/shop/tool', '#/shop/perk', '#/shop/theme', '#/shop/mine', '#/tube', '#/tube/abcdefghijk', '#/exams', '#/exams/new', '#/exams/wrong', '#/exams/mine', '#/notes', '#/files', '#/files/photo', '#/files/draw', '#/people', '#/people/chats', '#/people/groups', '#/people/friends', '#/people/friends/in', '#/people/friends/out', '#/people/live', '#/people/more', '#/people/saved', '#/people/mine', '#/people/stories', '#/people/blocked', '#/people/p/pst000000001', '#/people/p/pst000000003', '#/people/tag/فيزياء', '#/people/q/ملخص', '#/people/g/PRIV0001', '#/people/g/ASK00001', '#/people/g/ABCDEFGH', '#/chat/' + pair.join('_'), '#/u/' + O2, '#/parent', '#/top', '#/top/week', '#/top/season', '#/top/stars', '#/top/schools', '#/news', '#/news/inbox', '#/me', '#/link', '#/block', '#/support', '#/admin'];
await visit('#/admin'); await admin('admins/' + uid, { role: 'owner', name: 'زينب', at: new Date() }); await sleep(800);
const SKIP = /تسجيل الخروج|حذف الحساب|إيقاف الحساب|حذف المجموعة/;
for (const h of [...routes, '#/admin/app', '#/tube/mine', '#/tube/lib', '#/tube/fav', '#/tube/history', '#/notes/f/none', '#/files/photo', '#/files/folder/nope', '#/admin/users', '#/admin/users/' + O2, '#/admin/contests', '#/admin/contests/s', '#/admin/contests/obj', '#/admin/contests/cfg', '#/admin/contests/s/se1', '#/admin/contests/s/se2', '#/admin/contests/s/se1/edit', '#/admin/contests/s/new', '#/admin/req', '#/admin/community', '#/admin/community/h', '#/admin/community/l', '#/admin/community/cfg', '#/admin/content', '#/admin/eco', '#/admin/schools', '#/admin/roles', '#/admin/log']) {
  const t = await visit(h); if (process.env.V) console.log(h, '→', t.slice(0, 130));
  // ضغط كل زر يفتح نافذة أو يبدّل حالة
  const n = $$('#view button').length;
  for (let i = 0; i < Math.min(n, 40); i++) { const b = $$('#view button')[i]; if (!b || b.disabled || SKIP.test(b.textContent)) continue; where = `${h} [${b.textContent.trim().slice(0, 24) || b.getAttribute('aria-label')}]`; b.click(); await sleep(70); for (const d of $$('dialog')) { if (/undefined|\[object|NaN/.test(d.textContent)) rec('bad dialog text'); d.close(); } if (!location.hash.startsWith(h.split('/').slice(0, 2).join('/'))) { await visit(h); } }
  await sleep(150);
}
// تدفقات مهمة
where = 'flows'; const flow = async (n, f) => { where = n; try { await f(); console.log('ok  ', n); } catch (e) { rec(e); console.log('FAIL', n, e.message); } };
const must = (c, m) => { if (!c) throw new Error(m + ' / toast: ' + $('#toast').textContent); };
if (st.S.live) { const O = await import(PUB + '/js/ops.js'); await O.cancelSession(uid).catch(() => {}); }
await admin(`profiles/${uid}`, { daySec: 3700, dayNum: day }, true); await sleep(800);
await flow('task', async () => { await visit('#/tasks'); const i = $('#nt'); must(i, 'no input'); i.value = 'حل الفصل الأول'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(900); must($('#view').textContent.includes('حل الفصل الأول'), 'task missing'); await click('[data-i]', 500); await click('[data-i]', 500); must($$('#view .tk-li').length >= 3, 'ideas not added'); await click('#ok', 900); must($('#view .nb-ck'), 'not approved'); await click('#view .nb-ck', 600); must($('#undo') && !$('#undo').hidden, 'no undo'); await click('#ud', 600); must($('#view .nb-ck[aria-pressed=false]'), 'undo failed'); });
await flow('note', async () => { await visit('#/notes'); await click('#new'); await submit($('dialog form'), { title: 'قانون أوم' }, 500); await click('dialog[open] [data-f=""]', 1500); must(location.hash.length > 10, 'no nav'); await until(() => $('textarea[name=body]')); $('textarea[name=body]').value = 'V=IR'; $('#view form').dispatchEvent(new w.Event('input')); await sleep(1500); must($('#st').textContent === 'محفوظة', 'not saved: ' + $('#st').textContent); });
await flow('exam', async () => { await visit('#/exams/new/الفيزياء'); await click('[data-k=quick]'); await click('#go', 700); await until(() => $('#ok')); $$('#view input[type=radio]').forEach(r => r.click()); await click('#ok', 500); if ($('dialog [data-yes]')) await click('dialog [data-yes]'); $$('[data-v="1"]').forEach(b => b.click()); await click('#sv', 1500); await visit('#/exams'); must(/اختبار الفيزياء/.test($('#view').textContent), 'exam missing'); });
await flow('farm', async () => { await visit('#/farm'); if ($('[data-p]')) { await click('[data-p]'); await click('dialog [data-c=wheat]', 1200); must($('#view').textContent.includes('قمح'), 'not planted'); } });
await flow('dm', async () => { await admin('friendships/' + pair.join('_'), { users: pair, by: O2, names: { [uid]: 'زينب', [O2]: 'أحمد' }, status: 'accepted', at: new Date() }); await admin('profiles/' + O2, { banned: false }, true); await sleep(600); await visit('#/chat/' + pair.join('_')); must(await until(() => $('#c-chat.c-on #c-mi')), 'no chat'); const t = $('#c-mi'); t.value = 'مرحبا <img src=x onerror=alert(1)>'; t.dispatchEvent(new w.Event('input', { bubbles: true })); await click('#c-ms', 1800); must(await until(() => $('#c-cmg').textContent.includes('مرحبا <img')), 'msg missing'); must(!$('#c-cmg img'), 'XSS'); await click('#c-chat [data-cc]', 300); must(!$('#c-chat.c-on'), 'chat still open'); });
await flow('school join', async () => { await visit('#/schools/sc1'); if ($('[data-o=join]')) await click('[data-o=join]', 1500); must(st.S.me.schoolId, 'not joined'); });
await flow('challenge', async () => { await visit('#/duels/bot'); if ($('#j')) await click('#j', 1200); must(st.S.join, 'not joined'); await admin('challenges/current', { status: 'completed' }, true); must(await until(() => $('#alarm'), 40), 'no alarm'); await click('#alarm [data-a]', 1200); must(st.S.join.answer === 'done', 'no answer'); });
await flow('announcement', async () => { await visit('#/admin/content'); await click('#an'); await submit($('dialog form'), { title: 'عنوان جديد', body: 'نص' }, 1500); await visit('#/news'); must($('#view').textContent.includes('عنوان جديد'), 'news missing'); });
await flow('settings theme', async () => { await visit('#/themes'); await click('[data-id=darkcard]', 300); await click('[data-apply]', 800); must(document.documentElement.dataset.theme === 'dark', 'theme dark'); await click('[data-id=paper]', 300); await click('[data-apply]', 800); must(document.documentElement.dataset.theme === 'light', 'theme light'); });
await flow('parent code', async () => { await visit('#/parent'); await click('#inv', 1200); must($('dialog .score'), 'no code'); $$('dialog').forEach(d => d.close()); });
await flow('duel accept', async () => { await visit('#/duels'); if ($('[data-y]')) { await click('[data-y]', 1200); must(!$('[data-y]'), 'still pending'); } });
await flow('post', async () => { await visit('#/people'); await until(() => $('#c-fab')); await click('#c-fab', 300); await click('.c-sheet [data-k=note]', 300); const t = $('#c-tx'); must(t, 'no composer'); t.value = 'منشور من الاختبار #تجربة'; t.dispatchEvent(new w.Event('input', { bubbles: true })); must(!$('#c-go').disabled, 'publish disabled'); await click('#c-go', 2000); await until(() => $('#c-view').textContent.includes('منشور من الاختبار'), 40); must($('#c-view').textContent.includes('منشور من الاختبار'), 'post missing'); must(!localStorage.getItem('madar.draft.note'), 'draft kept'); });
await flow('react', async () => { await visit('#/people'); await until(() => $('.c-post[data-p=pst000000001] [data-rxm]')); const b = $('.c-post[data-p=pst000000001] [data-rxm]'); must(b, 'no reaction button'); await click(b, 1500); must($('.c-post[data-p=pst000000001] [data-rxm]').classList.contains('c-on'), 'not pressed'); });
await flow('comment', async () => { await visit('#/people/p/pst000000001'); must(await until(() => $('.c-sheet.c-on #c-cl') && $('#c-cl').textContent.includes('شرح ممتاز')), 'no comments'); const t = $('#c-ci'); t.value = 'تعليق من الاختبار'; t.dispatchEvent(new w.Event('input', { bubbles: true })); await click('#c-cs', 2000); must($('#c-cl').textContent.includes('تعليق من الاختبار'), 'comment missing'); });
await flow('story', async () => { await visit('#/people'); await until(() => $('#c-moons [data-add]')); await click('#c-moons [data-add]', 600); must($('#c-ed.c-on'), 'no story editor'); await click('#c-ed [data-ed=pub]', 2500); must(!$('#c-ed.c-on'), 'editor still open'); await visit('#/people/stories'); must(await until(() => $('.c-sheet.c-on') && $('.c-sheet').textContent.includes('قصتي اليوم')), 'story missing'); });
await flow('join by code', async () => { await visit('#/people/groups'); await until(() => $('[data-gj]')); await click('[data-gj]', 300); $('#c-gcd').value = 'KEYB2345'; await click('[data-gcj]', 2500); must(await until(() => $('.c-sheet.c-on [data-gch]')), 'not in group'); must($('.c-sheet').textContent.includes('تحدي الكيمياء'), 'wrong group'); });
await flow('report post', async () => { await visit('#/people'); must(await until(() => $('[data-pmn=pst000000002]')), 'no post menu'); await click('[data-pmn=pst000000002]', 300); await click('#c-mnu [data-mk=rep]', 400); must($('.c-sheet.c-on #c-rps'), 'no report sheet'); await click('.c-sheet [data-rk="0"]', 100); $('#c-rpx').value = 'تجربة بلاغ'; await click('#c-rps', 1500); must($('#c-ts').textContent.includes('وصل البلاغ'), 'report not sent'); });
// 2.5: التنقل الجديد، والقوائم بشكل الثيم، والمادة الحالية فقط
await flow('shell: five tabs, the bell and the top bar', async () => {
  await visit('#/');
  const t = $$('nav.tabs a[data-tab]').map(a => a.textContent.trim());
  must(t.join() === 'الدراسة,التعلم,المنافسة,كوكبك,حسابي', t.join());
  must(!$('nav.tabs .fab') && !$('nav.tabs [data-tab=news]') && !$('nav.tabs [data-tab=timer]'), 'old tabs');
  must($('#bar .ab-bell[href="#/news"]'), 'bell');
  must(await until(() => $('#abme').textContent.includes('@zainab_t')), 'handle ' + $('#abme').textContent);
  must($('#abme').textContent.includes(st.S.me.name) && $('#abme .av'), 'name ' + $('#abme').textContent);
  must(!$('#view a.tile[href="#/live"]') && $('#view a.tile[href="#/tasks"]'), 'home tiles');
  await visit('#/news'); must($('#bar .ab-bell').hasAttribute('aria-current'), 'bell current');
});
await flow('hubs list their sections', async () => {
  const L = async (h, want) => { await visit(h); const got = $$('#view a.tile').map(a => a.getAttribute('href')).join(); must(got === want, h + ' ' + got); };
  await L('#/learn', '#/tube,#/exams,#/notes,#/files');
  await L('#/compete', '#/top,#/duels,#/schools,#/ach,#/certs');
  must($('#view').textContent.includes('المؤسسات') && !$('#view').textContent.includes('المدارس'), 'renamed');
  await L('#/world', '#/farm,#/planet,#/shop,#/people');
  must($('#view h1').textContent === 'كوكبك' && $('nav.tabs [data-tab=world]').hasAttribute('aria-current'), 'world');
  await visit('#/top'); must($('nav.tabs [data-tab=compete]').hasAttribute('aria-current'), 'top under compete');
  await visit('#/tube'); must($('nav.tabs [data-tab=learn]').hasAttribute('aria-current'), 'tube under learn');
});
await flow('studying now: a green dot on each avatar', async () => {
  await admin(`live/${O2}`, { uid: O2, name: 'أحمد', avatar: '🦊', subject: 'الكيمياء', mode: 'timer', focus: 'normal', planSec: 3600, workMin: 0, breakMin: 0, startedAt: new Date(), sid: 'abcdefabcdef', pub: true, pausedAt: null, pausedMs: 0 });
  await visit('#/'); must(await until(() => $('#now .now-r .on-dot')), 'home dot');
  await visit('#/live'); must(await until(() => $('#view .li .avw .on-dot')), 'live dot');
});
await flow('themed pickers replace the native lists', async () => {
  await visit('#/me'); const sel = $('#view select[data-snd]'); must(sel && sel.classList.contains('fx'), 'not enhanced');
  const b = sel.previousElementSibling; must(b?.classList.contains('pick') && b.textContent.includes(sel.options[sel.selectedIndex].textContent.trim()), 'button');
  await click(b, 300); const ks = $$('dialog[open] .pk'); must(ks.length === sel.options.length, 'options ' + ks.length);
  const k = ks.find(x => x.getAttribute('aria-selected') !== 'true'), want = sel.options[+k.dataset.i].value; await click(k, 900);
  must(sel.value === want && !$('dialog[open] .pk') && b.textContent.includes(sel.options[sel.selectedIndex].textContent.trim()), 'not chosen');
  must(await until(() => st.S.priv?.settings?.[sel.dataset.snd] === want), 'not saved');
  sel.value = sel.options[0].value; must(b.textContent.includes(sel.options[0].textContent.trim()), 'value set by code');
});
await flow('leaderboards: the same branches in hours and in stars', async () => {
  const W = Math.floor((day + 6) / 7), B = (k, rows, o = {}) => admin('boards/' + k, { rows, day, week: W, season: 's1', at: new Date(), ...o });
  const TB = 'اليوم,الأسبوع,الموسم,كل الوقت,المجاميع,المؤسسات,المحافظات', tabs = () => $$('#view .seg a').map(a => a.textContent.trim()).join();
  await B('groups_hours_week', [{ id: 'PRIV0001', name: 'مذاكرة الفيزياء', pub: false, n: 2, lead: 'زينب', leadId: uid, school: 'ثانوية النور', v: 7200 }, { id: 'G2', name: 'نادي الرياضيات', pub: true, n: 3, lead: 'أحمد', leadId: O2, school: '', v: 3600 }]);
  let t = await visit('#/top/hours/groups'); must(tabs() === TB, tabs());
  const p1 = () => $('#view .lb-p.p1 .lb-nm')?.textContent.trim(), me1 = () => $('#view .lb-p.mine .lb-nm')?.textContent.trim();
  must(p1() === 'مذاكرة الفيزياء' && t.includes('القائد زينب') && t.includes('ثانوية النور') && t.includes('يتجدد كل 10 دقائق'), t.slice(0, 300));
  must($('#view .lb-per [aria-pressed=true]')?.textContent.includes('هذا الأسبوع') && $('#view .lb-p.mine'), 'period or mine');
  await B('provinces_stars_all', [{ id: 'البصرة', name: 'البصرة', n: 4, v: 900 }, { id: 'بغداد', name: 'بغداد', n: 5, v: 700 }]);
  t = await visit('#/top/stars/provinces/all'); must(tabs() === TB && p1() === 'البصرة' && me1() === 'بغداد', t.slice(0, 300));
  await B('students_stars_week', [{ id: O2, name: 'أحمد', avatar: '🦊', province: 'بغداد', grade: 'السادس الإعدادي', v: 300 }, { id: uid, name: st.S.me.name, avatar: '🦉', province: 'بغداد', grade: 'السادس الإعدادي', v: 120 }]);
  t = await visit('#/top/stars/week'); must(p1() === 'أحمد' && me1() === st.S.me.name, t.slice(0, 300));
  await B('students_stars_day', [{ id: O2, name: 'أحمد', v: 5 }], { day: day - 1 });
  t = await visit('#/top/stars/day'); must(t.includes('لم يُحدَّث هذا الترتيب') && !t.includes('أحمد'), 'stale ' + t.slice(0, 200));
  t = await visit('#/top/stars/all'); must(t.includes(st.S.me.name), 'balance fallback ' + t.slice(0, 200));
  t = await visit('#/top/stars/schools/season'); must(t.includes('القائمة فارغة'), 'empty board');
  t = await visit('#/top/week'); must(tabs() === TB && $('#view .seg a[aria-current]').textContent.trim() === 'الأسبوع', 'old link');
});
await flow('reports: who, what, the content itself and a direct link', async () => {
  await admin('posts/pst000000099', { uid: O2, name: 'أحمد', avatar: '🦊', color: 'default', kind: 'note', text: 'منشور للاختبار', img: '', desc: '', tags: [], words: [], rx: { f: 0, c: 0, s: 0 }, nc: 0, lc: '', at: new Date() });
  await admin('reports/r3', { by: uid, target: O2, targetName: 'أحمد', kind: 'محتوى غير مناسب', ref: 'posts/pst000000099', text: 'سبب البلاغ', status: 'new', at: new Date(), notified: true });
  await admin('reports/r4', { by: uid, target: O2, targetName: 'أحمد', kind: 'إساءة', ref: '', text: 'رسالة مسيئة', status: 'new', at: new Date(Date.now() - 6e4), notified: true });
  await visit('#/admin/community/r'); must(await until(() => $('#view .rp-c[data-id=r3]')), 'no card ' + $('#view').textContent.slice(0, 200));
  const c = () => $('#view .rp-c[data-id=r3]');
  must(c().textContent.includes('المُبلَّغ عنه') && c().textContent.includes('أحمد') && c().textContent.includes('المُبلِّغ') && c().textContent.includes(st.S.me.name) && c().textContent.includes('سبب البلاغ'), c().textContent);
  must(await until(() => c().querySelector('.rp-prev') && !c().querySelector('.rp-prev .sk')) && c().querySelector('.rp-prev').textContent.includes('منشور للاختبار'), 'preview ' + c().querySelector('.rp-prev')?.textContent);
  must(/بلاغات جديدة عن هذا الحساب/.test(c().textContent), 'count');
  await click('#view [data-rx=r4]', 1200); must(await until(() => !$('#view [data-rx=r4]')), 'not dismissed');
  await click('#view [data-f=dismissed]', 300); must($('#view .rp-c[data-id=r4]') && !$('#view .rp-c[data-id=r3]'), 'filter');
  await visit('#/admin/community/r/r3'); must(await until(() => $('dialog[open] [data-a=done]')), 'direct link did not open the review');
  await click('dialog[open] [data-a=done]', 1200); must(await until(() => !$('dialog[open] [data-a=done]')), 'not closed');
  await visit('#/admin/community/r'); await click('#view [data-f=done]', 300); must($('#view .rp-c[data-id=r3]')?.textContent.includes('عولج'), 'done');
});
await flow('subject: the current one and «مادة أخرى»', async () => {
  if (st.S.live) { const O = await import(PUB + '/js/ops.js'); await O.cancelSession(uid).catch(() => {}); await sleep(800); }
  await visit('#/timer'); must($('#subj') && !$('#view [data-s]'), 'all subjects shown');
  await click('#subj', 300); const b = $$('dialog[open] [data-s]').find(x => x.getAttribute('aria-pressed') !== 'true'); must(b, 'no list'); const s = b.dataset.s; await click(b, 300);
  must($('#subj').textContent.includes(s), 'not picked'); await click('dialog[open] [data-close]', 300); must(!$('dialog[open] [data-s]'), 'sheet still open');
});
console.log('\nerrors:', errs.length); errs.forEach(e => console.log('-', e[0], '::', e[1])); process.exit(0);
