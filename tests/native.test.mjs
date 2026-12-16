// الواجهة داخل تطبيق أندرويد: Capacitor مزيّف يسجّل كل نداء، ومحاكي Firebase حقيقي
import { register } from 'node:module'; register('./uihooks.mjs', import.meta.url);
import { JSDOM, VirtualConsole } from 'jsdom'; import 'fake-indexeddb/auto'; import { readFileSync, appendFileSync } from 'node:fs';
const PUB = process.env.PUB, PROJECT = 'x4xyv-b2abb', LOG = process.env.LOG;
const dom = new JSDOM(readFileSync(PUB + '/index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'http://localhost/?emu=1', pretendToBeVisual: true, virtualConsole: new VirtualConsole() }), w = dom.window;
const nodeFetch = globalThis.fetch;
for (const k of ['window', 'document', 'location', 'localStorage', 'sessionStorage', 'HTMLElement', 'Event', 'FormData', 'getComputedStyle', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'EventTarget', 'CustomEvent', 'DOMParser', 'history', 'AbortController', 'Image']) Object.defineProperty(globalThis, k, { value: k === 'window' ? w : w[k], configurable: true, writable: true });
// FileReader فوق Blob الخاص بـ Node
globalThis.FileReader = class { readAsDataURL(b) { b.arrayBuffer().then(a => { this.result = `data:${b.type};base64,${Buffer.from(a).toString('base64')}`; this.onload(); }); } };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test', language: 'ar', serviceWorker: { register: () => { throw new Error('service worker on native'); } } }, configurable: true });
globalThis.addEventListener = w.addEventListener.bind(w); globalThis.scrollTo = () => {}; globalThis.innerHeight = 800; globalThis.devicePixelRatio = 2; globalThis.scrollY = 0; globalThis.matchMedia = () => ({ matches: false });
globalThis.print = () => { throw new Error('browser print on native'); };
w.Element.prototype.scrollIntoView = () => {};
// jsdom لا يعرف المراقبين: كل صفحة PDF تُعد ظاهرة
w.IntersectionObserver = globalThis.IntersectionObserver = class { constructor(f) { this.f = f; } observe(e) { setTimeout(() => this.f([{ target: e, isIntersecting: true }]), 0); } disconnect() {} };
w.ResizeObserver = globalThis.ResizeObserver = class { observe() {} disconnect() {} }; globalThis.screen = w.screen; w.open = globalThis.open = () => { throw new Error('window.open on native'); };
w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; w.HTMLDialogElement.prototype.close = function () { if (this.hasAttribute('open')) { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); } };
w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => new Proxy({ width: 10 }, { get: (o, j) => (j in o ? o[j] : () => {}) })), set: (t, k, v) => (t[k] = v, true) }); w.HTMLCanvasElement.prototype.toBlob = function (f) { f(new Blob(['x'], { type: 'image/png' })); };
globalThis.fetch = (u, o) => (typeof u === 'string' && u.startsWith('/') ? Promise.resolve(new Response(readFileSync(PUB + u))) : nodeFetch(u, o));
let sounds = 0; w.AudioContext = class { state = 'running'; currentTime = 0; resume() {} createOscillator() { sounds++; return { frequency: {}, connect: x => x, start() {}, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: x => x }; } };

