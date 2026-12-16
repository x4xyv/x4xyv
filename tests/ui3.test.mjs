import { register } from 'node:module'; register('./uihooks.mjs', import.meta.url);
import { JSDOM, VirtualConsole } from 'jsdom'; import 'fake-indexeddb/auto'; import { readFileSync } from 'node:fs';
const PUB = process.env.PUB, PROJECT = 'x4xyv-b2abb';
const dom = new JSDOM(readFileSync(PUB + '/index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'http://localhost/?emu=1', pretendToBeVisual: true, virtualConsole: new VirtualConsole() }), w = dom.window;
const nodeFetch = globalThis.fetch;
for (const k of ['window', 'document', 'location', 'localStorage', 'sessionStorage', 'HTMLElement', 'Event', 'FormData', 'getComputedStyle', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'EventTarget', 'CustomEvent', 'DOMParser', 'history', 'FileReader', 'AbortController']) Object.defineProperty(globalThis, k, { value: k === 'window' ? w : w[k], configurable: true, writable: true });
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test', language: 'ar', clipboard: { writeText: async () => {} } }, configurable: true });
globalThis.addEventListener = w.addEventListener.bind(w); globalThis.scrollTo = () => {}; globalThis.innerHeight = 800; globalThis.devicePixelRatio = 2; globalThis.scrollY = 0; globalThis.print = () => {}; globalThis.matchMedia = () => ({ matches: false });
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



for (let i = 0; i < 6; i++) {
  await visit('#/notes'); await click('#new'); await submit($('dialog form'), { title: 'ملاحظة ' + i }, 500); await click('dialog[open] [data-f=""]', 1500); await until(() => $('textarea[name=body]')); $('textarea[name=body]').value = 'V=IR ' + i; $('#view form').dispatchEvent(new w.Event('input'));
  const t = Date.now(), ok = await until(() => $('#st').textContent === 'محفوظة', 100); const r = await nodeFetch(`${H}/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}/notes/${location.hash.split('/')[2]}`, { headers: { Authorization: 'Bearer owner' } }).then(x => x.json()); console.log(i, ok, Date.now() - t + 'ms', r.fields?.body?.stringValue);
}
console.log('errors', errs.length); process.exit(0);