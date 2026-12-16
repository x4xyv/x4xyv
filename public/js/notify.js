// أصوات المنبّه، إشعارات الجهاز، منبّهات أندرويد المجدولة، وتسجيل FCM.
import { app, updateDoc, arrayUnion, arrayRemove } from './fb.js';
import { APP } from './config.js';
import { R, clock, voidEnd } from './ops.js';
import { S, on, emit, setting } from './store.js';
import { native, P } from './native.js';

export const SOUNDS = {
  bell: ['جرس', [880, 1047, 1319, 1568], .17, 'triangle'], soft: ['هادئ', [523, 659, 784], .32, 'sine'],
  orbit: ['مدار', [392, 523, 392, 659], .22, 'triangle'], alert: ['إنذار', [988, 740, 988, 740, 988], .14, 'square'], none: ['دون صوت', [], 0, 'sine'],
};
let ctx, loop;
export function unlockAudio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}
export function play(id) {
  const [, notes, gap, type] = SOUNDS[id] || SOUNDS.bell;
  if (!notes.length) return;
  try {
    unlockAudio();
    const vol = setting('volume') / 100 * (type === 'square' ? .18 : .5);
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * gap;
      o.type = type; o.frequency.value = f; o.connect(g).connect(ctx.destination);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + gap * 1.5);
      o.start(t); o.stop(t + gap * 1.6);
    });
  } catch { /* المتصفح يمنع الصوت قبل أول لمسة */ }
}
export function playAlarm() {
  stopAlarm();
  if (native && document.hidden) return; // يرن إشعار الهاتف بدلاً منه
  const beat = () => { play(setting('sound')); if (setting('vibrate')) navigator.vibrate?.([400, 120, 400]); };
  let n = 0; beat();
  loop = setInterval(() => (++n > 40 ? stopAlarm() : beat()), 2600);
}
export function stopAlarm() { clearInterval(loop); navigator.vibrate?.(0); }

export async function notifyLocal(title, body, kind) {
  if (kind === 'break') play(setting('breakSound')); else if (kind === 'work') play(setting('sound'));
  if (native) return; // إشعاراته مجدولة أدناه
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  reg?.showNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'session', renotify: true, dir: 'rtl', lang: 'ar', data: { url: '/#/timer' } });
}