// ---- هاتف مزيّف ----
const calls = [], lis = {}, fire = async (p, e, d) => { for (const f of lis[`${p}.${e}`] || []) await f(d); };
const pending = new Map([[7, { id: 7 }], [1, { id: 1 }], [1004, { id: 1004 }]]), shown = new Map(), disk = new Map(); let grant = 'prompt', pushReady = true, guardEnabled = false;
const rec1 = (p, m, f) => async a => { calls.push([`${p}.${m}`, a]); return f?.(a); };
const plug = (p, o) => ({ addListener: (e, f) => { (lis[`${p}.${e}`] ??= []).push(f); return { remove() {} }; }, ...Object.fromEntries(Object.entries(o).map(([m, f]) => [m, rec1(p, m, f)])) });
globalThis.Capacitor = w.Capacitor = { isNativePlatform: () => true, Plugins: {
  App: plug('App', { minimizeApp: null }), SystemBars: plug('SystemBars', { setStyle: null }), Share: plug('Share', { share: null }), Clipboard: plug('Clipboard', { write: null }),
  Filesystem: plug('Filesystem', { writeFile: a => { disk.set(a.path, Buffer.from(a.data, 'base64')); return { uri: 'file:///cache/' + a.path }; }, appendFile: a => { disk.set(a.path, Buffer.concat([disk.get(a.path), Buffer.from(a.data, 'base64')])); } }),
  Madar: plug('Madar', { info: () => ({ push: pushReady }), awake: null, landscape: null, paint: null, settings: null, open: null, save: () => ({ saved: true }), print: () => { printed.push(document.body.className); },
    guard: () => ({ enabled: guardEnabled }), guardStatus: () => ({ enabled: guardEnabled, alive: guardEnabled }), guardSettings: () => { guardEnabled = true; }, focusCheck: () => ({ access: guardEnabled, alive: guardEnabled, battery: true, notify: true, maker: '', sdk: 34, sideload: false }), focusOpen: ({ what }) => { if (what === 'access') guardEnabled = true; return { opened: what }; }, apps: () => ({ apps: [{ pkg: 'com.facebook.katana', label: 'Facebook' }, { pkg: 'com.google.android.youtube', label: 'YouTube' }, { pkg: 'com.supercell.clashroyale', label: 'Clash Royale' }] }) }),
  PushNotifications: plug('PushNotifications', { register: () => { if (!pushReady) throw new Error('app crash: Firebase not initialized'); setTimeout(() => fire('PushNotifications', 'registration', { value: 'android-token' }), 5); } }),
  LocalNotifications: plug('LocalNotifications', {
    checkPermissions: () => ({ display: grant }), requestPermissions: () => ({ display: (grant = 'granted') }),
    getPending: () => ({ notifications: [...pending.values()] }), cancel: a => a.notifications.forEach(n => pending.delete(n.id)),
    schedule: a => { if (grant !== 'granted') throw new Error('no permission'); JSON.parse(JSON.stringify(a)).notifications.forEach(n => pending.set(n.id, n)); },
    getDeliveredNotifications: () => ({ notifications: [...shown.values()] }), removeDeliveredNotificationsById: a => a.ids.forEach(i => shown.delete(i)),
  }) } };
const printed = [], did = n => calls.filter(c => c[0] === n);
let hidden = false; Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true });
const setHidden = async h => { hidden = h; document.dispatchEvent(new w.Event('visibilitychange')); await sleep(150); };

const out = (...a) => appendFileSync(LOG, a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ') + '\n'); console.log = out;
let bad = 0, ok = 0; const errs = [];
const rec = e => { const m = String(e?.stack || e).split('\n').slice(0, 3).join(' | ').slice(0, 400); if (!errs.includes(m)) { errs.push(m); out('ERR', m); } };
process.on('unhandledRejection', rec); process.on('uncaughtException', rec); w.addEventListener('error', e => rec(e.error || e.message)); console.error = (...a) => rec(a.find(x => x instanceof Error) || a.join(' ')); console.warn = (...a) => rec(a.join(' '));
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, n = 100) => { for (let i = 0; i < n; i++) { if (f()) return true; await sleep(100); } return false; };
const t = (n, c, x = '') => { if (c) { ok++; out('ok  ', n); } else { bad++; out('FAIL', n, x); } };
const H = 'http://127.0.0.1:8080', enc = v => v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: v };
const admin = async (p, d, merge) => { const m = merge ? '?' + Object.keys(d).map(k => `updateMask.fieldPaths=${k}`).join('&') : '', r = await nodeFetch(`${H}/v1/projects/${PROJECT}/databases/(default)/documents/${p}${m}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }); if (!r.ok) throw new Error(await r.text()); };
const click = async (q, ms = 500) => { const b = typeof q === 'string' ? $(q) : q; if (!b) throw new Error('no element ' + q); b.click(); await sleep(ms); };
const submit = async (f, v = {}, ms = 900) => { for (const [k, x] of Object.entries(v)) f.elements[k].value = x; const b = f.querySelector('button.pri, button:not([type=button])'); f.dispatchEvent(Object.assign(new w.SubmitEvent('submit', { cancelable: true, bubbles: true, submitter: b }))); await sleep(ms); };
const visit = async h => { location.hash = h; await sleep(120); await until(() => $('#view') && !$('#view .sk')); };

await import(PUB + '/js/app.js');
const st = await import(PUB + '/js/store.js'), N = await import(PUB + '/js/notify.js'), ops = await import(PUB + '/js/ops.js');
await until(() => $('.auth form')); await sleep(200);
t('يبدأ دون عامل خدمة ويلوّن شريط الحالة', did('SystemBars.setStyle').length && did('Madar.paint').length);
t('منبّهات حساب سابق أُلغيت عند عدم وجود حساب، وبقي ما ليس لنا', !pending.has(1) && !pending.has(1004) && pending.has(7), [...pending.keys()]);

// رابط رمز الدخول من البوت والتطبيق مفتوح على شاشة الدخول
await fire('App', 'appUrlOpen', { url: 'http://localhost/#/link/ABCD2345' }); await sleep(300);
t('رابط رمز الدخول من تيليغرام يصل إلى شاشة الدخول', $('.auth form [name=c]')?.value === 'ABCD2345' && sessionStorage.getItem('linkCode') === 'ABCD2345', $('.auth form [name=c]')?.value);
await fire('App', 'appUrlOpen', { url: 'https://evil.example/#/link/EEEE2345' }); t('رابط موقع آخر لا يُقبل', sessionStorage.getItem('linkCode') === 'ABCD2345'); sessionStorage.removeItem('linkCode'); location.hash = '#/';
await fire('App', 'backButton', { canGoBack: true }); t('الرجوع في شاشة الدخول يصغّر التطبيق', did('App.minimizeApp').length === 1);

const EMAIL = `nt${Date.now()}@t.co`, AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake';
const su = await (await nodeFetch(AUTH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: 'secret12', returnSecureToken: true }) })).json();
await admin('users/' + su.localId, { settings: {}, fcmTokens: [], seen: new Date(), telegram: { id: 7001, username: 'zainab_t', name: 'زينب', at: new Date() } }); // يكتبه البوت عند الدخول برمزه
{ const fb = await import(PUB + '/js/fb.js'); await fb.authApi.signInWithEmailAndPassword(fb.auth, EMAIL, 'secret12'); await sleep(1500); }
await until(() => $('.auth [name=name]')); await submit($('.auth form'), { name: 'زينب', grade: 'السادس الإعدادي', province: 'بغداد' }, 1500);
await until(() => st.S.me && $('#view')); const uid = st.S.uid; await sleep(600);
t('لا يطلب رمز الإشعارات قبل الإذن', !did('PushNotifications.register').length);

// ---- الجلسة ----
await visit('#/timer'); t('لا مؤقت عائم في الهاتف', !$('#pip'));
localStorage.setItem('lastSession', JSON.stringify({ subject: 'الفيزياء', plan: 3600, cyc: '25/5', focus: 'normal' })); await visit('#/'); await visit('#/timer'); await click('#start', 1800);
t('بدأت الجلسة', !!st.S.live && st.S.live.workMin === 25, st.S.live);
t('طُلب إذن الإشعارات مرة', did('LocalNotifications.requestPermissions').length === 1);
t('الشاشة تبقى مضاءة', did('Madar.awake').at(-1)?.[1].on === true);
await until(() => st.S.priv?.fcmTokens?.includes('android-token'), 40);
t('رمز الجهاز وصل إلى الخادم فيراسله البوت', st.S.priv?.fcmTokens?.includes('android-token'), st.S.priv?.fcmTokens);
await sleep(500);
const start = st.S.live.startedAt.toMillis() - ops.clock.offset, mins = () => [...pending.values()].filter(n => n.schedule && n.id < 2000).map(n => [n.id, Math.round((Date.parse(n.schedule.at) - start) / 6000) / 10, n.channelId]).sort((a, b) => a[1] - b[1]);
t('ساعة بنمط 25/5 فيها 50 دقيقة صافية: استراحة 25، عودة 30، نهاية 55', st.S.live.planSec === 3000 && st.S.live.wallSec === 3600 && JSON.stringify(mins().map(x => [Math.round(x[1]), x[2]])) === JSON.stringify([[25, 'phase'], [30, 'phase'], [55, 'alarm']]), mins());
t('كل منبّه يوقظ الهاتف ويفتح صفحة الجلسة', [...pending.values()].filter(n => n.schedule && n.id < 2000).every(n => n.schedule.allowWhileIdle && n.extra.url === '/#/timer'));
// الأوقات نفسها كما تحسبها الواجهة ثانية بثانية
{
  const l = { ...st.S.live }, want = []; let prev = null;
  for (let s = 0; s < 9000; s++) { const x = ops.sessionState(l, l.startedAt.toMillis() + s * 1000), k = x.done ? 'done' : x.phase + x.round; if (prev && k !== prev) want.push([s, k]); prev = k; if (x.done) break; }
  const got = N.sessionAlerts(l).map(a => Math.round((a.at - start) / 1000)); t('المنبّهات تطابق حساب الواجهة', JSON.stringify(got) === JSON.stringify(want.map(x => x[0])), { got, want });
  for (const [plan, wm, bm] of [[1800, 0, 0], [5400, 50, 10], [6000, 25, 5], [14400, 10, 1], [300, 0, 0], [3000, 25, 25]]) {
    const k = { ...l, planSec: plan, workMin: wm, breakMin: bm, pausedMs: 61000 }, w2 = []; let p = null;
    for (let s = 61; s < 40000; s++) { const x = ops.sessionState(k, l.startedAt.toMillis() + s * 1000), q = x.done ? 'done' : x.phase + x.round; if (p && q !== p) w2.push(s); p = q; if (x.done) break; }
    const g = N.sessionAlerts(k), ids = g.map(a => a.id);
    t(`منبّهات ${plan / 60}د ${wm}/${bm} مع توقف سابق (${g.length})`, JSON.stringify(g.map(a => Math.round((a.at - start) / 1000))) === JSON.stringify(w2) && new Set(ids).size === ids.length && Math.max(...ids) < 1100, { g: g.length, w2 });
  }
}
await click('[data-p]', 1500); t('الإيقاف المؤقت يلغي المنبّهات', !mins().length, mins()); const before = did('LocalNotifications.schedule').length;
await click('[data-p]', 1800); t('الاستئناف يعيدها متأخرة بقدر التوقف', mins().length === 3 && did('LocalNotifications.schedule').length > before, mins());
const n0 = did('LocalNotifications.schedule').length; await ops.setLivePublic(uid, !st.S.live.pub); await sleep(700); t('تغيير لا يمس الوقت لا يعيد الجدولة', did('LocalNotifications.schedule').length === n0);

// تنتهي والتطبيق مفتوح
await admin(`live/${uid}`, { startedAt: new Date(Date.now() + ops.clock.offset - 3302e3), pausedMs: 4000 }, true); sounds = 0;
t('المنبّه يظهر في الواجهة المفتوحة ويرن', await until(() => $('#alarm'), 60) && sounds > 0); await sleep(300);
t('ويُلغى إشعار الهاتف فلا يرن الاثنان', !pending.has(1), mins());
await fire('App', 'backButton', { canGoBack: true }); await sleep(100); t('زر الرجوع يغلق المنبّه', !$('#alarm') && location.hash === '#/timer');

// تنتهي والتطبيق في الخلفية
sessionStorage.setItem('mark', st.S.live.sid + ':work2'); await setHidden(true); sounds = 0;
await admin(`live/${uid}`, { pausedMs: 0, startedAt: new Date(Date.now() + ops.clock.offset - 3298e3) }, true); await sleep(800);
t('والتطبيق مخفي يبقى إشعار الهاتف مجدولاً', pending.has(1), mins()); await sleep(2500);
t('ولا ترن الواجهة من الخلفية', !$('#alarm') && sounds === 0, sounds); shown.set(1, { id: 1 }); shown.set(55, { id: 55 });
await setHidden(false); t('عند العودة تظهر نافذة الحفظ دون رنين ثانٍ', !!$('#alarm') && sounds === 0, sounds);
t('ويزول إشعار الجلسة من الشريط وحده', !shown.has(1) && shown.has(55)); await fire('App', 'backButton', { canGoBack: true });
await visit('#/timer'); await click('#view [data-f]', 2000); t('حُفظت الجلسة بالوقت الصافي', !st.S.live && st.S.me.totalSec >= 3000, st.S.me.totalSec);
const dlg = $('dialog.sheet'); await click('#sh', 200); t('المشاركة بنافذة أندرويد', did('Share.share').length === 1 && did('Share.share')[0][1].text.includes('الفيزياء'));
await fire('App', 'backButton', { canGoBack: true }); t('زر الرجوع يغلق النافذة ولا يغادر الصفحة', dlg && !$('dialog.sheet') && location.hash === '#/timer');
t('لا منبّهات بعد الحفظ', !mins().length, mins()); t('تذكيرات الدراسة (2.6) في قناتها وحدها', [...pending.values()].filter(n => n.id >= 2000 && n.id < 2100).every(n => n.channelId === 'habit')); t('الشاشة تعود إلى إعدادها عند مغادرة المؤقت', (await visit('#/'), did('Madar.awake').at(-1)[1].on === false));

// ---- حجب التطبيقات في التركيز العميق ----
const FIVE = ['com.facebook.katana', 'com.facebook.orca', 'com.instagram.android', 'com.zhiliaoapp.musically', 'com.snapchat.android'];
const lastGuard = () => did('Madar.guard').at(-1)?.[1];
t('لا حجب في الجلسة العادية', !did('Madar.guard').some(c => c[1].on));
await visit('#/block'); t('صفحة الحجب تطلب تجهيز الحجب', !!$('#set') && $('#view').textContent.includes('جهّز الحجب'));
await click('#set', 400); t('شاشة التجهيز: كل صلاحية بحالتها، والمتابعة معطلة', $$('dialog .fs-i').length === 3 && !!$('dialog [data-open="access"]') && $('dialog #fs-go')?.disabled === true, $$('dialog .fs-i').length);
await click('dialog [data-open="access"]', 300); t('الإفصاح قبل تفعيل إمكانية الوصول', !!$('dialog #a11y-ok'));
await click('dialog #a11y-ok', 400); t('الزر يفتح إعدادات إمكانية الوصول', did('Madar.focusOpen').some(c => c[1].what === 'access'));
document.dispatchEvent(new w.Event('visibilitychange')); await sleep(500);
t('بعد العودة يُعاد الفحص وتكتمل الصلاحيات', $('dialog #fs-go')?.disabled === false);
await click('dialog #fs-go', 300); document.dispatchEvent(new w.Event('visibilitychange')); await sleep(400);
t('وبعد العودة: الحجب يعمل', $('#view').textContent.includes('الحجب يعمل على هذا الهاتف') && !$('#set'));
await click('#add', 600); t('اختيار من تطبيقات الهاتف دون المحجوبة أصلاً', $$('dialog .apps input').length === 2 && !$('dialog .apps input[value="com.facebook.katana"]'));
$('dialog .apps input[value="com.google.android.youtube"]').checked = true; await click('dialog #ok', 900);
t('حُفظت القائمة المضافة', JSON.stringify(st.S.priv.settings.blockExtra) === '["com.google.android.youtube"]' && $('#view').textContent.includes('YouTube'));
await admin(`profiles/${uid}`, { stars: 600 }, true); await sleep(500);
await ops.startSession(uid, { subject: 'الكيمياء', mode: 'timer', focus: 'deep', planSec: 3600 });
await until(() => lastGuard()?.on, 40);
const g1 = lastGuard(); t('التركيز العميق يشغّل الحجب بالخمسة وما أضافه الطالب', g1?.on && FIVE.every(x => g1.apps.includes(x)) && g1.apps.includes('com.google.android.youtube') && g1.until > Date.now() + 3600e3, g1);
await visit('#/');
{ const ev = new w.Event('madarblocked'); Object.assign(ev, { pkg: 'com.facebook.katana', label: 'Facebook' }); w.dispatchEvent(ev); await sleep(400); }
t('فتح تطبيق محجوب يعيد إلى المؤقت برسالة', location.hash === '#/timer' && $('#toast').textContent.includes('Facebook مقفل حتى نهاية الجلسة'), [location.hash, $('#toast').textContent]);
t('الحجب بجدول وقت الدراسة، والوضع الصارم يمنع الإعدادات', g1.strict === true && g1.windows?.length === 1 && Math.abs(g1.windows[0][1] - g1.windows[0][0] - 3600e3) < 2000 && g1.until === g1.windows[0][1] + 60e3, g1);
await sleep(300); t('في المؤقت: المحجوبة رمادية ومقفلة مع وقت فتحها', !!$('#lk .lk-grid.off') && $('#lk').textContent.includes('فيسبوك') && $('#lk').textContent.includes('تُفتح بعد نهاية الجلسة'), $('#lk')?.textContent);
await visit('#/block'); await click('[data-free=tiktok]', 300); await click('dialog [data-yes]', 1500);
t('إخراج تيك توك بخمسين نجمة', JSON.stringify(st.S.me.freeApps) === '["tiktok"]' && st.S.me.stars === 550, [st.S.me.freeApps, st.S.me.stars]);
await until(() => !lastGuard()?.apps.includes('com.zhiliaoapp.musically'), 30);
t('ويزول من الحجب في الجلسة الجارية', lastGuard().on && !lastGuard().apps.includes('com.zhiliaoapp.musically') && lastGuard().apps.includes('com.instagram.android'), lastGuard());
await ops.cancelSession(uid); await until(() => lastGuard()?.on === false, 40);
t('إلغاء الجلسة يوقف الحجب', lastGuard()?.on === false && lastGuard().apps.length === 0, lastGuard());
// الاستراحات مفتوحة: ساعة بنظام 25/5 وقتا دراسة، ثم «لا تحسب» تجعلها متواصلة حتى نهاية الساعة
await ops.startSession(uid, { subject: 'الكيمياء', mode: 'timer', focus: 'deep', planSec: 3000, wallSec: 3600, workMin: 25, breakMin: 5 });
await until(() => lastGuard()?.windows?.length === 2, 40);
{ const g = lastGuard(), [a, b] = g.windows; t('الاستراحة بين وقتي الدراسة مفتوحة', g.on && Math.round((b[0] - a[1]) / 6e4) === 5 && Math.round((a[1] - a[0]) / 6e4) === 25 && Math.round((b[1] - b[0]) / 6e4) === 25, g.windows); }
await admin(`profiles/${uid}`, { stars: 20 }, true); await admin(`live/${uid}`, { startedAt: new Date(Date.now() + ops.clock.offset - 180e3) }, true); await until(() => st.S.me.stars === 20, 40); await visit('#/timer'); await sleep(400); await click('#acts [data-c]', 500);
t('لا يكفي الرصيد: يظهر خيار «لا تحسب»', !!$('dialog #void') && $('dialog').textContent.includes('لا تحسب الوقت مع ساعات دراستي'));
await click('dialog #void', 400); await click('dialog [data-yes]', 1500);
t('«لا تحسب»: الجلسة متواصلة حتى نهاية الساعة', st.S.live?.void === true && await until(() => lastGuard()?.windows?.length === 1, 40) && Math.abs(lastGuard().windows[0][1] - lastGuard().windows[0][0] - 3600e3) < 3000, lastGuard());
t('المؤقت يقول إنها لا تُحسب', $('#view').textContent.includes('لا تُحسب') && !$('#acts [data-c]'), $('#view')?.textContent.slice(0, 200));
{ const s0 = st.S.live.startedAt.toMillis() - ops.clock.offset, al = [...pending.values()].filter(n => n.schedule).map(n => Math.round((Date.parse(n.schedule.at) - s0) / 6e4)); t('ومنبّه الهاتف عند نهاية الساعة فقط', al.length === 1 && al[0] === 60, al); }
await admin(`live/${uid}`, { startedAt: new Date(Date.now() + ops.clock.offset - 3602e3) }, true); await sleep(1500);
t('منبّه النهاية يقول إنها لم تُحسب', $('#alarm')?.textContent.includes('لم تُحسب'), $('#alarm')?.textContent); $('#alarm [data-x]')?.click();
await visit('#/timer'); await sleep(300); await click('#acts [data-c]', 1500);
t('بعد النهاية تُغلق دون احتساب', !st.S.live && await until(() => lastGuard()?.on === false, 40), st.S.live);

// ---- تحدي البوت ----
const now = () => Math.floor((Date.now() + ops.clock.offset) / 1000); await admin('config/bot', { beat: new Date() });
await admin('challenges/current', { status: 'active', challengeId: 'cn1', endAtUnix: now() + 900, joinUntilUnix: now() + 600, durationSeconds: 3000, count: 3, nextAtUnix: now() + 1500 }); await sleep(800);
t('لا منبّه لتحدٍّ لم يشترك فيه', !pending.has(2)); await visit('#/duels/bot'); await click('#j', 1500);
t('الاشتراك يجدول منبّه نهاية التحدي', pending.get(2)?.channelId === 'alarm' && pending.get(2)?.extra.url === '/#/duels/bot', pending.get(2));
await setHidden(true); await admin('challenges/current', { status: 'completed' }, true); await sleep(1200); t('البوت أعلن النهاية والتطبيق مخفي: يبقى منبّه الهاتف', pending.has(2));
await setHidden(false); t('وتنتظره نافذة تأكيد الإنجاز', !!$('#alarm')); await click('#alarm [data-a]', 1500); t('الإجابة وصلت إلى البوت وأُلغي المنبّه', st.S.join?.answer === 'done' && !pending.has(2), [...pending.keys()]);

// ---- الفتح من إشعار، والرجوع ----
await fire('LocalNotifications', 'localNotificationActionPerformed', { notification: { extra: { url: '/#/timer' } } }); await sleep(300); t('لمس إشعار الجلسة يفتح صفحتها', location.hash === '#/timer');
await fire('App', 'appUrlOpen', { url: 'http://localhost/#/news/inbox' }); await sleep(300); t('لمس رسالة البوت يفتح صفحتها', location.hash === '#/news/inbox');
const back = history.back; let backs = 0; history.back = () => { backs++; }; await fire('App', 'backButton', { canGoBack: true }); t('الرجوع من صفحة داخلية', backs === 1);
await fire('App', 'backButton', { canGoBack: false }); await sleep(200); t('فُتح من إشعار بلا تاريخ: الرجوع إلى الرئيسية', location.hash === '#/'); const m0 = did('App.minimizeApp').length; await fire('App', 'backButton', { canGoBack: true }); t('الرجوع من الرئيسية يصغّر', did('App.minimizeApp').length === m0 + 1 && backs === 1); history.back = back;

// ---- الملفات والطباعة والنسخ ----
const L = await import(PUB + '/js/local.js'), big = Buffer.alloc(2_000_001, 0); for (let i = 0; i < big.length; i++) big[i] = i % 251;
await L.files.add(uid, new Blob([big], { type: 'application/pdf' }), 'ملزمة: الفصل/1', 'file'); await visit('#/files'); await until(() => $('#view [data-o]')); await click('#view [data-o]', 600);
t('PDF يُفتح داخل التطبيق بصفحاته', await until(() => $$('dialog.viewer.v-pdf[open] .vw-page').length === 3 && $('#pg')?.textContent === '1 / 3'), $('dialog.viewer')?.textContent);
t('لا يُفتح ببرنامج آخر من نفسه', !did('Madar.open').length);
await click('dialog.viewer #vo', 1200);
const o = did('Madar.open')[0]?.[1]; t('ثم يُفتح ببرنامج الهاتف عند الطلب', o?.type === 'application/pdf' && o.uri.endsWith('.pdf'), o); t('ووصل كاملاً', [...disk.values()][0]?.equals(big) && did('Filesystem.appendFile').length === 2, [[...disk.keys()], [...disk.values()][0]?.length]);
$('dialog.viewer [data-close]').click(); await sleep(50); t('يُغلق القارئ', !$('dialog.viewer'));
await L.files.add(uid, new Blob(['BAD file'], { type: 'application/pdf' }), 'تالف', 'file'); await visit('#/files/file'); await until(() => $$('#view [data-o]').length === 2); await click('#view [data-o]', 600);
t('ملف تالف: رسالة واضحة', await until(() => $('dialog.viewer .vw-err')?.textContent.includes('تعذر عرض')), $('dialog.viewer')?.textContent); await visit('#/me'); await sleep(200); t('الانتقال يغلق القارئ', !$('dialog.viewer'));
await visit('#/files'); await sleep(300);
t('نص الصفحة عن حذف التطبيق', $('#view').textContent.includes('حذف التطبيق يحذفها'));
const ui = await import(PUB + '/js/ui.js'); ui.download('a.csv', 'س,1', 'text/csv'); await sleep(200); t('التنزيل بنافذة «حفظ باسم»', did('Madar.save')[0]?.[1].name === 'a.csv' && disk.get('out/a.csv')?.toString() === 'س,1' && $('#toast').textContent.includes('حُفظ الملف'));
await visit('#/me'); await click('#tag', 200); t('النسخ', did('Clipboard.write')[0]?.[1].string === (st.S.me.tg ? '@' + st.S.me.tg : st.S.me.tag)); // معرّف تيليغرام بدل الرمز منذ 2.5
const nat = await import(PUB + '/js/native.js'); await nat.printSheet('ورقة'); t('الطباعة بالنافذة وحدها ثم تعود الصفحة', printed[0] === 'pc' && !document.body.classList.contains('pc'), printed);
t('حالة الإشعارات في حسابي', $('#view').textContent.includes('إشعارات الهاتف مفعّلة') && !!$('#sys') && !$('#view').textContent.includes('المتصفح')); await click('#sys', 100); t('زر إعدادات الهاتف', did('Madar.settings').length === 1);
await visit('#/themes'); await click('[data-id=darkcard]', 300); await click('[data-apply]', 800); t('ثيم داكن يغيّر شريط الحالة', did('SystemBars.setStyle').at(-1)[1].style === 'DARK', did('SystemBars.setStyle').at(-1)); await click('[data-id=paper]', 300); await click('[data-apply]', 800); t('الورق يعيده فاتحاً', did('SystemBars.setStyle').at(-1)[1].style === 'LIGHT'); await visit('#/me');
grant = 'denied'; await setHidden(true); await setHidden(false); await sleep(200); t('منع الإشعارات من إعدادات الهاتف يظهر في حسابي', $('#view').textContent.includes('متوقفة من إعدادات الهاتف'));
grant = 'granted'; pushReady = false; await setHidden(true); await setHidden(false); await sleep(400); document.dispatchEvent(new w.Event('x')); st.emit('priv'); await sleep(100); t('دون google-services: لا انهيار، والنص صادق', $('#view').textContent.includes('رسائل البوت تجدها في التبليغات'));
await visit('#/tube/abcdefghijk'); await until(() => $('#hp')); await click('#hp', 200); t('لا دخول إلى يوتيوب لا يفيد التطبيق', $('#er .yerr') && !$('#er').innerHTML.includes('accounts.google'));
// 2.4.1: البوت يعلن آخر نسخة APK في config/bot.apk، والتطبيق يدل الطالب على التحديث
{ const V = (await import(PUB + '/js/config.js')).APP.version;
  await admin('config/bot', { apk: { version: V } }, true); await visit('#/'); await sleep(400); t('لا بطاقة تحديث للنسخة نفسها', !$('.upd'));
  await admin('config/bot', { apk: { version: '9.0.0' } }, true); await until(() => $('.upd'));
  t('نسخة أحدث: بطاقة في الرئيسية تفتح البوت', $('.upd a')?.href === 'https://t.me/Heksjsjs_bot?start=apk' && $('.upd').textContent.includes('9.0.0'), $('#nt')?.innerHTML);
  await visit('#/me'); t('وسطر «تحديث إلى» في حسابي', $$('#view a.li').some(a => a.href.endsWith('?start=apk') && a.textContent.includes('9.0.0')));
  await admin('config/bot', { apk: { version: '2.3.9' } }, true); await visit('#/'); await sleep(400); t('نسخة أقدم لا تظهر', !$('.upd'));
  await visit('#/me'); t('ولا سطر تنزيل في التطبيق نفسه', !$$('#view a.li').some(a => a.href.endsWith('?start=apk'))); }
await visit('#/me'); await click('#out', 300); await click('dialog [data-yes]', 1500); t('الخروج يحذف رمز الجهاز ويلغي المنبّهات', await until(() => $('.auth form')) && pending.size === 1 && pending.has(7), [...pending.keys()]);
out(`\n${ok} passed, ${bad} failed, errors ${errs.length}`); process.exit(bad || errs.length ? 1 : 0);