// ---- منبّهات أندرويد ----
// تُجدول في نظام الهاتف مع بدء الجلسة، فترن في وقتها وإن أُغلق التطبيق.
// الأرقام: 1 نهاية الجلسة، 2 نهاية التحدي (وهو نفسه في Notices.java)، و1000 فما فوق للاستراحات والجولات.
// slack: الواجهة المفتوحة تعرض منبّهها أولاً ثم تلغي المجدول، فلا يرن الاثنان
const END = 1, CHAL = 2, PHASE = 1000, SLACK = 3000;
const channel = (sound, ch) => (setting(sound) === 'none' ? 'quiet' : ch);
export function sessionAlerts(l = S.live) {
  if (!l?.startedAt || l.pausedAt) return [];
  const t0 = l.startedAt.toMillis() + l.pausedMs - clock.offset, w = l.workMin * 60, b = l.breakMin * 60;
  const rounds = w && b ? Math.ceil(l.planSec / w) : 1, out = [];
  const add = (id, sec, title, body, ch) => out.push({ id, at: t0 + sec * 1000, slack: SLACK, title, body, ch, url: '/#/timer' });
  if (l.void) { // لا تُحسب: منبّه واحد عند نهاية المدة الكلية
    return [{ id: END, at: voidEnd(l) - clock.offset, slack: SLACK, title: 'انتهت الجلسة', body: 'لم تُحسب كما اخترت، والتطبيقات مفتوحة الآن.', ch: channel('sound', 'alarm'), url: '/#/timer' }];
  }
  for (let i = 1; i < rounds; i++) {
    add(PHASE + i * 2, i * w + (i - 1) * b, 'وقت الاستراحة', `استرح ${l.breakMin} دقائق.`, channel('breakSound', 'phase'));
    add(PHASE + i * 2 + 1, i * (w + b), 'عودة إلى التركيز', `بدأت الجولة ${i + 1}.`, channel('sound', 'phase'));
  }
  // «ادرس حتى…»: الإشعار يحمل نهاية المشهد
  let ttl = 'اكتملت جلستك';
  try { const k = JSON.parse(localStorage.getItem('lastSession') || '{}'); if (k.mode === 'myst' && (k.sid === l.sid || k.pend)) ttl = { candle: 'انطفأت الشمعة', seed: 'أزهرت البذرة', cloud: 'أمطرت الغيمة', rocket: 'وصل الصاروخ', lock: 'فُتح القفل' }[k.myst] || ttl; } catch { /* */ }
  add(END, l.planSec + (rounds - 1) * b, ttl, `${l.subject}. احفظها لتُضاف إلى ساعاتك ونجومك.`, channel('sound', 'alarm'));
  return out;
}
export function challengeAlerts(c = S.challenge, join = S.join) {
  // البوت أعلن النهاية والتطبيق في الخلفية: يبقى منبّه الهاتف حتى يرن
  if (!join || join.answer || !(c?.status === 'active' || (c?.status === 'completed' && document.hidden))) return [];
  return [{ id: CHAL, at: c.endAtUnix * 1000 - clock.offset, slack: 20_000, title: '⏰ انتهى وقت التحدي', body: 'هل أكملته؟ افتح التطبيق للتأكيد.', ch: channel('sound', 'alarm'), url: '/#/duels/bot' }];
}
const kept = {}; // المجدول الآن: رقم الإشعار ← بصمته
let line = Promise.resolve();
const sync = (group, mine, list) => {
  line = line.then(async () => {
    const L = P.LocalNotifications, now = Date.now();
    list = list.filter(n => n.at + (document.hidden ? n.slack : 0) > now);
    // بعد إعادة فتح التطبيق لا نعرف ما جُدول قبلها، فنسأل النظام
    const have = kept[group] ?? new Map((await L.getPending()).notifications.filter(n => mine(n.id)).map(n => [n.id, '']));
    const want = new Map(list.map(n => [n.id, [Math.round(n.at / 1000), n.title, n.body, n.ch].join()]));
    const gone = [...have.keys()].filter(id => !want.has(id)), add = list.filter(n => have.get(n.id) !== want.get(n.id));
    if (gone.length) await L.cancel({ notifications: gone.map(id => ({ id })) });
    kept[group] = new Map([...have].filter(([id]) => want.has(id)));
    if (!add.length || await readPerm() !== 'granted') return;
    await L.schedule({ notifications: add.map(n => ({ id: n.id, title: n.title, body: n.body, channelId: n.ch, extra: { url: n.url }, ...(n.act ? { actionTypeId: n.act } : {}), schedule: { at: new Date(n.at + n.slack), allowWhileIdle: true } })) });
    kept[group] = want;
  }).catch(e => console.warn('alerts', e?.message));
  return line;
};
const inSession = id => id === END || (id >= PHASE && id < PHASE + 100);
export const planSession = () => (native ? sync('session', inSession, S.uid ? sessionAlerts() : []) : null);
const planChallenge = () => sync('challenge', id => id === CHAL, S.uid ? challengeAlerts() : []);
// تذكيرات الدراسة (habits.js) مجموعة مستقلة، وزر «ابدأ الجلسة» في الإشعار يفتح الرابط نفسه
let acts = null;
export function planGroup(group, mine, list) {
  if (!native) return null;
  acts ||= (async () => P.LocalNotifications.registerActionTypes?.({ types: [{ id: 'go', actions: [{ id: 'go', title: 'ابدأ الجلسة', foreground: true }] }] }))().catch(() => {});
  return acts.then(() => sync(group, mine, list));
}
/** بعد تسجيل الخروج لا يرن شيء من الحساب السابق. */
export function clearAlerts() { if (native) { planSession(); planChallenge(); } }
async function clearShown() {
  const L = P.LocalNotifications, ids = (await L.getDeliveredNotifications()).notifications.map(n => n.id).filter(id => id === CHAL || inSession(id));
  if (ids.length) await L.removeDeliveredNotificationsById({ ids });
}
if (native) {
  const tidy = () => clearShown().catch(e => console.warn('alerts', e?.message));
  on('live', () => { planSession(); if (!S.live) tidy(); });
  on('challenge', planChallenge);
  on('priv', () => { if (S.live) planSession(); });
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    tidy();
    const was = perm; // قد يعود الطالب من إعدادات الهاتف بعد أن سمح بالإشعارات أو منعها
    if (await readPerm() === was || !S.uid) return;
    emit('priv'); initPush(); planSession(); planChallenge();
  });
}

// ---- الإشعارات البعيدة ----
let token = null, perm = 'default', remote = false, wired = false;
async function readPerm() {
  const { display } = await P.LocalNotifications.checkPermissions();
  return (perm = ['granted', 'denied'].includes(display) ? display : 'default');
}
/** هل تصل رسائل البوت إشعاراً على هذا الجهاز؟ تطبيق أندرويد يحتاج لذلك google-services.json عند بنائه. */
export const pushRemote = () => !native || remote;
export const pushState = () => native ? perm : !('Notification' in window) || !('serviceWorker' in navigator) ? 'none' : Notification.permission;
async function saveToken(t) {
  token = t;
  if (!token || !S.uid) return;
  const have = S.priv?.fcmTokens || [];
  // حتى 10 أجهزة: الأقدم يُستبدل
  if (!have.includes(token)) await updateDoc(R.user(S.uid), { fcmTokens: have.length >= 10 ? [...have.slice(1), token] : arrayUnion(token) });
}
async function register() {
  if (native) {
    remote = (await P.Madar.info()).push;
    if (!remote) return true; // منبّه الجلسات يعمل دونها
    if (!wired) {
      wired = true;
      P.PushNotifications.addListener('registration', e => saveToken(e.value).catch(x => console.warn('push', x.message)));
      P.PushNotifications.addListener('registrationError', e => console.warn('push', e.error));
    }
    await P.PushNotifications.register();
    return true;
  }
  const M = await import('https://www.gstatic.com/firebasejs/12.12.0/firebase-messaging.js');
  if (!(await M.isSupported())) return false;
  const reg = await navigator.serviceWorker.ready;
  const m = M.getMessaging(app);
  await saveToken(await M.getToken(m, { serviceWorkerRegistration: reg, ...(APP.vapidKey ? { vapidKey: APP.vapidKey } : {}) }));
  return !!token;
}
export async function enablePush() {
  if (native) {
    await P.LocalNotifications.requestPermissions();
    if (await readPerm() !== 'granted') return perm;
    planSession(); planChallenge();
    return (await register()) ? 'granted' : 'failed';
  }
  if (pushState() === 'none') return 'none';
  if (await Notification.requestPermission() !== 'granted') return Notification.permission;
  return (await register()) ? 'granted' : 'failed';
}
/** مع بدء أول جلسة نطلب الإذن حتى يصل منبّه نهايتها. */
export function askNotify() {
  if (pushState() !== 'default') return;
  if (native) enablePush().catch(e => console.warn('push', e.message)); else Notification.requestPermission();
}
export function initPush() {
  if (native) { readPerm().then(p => p === 'granted' && register()).catch(e => console.warn('push', e.message)); return; }
  if (pushState() === 'granted' && location.protocol === 'https:') register().catch(e => console.warn('push', e.message));
}
export async function dropToken() {
  if (token && S.uid) await updateDoc(R.user(S.uid), { fcmTokens: arrayRemove(token) }).catch(() => {});
}
